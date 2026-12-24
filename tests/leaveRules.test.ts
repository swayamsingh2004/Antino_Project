import { describe, expect, test } from 'vitest';
import { countWorkingDays, todayInIndia } from '../server/dates.ts';
import { creditedDays, findDateProblem } from '../server/leaveRules.ts';

// Pure calculations: no database and no clock.
const holidays = new Set(['2026-01-26', '2026-10-02', '2026-12-25', '2027-01-01']);

describe('working days', () => {
  test('a holiday weekend is not counted', () => {
    // Thu 24, Fri 25 (Christmas), Sat, Sun, Mon 28
    expect(countWorkingDays('2026-12-24', '2026-12-28', holidays)).toBe(2);
    // Fri 23, Sat, Sun, Mon 26 (Republic Day), Tue 27
    expect(countWorkingDays('2026-01-23', '2026-01-27', holidays)).toBe(2);
  });
  test('a normal week is 5 days and a single day is 1', () => {
    expect(countWorkingDays('2026-06-01', '2026-06-07', holidays)).toBe(5);
    expect(countWorkingDays('2026-06-01', '2026-06-01', holidays)).toBe(1);
  });
  test('only weekends and holidays is 0', () => {
    expect(countWorkingDays('2026-12-25', '2026-12-27', holidays)).toBe(0);
  });
});

test('today follows the clock in India, not UTC', () => {
  expect(todayInIndia(new Date('2026-12-24T18:29:00Z'))).toBe('2026-12-24'); // 23:59 in India
  expect(todayInIndia(new Date('2026-12-24T18:31:00Z'))).toBe('2026-12-25'); // 00:01 in India
});

describe('days credited to someone who joined in an earlier year', () => {
  test.each([
    ['casual', '2026-01-01', 1],
    ['casual', '2026-02-10', 2],
    ['casual', '2026-12-31', 12],
    ['sick', '2026-01-01', 8],
    ['sick', '2026-12-31', 8],
  ] as const)('%s on %s is %d', (type, onDate, days) => {
    expect(creditedDays(type, '2023-03-06', onDate)).toBe(days);
  });
  test('nothing carries forward: January starts again', () => {
    expect(creditedDays('casual', '2023-03-06', '2027-01-04')).toBe(1);
    expect(creditedDays('sick', '2023-03-06', '2027-01-04')).toBe(8);
  });
});

describe('days credited to mid-year joiners by 31 December', () => {
  test.each([
    // joined       casual sick
    ['2026-01-01', 12, 8],
    ['2026-07-15', 6, 4], // on the 15th: July counts
    ['2026-07-16', 5, 4], // on the 16th: casual starts in August
    ['2026-09-16', 3, 2.5], // sick: 8 x 4 / 12 = 2.67
    ['2026-11-02', 2, 1.5], // sick: 8 x 2 / 12 = 1.33
    ['2026-12-16', 0, 0.5], // sick: 8 x 1 / 12 = 0.67
  ])('joined %s: casual %d, sick %d', (joinDate, casual, sick) => {
    expect(creditedDays('casual', joinDate, '2026-12-31')).toBe(casual);
    expect(creditedDays('sick', joinDate, '2026-12-31')).toBe(sick);
  });
  test('casual still grows month by month', () => {
    expect(creditedDays('casual', '2026-07-15', '2026-07-20')).toBe(1);
    expect(creditedDays('casual', '2026-07-16', '2026-07-20')).toBe(0);
    expect(creditedDays('casual', '2026-07-16', '2026-08-01')).toBe(1);
  });
  test('nothing before joining, and a full year after the first one', () => {
    expect(creditedDays('sick', '2026-07-15', '2026-07-14')).toBe(0);
    expect(creditedDays('casual', '2026-07-15', '2026-07-14')).toBe(0);
    expect(creditedDays('casual', '2026-07-15', '2025-12-31')).toBe(0);
    expect(creditedDays('sick', '2026-07-15', '2027-01-01')).toBe(8);
  });
});

describe('dates that cannot be requested', () => {
  const problem = (start: string, end: string) =>
    findDateProblem({ start, end, joinDate: '2026-03-02', today: '2026-06-01', holidays });

  test.each([
    ['end before start', '2026-06-10', '2026-06-09', 'The end date cannot be before the start date'],
    ['crossing two years', '2026-12-31', '2027-01-04', 'Leave cannot cross two calendar years. Send one request for each year'],
    ['a past year', '2025-12-01', '2025-12-02', 'Leave cannot be in a past year'],
    ['before joining', '2026-02-27', '2026-03-03', 'Leave cannot start before the joining date, 2026-03-02'],
    ['a year without holidays', '2028-01-03', '2028-01-04', 'The holiday list for 2028 is not available yet'],
    ['no working days', '2026-12-25', '2026-12-27', 'These dates have no working days, only weekends or holidays'],
  ])('%s', (_name, start, end, message) => {
    expect(problem(start, end)).toBe(message);
  });
  test('past dates in this year and future dates are fine', () => {
    expect(problem('2026-03-02', '2026-03-03')).toBeNull();
    expect(problem('2027-01-04', '2027-01-04')).toBeNull();
  });
});
