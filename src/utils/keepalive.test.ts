import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isAuthorizedCronRequest,
  parseValidatedSupabaseOrigin,
  runSupabaseKeepalive,
} from '../../api/keepalive';

test('parseValidatedSupabaseOrigin allows only https Supabase hosts and blocks unsafe URLs', () => {
  assert.equal(
    parseValidatedSupabaseOrigin('https://abcdefghijkl.supabase.co/'),
    'https://abcdefghijkl.supabase.co'
  );
  assert.equal(
    parseValidatedSupabaseOrigin('https://proj123.supabase.in/rest/v1'),
    'https://proj123.supabase.in'
  );
  assert.equal(parseValidatedSupabaseOrigin('http://proj123.supabase.co'), null);
  assert.equal(parseValidatedSupabaseOrigin('https://supabase.co'), null);
  assert.equal(parseValidatedSupabaseOrigin('https://127.0.0.1'), null);
  assert.equal(parseValidatedSupabaseOrigin('https://169.254.169.254/latest/meta-data'), null);
  assert.equal(parseValidatedSupabaseOrigin('https://evil.example.com'), null);
  assert.equal(parseValidatedSupabaseOrigin('https://user:pass@proj.supabase.co'), null);
  assert.equal(parseValidatedSupabaseOrigin(''), null);
});

test('isAuthorizedCronRequest permits open requests when CRON_SECRET is unset and enforces exact Bearer match when set', () => {
  assert.equal(isAuthorizedCronRequest(null, undefined), true);
  assert.equal(isAuthorizedCronRequest(null, '   '), true);

  assert.equal(isAuthorizedCronRequest(null, 'super-secret-token'), false);
  assert.equal(isAuthorizedCronRequest('Bearer wrong-token', 'super-secret-token'), false);
  assert.equal(isAuthorizedCronRequest('super-secret-token', 'super-secret-token'), false);
  assert.equal(isAuthorizedCronRequest('Bearer super-secret-token', 'super-secret-token'), true);
});

test('runSupabaseKeepalive pings PostgREST table and falls back cleanly on 404', async () => {
  const calledUrls: string[] = [];
  const mockOkFetch: typeof fetch = async (input) => {
    calledUrls.push(String(input));
    return new Response('[]', { status: 200 });
  };

  const okResult = await runSupabaseKeepalive(
    {
      supabaseUrl: 'https://demo-project.supabase.co',
      supabaseKey: 'anon-key-placeholder',
    },
    mockOkFetch
  );
  assert.deepEqual(okResult, { ok: true, status: 200 });
  assert.deepEqual(calledUrls, [
    'https://demo-project.supabase.co/rest/v1/basisnote_workspaces?select=updated_at&limit=1',
  ]);

  const fallbackCalls: Array<{ url: string; method: string }> = [];
  const mock404ThenOkFetch: typeof fetch = async (input, init) => {
    fallbackCalls.push({ url: String(input), method: init?.method || 'GET' });
    if (fallbackCalls.length === 1) {
      return new Response('Not Found', { status: 404 });
    }
    return new Response(null, { status: 200 });
  };

  const fallbackResult = await runSupabaseKeepalive(
    {
      supabaseUrl: 'https://demo-project.supabase.co',
      supabaseKey: 'anon-key-placeholder',
    },
    mock404ThenOkFetch
  );
  assert.deepEqual(fallbackResult, { ok: true, status: 200 });
  assert.deepEqual(fallbackCalls, [
    {
      url: 'https://demo-project.supabase.co/rest/v1/basisnote_workspaces?select=updated_at&limit=1',
      method: 'GET',
    },
    {
      url: 'https://demo-project.supabase.co/rest/v1/',
      method: 'HEAD',
    },
  ]);

  const invalidResult = await runSupabaseKeepalive(
    {
      supabaseUrl: 'https://evil.example.com',
      supabaseKey: 'anon-key-placeholder',
    },
    mockOkFetch
  );
  assert.deepEqual(invalidResult, { ok: false, status: 503 });
});
