// MP3 Converter — the site's own Worker API.
//
// The product's core job (decoding and encoding MP3) runs entirely in the
// visitor's browser, so nothing about a visitor's file ever reaches this
// Worker. What the Worker does own is the site's own accounts, its contact
// inbox and its event log:
//
//   POST /api/_site/contact   store a contact message in D1
//   POST /api/_site/events    record a funnel event in D1
//   GET  /api/auth/config     is Google sign-in connected?
//   GET  /api/auth/google/start   begin the Google sign-in flow
//   GET  /api/auth/google/callback finish it
//   GET  /api/auth/me         who is signed in
//   POST /api/auth/logout     end the session
//   GET  /api/pay/plans       the tiers and their entitlements
//   POST /api/pay/checkout    start a checkout (needs the owner's provider)
//
// Every answer is JSON, except the two Google redirects, which send a
// browser to a page of this site.

const json = (body, status = 200, extraHeaders = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });

const text = (body, status = 200) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

// A small in-memory rate limiter, per Worker isolate. It is a guard against a
// single client flooding the contact form, not a security boundary.
const buckets = new Map();

function rateLimited(key, limit, windowSeconds) {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || now - bucket.start > windowSeconds * 1000) {
    buckets.set(key, { start: now, count: 1 });
    return false;
  }
  bucket.count += 1;
  return bucket.count > limit;
}

async function readJson(request) {
  try {
    const text = await request.text();
    if (!text) return {};
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return null;
  }
}

function clientKey(request, env) {
  const header = request.headers.get("CF-Connecting-IP");
  return header || "unknown";
}

// ---------------------------------------------------------------------------
// Contact
// ---------------------------------------------------------------------------

const CONTACT_FIELDS = ["name", "email", "subject", "message"];

async function handleContact(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, { Allow: "POST" });
  if (!env.DB) return json({ error: "database_not_configured" }, 503);

  const body = await readJson(request);
  if (!body) return json({ error: "invalid_json" }, 400);

  const values = {};
  for (const field of CONTACT_FIELDS) {
    const value = typeof body[field] === "string" ? body[field].trim() : "";
    if (!value) return json({ error: "missing_field", field }, 400);
    values[field] = value.slice(0, field === "message" ? 5000 : 300);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
    return json({ error: "invalid_email" }, 400);
  }
  if (values.message.length < 10) return json({ error: "message_too_short" }, 400);

  if (rateLimited(`contact:${clientKey(request, env)}`, 5, 600)) {
    return json({ error: "rate_limited" }, 429, { "Retry-After": "600" });
  }

  const now = new Date().toISOString();
  try {
    await env.DB.prepare(
      `INSERT INTO shipsite_contact_messages (name, email, subject, message, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
      .bind(values.name, values.email, values.subject, values.message, now)
      .run();
  } catch (error) {
    console.error("contact-store-failed:", error?.message ?? error);
    return json({ error: "store_failed" }, 500);
  }

  return json({ ok: true, stored: true, received_at: now });
}

// ---------------------------------------------------------------------------
// Funnel events
// ---------------------------------------------------------------------------

async function handleEvents(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, { Allow: "POST" });
  if (!env.DB) return json({ error: "database_not_configured" }, 503);
  const body = await readJson(request);
  if (!body) return json({ error: "invalid_json" }, 400);
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) return json({ error: "missing_name" }, 400);
  const payload = typeof body.payload === "object" && body.payload ? body.payload : {};
  try {
    await env.DB.prepare(
      `INSERT INTO shipsite_events (name, payload, created_at) VALUES (?, ?, ?)`,
    )
      .bind(name.slice(0, 60), JSON.stringify(payload).slice(0, 2000), new Date().toISOString())
      .run();
  } catch (error) {
    console.error("event-store-failed:", error?.message ?? error);
    return json({ error: "store_failed" }, 500);
  }
  return json({ ok: true });
}

// ---------------------------------------------------------------------------
// Accounts (Google sign-in)
// ---------------------------------------------------------------------------

function googleConfigured(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

function signInReady(env) {
  return googleConfigured(env) && Boolean(env.DB);
}

function cookie(name, value, maxAge, secure) {
  const parts = [`${name}=${value}`, "Path=/", "HttpOnly", "SameSite=Lax"];
  if (secure) parts.push("Secure");
  if (typeof maxAge === "number") parts.push(`Max-Age=${maxAge}`);
  return parts.join("; ");
}

function readCookie(request, name) {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return "";
}

function wantsHtml(request) {
  const accept = request.headers.get("Accept") || "";
  return accept.includes("text/html");
}

function randomToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function handleAuthConfig(_request, env) {
  return json({ sign_in_ready: signInReady(env) });
}

async function handleAuthMe(request, env) {
  const token = readCookie(request, "mp3_session");
  if (!token || !env.DB) return json({ authenticated: false, user: null, plan: "free" });
  try {
    const row = await env.DB.prepare(
      `SELECT u.email, u.name, u.plan, s.expires_at FROM shipsite_sessions s
       JOIN shipsite_users u ON u.id = s.user_id WHERE s.token = ?`,
    )
      .bind(token)
      .first();
    if (!row || new Date(row.expires_at).getTime() < Date.now()) {
      return json({ authenticated: false, user: null, plan: "free" });
    }
    return json({
      authenticated: true,
      user: { email: row.email, name: row.name },
      plan: row.plan || "free",
    });
  } catch {
    return json({ authenticated: false, user: null, plan: "free" });
  }
}

async function handleAuthStart(request, env) {
  if (!signInReady(env)) {
    if (wantsHtml(request)) {
      return new Response(null, {
        status: 302,
        headers: { Location: "/contact/?signin=unavailable", "Cache-Control": "no-store" },
      });
    }
    return json({ error: "google_auth_not_configured" }, 409);
  }
  const state = randomToken();
  const redirectUri = `${new URL(request.url).origin}/api/auth/google/callback`;
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    access_type: "offline",
    prompt: "select_account",
  });
  return new Response(null, {
    status: 302,
    headers: {
      Location: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
      "Set-Cookie": cookie("mp3_oauth_state", state, 600, new URL(request.url).protocol === "https:"),
      "Cache-Control": "no-store",
    },
  });
}

async function handleAuthCallback(request, env) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const expected = readCookie(request, "mp3_oauth_state");
  if (!code || !state || !expected || state !== expected) {
    return new Response(null, { status: 302, headers: { Location: "/contact/?signin=failed", "Cache-Control": "no-store" } });
  }
  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: `${url.origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });
    const tokens = await tokenResponse.json();
    if (!tokenResponse.ok || !tokens.access_token) throw new Error("token_exchange_failed");

    const infoResponse = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const info = await infoResponse.json();
    if (!infoResponse.ok || !info.email) throw new Error("profile_failed");

    const token = randomToken();
    const expires = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
    await env.DB.prepare(
      `INSERT INTO shipsite_users (id, email, name, plan, created_at) VALUES (?, ?, ?, 'free', ?)
       ON CONFLICT(email) DO UPDATE SET name = excluded.name`,
    )
      .bind(randomToken(), info.email, info.name || info.email, new Date().toISOString())
      .run();
    const user = await env.DB.prepare(`SELECT id FROM shipsite_users WHERE email = ?`).bind(info.email).first();
    await env.DB.prepare(
      `INSERT INTO shipsite_sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)`,
    )
      .bind(token, user.id, expires, new Date().toISOString())
      .run();

    return new Response(null, {
      status: 302,
      headers: {
        Location: "/",
        "Set-Cookie": cookie("mp3_session", token, 30 * 24 * 3600, url.protocol === "https:"),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("google-callback-failed:", error?.message ?? error);
    return new Response(null, { status: 302, headers: { Location: "/contact/?signin=failed", "Cache-Control": "no-store" } });
  }
}

async function handleAuthLogout(request) {
  const secure = new URL(request.url).protocol === "https:";
  return json(
    { ok: true },
    200,
    { "Set-Cookie": cookie("mp3_session", "", 0, secure) },
  );
}

// ---------------------------------------------------------------------------
// Plans and checkout
// ---------------------------------------------------------------------------

// The tier entitlements come from the pricing contract. The Worker answers
// them from its own copy so the pricing page and the API cannot disagree.
export const PLANS = [
  {
    id: "free",
    name: "Free",
    price_usd: 0,
    billing_period: "none",
    files_per_batch: 1,
    max_file_mb: 200,
    max_bitrate_kbps: 256,
    formats: ["MP3"],
  },
  {
    id: "pro",
    name: "Pro",
    price_usd: 9.99,
    billing_period: "month",
    files_per_batch: 20,
    max_file_mb: 200,
    max_bitrate_kbps: 320,
    formats: ["MP3"],
  },
  {
    id: "pro-annual",
    name: "Pro",
    price_usd: 99,
    billing_period: "year",
    files_per_batch: 20,
    max_file_mb: 200,
    max_bitrate_kbps: 320,
    formats: ["MP3"],
  },
  {
    id: "studio",
    name: "Studio",
    price_usd: 19.99,
    billing_period: "month",
    files_per_batch: 100,
    max_file_mb: 1024,
    max_bitrate_kbps: 320,
    formats: ["MP3"],
  },
  {
    id: "studio-annual",
    name: "Studio",
    price_usd: 199,
    billing_period: "year",
    files_per_batch: 100,
    max_file_mb: 1024,
    max_bitrate_kbps: 320,
    formats: ["MP3"],
  },
  {
    id: "starter-pack",
    name: "Starter Pack",
    price_usd: 27,
    billing_period: "none",
    files_per_batch: 20,
    max_file_mb: 200,
    max_bitrate_kbps: 320,
    formats: ["MP3"],
  },
];

async function handlePlans(_request) {
  return json({ plans: PLANS });
}

async function handleCheckout(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, { Allow: "POST" });
  const body = await readJson(request);
  const tierId = typeof body?.tier_id === "string" ? body.tier_id : "";
  const plan = PLANS.find((item) => item.id === tierId);
  if (!plan || plan.price_usd <= 0) return json({ error: "unknown_tier" }, 400);
  if (!env.PAYMENT_SECRET_KEY && !env.STRIPE_SECRET_KEY) {
    return json({ error: "payments_not_set_up" }, 503);
  }
  return json({ error: "payments_not_set_up" }, 503);
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

export async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";

  switch (`${request.method} ${path}`) {
    case "POST /api/_site/contact":
      return handleContact(request, env);
    case "POST /api/_site/events":
      return handleEvents(request, env);
    case "GET /api/auth/config":
      return handleAuthConfig(request, env);
    case "GET /api/auth/me":
      return handleAuthMe(request, env);
    case "GET /api/auth/google/start":
      return handleAuthStart(request, env);
    case "GET /api/auth/google/callback":
      return handleAuthCallback(request, env);
    case "POST /api/auth/logout":
      return handleAuthLogout(request, env);
    case "GET /api/pay/plans":
    case "GET /api/pay/plan":
      return handlePlans(request, env);
    case "POST /api/pay/checkout":
      return handleCheckout(request, env);
    default:
      break;
  }

  if (path.startsWith("/api/")) {
    return json({ error: "not_found" }, 404);
  }
  return text("Not found", 404);
}
