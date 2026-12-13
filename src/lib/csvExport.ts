import type {
  AssessmentUnit,
  AttendanceRecord,
  AttendanceType,
  DailyArchive,
  Student,
} from '../types/classroom';

function escapeCsv(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const ATTENDANCE_LABEL: Record<AttendanceType, string> = {
  EXPERIENCE: '교외체험학습',
  SICK: '병결석',
  UNEXCUSED: '미인정 결석',
};

export function exportArchivesToCsv(
  className: string,
  archives: DailyArchive[],
  students: Student[]
): void {
  const headers = [
    '날짜',
    '체크리스트 탭',
    '달성률(%)',
    '완료 인원',
    '대상 인원',
    '결석/제외',
    ...students.map((s) => `${s.number}번 ${s.name}`),
  ];

  const rows = archives.map((arch) => {
    const rate =
      arch.totalTarget > 0
        ? Math.round((arch.doneCount / arch.totalTarget) * 100)
        : 0;

    const studentCells = students.map((s) => {
      const entry = arch.studentStatuses[s.id];
      if (!entry) return '미완료';
      if (entry.status === 'DONE') return '완료';
      if (entry.status === 'EXCUSED') return '결석/예외';
      return '미완료';
    });

    return [
      arch.date,
      arch.tabTitle,
      `${rate}%`,
      arch.doneCount,
      arch.totalTarget,
      arch.excusedCount,
      ...studentCells,
    ].map(escapeCsv);
  });

  const csvContent =
    '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows.map((r) => r.join(','))].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const today = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `${className}_체크리스트_기록_${today}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportAttendanceToCsv(
  className: string,
  yearLabel: string,
  records: AttendanceRecord[],
  students: Student[]
): void {
  const studentMap = new Map(students.map((s) => [s.id, s]));

  const sorted = [...records].sort((a, b) => {
    const sa = studentMap.get(a.studentId)?.number ?? 999;
    const sb = studentMap.get(b.studentId)?.number ?? 999;
    if (sa !== sb) return sa - sb;
    return a.date.localeCompare(b.date);
  });

  const headers = ['번호', '이름', '날짜', '출결 구분', '사유/비고'];
  const rows = sorted.map((rec) => {
    const stu = studentMap.get(rec.studentId);
    return [
      stu?.number ?? '',
      stu?.name ?? rec.studentId,
      rec.date,
      ATTENDANCE_LABEL[rec.type],
      rec.note || '',
    ].map(escapeCsv);
  });

  const csvContent =
    '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows.map((r) => r.join(','))].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const today = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `${className}_${yearLabel}_출석부_${today}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportAssessmentsToCsv(
  className: string,
  subjectLabel: string,
  units: AssessmentUnit[],
  students: Student[]
): void {
  const sortedUnits = [...units].sort((a, b) => {
    const oa = a.order ?? Number.MAX_SAFE_INTEGER;
    const ob = b.order ?? Number.MAX_SAFE_INTEGER;
    if (oa !== ob) return oa - ob;
    return a.date.localeCompare(b.date);
  });
  const sortedStudents = [...students]
    .filter((s) => s.isActive)
    .sort((a, b) => a.number - b.number);

  const headers = [
    '번호',
    '이름',
    ...sortedUnits.map(
      (u) => `[${u.subject}] ${u.unitName} (${u.date}, ${u.maxScore}점 만점)`
    ),
    '응시 단원 수',
    '평균 점수(100점 환산)',
  ];

  const rows = sortedStudents.map((stu) => {
    let pctSum = 0;
    let scoredCount = 0;
    const unitCells = sortedUnits.map((u) => {
      const entry = u.scores[stu.id];
      if (!entry || entry.score === null || entry.score === undefined) {
        return '';
      }
      scoredCount += 1;
      pctSum += u.maxScore > 0 ? (entry.score / u.maxScore) * 100 : 0;
      return entry.note ? `${entry.score} (${entry.note})` : entry.score;
    });

    const avgPct =
      scoredCount > 0 ? `${Math.round((pctSum / scoredCount) * 10) / 10}` : '';

    return [stu.number, stu.name, ...unitCells, scoredCount, avgPct].map(
      escapeCsv
    );
  });

  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCsv).join(','), ...rows.map((r) => r.join(','))].join(
      '\r\n'
    );

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const today = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `${className}_${subjectLabel}_평가누적리포트_${today}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
