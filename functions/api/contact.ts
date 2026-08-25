interface D1Result {
  success: boolean;
}

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<D1Result>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

interface Env {
  CONTACT_DB?: D1Database;
  FORM_HASH_SALT?: string;
  TURNSTILE_SECRET_KEY?: string;
}

interface FunctionContext {
  request: Request;
  env: Env;
}

type ContactPayload = {
  name: string;
  email: string;
  phone: string;
  company: string;
  message: string;
  website: string;
  turnstileToken: string;
};

type TurnstileVerification = {
  success: boolean;
  'error-codes'?: string[];
};

const MAX_BODY_BYTES = 16_000;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX_SUBMISSIONS = 3;

const responseHeaders = {
  'Cache-Control': 'no-store',
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
};

function jsonResponse(
  body: Record<string, unknown>,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {...responseHeaders, ...headers},
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(payload: Record<string, unknown>, key: string): string {
  const value = payload[key];
  return typeof value === 'string' ? value.trim() : '';
}

function validatePayload(payload: Record<string, unknown>): {
  data?: ContactPayload;
  errors?: Record<string, string>;
} {
  const data: ContactPayload = {
    name: readString(payload, 'name'),
    email: readString(payload, 'email').toLowerCase(),
    phone: readString(payload, 'phone'),
    company: readString(payload, 'company'),
    message: readString(payload, 'message'),
    website: readString(payload, 'website'),
    turnstileToken: readString(payload, 'cf-turnstile-response'),
  };

  const errors: Record<string, string> = {};

  if (!data.name) {
    errors.name = '请填写姓名。';
  } else if (data.name.length > 80) {
    errors.name = '姓名不能超过 80 个字符。';
  }

  if (!data.email) {
    errors.email = '请填写电子邮箱。';
  } else if (
    data.email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)
  ) {
    errors.email = '请填写有效的电子邮箱。';
  }

  if (data.phone.length > 30) {
    errors.phone = '联系电话不能超过 30 个字符。';
  }

  if (data.company.length > 120) {
    errors.company = '工作单位不能超过 120 个字符。';
  }

  if (!data.message) {
    errors.message = '请填写留言信息。';
  } else if (data.message.length > 3000) {
    errors.message = '留言信息不能超过 3000 个字符。';
  }

  if (data.turnstileToken.length > 2048) {
    errors.turnstile = '人机验证令牌不正确。';
  }

  return Object.keys(errors).length > 0 ? {errors} : {data};
}

async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

async function verifyTurnstile(
  secret: string,
  token: string,
  clientAddress: string,
): Promise<boolean> {
  const formData = new FormData();
  formData.set('secret', secret);
  formData.set('response', token);
  if (clientAddress !== 'unknown') {
    formData.set('remoteip', clientAddress);
  }

  const response = await fetch(
    'https://challenges.cloudflare.com/turnstile/v0/siteverify',
    {
      method: 'POST',
      body: formData,
    },
  );

  if (!response.ok) {
    throw new Error(`Turnstile siteverify returned ${response.status}.`);
  }

  const result = (await response.json()) as TurnstileVerification;
  if (!result.success) {
    console.warn('Turnstile verification failed.', result['error-codes']);
  }

  return result.success;
}

async function handlePost(context: FunctionContext): Promise<Response> {
  const {request, env} = context;
  const requestUrl = new URL(request.url);
  const origin = request.headers.get('Origin');

  if (origin && origin !== requestUrl.origin) {
    return jsonResponse({ok: false, message: '不允许跨站提交。'}, 403);
  }

  const contentType = request.headers.get('Content-Type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    return jsonResponse(
      {ok: false, message: '请求格式不正确，请刷新页面后重试。'},
      415,
    );
  }

  const declaredLength = Number(request.headers.get('Content-Length') || 0);
  if (declaredLength > MAX_BODY_BYTES) {
    return jsonResponse({ok: false, message: '提交内容过长。'}, 413);
  }

  let payload: unknown;
  try {
    const body = await request.text();
    if (new TextEncoder().encode(body).byteLength > MAX_BODY_BYTES) {
      return jsonResponse({ok: false, message: '提交内容过长。'}, 413);
    }
    payload = JSON.parse(body);
  } catch {
    return jsonResponse(
      {ok: false, message: '请求内容无法解析，请刷新页面后重试。'},
      400,
    );
  }

  if (!isRecord(payload)) {
    return jsonResponse({ok: false, message: '请求内容不正确。'}, 400);
  }

  const validation = validatePayload(payload);
  if (!validation.data) {
    return jsonResponse(
      {
        ok: false,
        message: '请检查填写内容后重新提交。',
        errors: validation.errors,
      },
      422,
    );
  }

  const data = validation.data;

  // Bots commonly fill hidden fields. Return a normal response so they do not retry.
  if (data.website) {
    return jsonResponse({ok: true, message: '留言已收到。'});
  }

  if (!env.CONTACT_DB) {
    console.error('Missing CONTACT_DB D1 binding.');
    return jsonResponse(
      {ok: false, message: '留言服务暂未配置完成，请稍后再试。'},
      503,
    );
  }

  if (!env.TURNSTILE_SECRET_KEY) {
    console.error('Missing TURNSTILE_SECRET_KEY secret.');
    return jsonResponse(
      {ok: false, message: '人机验证服务暂未配置完成，请稍后再试。'},
      503,
    );
  }

  if (!data.turnstileToken) {
    return jsonResponse(
      {
        ok: false,
        message: '请先完成人机验证。',
        errors: {turnstile: '请先完成人机验证。'},
      },
      422,
    );
  }

  const clientAddress = request.headers.get('CF-Connecting-IP') || 'unknown';
  const hashSalt = env.FORM_HASH_SALT || requestUrl.hostname;
  const ipHash = await sha256(`${hashSalt}:${clientAddress}`);
  const now = Date.now();

  try {
    const isHuman = await verifyTurnstile(
      env.TURNSTILE_SECRET_KEY,
      data.turnstileToken,
      clientAddress,
    );

    if (!isHuman) {
      return jsonResponse(
        {
          ok: false,
          message: '人机验证已失效，请重新验证。',
          errors: {turnstile: '验证已失效，请重新完成人机验证。'},
        },
        422,
      );
    }

    const recent = await env.CONTACT_DB.prepare(
      `SELECT COUNT(*) AS submission_count
       FROM contact_submissions
       WHERE ip_hash = ? AND created_at >= ?`,
    )
      .bind(ipHash, now - RATE_LIMIT_WINDOW_MS)
      .first<{submission_count: number | string}>();

    if (Number(recent?.submission_count || 0) >= RATE_LIMIT_MAX_SUBMISSIONS) {
      return jsonResponse(
        {ok: false, message: '提交过于频繁，请 10 分钟后再试。'},
        429,
        {'Retry-After': '600'},
      );
    }

    const submissionId = crypto.randomUUID();
    const userAgent = (request.headers.get('User-Agent') || '').slice(0, 300);
    const result = await env.CONTACT_DB.prepare(
      `INSERT INTO contact_submissions
       (id, name, email, phone, company, message, ip_hash, user_agent, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        submissionId,
        data.name,
        data.email,
        data.phone || null,
        data.company || null,
        data.message,
        ipHash,
        userAgent || null,
        now,
      )
      .run();

    if (!result.success) {
      throw new Error('D1 insert did not succeed.');
    }

    return jsonResponse(
      {
        ok: true,
        message: '留言已收到，我们会尽快与您联系。',
        submissionId,
      },
      201,
    );
  } catch (error) {
    console.error('Failed to save contact submission.', error);
    return jsonResponse(
      {ok: false, message: '暂时无法保存留言，请稍后重试。'},
      500,
    );
  }
}

export async function onRequest(context: FunctionContext): Promise<Response> {
  if (context.request.method === 'POST') {
    return handlePost(context);
  }

  return jsonResponse(
    {ok: false, message: 'Method Not Allowed'},
    405,
    {Allow: 'POST'},
  );
}
