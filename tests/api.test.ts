import { afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { nextDay, todayInIndia } from '../server/dates.ts';
import { pool } from '../server/db.ts';
import { createsLoop } from '../server/employeeService.ts';
import { get, idOf, login, PASSWORD, send, startApp, tryLogin } from './http.ts';

startApp();

const at = (name: string) => `${name}@northwindlabs.example`;
const today = todayInIndia();
let hr: string, vikram: string, rohan: string, arjun: string; // login cookies
let hrId: number, vikramId: number, meeraId: number, ishaanId: number, arjunId: number, poojaId: number;

const errorOf = async (response: Response) => [response.status, (await response.json()).error];
const record = async (id: number) => (await get(`/employees/${id}`, hr)).json();

beforeAll(async () => {
  [hr, vikram, rohan, arjun] = await Promise.all(['ananya.rao', 'vikram.menon', 'rohan.kapoor', 'arjun.nair'].map((n) => login(at(n)))) as [string, string, string, string];
  [hrId, vikramId, meeraId, ishaanId, arjunId, poojaId] = await Promise.all(
    ['ananya.rao', 'vikram.menon', 'meera.iyer', 'ishaan.gupta', 'arjun.nair', 'pooja.bhatt'].map((n) => idOf(at(n))),
  ) as [number, number, number, number, number, number];
});
const clean = async () => {
  await pool.query('DELETE FROM leave_requests');
  await pool.query('DELETE FROM attendance');
  await pool.query("DELETE FROM employees WHERE employee_code = 'TEST1'");
};
beforeEach(clean);
afterEach(clean);

describe('leave', () => {
  // Fri 22 to Wed 27 January 2027: a weekend, and Republic Day on the Tuesday.
  const leave = { type: 'sick', startDate: '2027-01-22', endDate: '2027-01-27', reason: 'Rest' };

  test('apply, see it as the manager, approve it, then cancel it', async () => {
    const created = await send('POST', '/leave', leave, arjun);
    expect(created.status).toBe(201);
    const { id, days } = await created.json();
    expect(days).toBe(3);
    expect((await (await get('/leave/balance?date=2027-01-22', arjun)).json()).sick).toEqual({ credited: 8, booked: 3, available: 5 });

    const [seen] = await (await get('/leave', vikram)).json();
    expect(seen).toMatchObject({ id, employee_name: 'Arjun Nair', can_decide: true, can_cancel: false });
    expect(await (await get('/leave', rohan)).json()).toEqual([]);

    expect((await send('POST', `/leave/${id}/approve`, {}, arjun)).status).toBe(403);
    expect((await send('POST', `/leave/${id}/approve`, {}, rohan)).status).toBe(403);
    expect((await send('POST', `/leave/${id}/approve`, {}, vikram)).status).toBe(200);
    expect((await send('POST', `/leave/${id}/reject`, {}, vikram)).status).toBe(409);
    expect((await send('POST', `/leave/${id}/cancel`, {}, hr)).status).toBe(200);
    expect((await (await get('/leave/balance?date=2027-01-22', arjun)).json()).sick.available).toBe(8);
  });
  test('an employee sees only their own requests', async () => {
    await send('POST', '/leave', leave, vikram);
    expect(await (await get('/leave', arjun)).json()).toEqual([]);
    expect(await (await get('/leave', hr)).json()).toHaveLength(1);
  });
  test('bad input gives clear messages', async () => {
    expect(await errorOf(await send('POST', '/leave', { type: 'party', startDate: '2027-02-30', endDate: '2027-03-01' }, arjun)))
      .toEqual([400, 'Choose casual or sick leave. Enter a valid first day']);
    expect((await get('/leave/balance', arjun)).status).toBe(400);
    expect((await send('POST', '/leave/abc/approve', {}, hr)).status).toBe(400);
    expect((await send('POST', '/leave/999999/approve', {}, hr)).status).toBe(404);
  });
});

describe('employees', () => {
  const person = {
    employee_code: 'TEST1', name: 'Test Person', email: 'Test.Person@northwindlabs.example', phone: '+91 00000 99999',
    address: '', department: 'Sales', job_title: 'Tester', role: 'employee', manager_id: null, join_date: '2026-07-16',
  };

  test('HR adds someone, who can log in until they are deactivated', async () => {
    const response = await send('POST', '/employees', { ...person, manager_id: vikramId, password: 'long-enough' }, hr);
    expect(response.status).toBe(201);
    const { id } = await response.json();
    expect(await record(id)).toMatchObject({ email: 'test.person@northwindlabs.example', manager_name: 'Vikram Menon' });
    expect((await tryLogin(person.email, 'long-enough')).status).toBe(200);
    await send('PUT', `/employees/${id}/active`, { active: false }, hr);
    expect((await tryLogin(person.email, 'long-enough')).status).toBe(403);
    expect((await record(id)).active).toBe(false);
  });
  test('duplicates and bad input give clear messages', async () => {
    const add = async (changes: object) => errorOf(await send('POST', '/employees', { ...person, password: 'long-enough', ...changes }, hr));
    expect(await add({ email: at('arjun.nair') })).toEqual([409, 'Another employee already has this email']);
    expect(await add({ employee_code: 'NW001' })).toEqual([409, 'Another employee already has this employee code']);
    expect(await add({ name: ' ', email: 'nope' })).toEqual([400, 'Enter the name. Enter a valid email']);
    expect(await add({ password: 'short' })).toEqual([400, 'The password needs at least 8 characters']);
    expect(await add({ manager_id: arjunId })).toEqual([400, 'Choose an active manager']);
  });
  test('only HR can add, edit or deactivate', async () => {
    for (const cookie of [arjun, vikram]) {
      expect((await send('POST', '/employees', person, cookie)).status).toBe(403);
      expect((await send('PUT', `/employees/${arjunId}`, await record(arjunId), cookie)).status).toBe(403);
      expect((await send('PUT', `/employees/${arjunId}/active`, { active: false }, cookie)).status).toBe(403);
    }
  });
  test('employees change their own phone and address, and nothing else', async () => {
    const { phone, address } = await record(arjunId);
    const path = `/employees/${arjunId}/contact`;
    expect((await send('PUT', path, { phone: '+91 00000 11111', address: 'New address' }, arjun)).status).toBe(200);
    expect(await record(arjunId)).toMatchObject({ phone: '+91 00000 11111', address: 'New address' });
    for (const extra of [{ role: 'hr_admin' }, { manager_id: null }, { join_date: '2020-01-01' }]) {
      expect(await errorOf(await send('PUT', path, { phone, address, ...extra }, arjun)))
        .toEqual([400, 'You can change only your phone and address']);
    }
    expect((await record(arjunId)).role).toBe('employee');
    expect((await send('PUT', `/employees/${poojaId}/contact`, { phone, address }, arjun)).status).toBe(403);
    await send('PUT', path, { phone, address }, arjun);
  });
  test('a manager chain cannot become a circle', async () => {
    // Meera reports to Vikram, so Vikram cannot report to Meera or to himself.
    const details = await record(vikramId);
    for (const manager_id of [meeraId, vikramId]) {
      expect((await send('PUT', `/employees/${vikramId}`, { ...details, manager_id }, hr)).status).toBe(400);
    }
    expect((await record(vikramId)).manager_id).toBeNull();
    const chain = new Map([[1, null], [2, 1], [3, 2], [4, 3]]);
    expect(createsLoop(1, 4, chain)).toBe(true);
    expect(createsLoop(4, 1, chain)).toBe(false);
  });
  test('two changes at once cannot make a circle', async () => {
    const vikramDetails = await record(vikramId);
    const rohanId = await idOf(at('rohan.kapoor'));
    const rohanDetails = await record(rohanId);
    const statuses = (await Promise.all([
      send('PUT', `/employees/${vikramId}`, { ...vikramDetails, manager_id: rohanId }, hr),
      send('PUT', `/employees/${rohanId}`, { ...rohanDetails, manager_id: vikramId }, hr),
    ])).map((response) => response.status).sort();
    await send('PUT', `/employees/${vikramId}`, vikramDetails, hr);
    await send('PUT', `/employees/${rohanId}`, rohanDetails, hr);
    expect(statuses).toEqual([200, 400]);
  });
  test('the last HR admin and the manager of a team are protected', async () => {
    const message = 'There must be at least one active HR admin';
    expect(await errorOf(await send('PUT', `/employees/${hrId}/active`, { active: false }, hr))).toEqual([409, message]);
    expect(await errorOf(await send('PUT', `/employees/${hrId}`, { ...await record(hrId), role: 'employee' }, hr))).toEqual([409, message]);
    expect(await record(hrId)).toMatchObject({ active: true, role: 'hr_admin' });
    expect((await send('PUT', `/employees/${meeraId}`, { ...await record(meeraId), role: 'employee' }, hr)).status).toBe(409);
  });
  test('a joining date cannot move past existing leave', async () => {
    await send('POST', '/leave', { type: 'sick', startDate: '2027-01-04', endDate: '2027-01-04' }, arjun);
    expect((await send('PUT', `/employees/${arjunId}`, { ...await record(arjunId), join_date: '2027-01-05' }, hr)).status).toBe(409);
  });
});

describe('attendance', () => {
  const mark = (id: number, date: string, status: string, cookie: string) =>
    send('PUT', `/attendance/${id}/${date}`, { status }, cookie);

  test('employees mark themselves today, and can correct it', async () => {
    expect((await mark(arjunId, today, 'present', arjun)).status).toBe(200);
    expect((await mark(arjunId, today, 'half_day', arjun)).status).toBe(200);
    const { days } = await (await get(`/attendance/${arjunId}?month=${today.slice(0, 7)}`, arjun)).json();
    expect(days.find((day: { date: string }) => day.date === today).status).toBe('half_day');
  });
  test('employees cannot mark another day or another person, and managers cannot mark their team', async () => {
    expect((await mark(arjunId, '2026-06-01', 'present', arjun)).status).toBe(403);
    expect((await mark(poojaId, today, 'present', arjun)).status).toBe(403);
    expect((await mark(arjunId, today, 'present', vikram)).status).toBe(403);
  });
  test('HR marks any day, except the future or before joining', async () => {
    expect((await mark(arjunId, '2026-06-01', 'absent', hr)).status).toBe(200);
    expect((await mark(arjunId, nextDay(today), 'present', hr)).status).toBe(400);
    expect((await mark(arjunId, '2023-03-05', 'present', hr)).status).toBe(400);
    expect((await mark(arjunId, today, 'asleep', hr)).status).toBe(400);
  });
  test('the month has every day, with weekends, holidays and leave labelled', async () => {
    await pool.query(
      `INSERT INTO leave_requests (employee_id, type, start_date, end_date, days, status)
       VALUES ($1, 'sick', '2026-10-01', '2026-10-05', 2, 'approved')`, [arjunId],
    );
    const { days } = await (await get(`/attendance/${arjunId}?month=2026-10`, vikram)).json();
    expect(days).toHaveLength(31);
    expect(days.slice(0, 6).map((day: { label: string }) => day.label))
      .toEqual(['On leave', 'Gandhi Jayanti', 'Weekend', 'Weekend', 'On leave', '']);
    expect(await (await get(`/attendance/${arjunId}?month=2028-02`, hr)).json()).toHaveProperty('days.length', 29);
  });
  test('only HR, the direct manager and the person can see the month', async () => {
    const path = `/attendance/${ishaanId}?month=2026-10`;
    expect((await get(path, arjun)).status).toBe(403);
    expect((await get(path, vikram)).status).toBe(403); // an indirect report
    expect((await get(path, hr)).status).toBe(200);
    expect((await get(`/attendance/${arjunId}?month=october`, arjun)).status).toBe(400);
  });
});

describe('dashboard', () => {
  test('each role sees numbers for their own people', async () => {
    const id = (await (await send('POST', '/leave', { type: 'sick', startDate: '2027-01-04', endDate: '2027-01-04' }, arjun)).json()).id;
    await send('PUT', `/attendance/${arjunId}/${today}`, { status: 'present' }, arjun);
    const view = async (cookie: string) => (await get('/dashboard', cookie)).json();

    expect(await view(hr)).toMatchObject({
      headcount: 40, pending_approvals: 1, my_status: 'not_marked', attendance: { present: 1, not_marked: 39 },
    });
    expect(await view(vikram)).toMatchObject({ headcount: 11, pending_approvals: 1, attendance: { present: 1, not_marked: 10 } });
    expect(await view(rohan)).toMatchObject({ headcount: 7, pending_approvals: 0, attendance: { present: 0 } });
    expect(await view(arjun)).toMatchObject({ headcount: 1, pending_approvals: 0, my_pending: 1, my_status: 'present' });

    await send('POST', `/leave/${id}/approve`, {}, vikram);
    expect((await view(vikram)).pending_approvals).toBe(0);
  });
  test('a deactivated employee is not counted', async () => {
    await send('PUT', `/employees/${poojaId}/active`, { active: false }, hr);
    const { headcount } = await (await get('/dashboard', hr)).json();
    await send('PUT', `/employees/${poojaId}/active`, { active: true }, hr);
    expect(headcount).toBe(39);
  });
});

describe('unusual input gets a clear 400-type answer, never a crash', () => {
  const leave = { type: 'sick', startDate: '2027-01-04', endDate: '2027-01-04', reason: '' };

  test('missing or wrong login fields', async () => {
    expect(await errorOf(await send('POST', '/login', { email: 1 }))).toEqual([400, 'Enter your email. Enter your password']);
    expect(await errorOf(await send('POST', '/login', []))).toEqual([400, 'The request must be a JSON object']);
  });
  test('a character PostgreSQL cannot store', async () => {
    expect(await errorOf(await send('POST', '/leave', { ...leave, reason: 'a\u0000b' }, arjun)))
      .toEqual([400, 'The text contains a character that cannot be saved']);
  });
  test('a request that is too large, or a broken address', async () => {
    expect(await errorOf(await send('POST', '/leave', { ...leave, reason: 'x'.repeat(200_000) }, arjun)))
      .toEqual([413, 'The request is too large']);
    expect(await errorOf(await get('/employees/%E0%A4%A', hr))).toEqual([400, 'The request could not be understood']);
  });
  test('a missing or wrong value in the address', async () => {
    expect(await errorOf(await get(`/attendance/${arjunId}`, arjun))).toEqual([400, 'Choose a month']);
    expect(await errorOf(await get('/employees/abc', hr))).toEqual([400, 'The id must be a number']);
  });
  test('each date is named, and only once', async () => {
    expect(await errorOf(await send('POST', '/leave', { type: 'sick', startDate: '', endDate: '01/02/2027' }, arjun)))
      .toEqual([400, 'Enter a valid first day. Enter a valid last day']);
  });
  test('employee form fields', async () => {
    const [status, message] = await errorOf(await send('POST', '/employees', { manager_id: 'abc' }, hr));
    expect(status).toBe(400);
    expect(message).toContain('Choose a manager from the list. Enter a valid joining date');
    // bcrypt ignores everything after 72 bytes, and an emoji takes 4.
    const record1 = { ...await record(poojaId), employee_code: 'TEST1', email: 'test1@northwindlabs.example' };
    expect(await errorOf(await send('POST', '/employees', { ...record1, password: '😀'.repeat(30) }, hr)))
      .toEqual([400, 'The password is too long']);
  });
});
