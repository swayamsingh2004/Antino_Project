import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { app } from '../server/app.ts';
import { pool } from '../server/db.ts';
import { seed } from '../server/seed.ts';

// These tests send real HTTP requests to the real app and a real database.
const HR = 'ananya.rao@northwindlabs.example';
const MANAGER = 'vikram.menon@northwindlabs.example'; // Engineering
const EMPLOYEE = 'arjun.nair@northwindlabs.example'; // reports to Vikram
const TEAMMATE = 'sneha.kulkarni@northwindlabs.example'; // reports to Vikram
const OUTSIDER = 'pooja.bhatt@northwindlabs.example'; // Sales
const SUB_MANAGER = 'meera.iyer@northwindlabs.example'; // manager who reports to Vikram
const INDIRECT = 'ishaan.gupta@northwindlabs.example'; // reports to Meera

const PASSWORD = process.env.SEED_PASSWORD || 'Northwind@123';
let server: Server;
let base: string;

beforeAll(async () => {
  await new Promise<void>((ready) => {
    server = app.listen(0, () => ready()); // 0 = any free port
  });
  base = `http://localhost:${(server.address() as AddressInfo).port}/api`;
});
afterAll(async () => {
  server.close();
  await pool.end();
});

const tryLogin = (email: string, password: string) =>
  fetch(`${base}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

async function login(email: string) {
  const response = await tryLogin(email, PASSWORD);
  expect(response.status).toBe(200);
  return response.headers.get('set-cookie')!.split(';')[0]!;
}
const get = (path: string, cookie = '') => fetch(base + path, { headers: { cookie } });
const idOf = async (email: string) =>
  (await pool.query('SELECT id FROM employees WHERE email = $1', [email])).rows[0].id;

describe('login', () => {
  test('every route needs a login', async () => {
    for (const path of ['/me', '/employees', '/employees/1', '/anything']) {
      expect((await get(path)).status, path).toBe(401);
    }
  });
  test('a wrong password and an unknown email give the same answer', async () => {
    const wrong = await tryLogin(HR, 'nope');
    const unknown = await tryLogin('nobody@northwindlabs.example', 'nope');
    expect([wrong.status, unknown.status]).toEqual([401, 401]);
    expect(await wrong.json()).toEqual(await unknown.json());
  });
  test('empty fields give a clear message', async () => {
    const response = await tryLogin('', '');
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe('Enter your email. Enter your password');
  });
  test('a made-up cookie is refused', async () => {
    expect((await get('/me', 'session=abc.def.ghi')).status).toBe(401);
  });
  test('the cookie is httpOnly', async () => {
    const response = await tryLogin(HR, PASSWORD);
    expect(response.headers.get('set-cookie')).toContain('HttpOnly');
  });
});

describe('employee', () => {
  test('cannot read another employee, a teammate, or their own manager', async () => {
    const cookie = await login(EMPLOYEE);
    for (const other of [OUTSIDER, TEAMMATE, MANAGER, HR]) {
      const response = await get(`/employees/${await idOf(other)}`, cookie);
      expect(response.status, other).toBe(403);
      expect(Object.keys(await response.json())).toEqual(['error']);
    }
  });
  test('can read their own record, without the password hash', async () => {
    const response = await get(`/employees/${await idOf(EMPLOYEE)}`, await login(EMPLOYEE));
    const record = await response.json();
    expect(record.email).toBe(EMPLOYEE);
    expect(record).not.toHaveProperty('password_hash');
  });
  test('sees only themselves in the list', async () => {
    const list = await (await get('/employees', await login(EMPLOYEE))).json();
    expect(list.map((e: { email: string }) => e.email)).toEqual([EMPLOYEE]);
  });
});

describe('manager', () => {
  test('sees direct reports, but not other teams or indirect reports', async () => {
    const cookie = await login(MANAGER);
    for (const [email, status] of [[EMPLOYEE, 200], [SUB_MANAGER, 200], [OUTSIDER, 403], [INDIRECT, 403]] as const) {
      expect((await get(`/employees/${await idOf(email)}`, cookie)).status, email).toBe(status);
    }
  });
  test('list holds only themselves and their team', async () => {
    const id = await idOf(MANAGER);
    const list = await (await get('/employees', await login(MANAGER))).json();
    expect(list.length).toBeGreaterThan(1);
    expect(list.every((e: { id: number; manager_id: number }) => e.id === id || e.manager_id === id)).toBe(true);
  });
});

describe('HR admin', () => {
  test('sees all 40 people', async () => {
    const cookie = await login(HR);
    expect(await (await get('/employees', cookie)).json()).toHaveLength(40);
    expect((await get(`/employees/${await idOf(OUTSIDER)}`, cookie)).status).toBe(200);
  });
  test('gets clear errors for a bad or unknown id', async () => {
    const cookie = await login(HR);
    expect((await get('/employees/abc', cookie)).status).toBe(400);
    expect((await get('/employees/999999', cookie)).status).toBe(404);
  });
});

describe('changes apply to people who are already logged in', () => {
  test('a deactivated user is locked out at once, and their record stays', async () => {
    const cookie = await login(TEAMMATE);
    expect((await get('/me', cookie)).status).toBe(200);
    await pool.query('UPDATE employees SET active = false WHERE email = $1', [TEAMMATE]);
    try {
      expect((await get('/me', cookie)).status).toBe(401);
      expect((await tryLogin(TEAMMATE, PASSWORD)).status).toBe(403);
      expect((await get(`/employees/${await idOf(TEAMMATE)}`, await login(HR))).status).toBe(200);
    } finally {
      await pool.query('UPDATE employees SET active = true WHERE email = $1', [TEAMMATE]);
    }
  });
  test('a demoted manager loses their team at once', async () => {
    const cookie = await login(SUB_MANAGER);
    const path = `/employees/${await idOf(INDIRECT)}`;
    expect((await get(path, cookie)).status).toBe(200);
    await pool.query("UPDATE employees SET role = 'employee' WHERE email = $1", [SUB_MANAGER]);
    try {
      expect((await get(path, cookie)).status).toBe(403);
    } finally {
      await pool.query("UPDATE employees SET role = 'manager' WHERE email = $1", [SUB_MANAGER]);
    }
  });
});

test('seeding again changes nothing', async () => {
  await seed();
  expect((await pool.query('SELECT count(*)::int AS n FROM employees')).rows[0].n).toBe(40);
});
