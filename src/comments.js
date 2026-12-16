// Readers' comments on blog posts and book reviews, kept in the same free Cloudflare D1 database as
// the visitor counts (bound as STATS). Without that database the comment form isn't shown and the
// rest of the website works as normal (see SETUP.md, step 9).
//
// Table "comments": one row per comment.
//   slug      the post's web address name (blog/<slug>.html)
//   name      the name the reader typed;  body  their comment, as plain text
//   created   when it was sent (ISO time, UTC)
//   status    "waiting" until Sarah approves it in the admin, then "shown"
//   reply     Sarah's answer ("" for none), with its time in "replied"
//   who       a code made from the sender's internet address with a secret that changes every day.
//             It's only used to stop one person sending lots of comments at once, and can't be turned
//             back into an address or followed from one day to the next.
// No email addresses and no cookies.

const enc = new TextEncoder();
export const LIMITS = { name: 60, body: 3000, reply: 3000 };
const PER_10_MIN = 3;      // comments one sender can post in 10 minutes...
const PER_DAY = 20;        // ...and in a day
const MAX_WAITING = 500;   // no new comments while this many wait for Sarah (stops a flood filling the database)
const MIN_SECONDS = 3;     // a form sent sooner than this after the page opened was sent by a robot
const MAX_SECONDS = 2 * 86400;

let ready = null;
function setup(db) {
  if (!ready) {
    ready = db.batch([
      db.prepare("CREATE TABLE IF NOT EXISTS comments (id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL, name TEXT NOT NULL, body TEXT NOT NULL, created TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', reply TEXT NOT NULL DEFAULT '', replied TEXT, who TEXT NOT NULL DEFAULT '')"),
      db.prepare("CREATE INDEX IF NOT EXISTS comments_slug ON comments (slug, status, created)"),
      db.prepare("CREATE INDEX IF NOT EXISTS comments_who ON comments (who, created)"),
    ]).catch((err) => { ready = null; throw err; });
  }
  return ready;
}

export const enabled = (env) => Boolean(env.STATS);

// ---------------------------------------------------------------- tidying what people type

// Plain text: no invisible or direction-changing characters, Windows line ends made normal,
// no more than one empty line in a row, no spaces at the ends.
export function cleanText(s) {
  return String(s ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g, "")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
export const cleanName = (s) => cleanText(s).replace(/\s+/g, " ");

// ---------------------------------------------------------------- the form's time stamp
// Each comment form carries the time the page was made, signed so it can't be made up. A form sent
// within 3 seconds (a robot) or after 2 days is refused, and the page asks the reader to press again.

const secret = (env) => `comments:${env.ADMIN_PASSWORD || "sarahs-books"}`;
async function sign(key, message) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(message)));
  return [...sig.slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function formToken(env, slug, now = Date.now()) {
  const ts = Math.floor(now / 1000);
  return `${ts}.${await sign(secret(env), `form|${slug}|${ts}`)}`;
}

// "ok", "fast" (sent too soon), "old" (page open too long) or "bad" (missing or made up).
export async function checkToken(env, slug, token, now = Date.now()) {
  const m = String(token || "").match(/^(\d{9,11})\.([0-9a-f]{32})$/);
  if (!m) return "bad";
  if ((await sign(secret(env), `form|${slug}|${m[1]}`)) !== m[2]) return "bad";
  const age = now / 1000 - Number(m[1]);
  if (age < MIN_SECONDS) return "fast";
  if (age > MAX_SECONDS) return "old";
  return "ok";
}

async function senderCode(env, request, day) {
  const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "local";
  return (await sign(`comment-sender:${day}:${secret(env)}`, ip)).slice(0, 16);
}

// ---------------------------------------------------------------- for the website

const PUBLIC = "id, name, body, created, reply, replied";

// The approved comments on one post, oldest first.
export async function forPost(env, slug) {
  const db = env.STATS;
  if (!db) return [];
  await setup(db);
  const { results } = await db.prepare(`SELECT ${PUBLIC} FROM comments WHERE slug = ? AND status = 'shown' ORDER BY created, id LIMIT 1000`).bind(slug).all();
  return results;
}

// Saves a new comment. Returns { id, status } or { error: "name" | "body" | "long" | "busy" | "full" }.
export async function add(env, request, { slug, name, body }, { approveFirst = true } = {}) {
  const db = env.STATS;
  name = cleanName(name);
  body = cleanText(body);
  if (!name) return { error: "name" };
  if (!body) return { error: "body" };
  if (name.length > LIMITS.name || body.length > LIMITS.body) return { error: "long" };
  await setup(db);
  const now = new Date();
  const who = await senderCode(env, request, now.toISOString().slice(0, 10));
  const [recent, today, waiting] = await db.batch([
    db.prepare("SELECT COUNT(*) AS n FROM comments WHERE who = ? AND created > ?").bind(who, new Date(now - 10 * 60000).toISOString()),
    db.prepare("SELECT COUNT(*) AS n FROM comments WHERE who = ? AND created > ?").bind(who, new Date(now - 86400000).toISOString()),
    db.prepare("SELECT COUNT(*) AS n FROM comments WHERE status = 'waiting'"),
  ]);
  if (Number(recent.results[0].n) >= PER_10_MIN || Number(today.results[0].n) >= PER_DAY) return { error: "busy" };
  if (approveFirst && Number(waiting.results[0].n) >= MAX_WAITING) return { error: "full" };
  const status = approveFirst ? "waiting" : "shown";
  const res = await db.prepare("INSERT INTO comments (slug, name, body, created, status, who) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(slug, name, body, now.toISOString(), status, who).run();
  return { id: Number(res.meta?.last_row_id) || 0, status };
}

// ---------------------------------------------------------------- for the admin

const ADMIN = "id, slug, name, body, created, status, reply, replied";

export async function counts(env) {
  const db = env.STATS;
  if (!db) return { waiting: 0, shown: 0 };
  await setup(db);
  const { results } = await db.prepare("SELECT status, COUNT(*) AS n FROM comments GROUP BY status").all();
  const out = { waiting: 0, shown: 0 };
  for (const r of results) if (r.status in out) out[r.status] = Number(r.n);
  return out;
}

// Newest first. status "waiting" or "shown".
export async function list(env, status, limit = 300) {
  const db = env.STATS;
  await setup(db);
  const { results } = await db.prepare(`SELECT ${ADMIN} FROM comments WHERE status = ? ORDER BY created DESC, id DESC LIMIT ?`)
    .bind(status === "shown" ? "shown" : "waiting", Math.max(1, Math.min(1000, Number(limit) || 300))).all();
  return results;
}

async function one(db, id) {
  return db.prepare(`SELECT ${ADMIN} FROM comments WHERE id = ?`).bind(id).first();
}

export async function setStatus(env, id, status) {
  const db = env.STATS;
  await setup(db);
  await db.prepare("UPDATE comments SET status = ? WHERE id = ?").bind(status === "shown" ? "shown" : "waiting", id).run();
  return one(db, id);
}

export async function setReply(env, id, reply) {
  const db = env.STATS;
  reply = cleanText(reply);
  if (reply.length > LIMITS.reply) return { error: `Please keep your reply under ${LIMITS.reply.toLocaleString("en")} characters.` };
  await setup(db);
  await db.prepare("UPDATE comments SET reply = ?, replied = ? WHERE id = ?").bind(reply, reply ? new Date().toISOString() : null, id).run();
  return one(db, id);
}

export async function remove(env, id) {
  const db = env.STATS;
  await setup(db);
  await db.prepare("DELETE FROM comments WHERE id = ?").bind(id).run();
}

export async function removeWaiting(env) {
  const db = env.STATS;
  await setup(db);
  const res = await db.prepare("DELETE FROM comments WHERE status = 'waiting'").run();
  return Number(res.meta?.changes) || 0;
}

// ---------------------------------------------------------------- backups

// Every comment (waiting ones too), for comments.json in a backup.
export async function exportAll(env) {
  const db = env.STATS;
  if (!db) return null;
  await setup(db);
  const { results } = await db.prepare(`SELECT ${ADMIN} FROM comments ORDER BY id`).all();
  return { format: "sarahs-books-comments", format_version: 1, exported: new Date().toISOString(), comments: results };
}

// Puts back the comments from a backup's comments.json, replacing all the comments there are now.
export async function replaceAll(env, file) {
  const db = env.STATS;
  const rows = Array.isArray(file?.comments) ? file.comments : null;
  if (!rows) return { error: "That isn’t a comments backup." };
  const clean = [];
  for (const r of rows) {
    if (!r || typeof r !== "object") continue;
    const slug = String(r.slug || "");
    const name = cleanName(r.name).slice(0, LIMITS.name);
    const body = cleanText(r.body).slice(0, LIMITS.body);
    const created = String(r.created || "");
    if (!/^[a-z0-9-]+$/.test(slug) || !name || !body || Number.isNaN(Date.parse(created))) continue;
    const id = Number.isInteger(r.id) && r.id > 0 ? r.id : null;
    const reply = cleanText(r.reply).slice(0, LIMITS.reply);
    clean.push([id, slug, name, body, created, r.status === "shown" ? "shown" : "waiting", reply, reply && r.replied ? String(r.replied) : null]);
  }
  await setup(db);
  const insert = "INSERT OR REPLACE INTO comments (id, slug, name, body, created, status, reply, replied) VALUES (?, ?, ?, ?, ?, ?, ?, ?)";
  // One batch, so it all happens or (if anything fails) nothing does.
  await db.batch([db.prepare("DELETE FROM comments"), ...clean.map((row) => db.prepare(insert).bind(...row))]);
  return { ok: true, count: clean.length };
}
