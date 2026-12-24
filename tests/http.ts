import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect } from 'vitest';
import { app } from '../server/app.ts';
import { pool } from '../server/db.ts';

// Shared by the tests that send real HTTP requests to the real app.
export const PASSWORD = process.env.SEED_PASSWORD || 'Northwind@123';
let server: Server;
let base: string;

export function startApp() {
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
}

export const get = (path: string, cookie = '') => fetch(base + path, { headers: { cookie } });

export const send = (method: string, path: string, body: unknown = {}, cookie = '') =>
  fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', cookie },
    body: JSON.stringify(body),
  });

export const tryLogin = (email: string, password: string) => send('POST', '/login', { email, password });

export async function login(email: string) {
  const response = await tryLogin(email, PASSWORD);
  expect(response.status).toBe(200);
  return response.headers.get('set-cookie')!.split(';')[0]!;
}

export const idOf = async (email: string): Promise<number> =>
  (await pool.query('SELECT id FROM employees WHERE email = $1', [email])).rows[0].id;
