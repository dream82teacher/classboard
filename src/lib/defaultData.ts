import type { ClassroomData, DailyArchive, Student } from '../types/classroom';

const SAMPLE_NAMES = [
  '김민준', '이서연', '박도윤', '최지우', '정하준', '강서윤', '조시우',
  '윤지민', '장예준', '임수아', '한주원', '오하은', '서지호', '신채원',
  '권은우', '황지아', '안선우', '송아린', '전연우', '홍다은', '유승우',
  '고소율', '문현우', '양서현', '손우빈', '배나은', '백건우', '허지유',
];

export const DEFAULT_STUDENTS: Student[] = SAMPLE_NAMES.map((name, idx) => ({
  id: `stu_${idx + 1}`,
  number: idx + 1,
  name,
  isActive: true,
}));

export function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatKoreanDate(date = new Date()): string {
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
  return `${date.getMonth() + 1}월 ${date.getDate()}일 (${weekdays[date.getDay()]})`;
}

export const DEFAULT_CLASSROOM_DATA: ClassroomData = {
  className: '2학년 1반',
  pinCode: '0000',
  themeMode: 'light',
  noticeText: '반가워요 2학년 1반 친구들! 가방 정리 후 내 이름 옆 동그라미를 꾹 눌러 주세요.',
  soundEnabled: true,
  privacyMode: 'all',
  students: DEFAULT_STUDENTS,
  tabs: [
    {
      id: 'tab_morning',
      title: '오늘의 약속',
      items: ['아침 인사', '책상 정리', '알림장 쓰기', '아침 독서', '우유 급식', '1인 1역'],
      resetCycle: 'daily',
    },
    {
      id: 'tab_homework',
      title: '숙제·준비물',
      items: ['받아쓰기 공책', '수학익힘책', '가정통신문', '물통 챙기기'],
      resetCycle: 'daily',
    },
    {
      id: 'tab_dismissal',
      title: '하교 인사',
      items: ['사물함 정리', '주변 줍기', '가방 챙기기', '선생님 인사'],
      resetCycle: 'daily',
    },
  ],
  activeState: {},
};

export function createSeededSampleArchives(students: Student[]): DailyArchive[] {
  const active = students.filter((s) => s.isActive);
  const daysBack = [4, 3, 2, 1];
  const archives: DailyArchive[] = [];

  daysBack.forEach((offset, dayIdx) => {
    const dt = new Date();
    dt.setDate(dt.getDate() - offset);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    const dateStr = `${y}-${m}-${d}`;

    const studentStatuses: DailyArchive['studentStatuses'] = {};
    let doneCount = 0;
    let excusedCount = 0;

    active.forEach((stu, idx) => {
      const mod = (idx + dayIdx * 3) % 14;
      if (mod === 0) {
        excusedCount += 1;
        studentStatuses[stu.id] = {
          status: 'EXCUSED',
          itemChecks: [false],
        };
      } else if (mod === 5 && dayIdx % 2 === 0) {
        studentStatuses[stu.id] = {
          status: 'PENDING',
          itemChecks: [false],
        };
      } else {
        doneCount += 1;
        studentStatuses[stu.id] = {
          status: 'DONE',
          itemChecks: [true],
          checkedAt: `${dateStr}T08:42:00`,
        };
      }
    });

    archives.push({
      id: `${dateStr}__tab_morning`,
      date: dateStr,
      tabId: 'tab_morning',
      tabTitle: '아침 등교',
      itemLabels: ['등교 및 독서 준비'],
      totalTarget: active.length - excusedCount,
      doneCount,
      excusedCount,
      studentStatuses,
    });
  });

  return archives;
}
