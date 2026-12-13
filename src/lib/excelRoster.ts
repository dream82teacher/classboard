import * as XLSX from 'xlsx';
import type { Student } from '../types/classroom';

export async function parseExcelStudentFile(file: File): Promise<Student[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];

  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (rows.length === 0) return [];

  let numberColIdx = -1;
  let nameColIdx = -1;
  let startRowIdx = 0;

  // Detect header row in first 3 rows
  for (let r = 0; r < Math.min(3, rows.length); r++) {
    const row = rows[r].map((cell) => String(cell ?? '').trim());
    const foundNum = row.findIndex((c) =>
      /^(번호|출석번호|연번|no\.?)$/i.test(c)
    );
    const foundName = row.findIndex((c) =>
      /^(이름|성명|학생명|학생이름|name)$/i.test(c)
    );
    if (foundName !== -1) {
      nameColIdx = foundName;
      numberColIdx = foundNum;
      startRowIdx = r + 1;
      break;
    }
  }

  // Fallback column detection if no explicit header found
  if (nameColIdx === -1) {
    const firstRow = rows[0].map((cell) => String(cell ?? '').trim());
    if (firstRow.length >= 2 && /^\d{1,3}$/.test(firstRow[0])) {
      numberColIdx = 0;
      nameColIdx = 1;
    } else if (firstRow.length >= 2 && firstRow[0] === '' && /^\d{1,3}$/.test(firstRow[1])) {
      numberColIdx = 1;
      nameColIdx = 2;
    } else {
      nameColIdx = 0;
    }
  }

  const parsed: Student[] = [];
  let autoNumber = 1;

  for (let r = startRowIdx; r < rows.length; r++) {
    const row = rows[r];
    const rawName = String(row[nameColIdx] ?? '').trim().slice(0, 30);
    if (!rawName || /^(이름|성명|학생명|학생이름)$/.test(rawName)) continue;

    let number = autoNumber;
    if (numberColIdx !== -1) {
      const rawNumStr = String(row[numberColIdx] ?? '').replace(/[^\d]/g, '');
      if (rawNumStr) {
        const parsedNum = parseInt(rawNumStr, 10);
        if (parsedNum >= 1 && parsedNum <= 999) {
          number = parsedNum;
        }
      }
    }
    autoNumber = Math.max(autoNumber + 1, number + 1);

    parsed.push({
      id: `stu_${number}_${r}`,
      number,
      name: rawName,
      isActive: true,
    });
  }

  const seenIds = new Set<string>();
  return parsed
    .sort((a, b) => a.number - b.number)
    .slice(0, 60)
    .map((student, idx) => {
      let id = `stu_${student.number}_${idx + 1}`;
      while (seenIds.has(id)) {
        id = `${id}_x`;
      }
      seenIds.add(id);
      return { ...student, id };
    });
}

export function downloadExcelRosterTemplate(currentStudents: Student[]) {
  const rows = [
    ['번호', '이름'],
    ...currentStudents.map((s) => [s.number, s.name]),
  ];
  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  worksheet['!cols'] = [{ wch: 8 }, { wch: 16 }];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, '학생명단');
  XLSX.writeFile(workbook, '학급_명렬표_양식.xlsx');
}
