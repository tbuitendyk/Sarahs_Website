// Saves a plain copy of the website (and a practice version of the admin) into a folder,
// for previews. The real site doesn't use this; Cloudflare runs functions/[[path]].js.
// In the copy, nothing is sent to Kit (a practice script shows Kit's messages), any
// subscriber password opens "Subscribers only" pages (they are saved as *.unlocked.html too;
// when the content has no subscriber password, a stand-in is used so the password boxes show),
// the comment form under posts and reviews only shows its thank-you message, and every page's
// footer links to the practice admin.
//
//   node tools/export-static.mjs [output-folder] [content.json]
//
// Without a content file it uses the starting content in src/defaults.js.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Site } from "../src/render.js";
import { esc } from "../public/assets/admin/markdown.js";
import defaults from "../src/defaults.js";
import { loginPage, adminPage } from "../src/admin-pages.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.resolve(process.argv[2] || path.join(ROOT, "_preview"));
const content = process.argv[3] ? JSON.parse(fs.readFileSync(process.argv[3], "utf8")) : defaults;

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.cpSync(path.join(ROOT, "public", "assets"), path.join(OUT, "assets"), { recursive: true });

// The password boxes (on locked pages and the "Already a subscriber?" box) only appear when a subscriber
// password is set. Here any password opens the pages, so without one the pages are built with a stand-in.
// (Only for building the pages: demo-content.json keeps the content as it is.)
const hasPassword = String(content.newsletter?.subscriber_password ?? "").trim() !== "";
const site = new Site(hasPassword ? content : { ...content, newsletter: { ...content.newsletter, subscriber_password: "practice" } });
// Comments: an empty list, and a form that goes nowhere (comments-practice.js shows the thank-you message).
const cs = content.comments || {};
const thanks = site.approveFirst() ? cs.waiting_message || "Thank you! Your comment will show here once it has been approved."
  : cs.posted_message || "Thank you for your comment!";
const renderOpts = (p) => (p.startsWith("blog/") ? { comments: { list: [], token: "practice" } } : {});
const unlockedName = (p) => p.replace(/\.html$/, ".unlocked.html");
const practice = (html, p) => {
  const up = "../".repeat(p.split("/").length - 1);
  return html
    // Kit: never send anything from a preview
    .replace('<script src="https://f.convertkit.com/ckjs/ck.5.js" defer></script>', `<script src="${up}assets/preview/kit-practice.js" defer></script>`)
    .replace(/action="https:\/\/app\.kit\.com\/forms\/\d+\/subscriptions"/g, 'action="#"')
    // A way into the practice admin, at the bottom of every page (the real site has no such link)
    .replace(/(<p class="copyright">[^<]*<\/p>)/, `$1\n      <p class="copyright"><a href="${up}admin-login.html">Practice admin (preview only)</a></p>`)
    // Comments: never sent anywhere from a preview
    .replace(/<form class="comment-form" method="post" action="[^"]*">/, `<form class="comment-form" method="get" action="#" data-practice-message="${esc(thanks)}">`)
    .replace(/(<script src="[^"]*assets\/js\/site\.js" defer><\/script>)(?=[\s\S]*class="comment-form")/, `$1\n  <script src="${up}assets/preview/comments-practice.js" defer></script>`);
};
const write = (p, html) => {
  const file = path.join(OUT, p);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
};
const locked = [];
for (const p of site.allPaths()) {
  const r = site.render("/" + p, renderOpts(p));
  if (r.locked) locked.push(p);
  write(p, practice(r.html, p));
}
// Locked pages get an unlocked copy; links between locked pages point at each other's copies.
for (const p of locked) {
  let open = practice(site.render("/" + p, { subscriber: true }).html, p);
  for (const q of locked) open = open.split(`/${path.basename(q)}"`).join(`/${unlockedName(path.basename(q))}"`).split(`"${q}"`).join(`"${unlockedName(q)}"`);
  write(unlockedName(p), open);
}
// Every password box (on locked pages and "Already a subscriber?" boxes) opens the unlocked copy
// of the page it leads to, whatever is typed (preview only).
for (const p of site.allPaths()) {
  let html = fs.readFileSync(path.join(OUT, p), "utf8");
  if (!html.includes('class="lock-form"')) continue;
  const next = (html.match(/<input type="hidden" name="next" value="\/([^"]*)">/) || [])[1];
  if (!next || !locked.includes(next)) continue;
  const up = "../".repeat(p.split("/").length - 1);
  const target = up + unlockedName(next);
  html = html
    .replace(/<form class="lock-form" method="post" action="[^"]*">/, `<form class="lock-form" method="get" action="${target}">`)
    .replace("</body>", `<script>document.querySelector(".lock-form").addEventListener("submit", function (e) { e.preventDefault(); try { localStorage.setItem("sb-practice-unlocked", "1"); } catch (err) {} location.href = "${target}"; });</script>\n</body>`);
  write(p, html);
}
// Like the real site, the practice password is only asked once: after it has been typed,
// every locked page goes straight to its unlocked copy.
for (const p of locked) {
  const self = unlockedName(path.basename(p));
  const html = fs.readFileSync(path.join(OUT, p), "utf8")
    .replace("<body>", `<body>\n<script>try { if (localStorage.getItem("sb-practice-unlocked")) location.replace("${self}"); } catch (e) {}</script>`);
  write(p, html);
}
fs.mkdirSync(path.join(OUT, "assets", "preview"), { recursive: true });
for (const f of ["kit-practice.js", "comments-practice.js"]) fs.copyFileSync(path.join(ROOT, "tools", "preview", f), path.join(OUT, "assets", "preview", f));

// Practice admin: any password works, and changes stay in the browser.
const rel = (html) => html.replace(/(href|src)="\/(?!\/)/g, '$1="');
fs.writeFileSync(path.join(OUT, "admin-login.html"),
  rel(loginPage()).replace('action="/admin/login"', 'action="admin.html"').replace('method="post"', 'method="get"').replace('href="/"', 'href="index.html"')
    .replace("</body>", '  <script>document.querySelector("form").addEventListener("submit", (e) => { e.preventDefault(); location.href = "admin.html"; });</script>\n</body>'));
fs.writeFileSync(path.join(OUT, "admin.html"),
  rel(adminPage()).replace('<script type="module"', '<script>window.SB_DEMO = true;</script>\n  <script type="module"'));
fs.writeFileSync(path.join(OUT, "demo-content.json"), JSON.stringify(content));

console.log(`Saved ${site.allPaths().length} pages and the practice admin to ${path.relative(process.cwd(), OUT) || "."}/`);
if (site.warnings.length) console.log("Warnings:", site.warnings.join(" "));
