// codebaithak.com server
// - serves the website (public/)
// - /api/interview  → AI Interviewer (Claude)
// - /api/courses…   → course catalog, Razorpay payments, unlocking videos for buyers
// Secrets live in environment variables only (see .env.example).

import express from "express";
import crypto from "node:crypto";
import { turnPrompt, reportPrompt } from "./prompts.js";
import { COURSES, findCourse, publicCourse } from "./courses.js";

const env = process.env;
const MODEL = env.MODEL || "claude-sonnet-5-5";
for (const k of ["ANTHROPIC_API_KEY", "SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"]) {
  if (!env[k]) console.warn(`⚠ ${k} is not set`);
}

const app = express();
app.set("trust proxy", 1);

/* ───────── Razorpay webhook (needs the raw body, so it comes before express.json) ───────── */
app.post("/api/razorpay/webhook", express.raw({ type: "application/json", limit: "200kb" }), async (req, res) => {
  const sig = req.get("x-razorpay-signature") || "";
  if (!env.RAZORPAY_WEBHOOK_SECRET || !safeEqual(hmac(env.RAZORPAY_WEBHOOK_SECRET, req.body), sig)) {
    return res.status(400).send("bad signature");
  }
  try {
    const evt = JSON.parse(req.body.toString("utf8"));
    if (evt.event === "order.paid" || evt.event === "payment.captured") {
      const pay = evt.payload?.payment?.entity;
      const order = evt.payload?.order?.entity || (pay?.order_id ? await rzp(`/orders/${pay.order_id}`) : null);
      if (order && order.status === "paid") await grantFromOrder(order, pay?.id);
    }
    res.json({ ok: true });
  } catch (e) {
    console.error("webhook", e);
    res.status(500).json({ error: "webhook_failed" });
  }
});

app.use(express.json({ limit: "100kb" }));
app.use(express.static("public", { extensions: ["html"] }));

/* ───────── helpers ───────── */
const hmac = (secret, data) => crypto.createHmac("sha256", secret).update(data).digest("hex");
function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

const hits = new Map();
function limited(key, max, windowMs) {
  const now = Date.now();
  const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
  arr.push(now);
  hits.set(key, arr);
  return arr.length > max;
}

// Razorpay REST
async function rzp(path, body) {
  const r = await fetch(`${env.RAZORPAY_API_BASE || "https://api.razorpay.com/v1"}${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      "content-type": "application/json",
      authorization: "Basic " + Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString("base64"),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error(`razorpay ${r.status}: ${await r.text()}`);
  return r.json();
}

// Supabase: check who is logged in (from the access token the browser sends)
async function getUser(req) {
  const token = (req.get("authorization") || "").replace(/^Bearer /, "");
  if (!token) return null;
  const r = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: env.SUPABASE_ANON_KEY, authorization: `Bearer ${token}` },
  });
  if (!r.ok) return null;
  const u = await r.json();
  return u?.id ? { id: u.id, email: u.email } : null;
}
const auth = (fn) => async (req, res) => {
  try {
    const user = await getUser(req);
    if (!user) return res.status(401).json({ error: "login_required" });
    await fn(req, res, user);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "server_error" });
  }
};

// Supabase database (service role: server only, never sent to the browser)
async function db(path, opts = {}) {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    ...opts,
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      "content-type": "application/json",
      ...(opts.headers || {}),
    },
  });
  if (!r.ok) throw new Error(`supabase ${r.status}: ${await r.text()}`);
  return r.status === 204 || r.status === 201 ? null : r.json();
}
async function ownedCourseIds(userId) {
  const rows = await db(`purchases?user_id=eq.${encodeURIComponent(userId)}&select=course_id`);
  return rows.map((r) => r.course_id);
}
async function grantFromOrder(order, paymentId) {
  const { user_id, course_id } = order.notes || {};
  const course = findCourse(course_id);
  if (!user_id || !course || order.amount !== course.price * 100) throw new Error("order does not match a course");
  await db("purchases?on_conflict=user_id,course_id", {
    method: "POST",
    headers: { prefer: "resolution=ignore-duplicates" },
    body: JSON.stringify({ user_id, course_id, order_id: order.id, payment_id: paymentId || null, amount: order.amount }),
  });
}

/* ───────── public config + catalog ───────── */
app.get("/api/config", (req, res) => {
  res.json({ supabaseUrl: env.SUPABASE_URL, supabaseAnonKey: env.SUPABASE_ANON_KEY, razorpayKeyId: env.RAZORPAY_KEY_ID });
});
app.get("/api/courses", (req, res) => res.json(COURSES.map(publicCourse)));
app.get("/api/courses/:id", (req, res) => {
  const c = findCourse(req.params.id);
  c ? res.json(publicCourse(c)) : res.status(404).json({ error: "not_found" });
});

/* ───────── logged-in student ───────── */
app.get("/api/me", auth(async (req, res, user) => {
  res.json({ email: user.email, owned: await ownedCourseIds(user.id) });
}));

// Full course with video IDs — only for buyers
app.get("/api/courses/:id/content", auth(async (req, res, user) => {
  const c = findCourse(req.params.id);
  if (!c) return res.status(404).json({ error: "not_found" });
  if (!(await ownedCourseIds(user.id)).includes(c.id)) return res.status(403).json({ error: "not_purchased" });
  res.json({ ...c, email: user.email });
}));

// Step 1 of payment: create a Razorpay order for this student + course
app.post("/api/orders", auth(async (req, res, user) => {
  if (limited("order:" + user.id, 10, 10 * 60 * 1000)) return res.status(429).json({ error: "rate_limited" });
  const c = findCourse(req.body?.courseId);
  if (!c) return res.status(404).json({ error: "not_found" });
  if (c.price === 0) return res.status(400).json({ error: "free_course" });
  if ((await ownedCourseIds(user.id)).includes(c.id)) return res.status(409).json({ error: "already_owned" });
  const order = await rzp("/orders", {
    amount: c.price * 100,
    currency: "INR",
    receipt: `cb_${c.id}_${Date.now()}`.slice(0, 40),
    notes: { user_id: user.id, course_id: c.id, email: user.email || "" },
  });
  res.json({ orderId: order.id, amount: order.amount, currency: order.currency, keyId: env.RAZORPAY_KEY_ID, course: c.title, email: user.email });
}));

// Free course: enrol with one click (no payment)
app.post("/api/enroll", auth(async (req, res, user) => {
  const c = findCourse(req.body?.courseId);
  if (!c) return res.status(404).json({ error: "not_found" });
  if (c.price !== 0) return res.status(402).json({ error: "payment_required" });
  await db("purchases?on_conflict=user_id,course_id", {
    method: "POST",
    headers: { prefer: "resolution=ignore-duplicates" },
    body: JSON.stringify({ user_id: user.id, course_id: c.id, order_id: "free", amount: 0 }),
  });
  res.json({ ok: true, courseId: c.id });
}));

// Step 2: browser sends Razorpay's signed response; we check it and unlock the course
app.post("/api/orders/verify", auth(async (req, res, user) => {
  const { razorpay_order_id: oid, razorpay_payment_id: pid, razorpay_signature: sig } = req.body || {};
  if (!oid || !pid || !sig || !safeEqual(hmac(env.RAZORPAY_KEY_SECRET, `${oid}|${pid}`), sig)) {
    return res.status(400).json({ error: "bad_signature" });
  }
  const order = await rzp(`/orders/${encodeURIComponent(oid)}`);
  if (order.notes?.user_id !== user.id) return res.status(403).json({ error: "wrong_user" });
  await grantFromOrder(order, pid);
  res.json({ ok: true, courseId: order.notes.course_id });
}));

/* ───────── AI Interviewer ───────── */
const str = (v, max) => typeof v === "string" && v.length <= max;
function cleanState(s) {
  if (!s || typeof s !== "object") return null;
  const { topics, level, count, main, fu, log } = s;
  if (!Array.isArray(topics) || !topics.length || topics.length > 15 || !topics.every((t) => str(t, 40))) return null;
  if (!str(level, 30) || ![3, 5, 8].includes(count)) return null;
  if (!Number.isInteger(main) || main < 0 || main > 8 || !Number.isInteger(fu) || fu < 0 || fu > 2) return null;
  if (!Array.isArray(log) || log.length > 60) return null;
  if (!log.every((m) => m && ["Candidate", "Interviewer"].includes(m.who) && str(m.text, 3000))) return null;
  return { topics, level, count, main, fu, log };
}
app.post("/api/interview", async (req, res) => {
  if (limited("ai:" + req.ip, 40, 10 * 60 * 1000)) return res.status(429).json({ error: "rate_limited" });
  const { kind } = req.body || {};
  const state = cleanState(req.body?.state);
  if (!state || !["turn", "report"].includes(kind)) return res.status(400).json({ error: "bad_request" });
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: kind === "turn" ? 400 : 900,
        messages: [{ role: "user", content: kind === "turn" ? turnPrompt(state) : reportPrompt(state) }],
      }),
    });
    if (!r.ok) {
      console.error("Anthropic error", r.status, await r.text());
      return res.status(502).json({ error: "ai_error" });
    }
    const data = await r.json();
    res.json({ text: (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("") });
  } catch (e) {
    console.error(e);
    res.status(502).json({ error: "ai_error" });
  }
});

const PORT = env.PORT || 3000;
app.listen(PORT, () => console.log(`codebaithak.com running on http://localhost:${PORT}`));
