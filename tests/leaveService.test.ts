import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import type { User } from '../server/auth.ts';
import { pool } from '../server/db.ts';
import { applyForLeave, cancelLeave, decideLeave, getBalance } from '../server/leaveService.ts';

// These tests use the real database, because locking and overlaps happen there.
const TODAY = '2026-06-01';
let hr: User, vikram: User, meera: User, rohan: User, kavita: User, arjun: User, ishaan: User;

beforeAll(async () => {
  const find = async (name: string): Promise<User> =>
    (await pool.query('SELECT id, name, email, role FROM employees WHERE name = $1', [name])).rows[0];
  hr = await find('Ananya Rao'); // reports to Kavita
  vikram = await find('Vikram Menon'); // manager with no manager
  meera = await find('Meera Iyer'); // manager who reports to Vikram
  rohan = await find('Rohan Kapoor'); // Sales manager
  kavita = await find('Kavita Joshi');
  arjun = await find('Arjun Nair'); // reports to Vikram
  ishaan = await find('Ishaan Gupta'); // reports to Meera
});
beforeEach(() => pool.query('DELETE FROM leave_requests'));
afterAll(() => pool.end());

const apply = (user: User, type: 'casual' | 'sick', startDate: string, endDate: string) =>
  applyForLeave(user.id, { type, startDate, endDate, reason: '' }, TODAY);
const sickLeft = async (user: User) => (await getBalance(user.id, 'sick', '2026-12-31')).available;

describe('applying', () => {
  test('a holiday weekend uses only the working days', async () => {
    const request = await apply(arjun, 'casual', '2026-12-24', '2026-12-28');
    expect(request).toMatchObject({ days: 2, status: 'pending', start_date: '2026-12-24' });
  });
  test('pending requests reserve balance', async () => {
    await apply(arjun, 'sick', '2026-06-01', '2026-06-05'); // 5 of 8
    expect(await sickLeft(arjun)).toBe(3);
    await expect(apply(arjun, 'sick', '2026-06-08', '2026-06-11')).rejects.toThrow(
      '8 sick days credited by 2026-06-08, 5 already booked this year, so 3 available. This request needs 4.',
    );
    await apply(arjun, 'sick', '2026-06-08', '2026-06-10'); // exactly 3 is fine
    expect(await sickLeft(arjun)).toBe(0);
  });
  test('casual and sick balances are separate', async () => {
    await apply(arjun, 'sick', '2026-06-01', '2026-06-05');
    expect((await getBalance(arjun.id, 'casual', '2026-06-01')).available).toBe(6);
  });
  test('booking December first blocks February, and shows 0 instead of a negative number', async () => {
    await apply(arjun, 'casual', '2026-12-07', '2026-12-18'); // 10 days
    await expect(apply(arjun, 'casual', '2026-02-10', '2026-02-10')).rejects.toThrow(
      '2 casual days credited by 2026-02-10, 10 already booked this year, so 0 available. This request needs 1.',
    );
  });
  test('year boundary: 2026 bookings do not touch 2027, and unused days do not carry over', async () => {
    await apply(arjun, 'sick', '2026-06-01', '2026-06-10'); // all 8
    expect((await getBalance(arjun.id, 'sick', '2027-01-04')).available).toBe(8);
    await expect(apply(arjun, 'casual', '2027-01-04', '2027-01-05')).rejects.toThrow('1 casual day credited');
    await expect(apply(arjun, 'sick', '2026-12-31', '2027-01-04')).rejects.toThrow('two calendar years');
  });
});

describe('overlaps', () => {
  test('sharing even one day is refused, for either leave type', async () => {
    await apply(arjun, 'sick', '2026-06-01', '2026-06-03');
    for (const type of ['sick', 'casual'] as const) {
      await expect(apply(arjun, type, '2026-06-03', '2026-06-04')).rejects.toThrow(
        'You already have a pending or approved request on some of these dates',
      );
    }
    await apply(arjun, 'sick', '2026-06-04', '2026-06-04'); // the next day is fine
    await apply(meera, 'sick', '2026-06-01', '2026-06-03'); // so is another person
  });
  test('the same dates can be used again after cancelling', async () => {
    const first = await apply(arjun, 'sick', '2026-06-01', '2026-06-03');
    await cancelLeave(arjun, first.id, TODAY);
    await apply(arjun, 'sick', '2026-06-01', '2026-06-03');
  });
});

describe('two requests at the same moment', () => {
  test('cannot overspend the balance', async () => {
    for (let round = 0; round < 5; round++) {
      await pool.query('DELETE FROM leave_requests');
      // 2 casual days credited by February, and each request needs both.
      const results = await Promise.allSettled([
        apply(arjun, 'casual', '2026-02-02', '2026-02-03'),
        apply(arjun, 'casual', '2026-02-10', '2026-02-11'),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
      const failed = results.find((r) => r.status === 'rejected')!;
      expect(failed.reason.message).toContain('so 0 available');
    }
  });
  test('approve and cancel together: only one wins', async () => {
    const { id } = await apply(arjun, 'sick', '2026-06-08', '2026-06-08');
    const results = await Promise.allSettled([
      decideLeave(vikram, id, 'approved'),
      decideLeave(hr, id, 'rejected'),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
  });
});

describe('approve and reject', () => {
  test('approving keeps the days used; rejecting returns them', async () => {
    const first = await apply(arjun, 'sick', '2026-06-01', '2026-06-02');
    const second = await apply(arjun, 'sick', '2026-06-03', '2026-06-05');
    expect(await decideLeave(vikram, first.id, 'approved')).toMatchObject({ status: 'approved', decided_by: vikram.id });
    expect(await sickLeft(arjun)).toBe(3);
    await decideLeave(vikram, second.id, 'rejected');
    expect(await sickLeft(arjun)).toBe(6);
  });
  test('a request can be decided only once', async () => {
    const { id } = await apply(arjun, 'sick', '2026-06-01', '2026-06-02');
    await decideLeave(vikram, id, 'rejected');
    await expect(decideLeave(vikram, id, 'approved')).rejects.toThrow('This request is already rejected');
  });
  test('nobody decides their own leave, not even HR', async () => {
    for (const user of [hr, vikram, arjun]) {
      const { id } = await apply(user, 'sick', '2026-06-01', '2026-06-01');
      await expect(decideLeave(user, id, 'approved'), user.name).rejects.toMatchObject({ status: 403 });
    }
  });
  test('only the direct manager or HR can decide', async () => {
    const { id } = await apply(ishaan, 'sick', '2026-06-01', '2026-06-01');
    for (const user of [arjun, rohan, vikram]) {
      await expect(decideLeave(user, id, 'approved'), user.name).rejects.toMatchObject({ status: 403 });
    }
    await decideLeave(meera, id, 'approved');
  });
  test("HR's leave goes to their manager, and a top manager's leave goes to HR", async () => {
    await decideLeave(kavita, (await apply(hr, 'sick', '2026-06-01', '2026-06-01')).id, 'approved');
    await decideLeave(hr, (await apply(vikram, 'sick', '2026-06-01', '2026-06-01')).id, 'approved');
  });
});

describe('cancel', () => {
  test('returns the days', async () => {
    const { id } = await apply(arjun, 'sick', '2026-06-08', '2026-06-10');
    expect(await sickLeft(arjun)).toBe(5);
    await cancelLeave(arjun, id, TODAY);
    expect(await sickLeft(arjun)).toBe(8);
    await expect(cancelLeave(arjun, id, TODAY)).rejects.toThrow('This request is already cancelled');
  });
  test('employees cancel approved leave only before it starts; HR can cancel it later', async () => {
    const { id } = await apply(arjun, 'sick', '2026-06-08', '2026-06-10');
    await decideLeave(vikram, id, 'approved');
    await expect(cancelLeave(arjun, id, '2026-06-08')).rejects.toThrow('already started');
    await cancelLeave(hr, id, '2026-06-09');

    const next = await apply(arjun, 'sick', '2026-06-08', '2026-06-10');
    await decideLeave(vikram, next.id, 'approved');
    await cancelLeave(arjun, next.id, '2026-06-07');
  });
  test('employees can cancel pending leave even after it started', async () => {
    const { id } = await apply(arjun, 'sick', '2026-06-01', '2026-06-01');
    await cancelLeave(arjun, id, '2026-06-05');
  });
  test("nobody but HR cancels someone else's leave", async () => {
    const { id } = await apply(arjun, 'sick', '2026-06-08', '2026-06-08');
    for (const user of [ishaan, vikram]) {
      await expect(cancelLeave(user, id, TODAY), user.name).rejects.toMatchObject({ status: 403 });
    }
  });
});
