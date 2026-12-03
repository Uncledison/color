// functions/api/layout.js — Cloudflare Pages Function
// 환경변수(Cloudflare Pages → Settings):
//   - KV Namespace binding: LAYOUT_KV
//   - Secret/Env var: ADMIN_PIN (예: 4~8자리 비밀번호)

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });

function sanitizeLayout(raw) {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const strList = (v) =>
    Array.isArray(v) ? [...new Set(v.map((x) => String(x || '').trim()).filter(Boolean))] : [];

  const heroPins = Array.isArray(obj.heroPins)
    ? [0, 1, 2].map((i) => String(obj.heroPins[i] || '').trim())
    : [];

  const pins = {};
  if (obj.pins && typeof obj.pins === 'object') {
    for (const [k, v] of Object.entries(obj.pins)) {
      if (typeof k === 'string' && k.trim()) pins[k.trim()] = strList(v);
    }
  }

  return {
    heroPins,
    pins,
    demotedIds: strList(obj.demotedIds),
    hiddenIds: strList(obj.hiddenIds),
    updatedAt: new Date().toISOString(),
  };
}

function checkAuth(request, env) {
  if (!env.ADMIN_PIN) {
    return json({ ok: false, error: 'Cloudflare 환경변수 ADMIN_PIN 이 설정되지 않았습니다.' }, 503);
  }
  const pin = request.headers.get('X-Admin-Pin') || '';
  if (pin !== String(env.ADMIN_PIN)) {
    return json({ ok: false, error: '비밀번호(PIN)가 올바르지 않습니다.' }, 401);
  }
  return null;
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  if (url.searchParams.get('verify') === '1') {
    const err = checkAuth(request, env);
    if (err) return err;
    return json({ ok: true, kvReady: !!env.LAYOUT_KV });
  }
  if (!env.LAYOUT_KV) return json({ empty: true });
  const saved = await env.LAYOUT_KV.get('layout', 'json');
  if (!saved) return json({ empty: true });
  return json(saved);
}

async function handleSave({ request, env }) {
  const err = checkAuth(request, env);
  if (err) return err;
  if (!env.LAYOUT_KV) {
    return json({ ok: false, error: 'Cloudflare KV 바인딩(LAYOUT_KV)이 연결되지 않았습니다.' }, 503);
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: '잘못된 JSON 요청입니다.' }, 400);
  }
  const clean = sanitizeLayout(body);
  await env.LAYOUT_KV.put('layout', JSON.stringify(clean));
  return json({ ok: true, layout: clean });
}

export const onRequestPut = handleSave;
export const onRequestPost = handleSave;
