// Cloudflare Pages Function that runs the whole site (every address except /assets/*, see public/_routes.json).
//
//   /, /about.html, /books/igs-1.html ...   website pages, built from the saved content
//   /files/<name>                           pictures and files uploaded in the admin
//   /subscribers/unlock                     checks the subscriber password, then goes back to the page
//   /comments/new                           a reader's comment on a blog post or review (src/comments.js)
//   /admin                                  login page, or the editor once logged in
//   /admin/login, /admin/logout             log in / out
//   /api/admin/...                          what the editor uses to load and save (login required)
//   /api/backup/...                         full backups for the NAS (backup key or admin login; read only)
//
// Needs: a KV namespace bound as SITE, and an ADMIN_PASSWORD secret (see SETUP.md).
// Optional: a D1 database bound as STATS for the admin's visitor counts (src/stats.js) and comments (src/comments.js).

import { Site } from "../src/render.js";
import * as store from "../src/store.js";
import * as auth from "../src/auth.js";
import { loginPage, adminPage, ADMIN_HEADERS } from "../src/admin-pages.js";
import * as backup from "../src/backup.js";
import * as stats from "../src/stats.js";
import * as comments from "../src/comments.js";

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra },
  });

const adminHtml = (html, status = 200, extra = {}) => new Response(html, { status, headers: { ...ADMIN_HEADERS, ...extra } });

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname;
  // Visitor counting runs after the answer has been sent, and its failures are ignored.
  const later = (promise) => { if (context.waitUntil) context.waitUntil(promise); };

  if (!env.SITE) {
    return new Response("The site isn't finished being set up: the KV namespace isn't connected as SITE. See SETUP.md, step 2.",
      { status: 500, headers: { "content-type": "text/plain; charset=utf-8" } });
  }

  try {
    if (path === "/admin/") return Response.redirect(new URL("/admin", url), 301);
    if (path === "/admin") return await adminHome(request, env);
    if (path === "/admin/login") return await login(request, env);
    if (path === "/admin/logout") {
      return new Response(null, { status: 303, headers: { location: "/admin", "set-cookie": auth.clearCookie() } });
    }
    if (path.startsWith("/api/admin/")) return await api(request, env, path.slice("/api/admin/".length));
    if (path.startsWith("/api/backup/")) return await backupApi(request, env, path.slice("/api/backup/".length));
    if (path === "/subscribers/unlock") return await unlock(request, env, later);
    if (path === "/comments/new") return await postComment(request, env, url);
    if (path.startsWith("/files/")) {
      const name = path.slice("/files/".length);
      const res = await serveFile(request, env, name);
      if (res.status === 200 && !store.isImageName(name)) later(stats.trackDownload(request, env, path));
      return res;
    }

    // Real files in public/ (robots.txt, /assets/downloads/...) are served as they are,
    // except the downloads of "Subscribers only" stories, which need the subscriber password.
    if (path.startsWith("/assets/") || (/\.[a-z0-9]+$/i.test(path) && !path.endsWith(".html"))) {
      const locked = await lockedFile(request, env, path);
      if (locked) return locked;
      const res = await context.next();
      if (res.status === 200 && path.startsWith("/assets/downloads/")) later(stats.trackDownload(request, env, path));
      return res;
    }

    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405 });

    const { data } = await store.getContent(env);
    const site = new Site(data);
    const subscriber = await auth.isSubscriber(request, env, site.subscriberPassword());
    const error = url.searchParams.get("wrong") === "1" ? "That password isn’t right. Please check your newsletter email and try again."
      : url.searchParams.get("wait") === "1" ? "Too many wrong passwords. Please wait 15 minutes, then try again." : "";
    const opts = { subscriber, error, show: url.searchParams.get("show") || "", q: url.searchParams.get("q") || "", page: url.searchParams.get("page") || "",
      age: url.searchParams.get("age") || "", genre: url.searchParams.get("genre") || "", fav: url.searchParams.get("fav") || "" };
    const pm = path.match(/^\/blog\/([a-z0-9-]+)(?:\.html)?$/);
    if (pm) opts.comments = await commentsFor(env, site, pm[1], url);
    const { status, html, locked } = site.render(path, opts);
    if (status === 200) later(stats.trackView(request, env, path));
    return new Response(request.method === "HEAD" ? null : html, {
      status,
      headers: {
        "content-type": "text/html; charset=utf-8",
        // Subscriber pages must never be kept by a shared cache.
        "cache-control": locked ? "private, no-store" : "no-cache",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (err) {
    console.error(err);
    return new Response("Sorry, something went wrong on this page. Please try again in a minute.", {
      status: 500, headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
}

// ---------------------------------------------------------------- admin screens

async function adminHome(request, env) {
  if (await auth.isLoggedIn(request, env)) return adminHtml(adminPage());
  return adminHtml(loginPage({ notSetUp: !(await auth.isConfigured(env)) }));
}

async function login(request, env) {
  if (request.method !== "POST") return Response.redirect(new URL("/admin", request.url), 303);
  if (!(await auth.isConfigured(env))) return adminHtml(loginPage({ notSetUp: true }), 503);
  const ip = auth.clientAddress(request);
  if (await auth.tooManyTries(env, ip)) {
    return adminHtml(loginPage({ error: "Too many wrong passwords. Please wait 15 minutes, then try again." }), 429);
  }
  let password = "";
  try {
    password = String((await request.formData()).get("password") || "");
  } catch { /* empty or unreadable form */ }
  if (await auth.checkPassword(env, password)) {
    await auth.clearTries(env, ip);
    return new Response(null, { status: 303, headers: { location: "/admin", "set-cookie": await auth.sessionCookie(env) } });
  }
  await auth.recordWrongTry(env, ip);
  return adminHtml(loginPage({ error: "That password isn’t right. Please try again." }), 401);
}

// ---------------------------------------------------------------- the editor's API

async function api(request, env, route) {
  if (!(await auth.isLoggedIn(request, env))) return json({ error: "Please log in again." }, 401);
  const method = request.method;
  // Only the admin editor can make changes: it always sends this header, which other websites can't.
  if (method !== "GET" && request.headers.get("X-SB-Admin") !== "1") return json({ error: "Not allowed." }, 403);

  if (route === "content" && method === "GET") {
    const c = await store.getContent(env);
    return json({ data: c.data, version: c.version, savedAt: c.savedAt });
  }
  if (route === "content" && method === "PUT") {
    const body = await readJson(request);
    if (!body) return json({ error: "Nothing was sent." }, 400);
    const res = await store.saveContent(env, body.data, body.baseVersion);
    if (res.conflict) return json({ error: "The site was changed somewhere else (another tab or device). Reload to see the latest version.", ...res }, 409);
    if (res.error) return json(res, 400);
    return json({ ...res, warnings: new Site(body.data).warnings });
  }
  if (route === "history" && method === "GET") return json({ backups: await store.listBackups(env) });
  if (route === "restore" && method === "POST") {
    const body = await readJson(request);
    const res = await store.restoreBackup(env, body?.key);
    return json(res, res.error ? 400 : 200);
  }
  if (route === "files" && method === "GET") return json({ files: await store.listFiles(env) });
  if (route === "upload" && method === "POST") {
    const filename = new URL(request.url).searchParams.get("filename") || "";
    const length = Number(request.headers.get("content-length") || 0);
    if (length > store.MAX_UPLOAD_BYTES) return json({ error: "The file is too big (10 MB at most)." }, 413);
    const res = await store.putFile(env, filename, await request.arrayBuffer());
    return json(res, res.error ? 400 : 201);
  }
  if (route.startsWith("files/") && method === "DELETE") {
    const res = await store.deleteFile(env, decodeURIComponent(route.slice(6)));
    return json(res, res.error ? 400 : 200);
  }
  // Backups: status, the NAS's backup key, and putting uploads back under their own names.
  if (route === "backup" && method === "GET") return json(await backup.status(env));
  if (route === "stats" && method === "GET") {
    const q = new URL(request.url).searchParams;
    try {
      return json(await stats.report(env, { from: q.get("from"), to: q.get("to"), by: q.get("by") }));
    } catch (err) {
      return json({ error: "Couldn’t read the visitor counts. Please try again." }, 500);
    }
  }
  if (route === "comments" || route.startsWith("comments/")) return await commentsApi(request, env, route, method);
  if (route === "backup/key" && method === "POST") return json({ key: await backup.createKey(env) });
  if (route === "backup/key" && method === "DELETE") { await backup.deleteKey(env); return json({ ok: true }); }
  if (route.startsWith("files/") && method === "PUT") {
    const length = Number(request.headers.get("content-length") || 0);
    if (length > store.MAX_UPLOAD_BYTES) return json({ error: "The file is too big (10 MB at most)." }, 413);
    const res = await store.putFileNamed(env, decodeURIComponent(route.slice(6)), await request.arrayBuffer());
    return json(res, res.error ? 400 : 200);
  }
  if (route === "password" && method === "POST") {
    const body = await readJson(request);
    if (!(await auth.checkPassword(env, body?.current))) return json({ error: "Your current password isn’t right." }, 400);
    const next = String(body?.next || "");
    if (next.length < 10) return json({ error: "Please choose a password of at least 10 characters." }, 400);
    await auth.setPassword(env, next);
    return json({ ok: true }, 200, { "set-cookie": await auth.sessionCookie(env) });
  }
  return json({ error: "Unknown request." }, 404);
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- full backups (read only)

async function backupApi(request, env, route) {
  if (request.method !== "GET") return json({ error: "Not allowed." }, 405);
  const byKey = await backup.hasValidKey(request, env);
  if (!byKey && !(await auth.isLoggedIn(request, env))) return json({ error: "Missing or wrong backup key." }, 401);
  const origin = new URL(request.url).origin;
  const private_ = { "cache-control": "no-store", "x-robots-tag": "noindex" };
  const text = (body, type) => new Response(body, { headers: { "content-type": type, ...private_ } });

  if (route === "list") {
    const c = await backup.collect(env);
    if (byKey) await backup.recordRun(env, request, { started: new Date().toISOString() });
    return text(backup.listText(c.items), "text/plain; charset=utf-8");
  }
  if (route === "done") {
    // The NAS script reports a finished backup, so the admin can show when the last one worked.
    const q = new URL(request.url).searchParams;
    if (byKey) await backup.recordRun(env, request, { finished: new Date().toISOString(), items: Number(q.get("items")) || 0, bytes: Number(q.get("bytes")) || 0 });
    return json({ ok: true });
  }
  if (route === "manifest") return text(JSON.stringify(backup.manifest(await backup.collect(env), origin), null, 2), "application/json; charset=utf-8");
  if (route === "readme") return text(backup.readme(origin), "text/plain; charset=utf-8");
  if (route === "content") return text(JSON.stringify(await store.getContent(env), null, 2), "application/json; charset=utf-8");
  if (route === "comments") {
    const all = await comments.exportAll(env);
    if (!all) return json({ error: "Comments aren’t switched on." }, 404);
    return text(JSON.stringify(all, null, 2), "application/json; charset=utf-8");
  }
  if (route.startsWith("stats/")) {
    const csv = await stats.monthCsv(env, route.slice(6));
    if (csv === null) return json({ error: "No such month." }, 404);
    return text(csv, "text/csv; charset=utf-8");
  }
  if (route.startsWith("files/")) {
    const file = await store.getFile(env, decodeURIComponent(route.slice(6)));
    if (!file) return json({ error: "No such file." }, 404);
    return new Response(file.value, { headers: { "content-type": file.metadata.type || "application/octet-stream", ...private_ } });
  }
  if (route.startsWith("history/")) {
    const old = await store.getBackup(env, "backup:" + route.slice(8));
    if (!old) return json({ error: "No such version." }, 404);
    return text(JSON.stringify(old, null, 2), "application/json; charset=utf-8");
  }
  if (route.startsWith("assets/") && !route.includes("..") && env.ASSETS) {
    const res = await env.ASSETS.fetch(new Request(new URL("/" + route, request.url)));
    if (!res.ok) return json({ error: "No such file." }, 404);
    return new Response(res.body, { headers: { "content-type": res.headers.get("content-type") || "application/octet-stream", ...private_ } });
  }
  return json({ error: "Unknown request." }, 404);
}

// ---------------------------------------------------------------- comments

const COMMENT_ERRORS = {
  name: "Please write your name.",
  body: "Please write a comment.",
  long: `Please keep your name under ${comments.LIMITS.name} characters and your comment under ${comments.LIMITS.body.toLocaleString("en")}.`,
  busy: "You’ve sent several comments in a short time. Please wait a few minutes, then try again.",
  full: "Comments can’t be sent right now. Please try again later.",
};

// What a post page needs for its comments, or null when it has none (no database, or switched off).
async function commentsFor(env, site, slug, url, extra = {}) {
  const post = site.post(slug);
  if (!post || !comments.enabled(env) || !site.commentsAllowed(post)) return null;
  let list = [];
  try {
    list = await comments.forPost(env, slug);
  } catch (err) {
    console.error("Couldn't read comments:", err?.message || err);
  }
  const flag = url.searchParams.get("comment");
  return { list, token: await comments.formToken(env, slug), notice: flag === "waiting" || flag === "shown" ? flag : "", ...extra };
}

// A reader sends a comment. It's saved, then the post opens again with a thank-you message.
// After a mistake the post is shown again with the message and what they typed, so nothing is lost.
async function postComment(request, env, url) {
  if (request.method !== "POST") return Response.redirect(new URL("/blog.html", url), 303);
  const origin = request.headers.get("origin");
  if (origin && origin !== url.origin) return new Response("Not allowed", { status: 403 });
  if (Number(request.headers.get("content-length") || 0) > 30000) return new Response("Too long", { status: 413 });
  let form;
  try { form = await request.formData(); } catch { form = new FormData(); }
  const slug = String(form.get("slug") || "");
  const { data } = await store.getContent(env);
  const site = new Site(data);
  const post = /^[a-z0-9-]+$/.test(slug) ? site.post(slug) : null;
  if (!post || !comments.enabled(env) || !site.commentsAllowed(post)) {
    return Response.redirect(new URL(post ? `/blog/${slug}.html` : "/blog.html", url), 303);
  }
  const done = (status) => new Response(null, { status: 303, headers: { location: `/blog/${slug}.html?comment=${status}#comments` } });
  // Sarah's own comments (while logged in to the admin) show straight away.
  const approveFirst = site.approveFirst() && !(await auth.isLoggedIn(request, env));
  // Robots fill in the hidden "website" box: pretend it worked, and keep nothing.
  if (String(form.get("website") || "")) return done(approveFirst ? "waiting" : "shown");
  const draft = { name: String(form.get("name") || "").slice(0, 300), body: String(form.get("body") || "").slice(0, 10000) };
  const again = async (message, status = 400) => {
    const c = await commentsFor(env, site, slug, url, { error: message, draft });
    return new Response(site.render(`/blog/${slug}.html`, { comments: c }).html, {
      status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store", "x-content-type-options": "nosniff" },
    });
  };
  const token = await comments.checkToken(env, slug, form.get("t"));
  if (token === "fast") return again("That was very quick! Please press Post comment again.");
  if (token !== "ok") return again("This page was open for a long time. Please press Post comment again.");
  let res;
  try {
    res = await comments.add(env, request, { slug, ...draft }, { approveFirst });
  } catch (err) {
    console.error("Couldn't save a comment:", err?.message || err);
    return again("Sorry, your comment couldn’t be saved. Please try again in a minute.", 500);
  }
  if (res.error) return again(COMMENT_ERRORS[res.error], res.error === "busy" ? 429 : res.error === "full" ? 503 : 400);
  return done(res.status);
}

// The admin's Comments section. Changes happen straight away (they aren't part of Save).
async function commentsApi(request, env, route, method) {
  if (!comments.enabled(env)) return method === "GET" && route === "comments" ? json({ enabled: false }) : json({ error: "Comments aren’t switched on yet (see SETUP.md, step 9)." }, 400);
  try {
    if (route === "comments" && method === "GET") {
      const q = new URL(request.url).searchParams;
      const counts = await comments.counts(env);
      if (q.get("count")) return json({ enabled: true, counts });
      return json({ enabled: true, counts, comments: await comments.list(env, q.get("status")) });
    }
    if (route === "comments" && method === "PUT") {
      const res = await comments.replaceAll(env, await readJson(request));
      return json(res, res.error ? 400 : 200);
    }
    if (route === "comments/waiting" && method === "DELETE") return json({ ok: true, deleted: await comments.removeWaiting(env) });
    const m = route.match(/^comments\/(\d+)$/);
    if (m && method === "DELETE") { await comments.remove(env, Number(m[1])); return json({ ok: true }); }
    if (m && method === "POST") {
      const body = await readJson(request);
      const id = Number(m[1]);
      let res;
      if (body?.action === "show") res = await comments.setStatus(env, id, "shown");
      else if (body?.action === "hide") res = await comments.setStatus(env, id, "waiting");
      else if (body?.action === "reply") res = await comments.setReply(env, id, body.reply);
      else return json({ error: "Unknown request." }, 400);
      if (!res) return json({ error: "That comment isn’t there any more." }, 404);
      if (res.error) return json(res, 400);
      return json({ ok: true, comment: res });
    }
    return json({ error: "Unknown request." }, 404);
  } catch (err) {
    console.error("Comments:", err?.message || err);
    return json({ error: "Couldn’t reach the comments. Please try again in a minute." }, 500);
  }
}

// ---------------------------------------------------------------- subscriber password

async function unlock(request, env, later = () => {}) {
  const url = new URL(request.url);
  if (request.method !== "POST") return Response.redirect(new URL("/", url), 303);
  let form;
  try { form = await request.formData(); } catch { form = new FormData(); }
  // Only go to pages on this site. "next" is where the password leads; "back" is where to show a mistake.
  const local = (v, fallback) => {
    v = String(v || "");
    return v.startsWith("/") && !v.startsWith("//") && !v.includes("\\") ? v : fallback;
  };
  const next = local(form.get("next"), "/");
  const retry = local(form.get("back"), next);
  const back = (flag) => new Response(null, { status: 303, headers: { location: `${retry}?${flag}=1` } });

  const ip = auth.clientAddress(request);
  if (await auth.tooManyTries(env, ip, "subtries")) return back("wait");
  const { data } = await store.getContent(env);
  const site = new Site(data);
  const password = site.subscriberPassword();
  if (await auth.subscriberPasswordMatches(form.get("password"), password)) {
    await auth.clearTries(env, ip, "subtries");
    later(stats.trackUnlock(request, env));
    const cookie = await auth.subscriberCookie(env, password, site.newsletter.remember_days);
    return new Response(null, { status: 303, headers: { location: next, ...(cookie ? { "set-cookie": cookie } : {}) } });
  }
  await auth.recordWrongTry(env, ip, "subtries");
  return back("wrong");
}

// A download that belongs to a "Subscribers only" story: show the story's lock screen instead.
async function lockedFile(request, env, path) {
  const { data } = await store.getContent(env);
  const site = new Site(data);
  if (!site.isProtectedFile(path)) return null;
  if (await auth.isSubscriber(request, env, site.subscriberPassword())) return null;
  const book = site.bookForFile(path);
  const target = book && book.has_page ? `/books/${book.id}.html` : "/";
  return new Response(null, { status: 303, headers: { location: target, "cache-control": "private, no-store" } });
}

// ---------------------------------------------------------------- uploaded files

async function serveFile(request, env, name) {
  const locked = await lockedFile(request, env, `/files/${name}`);
  if (locked) return locked;
  const isPrivate = new Site((await store.getContent(env)).data).isProtectedFile(`/files/${name}`);
  const file = await store.getFile(env, decodeURIComponent(name));
  if (!file) {
    const { data } = await store.getContent(env);
    return new Response(new Site(data).render("/files/missing").html, { status: 404, headers: { "content-type": "text/html; charset=utf-8" } });
  }
  const headers = {
    "content-type": file.metadata.type || "application/octet-stream",
    // Subscriber downloads must never be kept by a shared cache; everything else can be cached for a year.
    "cache-control": isPrivate ? "private, no-store" : "public, max-age=31536000, immutable",
    "x-content-type-options": "nosniff",
  };
  if (!store.isImageName(name)) headers["content-disposition"] = `attachment; filename="${name}"`;
  return new Response(request.method === "HEAD" ? null : file.value, { headers });
}
