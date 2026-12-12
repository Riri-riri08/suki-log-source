export interface MonthCell {
  date: Date;
  day: number;
  inCurrentMonth: boolean;
  dayKey: string;
}

const WEEKDAY_LABELS_JA = ["日", "月", "火", "水", "木", "金", "土"];
const WEEKDAY_LABELS_EN = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

export function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** "YYYY-MM-DD" を現地時間の0時として読む。
 * new Date("YYYY-MM-DD") はUTC扱いになり、地域によって日付が1日ずれるため */
export function parseDayKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function weekdayLabelEn(date: Date): string {
  return WEEKDAY_LABELS_EN[date.getDay()];
}

/** 同じ日のものをまとめる。並び順は入力のまま（並べ替え済みである前提） */
export function groupByDay<T>(items: T[], getIso: (item: T) => string): { dayKey: string; date: Date; items: T[] }[] {
  const order: string[] = [];
  const map = new Map<string, T[]>();
  for (const item of items) {
    const key = dayKey(new Date(getIso(item)));
    if (!map.has(key)) {
      map.set(key, []);
      order.push(key);
    }
    map.get(key)!.push(item);
  }
  return order.map((key) => ({ dayKey: key, date: parseDayKey(key), items: map.get(key)! }));
}

export function formatMonthParam(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function parseMonthParam(monthParam: string | undefined): { year: number; month: number } {
  const match = monthParam ? /^(\d{4})-(\d{2})$/.exec(monthParam) : null;
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    if (month >= 1 && month <= 12) return { year, month };
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const zeroBased = month - 1 + delta;
  const newYear = year + Math.floor(zeroBased / 12);
  const newMonth = ((zeroBased % 12) + 12) % 12;
  return { year: newYear, month: newMonth + 1 };
}

/** カレンダーの7列グリッド。前後の月のはみ出し分も含む */
export function buildMonthGrid(year: number, month: number): MonthCell[][] {
  const firstOfMonth = new Date(year, month - 1, 1);
  const startWeekday = firstOfMonth.getDay(); // 0 = Sunday
  const daysInMonth = new Date(year, month, 0).getDate();

  const cells: MonthCell[] = [];

  for (let i = 0; i < startWeekday; i++) {
    const date = new Date(year, month - 1, i - startWeekday + 1);
    cells.push({ date, day: date.getDate(), inCurrentMonth: false, dayKey: dayKey(date) });
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(year, month - 1, day);
    cells.push({ date, day, inCurrentMonth: true, dayKey: dayKey(date) });
  }

  while (cells.length % 7 !== 0) {
    const last = cells[cells.length - 1].date;
    const date = new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1);
    cells.push({ date, day: date.getDate(), inCurrentMonth: false, dayKey: dayKey(date) });
  }

  const weeks: MonthCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }
  return weeks;
}

export function weekdayLabels(): string[] {
  return WEEKDAY_LABELS_JA;
}
