import type { DailyArchive, Student } from '../types/classroom';

function escapeCsv(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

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
