import type { Student } from '../types';

export interface ClassOptionSummary {
  className: string;
  count: number;
  defaultMajor: string;
}

export function extractClassOptions(students: Student[]): ClassOptionSummary[] {
  const map = new Map<string, { count: number; majorCounts: Map<string, number> }>();

  for (const s of students) {
    const cls = s.className.trim();
    if (!cls) continue;
    let entry = map.get(cls);
    if (!entry) {
      entry = { count: 0, majorCounts: new Map() };
      map.set(cls, entry);
    }
    entry.count += 1;
    const major = s.major.trim();
    if (major && major !== '-' && major.toLowerCase() !== 'umum') {
      entry.majorCounts.set(major, (entry.majorCounts.get(major) ?? 0) + 1);
    }
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b, 'id', { numeric: true, sensitivity: 'base' }))
    .map(([className, info]) => {
      let defaultMajor = '';
      let bestCount = 0;
      for (const [major, count] of info.majorCounts.entries()) {
        if (count > bestCount) {
          bestCount = count;
          defaultMajor = major;
        }
      }
      return {
        className,
        count: info.count,
        defaultMajor,
      };
    });
}

export function filterStudents(
  students: Student[],
  filters: { search?: string; classFilter?: string },
): Student[] {
  const selectedClass = (filters.classFilter ?? 'ALL').trim();
  const q = (filters.search ?? '').trim().toLowerCase();

  return students.filter((s) => {
    if (selectedClass && selectedClass !== 'ALL' && s.className.trim() !== selectedClass) {
      return false;
    }
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.nisn.toLowerCase().includes(q) ||
      s.nis.toLowerCase().includes(q) ||
      s.className.toLowerCase().includes(q) ||
      s.major.toLowerCase().includes(q)
    );
  });
}

export function suggestMajorForClass(students: Student[], className: string): string {
  const target = className.trim().toLowerCase();
  if (!target) return '';
  const options = extractClassOptions(students);
  const found = options.find((opt) => opt.className.toLowerCase() === target);
  return found?.defaultMajor ?? '';
}
