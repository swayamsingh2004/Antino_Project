import { countWorkingDays, dayOf, monthOf, yearOf } from './dates.ts';

// The leave rules as pure functions: no database and no clock, so they are easy to test.

export type LeaveType = 'casual' | 'sick';

const SICK_DAYS_PER_YEAR = 8;

/** Days credited in the year of `onDate`, up to and including `onDate`. */
export function creditedDays(type: LeaveType, joinDate: string, onDate: string): number {
  if (onDate < joinDate) return 0;
  const joinedThisYear = yearOf(joinDate) === yearOf(onDate);
  const joinMonth = monthOf(joinDate);

  if (type === 'casual') {
    // One day on the 1st of each month. Joining after the 15th starts credits next month.
    let firstMonth = 1;
    if (joinedThisYear) firstMonth = dayOf(joinDate) <= 15 ? joinMonth : joinMonth + 1;
    return Math.max(0, monthOf(onDate) - firstMonth + 1);
  }

  if (!joinedThisYear) return SICK_DAYS_PER_YEAR;
  const monthsLeft = 13 - joinMonth; // includes the joining month: December gives 1
  const share = (SICK_DAYS_PER_YEAR * monthsLeft) / 12;
  return Math.round(share * 2) / 2; // nearest 0.5
}

/** Returns why these dates cannot be requested, or null if they are fine. */
export function findDateProblem(input: {
  start: string;
  end: string;
  joinDate: string;
  today: string;
  holidays: Set<string>;
}): string | null {
  const { start, end, joinDate, today, holidays } = input;
  const year = yearOf(start);

  if (end < start) return 'The end date cannot be before the start date';
  if (year !== yearOf(end)) return 'Leave cannot cross two calendar years. Send one request for each year';
  if (year < yearOf(today)) return 'Leave cannot be in a past year';
  if (start < joinDate) return `Leave cannot start before the joining date, ${joinDate}`;
  if (![...holidays].some((date) => yearOf(date) === year)) {
    return `The holiday list for ${year} is not available yet`;
  }
  if (countWorkingDays(start, end, holidays) === 0) {
    return 'These dates have no working days, only weekends or holidays';
  }
  return null;
}
