import type { YearMonth } from '../types/meeting';

export const WEEKDAYS_KO = ['일', '월', '화', '수', '목', '금', '토'] as const;

export function parseYearMonth(ym: YearMonth): { year: number; month: number } {
  const [y, m] = ym.split('-').map(Number);
  return { year: y, month: m };
}

export function toYearMonth(year: number, month: number): YearMonth {
  return `${year}-${String(month).padStart(2, '0')}` as YearMonth;
}

export function formatMonthLabel(ym: YearMonth): string {
  const { year, month } = parseYearMonth(ym);
  return `${year}년 ${month}월`;
}

export function formatShortMonthLabel(ym: YearMonth): string {
  const { month } = parseYearMonth(ym);
  return `${month}월`;
}

export function sortMonths(months: YearMonth[]): YearMonth[] {
  return Array.from(new Set(months)).sort((a, b) => a.localeCompare(b));
}

export function getTodayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatFullDateKo(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dow = new Date(y, m - 1, d).getDay();
  return `${m}월 ${d}일 (${WEEKDAYS_KO[dow]})`;
}

export interface DateRange {
  start: string;
  end: string;
}

function toUtcDayNumber(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

/**
 * 정렬된 날짜 배열에서 연속된 날짜를 범위({ start, end })로 묶습니다.
 */
export function groupConsecutiveDates(dates: string[]): DateRange[] {
  const sorted = Array.from(new Set(dates)).sort();
  if (sorted.length === 0) return [];

  const ranges: DateRange[] = [];
  let start = sorted[0];
  let prev = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    const curr = sorted[i];
    if (toUtcDayNumber(curr) - toUtcDayNumber(prev) === 1) {
      prev = curr;
    } else {
      ranges.push({ start, end: prev });
      start = curr;
      prev = curr;
    }
  }
  ranges.push({ start, end: prev });
  return ranges;
}

export function formatDateRangeKo(range: DateRange): string {
  if (range.start === range.end) {
    return formatFullDateKo(range.start);
  }
  return `${formatFullDateKo(range.start)} ~ ${formatFullDateKo(range.end)}`;
}

export function formatConfirmedLabel(startDate: string, endDate: string): string {
  const [, sm, sd] = startDate.split('-').map(Number);
  if (startDate === endDate) {
    return `${sm}월 ${sd}일 확정`;
  }
  const [, em, ed] = endDate.split('-').map(Number);
  return `${sm}월 ${sd}일 ~ ${em}월 ${ed}일 확정`;
}

export function addDaysToDateStr(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  const ny = dt.getUTCFullYear();
  const nm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(dt.getUTCDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function getDatesBetween(a: string, b: string): string[] {
  const [start, end] = a <= b ? [a, b] : [b, a];
  const result: string[] = [];
  let curr = start;
  while (curr <= end) {
    result.push(curr);
    curr = addDaysToDateStr(curr, 1);
  }
  return result;
}

export interface CalendarCell {
  key: string;
  day: number | null;
  dateStr: string | null;
  dayOfWeek: number;
}

export function getMonthCalendarCells(ym: YearMonth): CalendarCell[] {
  const { year, month } = parseYearMonth(ym);
  const firstDayOfWeek = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();

  const cells: CalendarCell[] = [];

  for (let i = 0; i < firstDayOfWeek; i++) {
    cells.push({
      key: `${ym}-empty-start-${i}`,
      day: null,
      dateStr: null,
      dayOfWeek: i,
    });
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const dayOfWeek = (firstDayOfWeek + day - 1) % 7;
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    cells.push({
      key: dateStr,
      day,
      dateStr,
      dayOfWeek,
    });
  }

  const remainder = cells.length % 7;
  if (remainder > 0) {
    const trailing = 7 - remainder;
    for (let i = 0; i < trailing; i++) {
      cells.push({
        key: `${ym}-empty-end-${i}`,
        day: null,
        dateStr: null,
        dayOfWeek: (remainder + i) % 7,
      });
    }
  }

  return cells;
}

export function getSelectableMonths(baseYear?: number, count = 12): YearMonth[] {
  const now = new Date();
  const startYear = baseYear ?? now.getFullYear();
  const startMonth = baseYear ? 1 : now.getMonth() + 1;

  const result: YearMonth[] = [];
  for (let i = 0; i < count; i++) {
    const date = new Date(startYear, startMonth - 1 + i, 1);
    result.push(toYearMonth(date.getFullYear(), date.getMonth() + 1));
  }
  return result;
}
