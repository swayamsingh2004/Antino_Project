// Dates are 'YYYY-MM-DD' strings everywhere. In that format, comparing them as text
// (a < b) also compares them by time. A JavaScript Date is used only inside this file,
// always in UTC, so the computer's own timezone can never shift a day.

/** Today's date in India, wherever the server runs. */
export function todayInIndia(now = new Date()): string {
  // The en-CA (Canada) format is YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
}

export function nextDay(date: string): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + 1);
  return value.toISOString().slice(0, 10);
}

export function isWeekend(date: string): boolean {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 || day === 6; // Sunday or Saturday
}

/** Counts the days from start to end, both included, skipping weekends and holidays. */
export function countWorkingDays(start: string, end: string, holidays: Set<string>): number {
  let count = 0;
  for (let date = start; date <= end; date = nextDay(date)) {
    if (!isWeekend(date) && !holidays.has(date)) count++;
  }
  return count;
}

export const yearOf = (date: string) => Number(date.slice(0, 4));
export const monthOf = (date: string) => Number(date.slice(5, 7));
export const dayOf = (date: string) => Number(date.slice(8, 10));
