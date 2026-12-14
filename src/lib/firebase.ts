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
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AssessmentUnit,
  AttendanceRecord,
  AttendanceType,
  ClassroomData,
  DailyArchive,
  StudentScoreEntry,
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

function isNotFoundFirestoreError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code?: unknown }).code ?? '') : '';
  return code === 'not-found' || code === 'firestore/not-found';
}

export function getFriendlyFirestoreErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('permission-denied') || raw.includes('PERMISSION_DENIED')) {
    return '클라우드 저장 권한 확인에 실패했습니다. Google 연결 해제 후 다시 로그인해 시도해 주세요.';
  }
  if (raw.includes('Quota exceeded') || raw.includes('resource-exhausted')) {
    return '오늘 클라우드 무료 사용량을 초과했습니다. 내일 다시 시도하거나 백업 파일(.json)로 저장해 주세요.';
  }
  if (raw.includes('unavailable') || raw.includes('the client is offline')) {
    return '인터넷 연결 상태를 확인한 뒤 다시 시도해 주세요.';
  }
  return '클라우드 동기화 중 오류가 발생했습니다. 백업 파일(.json)로 안전하게 저장해 두실 수 있습니다.';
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
  googleProvider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export function getFriendlyAuthErrorMessage(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const host =
    typeof window !== 'undefined' ? window.location.hostname : '';

  if (code === 'auth/unauthorized-domain') {
    return `현재 접속 주소(${host})가 Firebase 승인 도메인에 등록되지 않았습니다. Firebase Console → Authentication → Settings → 승인된 도메인에 "${host}"를 추가해 주세요.`;
  }
  if (code === 'auth/popup-blocked') {
    return '브라우저에서 Google 로그인 팝업 창이 차단되었습니다. 주소창 오른쪽 팝업 차단 아이콘에서 허용으로 변경 후 다시 눌러 주세요.';
  }
  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request'
  ) {
    return '로그인 팝업 창이 열리자마자 닫혔습니다. 팝업 차단을 해제하거나, 미리보기 화면 대신 새 브라우저 탭에서 열어 다시 시도해 주세요.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Firebase Console → Authentication → Sign-in method에서 Google 로그인이 활성화되어 있는지 확인해 주세요.';
  }
  if (code === 'auth/network-request-failed') {
    return '네트워크 연결 상태를 확인한 뒤 다시 시도해 주세요.';
  }

  const msg = err instanceof Error ? err.message : String(err);
  return `Google 로그인을 완료하지 못했습니다.${code ? ` (${code})` : msg ? ` (${msg})` : ''}`;
}

export async function signOutTeacher(): Promise<void> {
  await signOut(auth);
}

function sanitizeId(raw: unknown, fallback: string, maxLen = 64): string {
  const cleaned = String(raw ?? '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, maxLen);
  return cleaned || fallback;
}

function sanitizeClassroomPayload(uid: string, data: ClassroomData) {
  const students = (Array.isArray(data.students) ? data.students : [])
    .slice(0, 60)
    .map((s, idx) => {
      const num = Number(s?.number);
      return {
        id: sanitizeId(s?.id, `stu_${idx + 1}`, 64),
        number: Number.isFinite(num)
          ? Math.max(1, Math.min(999, Math.floor(num)))
          : idx + 1,
        name: String(s?.name ?? '').trim().slice(0, 30) || `학생 ${idx + 1}`,
        isActive: Boolean(s?.isActive ?? true),
      };
    });

  const tabs = (Array.isArray(data.tabs) ? data.tabs : [])
    .slice(0, 12)
    .map((t, idx) => {
      const items = (Array.isArray(t?.items) ? t.items : [])
        .slice(0, 20)
        .map((item) => String(item ?? '').trim().slice(0, 30) || '항목');
      return {
        id: sanitizeId(t?.id, `tab_${idx + 1}`, 64),
        title: String(t?.title ?? '').trim().slice(0, 40) || `탭 ${idx + 1}`,
        items: items.length > 0 ? items : ['완료'],
        resetCycle:
          t?.resetCycle === 'weekly' || t?.resetCycle === 'manual'
            ? t.resetCycle
            : 'daily',
      };
    });

  const activeState: Record<string, Record<string, unknown>> = {};
  const rawActiveState =
    data.activeState && typeof data.activeState === 'object' ? data.activeState : {};
  for (const tab of tabs) {
    const tabMap = rawActiveState[tab.id] ?? {};
    const sanitizedTabMap: Record<string, unknown> = {};
    let count = 0;
    for (const [studentId, entry] of Object.entries(tabMap)) {
      if (count >= 60) break;
      const safeSid = sanitizeId(studentId, '', 64);
      if (!safeSid || !entry || typeof entry !== 'object') continue;
      const status =
        entry.status === 'DONE' || entry.status === 'EXCUSED'
          ? entry.status
          : 'PENDING';
      const checks = Array.isArray(entry.itemChecks)
        ? entry.itemChecks.slice(0, 20).map(Boolean)
        : [];
      const checkedAt =
        typeof entry.checkedAt === 'string' && entry.checkedAt.trim()
          ? entry.checkedAt.trim().slice(0, 40)
          : '';
      sanitizedTabMap[safeSid] = {
        status,
        itemChecks: checks,
        ...(checkedAt ? { checkedAt } : {}),
      };
      count += 1;
    }
    activeState[tab.id] = sanitizedTabMap;
  }

  const validPrivacy =
    data.privacyMode === 'done_only' ||
    data.privacyMode === 'pending_only' ||
    data.privacyMode === 'count_only'
      ? data.privacyMode
      : 'all';

  return {
    ownerId: uid,
    className: String(data.className ?? '').trim().slice(0, 60) || '우리 반',
    pinCode: /^[0-9]{4}$/.test(String(data.pinCode ?? ''))
      ? String(data.pinCode)
      : '0000',
    themeMode: data.themeMode === 'dark' ? 'dark' : 'light',
    noticeText: String(data.noticeText ?? '').slice(0, 200),
    soundEnabled: Boolean(data.soundEnabled),
    privacyMode: validPrivacy,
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
    const { ownerId, ...updatableFields } = sanitizeClassroomPayload(uid, data);

    if (existing.exists()) {
      try {
        await updateDoc(ref, {
          ...updatableFields,
          updatedAt: serverTimestamp(),
        });
        return;
      } catch (updateErr) {
        if (!isNotFoundFirestoreError(updateErr)) throw updateErr;
      }
    }

    await setDoc(ref, {
      ownerId,
      ...updatableFields,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveArchiveToCloud(
  uid: string,
  archive: DailyArchive
): Promise<void> {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(String(archive.date ?? ''))
    ? String(archive.date)
    : new Date().toISOString().slice(0, 10);
  const safeTabId = sanitizeId(archive.tabId, 'tab_morning', 64);
  const archiveId = sanitizeId(`${safeDate}__${safeTabId}`, 'archive', 128);
  const path = `classrooms/${uid}/archives/${archiveId}`;
  try {
    const ref = doc(db, 'classrooms', uid, 'archives', archiveId);
    const existing = await getDoc(ref);

    const sanitizedStatuses: Record<string, unknown> = {};
    let count = 0;
    for (const [sid, entry] of Object.entries(archive.studentStatuses ?? {})) {
      if (count >= 60) break;
      const safeSid = sanitizeId(sid, '', 64);
      if (!safeSid || !entry || typeof entry !== 'object') continue;
      const status =
        entry.status === 'DONE' || entry.status === 'EXCUSED'
          ? entry.status
          : 'PENDING';
      const checks = Array.isArray(entry.itemChecks)
        ? entry.itemChecks.slice(0, 20).map(Boolean)
        : [];
      const checkedAt =
        typeof entry.checkedAt === 'string' && entry.checkedAt.trim()
          ? entry.checkedAt.trim().slice(0, 40)
          : '';
      sanitizedStatuses[safeSid] = {
        status,
        itemChecks: checks,
        ...(checkedAt ? { checkedAt } : {}),
      };
      count += 1;
    }

    const sanitizedLabels = (Array.isArray(archive.itemLabels) ? archive.itemLabels : [])
      .slice(0, 20)
      .map((l) => String(l ?? '').trim().slice(0, 30))
      .filter((l) => l.length > 0);
    const itemLabels = sanitizedLabels.length > 0 ? sanitizedLabels : ['완료'];

    const clampCount = (val: unknown) => {
      const n = Number(val);
      return Number.isFinite(n) ? Math.max(0, Math.min(60, Math.round(n))) : 0;
    };

    const updatableFields = {
      date: safeDate,
      tabId: safeTabId,
      tabTitle: String(archive.tabTitle ?? '').trim().slice(0, 40) || '체크리스트',
      itemLabels,
      totalTarget: clampCount(archive.totalTarget),
      doneCount: clampCount(archive.doneCount),
      excusedCount: clampCount(archive.excusedCount),
      studentStatuses: sanitizedStatuses,
      updatedAt: serverTimestamp(),
    };

    if (existing.exists()) {
      try {
        await updateDoc(ref, updatableFields);
        return;
      } catch (updateErr) {
        if (!isNotFoundFirestoreError(updateErr)) throw updateErr;
      }
    }

    await setDoc(ref, {
      ownerId: uid,
      classId: uid,
      ...updatableFields,
      createdAt: serverTimestamp(),
    });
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
  const safeStudentId = sanitizeId(record.studentId, 'student', 64);
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(String(record.date ?? ''))
    ? String(record.date)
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

    const updatableFields = {
      studentId: safeStudentId,
      date: safeDate,
      type: validType,
      note: String(record.note ?? '').trim().slice(0, 120),
      updatedAt: serverTimestamp(),
    };

    if (existing.exists()) {
      try {
        await updateDoc(ref, updatableFields);
        return;
      } catch (updateErr) {
        if (!isNotFoundFirestoreError(updateErr)) throw updateErr;
      }
    }

    await setDoc(ref, {
      ownerId: uid,
      classId: uid,
      ...updatableFields,
      createdAt: serverTimestamp(),
    });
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

export function makeAssessmentUnitId(rawId: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `unit_${Date.now()}`;
}

export async function saveAssessmentUnitToCloud(
  uid: string,
  unit: AssessmentUnit
): Promise<void> {
  const unitId = makeAssessmentUnitId(String(unit.id ?? ''));
  const path = `classrooms/${uid}/assessments/${unitId}`;
  try {
    const ref = doc(db, 'classrooms', uid, 'assessments', unitId);
    const existing = await getDoc(ref);

    const maxScore = Number.isFinite(Number(unit.maxScore))
      ? Math.max(1, Math.min(1000, Math.round(Number(unit.maxScore))))
      : 100;
    const safeOrder =
      typeof unit.order === 'number' && Number.isFinite(unit.order)
        ? Math.max(0, Math.min(10000, Math.round(unit.order)))
        : 0;
    const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(String(unit.date ?? ''))
      ? String(unit.date)
      : new Date().toISOString().slice(0, 10);

    const sanitizedScores: Record<string, StudentScoreEntry> = {};
    let count = 0;
    for (const [sid, entry] of Object.entries(unit.scores ?? {})) {
      if (count >= 60) break;
      const safeSid = sid.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
      if (!safeSid) continue;
      const validScore =
        entry &&
        entry.score !== null &&
        entry.score !== undefined &&
        Number.isFinite(Number(entry.score))
          ? Math.max(0, Math.min(maxScore, Number(entry.score)))
          : null;
      const trimmedNote = entry?.note ? String(entry.note).trim().slice(0, 60) : '';
      if (validScore === null && !trimmedNote) continue;
      sanitizedScores[safeSid] = {
        score: validScore,
        ...(trimmedNote ? { note: trimmedNote } : {}),
      };
      count += 1;
    }

    const updatableFields = {
      subject: String(unit.subject ?? '').trim().slice(0, 30) || '기타',
      unitName: String(unit.unitName ?? '').trim().slice(0, 50) || '단원평가',
      date: safeDate,
      maxScore,
      order: safeOrder,
      scores: sanitizedScores,
      updatedAt: serverTimestamp(),
    };

    if (existing.exists()) {
      try {
        await updateDoc(ref, updatableFields);
        return;
      } catch (updateErr) {
        if (!isNotFoundFirestoreError(updateErr)) throw updateErr;
      }
    }

    await setDoc(ref, {
      ownerId: uid,
      classId: uid,
      ...updatableFields,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAssessmentUnitFromCloud(
  uid: string,
  unitId: string
): Promise<void> {
  const safeId = makeAssessmentUnitId(unitId);
  const path = `classrooms/${uid}/assessments/${safeId}`;
  try {
    await deleteDoc(doc(db, 'classrooms', uid, 'assessments', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAssessmentsFromCloud(
  uid: string
): Promise<AssessmentUnit[]> {
  const path = `classrooms/${uid}/assessments`;
  try {
    const q = query(
      collection(db, 'classrooms', uid, 'assessments'),
      where('ownerId', '==', uid),
      orderBy('date', 'desc'),
      limit(300)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const raw = d.data();
      const rawScores =
        raw.scores && typeof raw.scores === 'object' ? raw.scores : {};
      const scores: Record<string, StudentScoreEntry> = {};
      for (const [sid, val] of Object.entries(rawScores as Record<string, unknown>)) {
        if (!val || typeof val !== 'object') continue;
        const entry = val as { score?: unknown; note?: unknown };
        const parsedScore =
          entry.score === null || entry.score === undefined
            ? null
            : Number.isFinite(Number(entry.score))
              ? Number(entry.score)
              : null;
        scores[sid] = {
          score: parsedScore,
          ...(typeof entry.note === 'string' && entry.note.trim()
            ? { note: entry.note.trim() }
            : {}),
        };
      }
      return {
        id: d.id,
        subject: String(raw.subject ?? '기타'),
        unitName: String(raw.unitName ?? '단원평가'),
        date: String(raw.date ?? ''),
        maxScore: Number(raw.maxScore ?? 100),
        order: typeof raw.order === 'number' ? raw.order : undefined,
        scores,
      };
    }).sort((a, b) => {
      const oa = a.order ?? Number.MAX_SAFE_INTEGER;
      const ob = b.order ?? Number.MAX_SAFE_INTEGER;
      if (oa !== ob) return oa - ob;
      return a.date.localeCompare(b.date);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
