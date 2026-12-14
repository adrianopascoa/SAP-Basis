import { createHash, timingSafeEqual } from 'node:crypto';
import process from 'node:process';

export interface KeepaliveConfig {
  supabaseUrl: string;
  supabaseKey: string;
  cronSecret?: string;
}

const ALLOWED_SUPABASE_HOST_SUFFIXES = ['.supabase.co', '.supabase.in'] as const;
const KEEPALIVE_TIMEOUT_MS = 8000;

export function parseValidatedSupabaseOrigin(rawUrl: string | undefined): string | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;

  const host = parsed.hostname.toLowerCase();
  const isAllowedHost = ALLOWED_SUPABASE_HOST_SUFFIXES.some(
    (suffix) => host.endsWith(suffix) && host.length > suffix.length
  );
  if (!isAllowedHost) return null;

  return parsed.origin;
}

export function isAuthorizedCronRequest(
  authorizationHeader: string | null,
  expectedSecret: string | undefined
): boolean {
  const secret = (expectedSecret || '').trim();
  if (!secret) {
    return true;
  }

  const expectedHeader = `Bearer ${secret}`;
  const provided = (authorizationHeader || '').trim();
  if (!provided) return false;

  const expectedDigest = createHash('sha256').update(expectedHeader, 'utf8').digest();
  const providedDigest = createHash('sha256').update(provided, 'utf8').digest();
  return timingSafeEqual(expectedDigest, providedDigest);
}

function jsonResponse(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, max-age=0',
    },
  });
}

export async function runSupabaseKeepalive(
  config: KeepaliveConfig,
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: boolean; status: number }> {
  const origin = parseValidatedSupabaseOrigin(config.supabaseUrl);
  const apiKey = config.supabaseKey.trim();

  if (!origin || !apiKey) {
    return { ok: false, status: 503 };
  }

  const headers = {
    apikey: apiKey,
    Authorization: `Bearer ${apiKey}`,
    Accept: 'application/json',
  };

  // Minimal RLS-safe query against PostgREST so PostgreSQL records real activity without returning user rows
  const primaryUrl = `${origin}/rest/v1/basisnote_workspaces?select=updated_at&limit=1`;
  const response = await fetchImpl(primaryUrl, {
    method: 'GET',
    headers,
    signal: AbortSignal.timeout(KEEPALIVE_TIMEOUT_MS),
  });

  if (response.ok) {
    return { ok: true, status: 200 };
  }

  // Fallback to PostgREST root schema query if the table has not been provisioned yet
  if (response.status === 404) {
    const fallbackResponse = await fetchImpl(`${origin}/rest/v1/`, {
      method: 'HEAD',
      headers,
      signal: AbortSignal.timeout(KEEPALIVE_TIMEOUT_MS),
    });
    return { ok: fallbackResponse.ok, status: fallbackResponse.ok ? 200 : 502 };
  }

  return { ok: false, status: 502 };
}

export async function GET(request: Request): Promise<Response> {
  const cronSecret = process.env.CRON_SECRET;
  if (!isAuthorizedCronRequest(request.headers.get('authorization'), cronSecret)) {
    return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';

  if (!parseValidatedSupabaseOrigin(supabaseUrl) || !supabaseKey.trim()) {
    return jsonResponse(
      { ok: false, configured: false, checkedAt: new Date().toISOString() },
      503
    );
  }

  try {
    const result = await runSupabaseKeepalive({ supabaseUrl, supabaseKey });
    return jsonResponse(
      {
        ok: result.ok,
        checkedAt: new Date().toISOString(),
      },
      result.status
    );
  } catch {
    return jsonResponse(
      {
        ok: false,
        checkedAt: new Date().toISOString(),
      },
      502
    );
  }
}
