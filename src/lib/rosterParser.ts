import type { Student } from '../types/classroom';

export function parseStudentRosterText(rawText: string): Student[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const parsed: Student[] = [];
  let autoNumber = 1;

  for (const line of lines) {
    // Skip common NEIS / Excel header lines
    if (/^(번호|출석번호|연번|no\.?)\s*[,\t\s]/i.test(line) && /(이름|성명|학생)/.test(line)) {
      continue;
    }

    // Match formats: "1 김민준", "1, 김민준", "1\t김민준", "1. 김민준", "01) 이서연"
    const numberedMatch = line.match(/^(\d{1,3})\s*[.,)\t:\-\s]+\s*([^\t,]+)(?:[\t,].*)?$/);
    if (numberedMatch) {
      const number = parseInt(numberedMatch[1], 10);
      const name = numberedMatch[2].trim().slice(0, 30);
      if (name && !/^(이름|성명)$/.test(name)) {
        parsed.push({
          id: `stu_${number}_${name.replace(/\s+/g, '')}`,
          number,
          name,
          isActive: true,
        });
        autoNumber = Math.max(autoNumber, number + 1);
      }
      continue;
    }

    // Fallback: tab or comma separated without leading number, or plain name
    const parts = line.split(/[\t,]/).map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2 && /^\d+$/.test(parts[0])) {
      const number = parseInt(parts[0], 10);
      const name = parts[1].slice(0, 30);
      parsed.push({
        id: `stu_${number}_${name.replace(/\s+/g, '')}`,
        number,
        name,
        isActive: true,
      });
      autoNumber = Math.max(autoNumber, number + 1);
    } else {
      const name = parts[0].slice(0, 30);
      if (name && !/^(이름|성명)$/.test(name)) {
        parsed.push({
          id: `stu_${autoNumber}_${name.replace(/\s+/g, '')}`,
          number: autoNumber,
          name,
          isActive: true,
        });
        autoNumber += 1;
      }
    }
  }

  // Ensure unique IDs and sorted by attendance number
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
