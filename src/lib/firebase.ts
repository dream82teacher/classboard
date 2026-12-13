import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  initializeFirestore,
  limit,
  orderBy,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AttendanceRecord,
  AttendanceType,
  ClassroomData,
  DailyArchive,
} from '../types/classroom';

const app = initializeApp(firebaseConfig);

export const db = initializeFirestore(
  app,
  {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  },
  firebaseConfig.firestoreDatabaseId
);

export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

export async function signInTeacherWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutTeacher(): Promise<void> {
  await signOut(auth);
}

function sanitizeClassroomPayload(uid: string, data: ClassroomData) {
  const students = data.students.slice(0, 60).map((s) => ({
    id: String(s.id).slice(0, 64),
    number: Math.max(1, Math.min(999, Math.floor(s.number))),
    name: String(s.name).trim().slice(0, 30),
    isActive: Boolean(s.isActive),
  }));

  const tabs = data.tabs.slice(0, 12).map((t) => ({
    id: String(t.id).slice(0, 64),
    title: String(t.title).trim().slice(0, 40),
    items: t.items.slice(0, 20).map((item) => String(item).trim().slice(0, 30)),
    resetCycle: t.resetCycle,
  }));

  const activeState: Record<string, Record<string, unknown>> = {};
  for (const tab of tabs) {
    const tabMap = data.activeState[tab.id] ?? {};
    const sanitizedTabMap: Record<string, unknown> = {};
    let count = 0;
    for (const [studentId, entry] of Object.entries(tabMap)) {
      if (count >= 60) break;
      sanitizedTabMap[studentId] = {
        status: entry.status,
        itemChecks: entry.itemChecks.slice(0, 20).map(Boolean),
        ...(entry.checkedAt ? { checkedAt: entry.checkedAt.slice(0, 40) } : {}),
      };
      count += 1;
    }
    activeState[tab.id] = sanitizedTabMap;
  }

  return {
    ownerId: uid,
    className: data.className.trim().slice(0, 60) || '우리 반',
    pinCode: /^[0-9]{4}$/.test(data.pinCode) ? data.pinCode : '0000',
    themeMode: data.themeMode === 'dark' ? 'dark' : 'light',
    noticeText: data.noticeText.slice(0, 200),
    soundEnabled: Boolean(data.soundEnabled),
    privacyMode: data.privacyMode,
    students,
    tabs,
    activeState,
  };
}

export async function fetchClassroomFromCloud(
  uid: string
): Promise<ClassroomData | null> {
  const path = `classrooms/${uid}`;
  try {
    const ref = doc(db, 'classrooms', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const raw = snap.data();
    return {
      className: String(raw.className ?? '우리 반'),
      pinCode: String(raw.pinCode ?? '0000'),
      themeMode: raw.themeMode === 'dark' ? 'dark' : 'light',
      noticeText: String(raw.noticeText ?? ''),
      soundEnabled: Boolean(raw.soundEnabled ?? true),
      privacyMode: raw.privacyMode ?? 'all',
      students: Array.isArray(raw.students) ? raw.students : [],
      tabs: Array.isArray(raw.tabs) ? raw.tabs : [],
      activeState:
        raw.activeState && typeof raw.activeState === 'object' ? raw.activeState : {},
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveClassroomToCloud(
  uid: string,
  data: ClassroomData
): Promise<void> {
  const path = `classrooms/${uid}`;
  try {
    const ref = doc(db, 'classrooms', uid);
    const existing = await getDoc(ref);
    const payload = sanitizeClassroomPayload(uid, data);

    if (existing.exists()) {
      await setDoc(
        ref,
        {
          ...payload,
          createdAt: existing.data().createdAt ?? serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: false }
      );
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveArchiveToCloud(
  uid: string,
  archive: DailyArchive
): Promise<void> {
  const archiveId = `${archive.date}__${archive.tabId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `classrooms/${uid}/archives/${archiveId}`;
  try {
    const ref = doc(db, 'classrooms', uid, 'archives', archiveId);
    const existing = await getDoc(ref);

    const sanitizedStatuses: Record<string, unknown> = {};
    let count = 0;
    for (const [sid, entry] of Object.entries(archive.studentStatuses)) {
      if (count >= 60) break;
      sanitizedStatuses[sid] = {
        status: entry.status,
        itemChecks: entry.itemChecks.slice(0, 20).map(Boolean),
        ...(entry.checkedAt ? { checkedAt: entry.checkedAt.slice(0, 40) } : {}),
      };
      count += 1;
    }

    const payload = {
      ownerId: uid,
      classId: uid,
      date: archive.date.slice(0, 10),
      tabId: archive.tabId.slice(0, 64),
      tabTitle: archive.tabTitle.trim().slice(0, 40) || '체크리스트',
      itemLabels: archive.itemLabels.slice(0, 20).map((l) => String(l).trim().slice(0, 30)),
      totalTarget: Math.max(0, Math.min(60, archive.totalTarget)),
      doneCount: Math.max(0, Math.min(60, archive.doneCount)),
      excusedCount: Math.max(0, Math.min(60, archive.excusedCount)),
      studentStatuses: sanitizedStatuses,
      createdAt: existing.exists()
        ? existing.data().createdAt ?? serverTimestamp()
        : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchArchivesFromCloud(uid: string): Promise<DailyArchive[]> {
  const path = `classrooms/${uid}/archives`;
  try {
    const q = query(
      collection(db, 'classrooms', uid, 'archives'),
      where('ownerId', '==', uid),
      orderBy('date', 'desc'),
      limit(120)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const raw = d.data();
      return {
        id: d.id,
        date: String(raw.date ?? ''),
        tabId: String(raw.tabId ?? ''),
        tabTitle: String(raw.tabTitle ?? ''),
        itemLabels: Array.isArray(raw.itemLabels) ? raw.itemLabels : ['완료'],
        totalTarget: Number(raw.totalTarget ?? 0),
        doneCount: Number(raw.doneCount ?? 0),
        excusedCount: Number(raw.excusedCount ?? 0),
        studentStatuses:
          raw.studentStatuses && typeof raw.studentStatuses === 'object'
            ? raw.studentStatuses
            : {},
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function makeAttendanceRecordId(date: string, studentId: string): string {
  return `${date}__${studentId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
}

export async function saveAttendanceRecordToCloud(
  uid: string,
  record: AttendanceRecord
): Promise<void> {
  const safeStudentId = record.studentId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(record.date)
    ? record.date
    : new Date().toISOString().slice(0, 10);
  const recordId = makeAttendanceRecordId(safeDate, safeStudentId);
  const path = `classrooms/${uid}/attendance/${recordId}`;

  try {
    const ref = doc(db, 'classrooms', uid, 'attendance', recordId);
    const existing = await getDoc(ref);
    const validType: AttendanceType =
      record.type === 'EXPERIENCE' || record.type === 'SICK' || record.type === 'UNEXCUSED'
        ? record.type
        : 'SICK';

    const payload = {
      ownerId: uid,
      classId: uid,
      studentId: safeStudentId,
      date: safeDate,
      type: validType,
      note: String(record.note ?? '').trim().slice(0, 120),
      createdAt: existing.exists()
        ? existing.data().createdAt ?? serverTimestamp()
        : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAttendanceRecordFromCloud(
  uid: string,
  recordId: string
): Promise<void> {
  const safeId = recordId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `classrooms/${uid}/attendance/${safeId}`;
  try {
    await deleteDoc(doc(db, 'classrooms', uid, 'attendance', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAttendanceFromCloud(
  uid: string
): Promise<AttendanceRecord[]> {
  const path = `classrooms/${uid}/attendance`;
  try {
    const q = query(
      collection(db, 'classrooms', uid, 'attendance'),
      where('ownerId', '==', uid),
      orderBy('date', 'desc'),
      limit(1000)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const raw = d.data();
      const rawType = raw.type;
      const type: AttendanceType =
        rawType === 'EXPERIENCE' || rawType === 'SICK' || rawType === 'UNEXCUSED'
          ? rawType
          : 'SICK';
      return {
        id: d.id,
        studentId: String(raw.studentId ?? ''),
        date: String(raw.date ?? ''),
        type,
        note: String(raw.note ?? ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
