import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = process.env.SUDOKU_TEST_URL ?? 'http://127.0.0.1:5174';
const api = process.env.SUDOKU_TEST_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const browser = await chromium.launch({ executablePath: process.env.SUDOKU_CHROME_EXECUTABLE || undefined });
const userId = 'f0bc1d35-aa40-443c-99a0-dce76faffc22';
const email = 'solver@example.test';
const user = { id: userId, email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} };
const b64 = body => Buffer.from(JSON.stringify(body)).toString('base64url');
const jwt = b64({ typ: 'JWT', alg: 'HS256' }) + '.' +
  b64({ sub: userId, exp: Math.floor(Date.now() / 1000) + 3600, role: 'authenticated' }) + '.test';
const games = new Map();
const completed = new Map();
let emailRequests = 0;
const failures = [];
const puzzleId = 'collection:morning-light:1';

async function installMock(context) {
  await context.route(api + '/**', async route => {
    const request = route.request();
    const target = new URL(request.url());
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS',
      'access-control-allow-headers': 'apikey,authorization,content-type,prefer,x-client-info,range,range-unit,accept,content-profile,accept-profile,x-supabase-api-version',
    };
    const send = (status, body) => route.fulfill({ status, headers, ...(body === undefined ? {} : { json: body }) });
    if (request.method() === 'OPTIONS') return send(204);
    if (target.pathname === '/auth/v1/otp') {
      assert.equal(request.postDataJSON().email, email);
      emailRequests++;
      return send(200, {});
    }
    if (target.pathname === '/auth/v1/verify') {
      assert.equal(request.postDataJSON().token, '123456');
      return send(200, { access_token: jwt, token_type: 'bearer', refresh_token: 'local-test-refresh', expires_in: 3600, user });
    }
    if (target.pathname === '/auth/v1/user') return send(200, user);
    if (target.pathname === '/auth/v1/logout') return send(204);

    assert.equal(request.headers().authorization, 'Bearer ' + jwt);
    const equals = key => target.searchParams.get(key)?.replace(/^eq\./, '');
    const lookup = equals('id');
    const expected = equals('revision');
    const selected = target.searchParams.get('select');
    if (target.pathname === '/rest/v1/sudoku_sessions') {
      assert.equal(equals('user_id') ?? request.postDataJSON()?.user_id, userId);
      if (request.method() === 'POST') {
        const row = request.postDataJSON();
        if (games.has(row.id)) return send(409, { message: 'duplicate', code: '23505' });
        games.set(row.id, row);
        return send(201);
      }
      if (request.method() === 'PATCH') {
        const stored = games.get(lookup);
        if (!stored || stored.revision !== expected) return send(200, []);
        games.set(lookup, { ...stored, ...request.postDataJSON() });
        return send(200, [{ id: lookup }]);
      }
      let rows = [...games.values()];
      const idFilter = target.searchParams.get('id');
      if (idFilter?.startsWith('eq.')) rows = rows.filter(row => row.id === lookup);
      if (idFilter?.startsWith('in.(')) {
        const ids = idFilter.slice(4, -1).split(',').map(id => id.replaceAll('"', ''));
        rows = rows.filter(row => ids.includes(row.id));
      }
      if (selected === 'id,revision') rows = rows.map(({ id, revision }) => ({ id, revision }));
      return send(200, rows);
    }
    if (target.pathname === '/rest/v1/sudoku_progress') {
      if (request.method() === 'POST') {
        for (const row of request.postDataJSON()) {
          assert.equal(row.user_id, userId);
          if (!completed.has(row.entry_key)) completed.set(row.entry_key, row);
        }
        return send(201);
      }
      assert.equal(equals('user_id'), userId);
      return send(200, [...completed.values()]);
    }
    return send(404, { message: 'Unknown local mock route' });
  });
}

async function newDevice() {
  const context = await browser.newContext();
  await installMock(context);
  const page = await context.newPage();
  page.on('pageerror', error => failures.push(error.message));
  await page.goto(url);
  return { context, page };
}

const button = (page, name) => page.getByRole('button', { name, exact: true });

async function signIn(page) {
  await button(page, 'Account').click();
  await page.getByLabel('Email', { exact: true }).fill(email);
  await button(page, 'Send email code').click();
  await page.getByLabel('Email code').fill('123456');
  await button(page, 'Verify code').click();
  await page.getByText(email, { exact: true }).waitFor();
  await page.getByText('Up to date', { exact: true }).waitFor();
}

async function syncNow(page) {
  await button(page, 'Account').click();
  await button(page, 'Sync now').click();
  await page.getByText('Up to date', { exact: true }).waitFor();
}

async function openPublication(page) {
  await button(page, 'Collections').click();
  await page.getByRole('button', { name: /Morning Light/ }).click();
  await page.getByRole('button', { name: /First Light/ }).click();
  await button(page, 'Play puzzle').click();
  await page.getByRole('grid', { name: 'Sudoku board' }).waitFor();
}

async function waitFor(condition) {
  const end = Date.now() + 8000;
  while (!condition()) {
    if (Date.now() >= end) throw new Error('Timed out waiting for a synchronized row.');
    await new Promise(resolve => setTimeout(resolve, 80));
  }
}

try {
  const a = await newDevice();
  await openPublication(a.page);
  await button(a.page, 'Center').click();
  await button(a.page, 'Enter 1').click();
  await button(a.page, 'Campaign').click();
  await button(a.page, 'Start campaign').click();
  await button(a.page, 'Finish lesson').click();
  await a.page.getByText('1 of 17 stages completed', { exact: true }).waitFor();
  await signIn(a.page);
  await button(a.page, 'Bring over guest progress').click();
  await a.page.getByText('Guest games and progress copied to this account.', { exact: true }).waitFor();
  await waitFor(() => games.has(puzzleId) && completed.has('campaign:rules'));

  const b = await newDevice();
  await signIn(b.page);
  await button(b.page, 'Campaign').click();
  await b.page.getByText('1 of 17 stages completed', { exact: true }).waitFor();
  await openPublication(b.page);
  await b.page.getByRole('gridcell', { name: /center notes 1/ }).waitFor();
  await openPublication(a.page);
  await a.page.getByRole('gridcell', { name: /center notes 1/ }).waitFor();

  await b.context.setOffline(true);
  await button(b.page, 'Center').click();
  await button(b.page, 'Enter 2').click();
  await button(b.page, 'Account').click();
  await b.page.getByText('Offline · changes saved here', { exact: true }).waitFor();
  await button(a.page, 'Center').click();
  await button(a.page, 'Enter 3').click();
  await syncNow(a.page);
  await waitFor(() => games.get(puzzleId)?.payload.history.board.center.includes(5));
  await b.context.setOffline(false);
  await syncNow(b.page);
  await waitFor(() => [...games.keys()].some(id => id.startsWith(puzzleId + '~')));
  assert.ok(games.get(puzzleId).payload.history.board.center.includes(5));
  const fork = [...games.values()].find(row => row.id.startsWith(puzzleId + '~'));
  assert.ok(fork.payload.history.board.center.includes(3));

  await button(b.page, 'Play').click();
  await button(b.page, 'Saved games').click();
  await b.page.getByRole('button', { name: /First Light · sync copy/ }).waitFor();
  await button(b.page, 'Close dialog').click();
  await button(b.page, 'Account').click();
  await button(b.page, 'Sign out').click();
  await button(b.page, 'Send email code').waitFor();
  await button(b.page, 'Campaign').click();
  await b.page.getByText('0 of 17 stages completed', { exact: true }).waitFor();
  assert.equal(emailRequests, 2);
  assert.deepEqual(failures, []);
  console.log('Passed mocked account integration: email codes, guest merge, progress on a second device, an offline board fork, and guest/account isolation.');
} finally {
  await browser.close();
}
