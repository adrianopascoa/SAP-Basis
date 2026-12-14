import {
  createClient,
  type AuthChangeEvent,
  type AuthError,
  type Session,
  type SupabaseClient,
  type User,
} from '@supabase/supabase-js';
import {
  ALLOWED_EMAIL_DOMAIN_ERROR,
  isAllowedCorporateEmail,
} from '../utils/authValidation';

function normalizeSupabaseEnvValue(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().replace(/^['"]+|['"]+$/g, '').trim();
  return cleaned || undefined;
}

function normalizeSupabaseUrl(raw: string | undefined): string | undefined {
  const cleaned = normalizeSupabaseEnvValue(raw);
  if (!cleaned) return undefined;
  const withProtocol = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
  return withProtocol.replace(/\/+$/, '');
}

const rawUrl = normalizeSupabaseUrl(import.meta.env?.VITE_SUPABASE_URL);
const rawAnonKey = normalizeSupabaseEnvValue(import.meta.env?.VITE_SUPABASE_ANON_KEY);

const isConfigured =
  Boolean(rawUrl) &&
  Boolean(rawAnonKey) &&
  !rawUrl?.includes('placeholder.supabase.co');

export function getSupabaseDiagnosticHost(): string | null {
  if (!rawUrl) return null;
  try {
    return new URL(rawUrl).host;
  } catch {
    return rawUrl;
  }
}

if (isConfigured && rawUrl && typeof document !== 'undefined') {
  try {
    const origin = new URL(rawUrl).origin;
    if (!document.head.querySelector(`link[rel="preconnect"][href="${origin}"]`)) {
      const link = document.createElement('link');
      link.rel = 'preconnect';
      link.href = origin;
      link.crossOrigin = 'anonymous';
      document.head.appendChild(link);
    }
  } catch {
    // Ignore invalid URL in preconnect hint
  }
}

if (!isConfigured) {
  console.warn(
    '[AI Studio] Supabase URL ou Anon Key não configuradas — usando autenticação local em memória/navegador.'
  );
}

const MOCK_USERS_KEY = 'sap_basis_mock_users_v1';
const MOCK_SESSION_KEY = 'sap_basis_mock_session_v1';
const PBKDF2_ITERATIONS = 100_000;

interface MockUserRecord {
  id: string;
  email: string;
  passwordHash?: string;
  passwordSalt?: string;
  /** Legacy field migrated automatically on first verification */
  password?: string;
  full_name?: string;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    return new Uint8Array(0);
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    out[i / 2] = Number.parseInt(hex.slice(i, i + 2), 16);
  }
  return out;
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length === 0 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function generateRandomHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

function generateLocalUserId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `local-${crypto.randomUUID()}`;
  }
  return `local-${generateRandomHex(16)}`;
}

async function derivePasswordHashHex(password: string, saltHex: string): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Web Crypto API unavailable for local password hashing.');
  }
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const saltBytes = hexToBytes(saltHex);
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derivedBits));
}

async function createHashedPassword(
  password: string
): Promise<{ passwordHash: string; passwordSalt: string }> {
  const passwordSalt = generateRandomHex(16);
  const passwordHash = await derivePasswordHashHex(password, passwordSalt);
  return { passwordHash, passwordSalt };
}

async function verifyRecordPassword(
  record: MockUserRecord,
  candidatePassword: string
): Promise<{ valid: boolean; needsMigration: boolean }> {
  if (record.passwordHash && record.passwordSalt) {
    const candidateHex = await derivePasswordHashHex(candidatePassword, record.passwordSalt);
    const valid = timingSafeEqualBytes(
      hexToBytes(candidateHex),
      hexToBytes(record.passwordHash)
    );
    return { valid, needsMigration: false };
  }
  if (typeof record.password === 'string' && record.password.length > 0) {
    const encoder = new TextEncoder();
    const a = encoder.encode(record.password);
    const b = encoder.encode(candidatePassword);
    return { valid: timingSafeEqualBytes(a, b), needsMigration: true };
  }
  return { valid: false, needsMigration: false };
}

function readMockUsers(): MockUserRecord[] {
  try {
    const raw = window.localStorage.getItem(MOCK_USERS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is MockUserRecord =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as MockUserRecord).id === 'string' &&
        typeof (item as MockUserRecord).email === 'string'
    );
  } catch {
    return [];
  }
}

function writeMockUsers(users: MockUserRecord[]): void {
  try {
    const sanitized = users.map(({ password: _legacy, ...safeRecord }) => safeRecord);
    window.localStorage.setItem(MOCK_USERS_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage errors
  }
}

function buildMockSession(userRecord: MockUserRecord): Session {
  const now = Math.floor(Date.now() / 1000);
  const user: User = {
    id: userRecord.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: userRecord.email,
    email_confirmed_at: new Date().toISOString(),
    phone: '',
    confirmed_at: new Date().toISOString(),
    last_sign_in_at: new Date().toISOString(),
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: { full_name: userRecord.full_name || '' },
    identities: [],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  return {
    access_token: `local-at-${generateRandomHex(24)}`,
    refresh_token: `local-rt-${generateRandomHex(24)}`,
    expires_in: 3600,
    expires_at: now + 3600,
    token_type: 'bearer',
    user,
  };
}

function createMockSupabaseClient(): SupabaseClient {
  type AuthListener = (event: AuthChangeEvent, session: Session | null) => void;
  const listeners = new Set<AuthListener>();

  const persistSession = (session: Session | null) => {
    try {
      if (session) {
        window.localStorage.setItem(MOCK_SESSION_KEY, JSON.stringify(session));
      } else {
        window.localStorage.removeItem(MOCK_SESSION_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  };

  const loadSession = (): Session | null => {
    try {
      const raw = window.localStorage.getItem(MOCK_SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<Session> | null;
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        !parsed.user ||
        typeof parsed.user.id !== 'string' ||
        typeof parsed.user.email !== 'string' ||
        typeof parsed.expires_at !== 'number'
      ) {
        persistSession(null);
        return null;
      }
      const nowSeconds = Math.floor(Date.now() / 1000);
      if (nowSeconds >= parsed.expires_at) {
        persistSession(null);
        return null;
      }
      return parsed as Session;
    } catch {
      persistSession(null);
      return null;
    }
  };

  const emitAuthEvent = (event: AuthChangeEvent, session: Session | null) => {
    listeners.forEach((cb) => {
      try {
        cb(event, session);
      } catch (err) {
        console.error('Auth listener error:', err);
      }
    });
  };

  const mockAuth = {
    async getSession() {
      return { data: { session: loadSession() }, error: null as AuthError | null };
    },

    onAuthStateChange(callback: AuthListener) {
      listeners.add(callback);
      return {
        data: {
          subscription: {
            id: `mock-sub-${generateRandomHex(8)}`,
            callback,
            unsubscribe: () => {
              listeners.delete(callback);
            },
          },
        },
      };
    },

    async signInWithPassword({ email, password }: { email: string; password: string }) {
      const normalizedEmail = email.trim().toLowerCase();
      if (!isAllowedCorporateEmail(normalizedEmail)) {
        return {
          data: { user: null, session: null },
          error: {
            name: 'AuthApiError',
            message: ALLOWED_EMAIL_DOMAIN_ERROR,
            status: 403,
          } as unknown as AuthError,
        };
      }
      const users = readMockUsers();
      let record = users.find((u) => u.email.toLowerCase() === normalizedEmail);

      // If no users have been registered yet in this browser, allow immediate local setup with hashed password
      if (!record && users.length === 0) {
        const { passwordHash, passwordSalt } = await createHashedPassword(password);
        record = {
          id: generateLocalUserId(),
          email: email.trim(),
          passwordHash,
          passwordSalt,
        };
        writeMockUsers([record]);
      } else if (!record) {
        return {
          data: { user: null, session: null },
          error: {
            name: 'AuthApiError',
            message: 'Invalid login credentials',
            status: 400,
          } as unknown as AuthError,
        };
      } else {
        const check = await verifyRecordPassword(record, password);
        if (!check.valid) {
          return {
            data: { user: null, session: null },
            error: {
              name: 'AuthApiError',
              message: 'Invalid login credentials',
              status: 400,
            } as unknown as AuthError,
          };
        }
        if (check.needsMigration) {
          const { passwordHash, passwordSalt } = await createHashedPassword(password);
          const migrated = users.map((u) =>
            u.id === record!.id ? { id: u.id, email: u.email, full_name: u.full_name, passwordHash, passwordSalt } : u
          );
          writeMockUsers(migrated);
        }
      }

      const session = buildMockSession(record);
      persistSession(session);
      emitAuthEvent('SIGNED_IN', session);
      return {
        data: { user: session.user, session },
        error: null as AuthError | null,
      };
    },

    async signUp({
      email,
      password,
      options,
    }: {
      email: string;
      password: string;
      options?: { emailRedirectTo?: string; data?: { full_name?: string } };
    }) {
      const normalizedEmail = email.trim().toLowerCase();
      if (!isAllowedCorporateEmail(normalizedEmail)) {
        return {
          data: { user: null, session: null },
          error: {
            name: 'AuthApiError',
            message: ALLOWED_EMAIL_DOMAIN_ERROR,
            status: 403,
          } as unknown as AuthError,
        };
      }
      const users = readMockUsers();
      if (users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        return {
          data: { user: null, session: null },
          error: {
            name: 'AuthApiError',
            message: 'User already registered',
            status: 400,
          } as unknown as AuthError,
        };
      }

      const { passwordHash, passwordSalt } = await createHashedPassword(password);
      const record: MockUserRecord = {
        id: generateLocalUserId(),
        email: email.trim(),
        passwordHash,
        passwordSalt,
        full_name: options?.data?.full_name,
      };
      writeMockUsers([...users, record]);

      const session = buildMockSession(record);
      persistSession(session);
      emitAuthEvent('SIGNED_IN', session);
      return {
        data: { user: session.user, session },
        error: null as AuthError | null,
      };
    },

    async signOut() {
      persistSession(null);
      emitAuthEvent('SIGNED_OUT', null);
      return { error: null as AuthError | null };
    },

    async resetPasswordForEmail(_email: string, _options?: { redirectTo?: string }) {
      return { data: {}, error: null as AuthError | null };
    },

    async updateUser({
      password,
      data,
    }: {
      password?: string;
      data?: Record<string, unknown>;
    }) {
      const current = loadSession();
      if (!current) {
        return {
          data: { user: null },
          error: {
            name: 'AuthSessionMissingError',
            message: 'Auth session missing',
            status: 401,
          } as unknown as AuthError,
        };
      }

      if (password) {
        const { passwordHash, passwordSalt } = await createHashedPassword(password);
        const users = readMockUsers();
        const updated = users.map((u) =>
          u.email.toLowerCase() === (current.user.email || '').toLowerCase()
            ? { id: u.id, email: u.email, full_name: u.full_name, passwordHash, passwordSalt }
            : u
        );
        writeMockUsers(updated);
      }

      if (data && typeof data === 'object') {
        const nextSession: Session = {
          ...current,
          user: {
            ...current.user,
            user_metadata: {
              ...(current.user.user_metadata || {}),
              ...data,
            },
          },
        };
        persistSession(nextSession);
        return {
          data: { user: nextSession.user },
          error: null as AuthError | null,
        };
      }

      return {
        data: { user: current.user },
        error: null as AuthError | null,
      };
    },
  };

  return { auth: mockAuth } as unknown as SupabaseClient;
}

async function resilientSupabaseFetch(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const maxAttempts = 2;
  const canRetry = !init?.signal?.aborted;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const controller =
      typeof AbortController !== 'undefined' && !init?.signal ? new AbortController() : null;
    const timeoutId =
      controller && typeof globalThis.setTimeout === 'function'
        ? globalThis.setTimeout(() => controller.abort(), 25_000)
        : null;

    try {
      const response = await fetch(input, {
        ...init,
        cache: init?.cache ?? 'no-store',
        signal: init?.signal ?? controller?.signal,
      });
      if (timeoutId !== null) globalThis.clearTimeout(timeoutId);
      return response;
    } catch (err) {
      if (timeoutId !== null) globalThis.clearTimeout(timeoutId);
      const isAbort = err instanceof Error && err.name === 'AbortError';
      if (attempt < maxAttempts && canRetry && !isAbort) {
        await new Promise((resolve) => globalThis.setTimeout(resolve, 350));
        continue;
      }
      throw err;
    }
  }

  return fetch(input, init);
}

let client: SupabaseClient;
let effectiveConfigured = isConfigured;
if (isConfigured && rawUrl && rawAnonKey) {
  try {
    client = createClient(rawUrl, rawAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
      global: {
        fetch: resilientSupabaseFetch,
      },
    });
  } catch (e) {
    console.error('Erro ao inicializar cliente Supabase:', e);
    effectiveConfigured = false;
    client = createMockSupabaseClient();
  }
} else {
  client = createMockSupabaseClient();
}

export const isSupabaseConfigured = effectiveConfigured;
export const supabase = client;
