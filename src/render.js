// Builds every page of the website from the site content (what Sarah edits in /admin).
// The same design as before; all words come from the content object.

import { esc, text, assetUrl, linkUrl, inline, markdown, smartQuotes } from "../public/assets/admin/markdown.js";
import { tagKey, tagNames, tagsOf } from "../public/assets/admin/tags.js";
import { dinoSvg } from "../public/assets/admin/dino.js";
import { rating, ratingWords, starFill } from "../public/assets/admin/stars.js";

// A review's two parts (book and movie/TV reviews), each under its own heading on the review's page.
const REVIEW_PARTS = [["synopsis", "Synopsis"], ["thoughts", "Thoughts"]];

const FONTS_BASE = "family=Cinzel:wght@400;600;700" +
  "&family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500" +
  "&family=Lora:ital,wght@0,400;0,600;1,400";
const FONTS_HERO = "&family=Cinzel+Decorative&family=Yellowtail&family=UnifrakturMaguntia&family=Anton";

// Built-in pages and their fixed places in the main menu.
const SPECIAL_MENU = [
  { key: "home", href: "index.html", label: "Home", pos: 10 },
  { key: "blog", href: "blog.html", label: "Blog", pos: 20 },
  { key: "contact", href: "contact.html", label: "Contact", pos: 40 },
  { key: "in-progress", href: "in-progress.html", label: "In Progress", pos: 50 },
];
export const SPECIAL_SLUGS = new Set(["index", "blog", "contact", "in-progress", "404", "books", "assets", "admin", "api", "files", "ratings"]);
const BOOKS_PAGE = "books"; // the page whose menu item holds the "Under My Books" dropdown

export const BOOK_LISTS = {
  "my-books": "My Books",
  "anthologies": "Anthologies",
  "igs-files": "IGS: Files",
  "subscribers": "Subscribers",
};

// ---------------------------------------------------------------- helpers

export function slugify(s) {
  return String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "page";
}
const squash = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const truthy = (v) => (typeof v === "boolean" ? v : ["true", "yes", "1", "on"].includes(String(v ?? "").trim().toLowerCase()));
function asList(v) {
  if (v === null || v === undefined || v === "") return [];
  if (Array.isArray(v)) return v;
  return String(v).split(/\s*,\s*/).filter(Boolean);
}
// A page with its own book list (book_list "own") is "page:<list_id>"; books tick it in show_on.
const PAGE_LIST = /^page:[a-z0-9-]+$/;
export const pageListKey = (pg) => "page:" + (slugify(text(pg.list_id) || text(pg.slug) || text(pg.title)));
function listKey(v) {
  if (PAGE_LIST.test(String(v ?? "").trim())) return String(v).trim();
  const want = squash(v);
  for (const [key, label] of Object.entries(BOOK_LISTS)) {
    if (want === squash(key) || want === squash(label)) return key;
  }
  return null;
}
// Star ratings (any number from 0 to 5, not rounded) are in stars.js: rating(), ratingWords() and starFill().
// A rating as a number: "4.25", "4.5", "3.8", "5".
const ratingNumber = (r) => String(r);
// Five stars side by side in a 128 x 24 box (one path), filled up to the rating by a gradient.
const STARS_PATH = [0, 1, 2, 3, 4].map((i) => "M" + Array.from({ length: 10 }, (_, k) => {
  const r = k % 2 ? 4.7 : 11.6, a = -Math.PI / 2 + (k * Math.PI) / 5;
  return `${(12 + i * 26 + r * Math.cos(a)).toFixed(2)},${(12.7 + r * Math.sin(a)).toFixed(2)}`;
}).join("L") + "Z").join("");
// Plain text of some Markdown, cut to about n characters, for previews and page descriptions.
function plainText(md, n) {
  // Only the start is needed, so only the start is formatted (keeps the Blog page quick to build).
  const t = markdown(String(md ?? "").slice(0, n * 4), "")
    .replace(/<\/?(?:p|br|li|ul|ol|h\d|blockquote|cite|hr|div)\b[^>]*>/g, " ").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  if (t.length <= n) return t;
  const cut = t.slice(0, n);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), n - 20)).replace(/[\s,.;:!?—–-]+$/, "") + "…";
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function niceDate(value) {
  const v = text(value);
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return v;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return v;
  return `${MONTHS[mo - 1]} ${d}, ${y}`;
}
function dateKey(value) {
  const m = text(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[0] : "0000-00-00";
}
export function indent(s, n) {
  const pad = " ".repeat(n);
  return String(s).split("\n").map((ln) => (ln.trim() ? pad + ln : ln)).join("\n");
}
const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});

// What a download is called on its button, from its file type.
const FORMAT_NAMES = { pdf: "PDF", doc: "Word document", docx: "Word document", epub: "EPUB (for e-readers)", txt: "Text file" };
export function formatName(file) {
  const ext = (String(file || "").toLowerCase().match(/\.([a-z0-9]+)(?:[?#].*)?$/) || [])[1] || "";
  return FORMAT_NAMES[ext] || (ext ? ext.toUpperCase() : "File");
}
const arr = (v) => (Array.isArray(v) ? v : []);

// "?show=reviews&age=teen&age=general&page=2" from { show: "reviews", age: ["teen", "general"], q: "", page: 2 }
// (empty values left out; a list gives one of each).
function query(params) {
  const s = Object.entries(params).flatMap(([k, v]) => (Array.isArray(v) ? v : [v]).filter((x) => x !== "" && x != null)
    .map((x) => `${k}=${encodeURIComponent(x)}`)).join("&");
  return s ? "?" + s : "";
}
// Which page numbers a pager shows: all of them up to 7; otherwise the first, the last and the ones
// around the current page, with null for a "…" gap. Always 7 places, so the buttons don't jump about.
// (site.js has the same rule.)
function pageList(cur, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (cur <= 4) return [1, 2, 3, 4, 5, null, total];
  if (cur >= total - 3) return [1, null, total - 4, total - 3, total - 2, total - 1, total];
  return [1, null, cur - 1, cur, cur + 1, null, total];
}
// Previous · 1 2 3 … 16 · Next. href(n) gives page n's address. Hidden when there's only one page.
// (site.js builds the same markup when the page changes without reloading.)
function pager(page, pages, href) {
  const words = (arrow, word, after) => (after ? `<span class="pager-word">${word}</span><span class="pager-arrow" aria-hidden="true">${arrow}</span>` : `<span class="pager-arrow" aria-hidden="true">${arrow}</span><span class="pager-word">${word}</span>`);
  const step = (n, cls, word, arrow, after, rel) => (n >= 1 && n <= pages
    ? `  <a class="pager-btn ${cls}" href="${esc(href(n))}" data-page="${n}" rel="${rel}" aria-label="${word} page">${words(arrow, word, after)}</a>`
    : `  <span class="pager-btn ${cls}" aria-disabled="true">${words(arrow, word, after)}</span>`);
  const items = [step(page - 1, "pager-prev", "Previous", "←", false, "prev")];
  for (const n of pageList(page, pages)) {
    items.push(n === null ? '  <span class="pager-gap" aria-hidden="true">…</span>'
      : `  <a class="pager-btn pager-num" href="${esc(href(n))}" data-page="${n}" aria-label="Page ${n}"${n === page ? ' aria-current="page"' : ""}>${n}</a>`);
  }
  items.push(step(page + 1, "pager-next", "Next", "→", true, "next"));
  return `<nav class="pager" aria-label="Pages"${pages > 1 ? "" : " hidden"}>\n${items.join("\n")}\n</nav>`;
}
// A reader's comment (plain text) as paragraphs: an empty line starts a new one, a single line break stays.
function plainParagraphs(s) {
  return String(s ?? "").split(/\n\s*\n/).map((para) => para.trim()).filter(Boolean)
    .map((para) => `<p>${esc(para).replace(/\n/g, "<br>\n")}</p>`).join("\n");
}

// ---------------------------------------------------------------- the site

export class Site {
  constructor(content) {
    const c = obj(content);
    this.warnings = [];
    this.settings = obj(c.site);
    this.home = obj(c.home);
    this.contact = obj(c.contact);
    this.newsletter = obj(c.newsletter);
    this.progress = c.progress;
    this.blogPage = obj(c.blog_page);
    this.commentSettings = obj(c.comments);
    // The age groups and genres Sarah keeps under Page settings (one on each line), before the posts use them.
    this.ageNames = tagNames(this.blogPage.ages);
    this.genreNames = tagNames(this.blogPage.genres);
    this.posts = this.preparePosts(arr(c.blog));
    this.starCount = 0;
    this.pages = [];
    this.books = [];
    this.prepare(arr(c.pages), arr(c.books));
  }

  warn(msg) { this.warnings.push(msg); }

  // The Blog and Reviews page's name (also its menu label).
  blogTitle() { return text(this.blogPage.title) || "Blog and Reviews"; }
  // The rating system explanation has its own page (ratings.html), opened by a button on Blog and Reviews.
  ratingTitle() { return text(this.blogPage.rating_page_title) || "My Rating System"; }
  hasRatingPage() { return Boolean(text(this.blogPage.reviews_intro)); }
  // The Movie & TV Reviews button on the Blog and Reviews page: off until Sarah switches it on.
  screenButton() { return truthy(this.blogPage.show_screen ?? false); }
  screenLabel() { return text(this.blogPage.screen_label) || "Movie & TV Reviews"; }
  // TRI-SARAH-TOPS picks: Sarah's favourite books, movies and shows, marked with the little dinosaur.
  // The choice on the Blog and Reviews page is on unless she switches it off (and only once there is a pick).
  favLabel() { return text(this.blogPage.favorite_label) || "TRI-SARAH-TOPS picks"; }
  favChoice() { return truthy(this.blogPage.show_favorites ?? true) && this.posts.some((p) => p.favorite); }
  // The picks' mark: the picture Sarah chose in the admin (favorite_image), or else the drawn dinosaur.
  // With a label it's named (alt text and tooltip); without one it's decoration beside the words that say it.
  favMark(label = "") {
    const pic = text(this.blogPage.favorite_image);
    if (!pic) return dinoSvg(label);
    const name = String(label ?? "").trim();
    return `<img class="dino dino-pic" src="${esc(assetUrl(pic, "{P}"))}" alt="${esc(name)}"${name ? ` title="${esc(name)}"` : ""} decoding="async">`;
  }
  // What a post is called: its card's label and its page's small heading.
  postKind(post) { return post.review ? "Book Review" : post.screen ? (post.tv ? "TV Show Review" : "Movie Review") : "Blog"; }
  // The line under a review's title: "by" the author for a book; the year or season for a movie or show.
  postByline(post) { return post.review ? (text(post.author) ? `by ${text(post.author)}` : "") : post.screen ? text(post.year) : ""; }
  // Words the search box looks through: the title, and the author or year.
  postWords(post) { return [post.title, post.rated ? (post.review ? text(post.author) : text(post.year)) : ""].join(" ").toLowerCase(); }
  // Which Blog and Reviews filter a post belongs to (?show=…).
  postShow(post) { return post.review ? "reviews" : post.screen ? "movies" : "posts"; }
  // How many posts and reviews each page of the Blog and Reviews page shows: 10 unless Sarah picks
  // another number; 0 shows them all on one page.
  perPage() {
    const raw = this.blogPage.per_page;
    const n = Math.floor(Number(raw));
    if (raw === "" || raw === null || raw === undefined || !Number.isFinite(n) || n < 0) return 10;
    return Math.min(n, 1000);
  }

  // Comments (on unless switched off in the admin, or for one post). New ones wait for approval unless that's off.
  post(slug) { return this.posts.find((x) => x.slug === slug) || null; }
  commentsAllowed(post) { return truthy(this.commentSettings.allow ?? true) && !truthy(post?.comments_off); }
  approveFirst() { return truthy(this.commentSettings.approve_first ?? true); }

  // Blog posts, book reviews (type "review") and movie or TV show reviews (type "screen"), newest date first,
  // each with its own page at blog/<slug>.html. review / screen / rated (either kind of review) say which.
  preparePosts(list) {
    const posts = [];
    const seen = new Set();
    list.forEach((raw, order) => {
      if (!raw || typeof raw !== "object" || !text(raw.title)) return;
      const type = squash(raw.type);
      const post = { ...raw, title: text(raw.title), review: type === "review", screen: type === "screen", order };
      post.rated = post.review || post.screen;
      post.tv = post.screen && squash(raw.screen_kind) === "tv";
      post.favorite = post.rated && truthy(raw.favorite);
      // The age groups and genres it has ticked (only names still on Sarah's lists), and their short forms.
      post.ageTags = post.rated ? tagsOf(raw, "ages", this.ageNames) : [];
      post.genreTags = post.rated ? tagsOf(raw, "genres", this.genreNames) : [];
      post.ageKeys = post.ageTags.map(tagKey);
      post.genreKeys = post.genreTags.map(tagKey);
      let slug = slugify(text(raw.slug) || post.title);
      while (seen.has(slug)) slug += "-2";
      seen.add(slug);
      post.slug = slug;
      posts.push(post);
    });
    return posts.sort((a, b) => dateKey(b.date).localeCompare(dateKey(a.date)) || a.order - b.order);
  }

  prepare(pagesIn, booksIn) {
    const seenPages = new Set();
    for (const raw of pagesIn) {
      if (!raw || typeof raw !== "object" || !text(raw.title)) continue;
      const pg = { ...raw, title: text(raw.title) };
      let slug = slugify(text(pg.slug) || pg.title);
      if (SPECIAL_SLUGS.has(slug) && slug !== BOOKS_PAGE) {
        this.warn(`Page "${pg.title}": the address "${slug}" is taken by a built-in page, so it uses "${slug}-page".`);
        slug += "-page";
      }
      while (seenPages.has(slug)) slug += "-2";
      seenPages.add(slug);
      pg.slug = slug;
      pg.hidden = truthy(pg.hidden);
      this.pages.push(pg);
    }
    const seenBooks = new Set();
    for (const raw of booksIn) {
      if (!raw || typeof raw !== "object" || !text(raw.title)) continue;
      const bk = { ...raw, title: text(raw.title) };
      let id = slugify(text(bk.id) || bk.title);
      while (seenBooks.has(id)) id += "-2";
      seenBooks.add(id);
      bk.id = id;
      bk.lists = asList(bk.show_on).map(listKey).filter(Boolean);
      bk.hidden = truthy(bk.hidden);
      // Download files: the "downloads" list (one per format), plus an older single "download" if present.
      bk.files = [];
      for (const d of arr(bk.downloads)) {
        const file = text(obj(d).file);
        if (file && !bk.files.some((f) => f.file === file)) bk.files.push({ file, label: text(obj(d).label) || formatName(file) });
      }
      if (text(bk.download) && !bk.files.some((f) => f.file === text(bk.download))) {
        bk.files.push({ file: text(bk.download), label: formatName(bk.download) });
      }
      bk.has_page = Boolean(text(bk.description) || bk.files.length);
      this.books.push(bk);
    }
  }

  // -- menu ------------------------------------------------------------------
  menu() {
    const top = SPECIAL_MENU.map((m) => ({ ...m, label: m.key === "blog" ? this.blogTitle() : m.label, children: [] }));
    const under = [];
    for (const pg of this.pages) {
      const where = squash(pg.menu);
      if (pg.hidden || ["", "no", "none", "notinthemenu"].includes(where)) continue;
      const raw = pg.menu_position;
      let pos = raw === "" || raw === null || raw === undefined ? 100 : Number(raw);
      if (!Number.isFinite(pos)) pos = 100;
      const item = { key: pg.slug, href: `${pg.slug}.html`, label: text(pg.menu_label) || pg.title, pos, children: [] };
      (where.includes("under") ? under : top).push(item);
    }
    top.sort((a, b) => a.pos - b.pos);
    under.sort((a, b) => a.pos - b.pos);
    const parent = top.find((t) => t.key === BOOKS_PAGE);
    if (parent) parent.children = under;
    else top.push(...under);
    return top;
  }

  header(p, current, section) {
    const cur = (key) => (key === current ? ' aria-current="page"' : key === section ? ' aria-current="true"' : "");
    const items = this.menu().map((it) => {
      if (it.children.length) {
        const subs = it.children
          .map((c) => `              <li><a href="${p}${c.href}"${cur(c.key)}>${esc(c.label)}</a></li>`)
          .join("\n");
        return `          <li class="has-sub">\n` +
          `            <a href="${p}${it.href}"${cur(it.key)}>${esc(it.label)}</a>\n` +
          `            <ul class="sub">\n${subs}\n            </ul>\n` +
          `          </li>`;
      }
      return `          <li><a href="${p}${it.href}"${cur(it.key)}>${esc(it.label)}</a></li>`;
    }).join("\n");
    const name = esc(text(this.settings.site_name) || "Sarah’s Books");
    const tagline = esc(text(this.settings.tagline));
    return `  <a class="skip-link" href="#main">Skip to content</a>

  <header class="site-header">
    <div class="wrap header-inner">
      <a class="brand" href="${p}index.html">
        <img src="${p}assets/images/logo.png" alt="" width="60" height="59">
        <span>
          <span class="brand-name">${name}</span>
          <span class="brand-tagline">${tagline}</span>
        </span>
      </a>
      <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="site-nav">Menu</button>
      <nav id="site-nav" class="site-nav" aria-label="Main">
        <ul>
${items}
        </ul>
      </nav>
    </div>
  </header>
`;
  }

  footer(p) {
    const links = this.menu().map((it) => `        <li><a href="${p}${it.href}">${esc(it.label)}</a></li>`).join("\n");
    const email = text(this.settings.email);
    const emailHtml = email ? `      <p class="footer-email"><a href="mailto:${esc(email)}">${esc(email)}</a></p>\n` : "";
    return `  <footer class="site-footer">
    <div class="wrap">
      <img src="${p}assets/images/logo.png" alt="" width="72" height="70">
      <p class="footer-tagline">${esc(text(this.settings.tagline))}</p>
      <ul class="footer-nav">
${links}
      </ul>
${emailHtml}      <p class="copyright">${esc(text(this.settings.copyright))}</p>
    </div>
  </footer>
`;
  }

  shell({ p, title, body, current, section = null, description = "", heroFonts = false, noindex = false }) {
    const name = text(this.settings.site_name) || "Sarah’s Books";
    const fullTitle = current === "home" ? name : `${title} – ${name}`;
    description = description || text(this.settings.description);
    const fonts = (FONTS_BASE + (heroFonts ? FONTS_HERO : "")).replace(/&/g, "&amp;");
    const robots = noindex ? '  <meta name="robots" content="noindex, nofollow">\n' : "";
    const kit = (this.usedSubscriberBox ? `\n  <script src="${p}assets/js/subscriber-box.js" defer></script>` : "") +
      (this.usedSignup ? '\n  <script src="https://f.convertkit.com/ckjs/ck.5.js" defer></script>' : "");
    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(fullTitle)}</title>
  <meta name="description" content="${esc(description)}">
${robots}  <link rel="icon" href="${p}assets/images/favicon-32.png" sizes="32x32" type="image/png">
  <link rel="apple-touch-icon" href="${p}assets/images/apple-touch-icon.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?${fonts}&amp;display=swap">
  <link rel="stylesheet" href="${p}assets/css/style.css">
  <script>document.documentElement.className += " js";</script>
  <script src="${p}assets/js/site.js" defer></script>${kit}
</head>
<body>
${this.header(p, current, section)}
  <main id="main">
${indent(body.replaceAll("{P}", p), 4)}
  </main>

${this.footer(p)}</body>
</html>
`;
  }

  // The home page's Recent Release section. title/label/cover/buttons come from a book or from rr itself.
  recentSection(rr, cover, label, title, buttons) {
    let quote = "";
    if (text(rr.quote)) {
      const cite = text(rr.quote_source) ? `\n          <cite>${esc(rr.quote_source)}</cite>` : "";
      quote = `        <blockquote class="verse">\n          <p>${inline(rr.quote, "{P}")}</p>${cite}\n        </blockquote>\n`;
    }
    const btns = buttons.length ? '        <div class="btn-row">\n' + buttons.join("\n") + "\n        </div>\n" : "";
    const eyebrow = label ? `        <p class="eyebrow">${esc(label)}</p>\n` : "";
    return `
<section class="section">
  <div class="wrap">
    <h2 class="section-title">${esc(text(rr.section_title) || "Recent Release")}</h2>
    <div class="feature">
${cover}
      <div>
${eyebrow}        <h3 class="feature-title">${esc(title)}</h3>
${quote}        ${markdown(rr.text, "{P}")}
${btns}      </div>
    </div>
  </div>
</section>
`;
  }

  // -- shared pieces -----------------------------------------------------------
  bookHref(bk) { return bk.has_page ? `{P}books/${bk.id}.html` : "#"; }

  cover(bk) {
    if (text(bk.cover)) {
      return `<img class="cover" src="${esc(assetUrl(bk.cover, "{P}"))}" alt="Cover of ${esc(bk.title)}" width="663" height="1024">`;
    }
    return '<div class="cover-placeholder">\n' +
      `  <span class="ph-title">${esc(bk.title)}</span>\n` +
      `  <span class="ph-author">${esc(text(this.settings.author) || "Sarah Buitendyk")}</span>\n` +
      '  <span class="ph-note">Cover coming soon</span>\n' +
      "</div>";
  }

  secondButton(bk) {
    if (bk.files.length === 1) {
      return `<a class="btn" href="${esc(assetUrl(bk.files[0].file, "{P}"))}" download>Download</a>`;
    }
    if (bk.files.length > 1) return `<a class="btn" href="${this.bookHref(bk)}">Download</a>`;
    if (truthy(bk.hide_buy)) return ""; // Sarah turned the Buy the book button off for this book
    const buy = linkUrl(bk.buy, "{P}") || "#";
    return `<a class="btn" href="${esc(buy)}">Buy the book</a>`;
  }

  // opts.noDownloads: leave out the Download button (readers download from the story's own page).
  bookCard(bk, opts = {}) {
    const learn = this.bookHref(bk);
    let cover = this.cover(bk);
    if (learn !== "#") cover = `<a class="cover-link" href="${learn}">\n${indent(cover, 2)}\n</a>`;
    const parts = ['<article class="book-card">', indent(cover, 2), `  <h3>${esc(bk.title)}</h3>`];
    if (text(bk.label)) parts.push(`  <p class="book-meta">${esc(bk.label)}</p>`);
    if (text(bk.card_text)) parts.push(`  <p>${inline(bk.card_text, "{P}")}</p>`);
    const button = opts.noDownloads && bk.files.length ? "" : this.secondButton(bk);
    const second = button ? `    ${button}` : "";
    parts.push('  <div class="btn-row">',
      `    <a class="btn btn-outline" href="${learn}">Learn more</a>`,
      ...(second ? [second] : []),
      "  </div>", "</article>");
    return parts.join("\n");
  }

  bookGrid(key, opts = {}) {
    const shown = this.books.filter((b) => b.lists.includes(key));
    if (!shown.length) return '<p class="coming-soon">Coming soon…</p>';
    return '<div class="book-grid">\n' + indent(shown.map((b) => this.bookCard(b, opts)).join("\n\n"), 2) + "\n</div>";
  }

  // ---------------------------------------------------------------- newsletter (Kit)
  // The sign-up form keeps Kit's own markup and script (ck.5.js), so Kit's success message
  // and "already subscribed" message work as set up in Kit; the site's CSS styles it.
  signupBox({ heading = true } = {}) {
    const n = this.newsletter;
    const formId = text(n.kit_form_id).replace(/\D/g, "");
    const uid = text(n.kit_uid).replace(/[^a-z0-9]/gi, "");
    if (!formId || !uid) return "";
    this.usedSignup = true;
    const options = {
      settings: {
        after_subscribe: { action: "message", success_message: text(n.success_message) || "Thank you for signing up.", redirect_url: "" },
        analytics: { google: null, fathom: null, facebook: null, segment: null, pinterest: null, sparkloop: null, googletagmanager: null },
        modal: { trigger: "timer", scroll_percentage: null, timer: 5, devices: "all", show_once_every: 15 },
        powered_by: { show: true, url: "https://kit.com/features/forms?utm_campaign=poweredby&utm_content=form&utm_medium=referral&utm_source=dynamic" },
        recaptcha: { enabled: false },
        // Kit puts this message in with innerHTML, so it is escaped here.
        return_visitor: text(n.subscribed_message)
          ? { action: "custom_content", custom_content: esc(text(n.subscribed_message)) }
          : { action: "show", custom_content: "" },
        slide_in: { display_in: "bottom_right", trigger: "timer", scroll_percentage: null, timer: 5, devices: "all", show_once_every: 15 },
        sticky_bar: { display_in: "top", trigger: "timer", scroll_percentage: null, timer: 5, devices: "all", show_once_every: 15 },
      },
      version: "5",
    };
    const parts = ['<div class="signup">'];
    if (text(n.picture)) parts.push(`  <img class="signup-picture" src="${esc(assetUrl(n.picture, "{P}"))}" alt="" width="349" height="303">`);
    if (heading && text(n.heading)) parts.push(`  <h2 class="signup-heading">${esc(n.heading)}</h2>`);
    if (text(n.text)) parts.push(`  <div class="signup-text">${markdown(n.text, "{P}")}</div>`);
    parts.push(
      `  <form action="https://app.kit.com/forms/${formId}/subscriptions" class="seva-form formkit-form signup-form" method="post" ` +
      `data-sv-form="${formId}" data-uid="${uid}" data-format="inline" data-version="5" data-options="${esc(JSON.stringify(options))}">`,
      '    <ul class="formkit-alert formkit-alert-error" data-element="errors" data-group="alert"></ul>',
      '    <div data-element="fields" class="seva-fields formkit-fields">',
      `      <div class="formkit-field"><input class="formkit-input" name="email_address" type="email" required autocomplete="email" aria-label="Email address" placeholder="${esc(text(n.placeholder) || "Email Address")}"></div>`,
      `      <button data-element="submit" class="formkit-submit"><span class="formkit-spinner"><span></span><span></span><span></span></span><span class="formkit-label">${esc(text(n.button) || "Subscribe")}</span></button>`,
      "    </div>",
      text(n.small_print) ? `    <p class="formkit-guarantee" data-element="guarantee">${esc(n.small_print)}</p>` : "",
      '    <p class="formkit-powered-by-convertkit-container"><a href="https://kit.com/features/forms?utm_campaign=poweredby&amp;utm_content=form&amp;utm_medium=referral&amp;utm_source=dynamic" data-element="powered-by" class="formkit-powered-by-convertkit" target="_blank" rel="nofollow noopener">Built with Kit</a></p>',
      "  </form>",
      "</div>");
    return parts.filter(Boolean).join("\n");
  }

  subscriberPassword() { return text(this.newsletter.subscriber_password); }

  // Shown instead of a "Subscribers only" page or story until the subscriber password is entered.
  lockedView(title, eyebrow, pathname, error) {
    const n = this.newsletter;
    const message = markdown(text(n.locked_message) || "This page is for newsletter subscribers. Please enter the subscriber password from your newsletter email.", "{P}");
    const form = this.subscriberPassword()
      ? `<form class="lock-form" method="post" action="{P}subscribers/unlock">
    <input type="hidden" name="next" value="${esc(pathname)}">
    <label for="sub-password">Subscriber password</label>
    <div class="lock-row">
      <input id="sub-password" name="password" type="password" autocomplete="current-password" required>
      <button type="submit" class="btn">Open</button>
    </div>
  </form>`
      : '<p class="coming-soon">This page isn’t open yet.</p>';
    const err = error ? `\n  <p class="lock-error" role="alert">${esc(error)}</p>` : "";
    const signup = this.signupBox();
    return this.pageHero(title, eyebrow) + `

<section class="section">
  <div class="wrap">
    <div class="lock">
      ${message}${err}
      ${form}
    </div>${signup ? "\n" + indent(`<div class="lock-signup">\n${indent(signup, 2)}\n</div>`, 4) : ""}
  </div>
</section>
`;
  }

  // The page the "Already a subscriber?" box opens (set under Newsletter; a page's web address name).
  subscriberPage() {
    const want = slugify(text(this.newsletter.subscriber_page));
    return this.pages.find((pg) => pg.slug === want) || this.pages.find((pg) => truthy(pg.subscribers_only)) || null;
  }

  // "Already a subscriber?" box for public pages. A subscriber who already entered the password gets a button instead.
  unlockBox(currentPath, opts = {}) {
    const target = this.subscriberPage();
    if (!target || !this.subscriberPassword()) return "";
    const href = `{P}${target.slug}.html`;
    const prompt = markdown(text(this.newsletter.unlock_prompt) || "Already a subscriber? Enter the subscriber password from your newsletter email to read the stories.", "{P}");
    if (opts.subscriber) {
      return `<div class="lock lock-public">\n  <div class="btn-row btn-row-center"><a class="btn" href="${href}">Open the subscriber stories</a></div>\n</div>`;
    }
    const err = opts.error ? `\n  <p class="lock-error" role="alert">${esc(opts.error)}</p>` : "";
    return `<div class="lock lock-public">
  ${prompt}${err}
  <form class="lock-form" method="post" action="{P}subscribers/unlock">
    <input type="hidden" name="next" value="/${esc(target.slug)}.html">
    <input type="hidden" name="back" value="${esc(currentPath)}">
    <label for="sub-password">Subscriber password</label>
    <div class="lock-row">
      <input id="sub-password" name="password" type="password" autocomplete="current-password" required>
      <button type="submit" class="btn">Open</button>
    </div>
  </form>
</div>`;
  }

  // Downloads of "Subscribers only" books (e.g. "assets/downloads/words-of-love.docx" or "files/x.pdf").
  isProtectedFile(pathname) {
    const want = String(pathname || "").replace(/^\/+/, "");
    return this.books.some((b) => truthy(b.subscribers_only) && b.files.some((f) => f.file.replace(/^\/+/, "") === want));
  }

  // The book a download file belongs to.
  bookForFile(pathname) {
    const want = String(pathname || "").replace(/^\/+/, "");
    return this.books.find((b) => b.files.some((f) => f.file.replace(/^\/+/, "") === want)) || null;
  }

  // side: something to show beside the title and lede (a TRI-SARAH-TOPS pick's dinosaur).
  pageHero(title, eyebrow = "", lede = "", side = "") {
    const parts = ['<section class="page-hero">', '  <div class="wrap">'];
    if (text(eyebrow)) parts.push(`    <p class="eyebrow">${esc(eyebrow)}</p>`);
    const words = [`<h1>${esc(title)}</h1>`];
    if (text(lede)) words.push(`<p class="lede">${inline(lede, "{P}")}</p>`);
    if (side) parts.push('    <div class="hero-side">', '      <div class="hero-words">', ...words.map((w) => "        " + w), "      </div>", `      ${side}`, "    </div>");
    else parts.push(...words.map((w) => "    " + w));
    parts.push("  </div>", "</section>");
    return parts.join("\n");
  }

  // -- pages -------------------------------------------------------------------
  home_(p) {
    const h = this.home;
    const rr = obj(h.recent_release);
    const ab = obj(h.about);
    const hero = obj(h.hero);

    // Recent Release can follow a book (rr.book = its id): the title, label, cover and buttons then come
    // from the book, and only the heading, verse and text are the Recent Release's own words.
    const pick = text(rr.book) ? this.books.find((b) => b.id === slugify(text(rr.book)) && !b.hidden) || null : null;
    let recent = "";
    if (pick) {
      const learn = this.bookHref(pick);
      const media = learn !== "#" ? `a class="feature-media" href="${learn}"` : 'div class="feature-media"';
      const cover = `      <${media}>\n${indent(this.cover(pick), 8)}\n      </${media.split(" ")[0]}>`;
      const second = this.secondButton(pick);
      const buttons = [`          <a class="btn btn-outline" href="${learn}">Learn more</a>`, ...(second ? [`          ${second}`] : [])];
      recent = this.recentSection(rr, cover, text(pick.label), pick.title, buttons);
    } else if (text(rr.title)) {
      let cover = "";
      if (text(rr.cover)) {
        const img = `<img class="cover" src="${esc(assetUrl(rr.cover, "{P}"))}" alt="Cover of ${esc(rr.title)}" width="663" height="1024">`;
        const learn = linkUrl(rr.learn_more, "{P}");
        cover = learn
          ? `      <a class="feature-media" href="${esc(learn)}">\n        ${img}\n      </a>`
          : `      <div class="feature-media">\n        ${img}\n      </div>`;
      }
      const buttons = [];
      if (text(rr.learn_more)) buttons.push(`          <a class="btn btn-outline" href="${esc(linkUrl(rr.learn_more, "{P}"))}">Learn more</a>`);
      if (text(rr.buy)) buttons.push(`          <a class="btn" href="${esc(linkUrl(rr.buy, "{P}"))}">Buy the book</a>`);
      recent = this.recentSection(rr, cover, text(rr.label), text(rr.title), buttons);
    }

    let about = "";
    if (text(ab.text)) {
      let photo = "";
      if (text(ab.photo)) {
        photo = `      <div class="feature-media">\n        <img class="portrait" src="${esc(assetUrl(ab.photo, "{P}"))}" ` +
          `alt="${esc(text(ab.photo_description) || "Sarah Buitendyk")}" width="645" height="883">\n      </div>\n`;
      }
      const layout = photo ? "feature feature-reverse" : "prose prose-center";
      about = `
<section class="section section-alt">
  <div class="wrap">
    <h2 class="section-title">${esc(text(ab.section_title) || "About Me")}</h2>
    <div class="${layout}">
${photo}      <div class="prose">
${indent(markdown(ab.text, "{P}"), 8)}
      </div>
    </div>
  </div>
</section>
`;
    }

    const cols = [];
    for (const k of ["reviews", "newsletter"]) {
      const blk = obj(h[k]);
      if (text(blk.title)) {
        const words = text(blk.text) ? `        <div class="coming-soon">${markdown(blk.text, "{P}")}</div>\n` : "";
        const form = k === "newsletter" && truthy(blk.show_signup) ? this.signupBox({ heading: false }) : "";
        cols.push(`      <div>\n        <h2 class="section-title">${esc(blk.title)}</h2>\n${words}` +
          (form ? indent(form, 8) + "\n" : "") + "      </div>");
      }
    }
    const extra = cols.length
      ? '\n<section class="section">\n  <div class="wrap">\n    <div class="two-col">\n' + cols.join("\n") + "\n    </div>\n  </div>\n</section>\n"
      : "";

    const middleWords = text(hero.middle).split(/\s+/).filter(Boolean)
      .map((w) => `        <span class="g-epic">${esc(w)}</span>`).join("\n");
    const body = `<section class="hero" aria-labelledby="hero-title">
  <div class="wrap">
    <p class="hero-welcome">${esc(text(hero.welcome))}</p>
    <h1 class="hero-genres" id="hero-title">
      <span class="g-romance">${esc(text(hero.left))}</span>
      <span class="g-middle">
${middleWords}
        <span class="g-and">${esc(text(hero.middle_small))}</span>
      </span>
      <span class="g-suspense">${esc(text(hero.right))}</span>
    </h1>
  </div>
</section>
${recent}${about}${extra}`;
    return this.shell({ p, title: "Home", body, current: "home", heroFonts: true });
  }

  contact_(p) {
    const c = this.contact;
    const email = text(this.settings.email);
    const note = text(c.note) ? `    <div class="callout">\n      ${markdown(c.note, "{P}")}\n    </div>\n` : "";
    const button = text(c.button_label);
    const btn = button && email
      ? `    <div class="btn-row btn-row-center">\n      <a class="btn" href="mailto:${esc(email)}">${esc(button)}</a>\n    </div>\n`
      : "";
    const direct = email
      ? `    <p class="contact-direct">${inline(c.direct_text, "{P}")}<br>\n      <a class="email-big" href="mailto:${esc(email)}">${esc(email)}</a></p>\n`
      : "";
    const heading = text(c.heading) ? `    <h2 class="section-title">${esc(c.heading)}</h2>\n` : "";
    const signup = truthy(c.show_signup) ? this.signupBox() : "";
    const top = signup ? indent(`<div class="contact-signup">\n${indent(signup, 2)}\n</div>`, 4) + "\n" : "";
    const title = text(c.title) || "Contact";
    const body = this.pageHero(title) + `

<section class="section">
  <div class="wrap wrap-narrow center">
${note}${top}${heading}    ${markdown(c.text, "{P}")}
${btn}${direct}  </div>
</section>
`;
    return this.shell({ p, title, body, current: "contact", description: text(c.description) });
  }

  progress_(p) {
    const pr = Array.isArray(this.progress) ? { items: this.progress } : obj(this.progress);
    const cards = [];
    for (const it of arr(pr.items)) {
      if (!it || typeof it !== "object" || !text(it.title)) continue;
      const link = linkUrl(it.link, "{P}");
      const title = link ? `<a href="${esc(link)}">${esc(it.title)}</a>` : esc(it.title);
      let bar = "";
      if (truthy(it.show_bar)) {
        let pct = Number(it.percent || 0);
        if (!Number.isFinite(pct)) pct = 0;
        pct = Math.max(0, Math.min(100, pct));
        bar = `\n  <div class="progress" style="--percent: ${pct}" aria-hidden="true"><div class="progress-fill"></div></div>`;
      }
      cards.push(`<article class="wip">\n  <h3>${title}</h3>\n  ${markdown(it.text, "{P}")}${bar}\n</article>`);
    }
    const listing = cards.length
      ? '<div class="wip-list">\n' + indent(cards.join("\n\n"), 2) + "\n</div>"
      : '<p class="coming-soon">Coming soon…</p>';
    const title = text(pr.title) || "In Progress";
    const body = this.pageHero(title, text(pr.eyebrow)) + `

<section class="section">
  <div class="wrap">
${indent(listing, 4)}
  </div>
</section>
`;
    return this.shell({ p, title, body, current: "in-progress", description: text(pr.description) });
  }

  // -- blog posts and book reviews ----------------------------------------------

  // Five stars filled up to the rating (part stars too, e.g. 3.8; 0 is five empty stars); "" when there's no
  // rating, so it's left off. The Content and Personal Ratings work the same way.
  stars(value, label) {
    const r = rating(value);
    if (r === null) return "";
    const id = `stars-${++this.starCount}`;
    const at = ((Math.floor(r) * 26 + starFill(r % 1)) / 128).toFixed(4);
    const words = `${label}: ${ratingWords(r)} out of 5`;
    return `<svg class="stars" viewBox="0 0 128 24" width="112" height="21" role="img" aria-label="${esc(words)}">` +
      `<title>${esc(words)}</title><defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="128" y2="0">` +
      `<stop offset="${at}" class="star-on"/><stop offset="${at}" class="star-off"/></linearGradient></defs>` +
      `<path d="${STARS_PATH}" fill="url(#${id})"/></svg>`;
  }

  ratings(post, { notes = false } = {}) {
    const rows = [];
    const content = this.stars(post.content_rating, "Content Rating");
    const contentNotes = notes ? text(post.content_notes).split(/\r?\n/).map((l) => inline(l.trim(), "{P}")).filter(Boolean) : [];
    if (content || contentNotes.length) {
      rows.push('<div class="rating">\n  <dt>Content Rating</dt>\n' +
        `  <dd>${content}${contentNotes.length ? `\n    <p class="rating-notes">${contentNotes.join("<br>\n")}</p>` : ""}</dd>\n</div>`);
    }
    // On the review's own page the Personal Rating's number is under its stars (e.g. 4.75), like the Content
    // Rating's notes. With no Personal Rating it's left off (like the Content Rating); 0 shows five empty stars.
    const personal = this.stars(post.personal_rating, "Personal Rating");
    const pr = rating(post.personal_rating);
    const number = notes && pr !== null ? ratingNumber(pr) : "";
    if (personal) {
      rows.push('<div class="rating">\n  <dt>Personal Rating</dt>\n' +
        `  <dd>${personal}${number ? `\n    <p class="rating-notes">${number}</p>` : ""}</dd>\n</div>`);
    }
    // Info (age group, genre and Faith) is under the ratings on the review's own page.
    // (The old "Youth Appropriate" line is no longer shown: it repeated the age group.)
    const tagLine = (one, many, names) => (names.length ? `${names.length > 1 ? many : one}: ${names.map(esc).join(", ")}` : "");
    const info = notes ? [
      tagLine("Age group", "Age groups", post.ageTags || []),
      tagLine("Genre", "Genres", post.genreTags || []),
      text(post.faith) ? `Faith: ${inline(text(post.faith), "{P}")}` : "",
    ].filter(Boolean) : [];
    if (info.length) rows.push(`<div class="rating rating-info">\n  <dt>Info</dt>\n  <dd><p class="rating-notes">${info.join("<br>\n")}</p></dd>\n</div>`);
    return rows.length ? `<dl class="ratings">\n${indent(rows.join("\n"), 2)}\n</dl>` : "";
  }

  // A book's cover, or a movie's or show's poster; without a picture, a dark cover with the title.
  reviewCover(post, lazy) {
    if (text(post.cover)) {
      return `<img class="cover" src="${esc(assetUrl(post.cover, "{P}"))}" alt="${post.screen ? "Poster for" : "Cover of"} ${esc(post.title)}" width="663" height="1024"${lazy ? ' loading="lazy" decoding="async"' : ""}>`;
    }
    const under = post.screen ? text(post.year) : text(post.author);
    return '<div class="cover-placeholder">\n' + `  <span class="ph-title">${esc(post.title)}</span>\n` +
      (under ? `  <span class="ph-author">${esc(under)}</span>\n` : "") + "</div>";
  }

  postCard(post, hidden) {
    const href = `{P}blog/${post.slug}.html`;
    const type = post.review ? "review" : post.screen ? "screen" : "post";
    const attrs = `class="post-card ${post.rated ? "is-review" : "is-post"}${post.screen ? " is-screen" : ""}" data-type="${type}" data-search="${esc(this.postWords(post))}"` +
      (post.ageKeys.length ? ` data-ages="${post.ageKeys.join(" ")}"` : "") + (post.genreKeys.length ? ` data-genres="${post.genreKeys.join(" ")}"` : "") +
      (post.favorite ? ' data-fav="1"' : "") + (hidden ? " hidden" : "");
    if (post.rated) {
      const byline = this.postByline(post);
      return `<li ${attrs}>\n` +
        `  <a class="cover-link" href="${href}" tabindex="-1" aria-hidden="true">\n${indent(this.reviewCover(post, true), 4)}\n  </a>\n` +
        `  <p class="post-kind">${this.postKind(post)}${post.ageTags.map((n) => " · " + esc(n)).join("")}</p>\n` +
        // A TRI-SARAH-TOPS pick has the little dinosaur to the right of its title and author.
        (post.favorite ? '  <div class="post-card-head">\n  <div class="post-card-name">\n' : "") +
        `  <h2 class="post-card-title"><a href="${href}">${esc(post.title)}</a></h2>\n` +
        (byline ? `  <p class="post-card-author">${esc(byline)}</p>\n` : "") +
        (post.favorite ? `  </div>\n  ${this.favMark(this.favLabel())}\n  </div>\n` : "") +
        ((r) => (r ? r + "\n" : ""))(this.ratings(post)) +
        `  <div class="btn-row"><a class="btn btn-outline" href="${href}" aria-label="Read more: ${esc(post.title)}">Read more</a></div>\n</li>`;
    }
    const when = niceDate(post.date);
    const excerpt = plainText(post.body, 200);
    return `<li ${attrs}>\n` +
      `  <p class="post-kind">Blog${when ? ` · <time datetime="${esc(dateKey(post.date))}">${esc(when)}</time>` : ""}</p>\n` +
      `  <h2 class="post-card-title"><a href="${href}">${esc(post.title)}</a></h2>\n` +
      (excerpt ? `  <p class="post-excerpt">${esc(excerpt)}</p>\n` : "") +
      `  <div class="btn-row"><a class="btn btn-outline" href="${href}" aria-label="Read more: ${esc(post.title)}">Read more</a></div>\n</li>`;
  }

  // The Age group and Genre lists on Blog and Reviews (each can be switched off under Page settings).
  // Only names that at least one review has ticked are offered. Readers can tick several in each list.
  // chosen: the ticked names' short forms, in the list's order (opts.age / opts.genre: one or a list, or "a,b").
  blogPicks(opts = {}) {
    const lists = [];
    const add = (param, on, names, prop, all, label) => {
      if (!truthy(on ?? true) || !names.length) return;
      const used = new Set();
      for (const post of this.posts) for (const k of post[prop]) used.add(k);
      const options = names.filter((n) => used.has(tagKey(n))).map((n) => [tagKey(n), n]);
      if (!options.length) return;
      const want = new Set([].concat(opts[param] ?? []).flatMap((v) => text(v).toLowerCase().split(",")).map((v) => v.trim()).filter(Boolean));
      lists.push({ param, prop, all, label, options, chosen: options.map(([k]) => k).filter((k) => want.has(k)) });
    };
    add("age", this.blogPage.show_ages, this.ageNames, "ageKeys", "All ages", "Age group");
    add("genre", this.blogPage.show_genres, this.genreNames, "genreKeys", "All genres", "Genre");
    return lists;
  }

  // The Blog page: every post and review as a grid, with All / Blog / Book Reviews buttons, and
  // Movie & TV Reviews when Sarah has switched that button on; then the Age group and Genre lists and the search box.
  // opts.show ("posts", "reviews" or "movies"), opts.age, opts.genre, opts.fav, opts.q and opts.page pick what's shown first;
  // site.js does the same without reloading.
  blog_(p, opts = {}) {
    const buttons = [["all", "All", "blog.html"], ["posts", "Blog", "blog.html?show=posts"], ["reviews", "Book Reviews", "blog.html?show=reviews"]];
    if (this.screenButton()) buttons.push(["movies", esc(this.screenLabel()), "blog.html?show=movies"]);
    const show = buttons.some(([key]) => key !== "all" && key === opts.show) ? opts.show : "all";
    const q = text(opts.q).toLowerCase().slice(0, 100);
    const found = (post) => !q || this.postWords(post).includes(q);
    // The age group and genre lists only apply to reviews, so they're left out (and hidden) when Blog is chosen.
    const picks = this.blogPicks(opts);
    const picked = show === "posts" ? [] : picks.filter((l) => l.chosen.length);
    // TRI-SARAH-TOPS picks only (?fav=1): for reviews, so also ignored when Blog is chosen.
    const favChoice = this.favChoice();
    const favOnly = favChoice && show !== "posts" && ["1", "on", "true", "yes"].includes(text(opts.fav).toLowerCase());
    // A review fits a list when it has any of the names ticked there (e.g. New Adult or General), and every list.
    const fits = (post) => picked.every((l) => l.chosen.some((k) => post[l.prop].includes(k))) && (!favOnly || post.favorite);
    const wanted = (post) => (show === "all" || this.postShow(post) === show) && found(post) && fits(post);
    const filtering = Boolean(q) || picked.length > 0 || favOnly;
    const filters = buttons
      .map(([key, label, href]) => `  <a class="filter-btn" href="{P}${href}" data-show="${key}"${key === show ? ' aria-current="true"' : ""}>${label}</a>`);
    const visible = this.posts.filter(wanted).length;
    // Page numbers: only the wanted cards on this page are shown. site.js does the same without reloading.
    const per = this.perPage();
    const pages = per ? Math.max(1, Math.ceil(visible / per)) : 1;
    const page = Math.min(pages, Math.max(1, Math.floor(Number(opts.page)) || 1));
    const first = (page - 1) * per;
    let n = 0;
    const onPage = (post) => {
      if (!wanted(post)) return false;
      const i = n++;
      return !per || (i >= first && i < first + per);
    };
    const parts = [];
    if (this.posts.length) {
      // Without JavaScript this is an ordinary form (Enter sends it); site.js filters as you type or choose.
      // Each list is a button that folds out tick boxes, so several can be chosen. "All ages" / "All genres" at
      // the top clears the ticks (with JavaScript; it isn't sent with the form).
      const lists = picks.map((l) => {
        const names = l.options.filter(([k]) => l.chosen.includes(k)).map(([, name]) => esc(name));
        return `  <details class="post-pick${names.length ? " is-chosen" : ""}" data-param="${l.param}" data-all-text="${l.all}"${show === "posts" ? " hidden" : ""}>\n` +
          `    <summary><span class="visually-hidden">${l.label}: </span><span class="post-pick-text">${names.length ? names.join(", ") : l.all}</span></summary>\n` +
          `    <div class="post-pick-list" role="group" aria-label="${l.label}">\n` +
          `      <label class="post-pick-all"><input type="checkbox" data-all${names.length ? "" : " checked"}><span>${l.all}</span></label>\n` +
          l.options.map(([k, name]) => `      <label><input type="checkbox" name="${l.param}" value="${k}"${l.chosen.includes(k) ? " checked" : ""}><span>${esc(name)}</span></label>`).join("\n") +
          "\n    </div>\n  </details>\n";
      }).join("") +
        (favChoice ? `  <label class="post-fav"${show === "posts" ? " hidden" : ""}><input type="checkbox" name="fav" value="1"${favOnly ? " checked" : ""}>` +
          `${this.favMark()}<span>${esc(this.favLabel())}</span></label>\n` : "");
      const search = `<form class="post-search" action="{P}blog.html" method="get" role="search">\n` +
        (show !== "all" ? `  <input type="hidden" name="show" value="${show}">\n` : "") + lists +
        `  <input type="search" name="q" value="${esc(opts.q || "")}" placeholder="Search" aria-label="Search by title or author">\n` +
        '  <noscript><button type="submit" class="btn btn-outline">Search</button></noscript>\n</form>';
      parts.push('<div class="post-tools">\n<nav class="post-filter" aria-label="Show">\n' + filters.join("\n") + "\n</nav>\n" + search + "\n</div>");
      // A button to the rating system page: with the reviews, but not when only blog posts are shown.
      if (this.hasRatingPage()) {
        parts.push(`<p class="rating-system-link" id="rating-system-link"${show === "posts" ? " hidden" : ""}><a class="btn" href="{P}ratings.html">${esc(this.ratingTitle())}</a></p>`);
      }
      // Sarah's line about getting emails when she posts a book review: with All and Book Reviews only.
      const follow = markdown(this.blogPage.follow_text, "{P}");
      if (follow) parts.push(`<div class="review-follow" id="review-follow"${show === "all" || show === "reviews" ? "" : " hidden"}>\n${indent(follow, 2)}\n</div>`);
      // (Not indented: with 160 reviews that would be most of the work of building this page.)
      parts.push(`<ul class="post-grid" data-per-page="${per}">\n` + this.posts.map((post) => this.postCard(post, !onPage(post))).join("\n") + "\n</ul>");
      const chosen = Object.fromEntries(picked.map((l) => [l.param, l.chosen]));
      parts.push(pager(page, pages, (n) => "{P}blog.html" + query({ show: show === "all" ? "" : show, age: chosen.age, genre: chosen.genre, fav: favOnly ? "1" : "", q, page: n > 1 ? n : "" })));
    }
    parts.push(`<p class="coming-soon post-empty"${visible || filtering ? " hidden" : ""}>Coming soon…</p>`);
    parts.push(`<p class="post-none"${filtering && !visible ? "" : " hidden"}>Nothing matches your search.</p>`);
    const body = this.pageHero(this.blogTitle()) + `

<section class="section">
  <div class="wrap">
${parts.join("\n")}
  </div>
</section>
`;
    return this.shell({ p, title: this.blogTitle(), body, current: "blog", description: "News, writing updates and book reviews from author Sarah Buitendyk." });
  }

  // The rating system page: Sarah's explanation of her Content and Personal ratings.
  ratings_(p) {
    const back = `<p class="post-back"><a class="back-link" href="{P}blog.html?show=reviews">← Back to ${esc(this.blogTitle())}</a></p>`;
    const body = this.pageHero(this.ratingTitle(), this.blogTitle()) + `

<section class="section">
  <div class="wrap">
    <div class="prose rating-system">
${indent(markdown(this.blogPage.reviews_intro, "{P}"), 6)}
    </div>
${indent(back, 4)}
  </div>
</section>
`;
    return this.shell({ p, title: this.ratingTitle(), body, current: "blog", description: plainText(this.blogPage.reviews_intro, 155) });
  }

  // One blog post or book review on its own page.
  post_(post, p, opts = {}) {
    const when = niceDate(post.date);
    const date = when ? `<p class="post-date"><time datetime="${esc(dateKey(post.date))}">${esc(when)}</time></p>` : "";
    const content = post.rated ? this.reviewText(post) : markdown(post.body, "{P}");
    const backTo = post.review ? "?show=reviews" : post.screen && this.screenButton() ? "?show=movies" : "";
    const back = `<p class="post-back"><a class="back-link" href="{P}blog.html${backTo}">← Back to ${esc(this.blogTitle())}</a></p>`;
    let inner;
    if (post.rated) {
      const find = linkUrl(post.find_link, "{P}");
      // The line about the rating system shows under the Info on reviews that have ratings or Info.
      const rated = ["content_rating", "personal_rating", "content_notes", "faith"].some((k) => text(post[k])) ||
        post.ageTags.length > 0 || post.genreTags.length > 0;
      const help = rated && text(this.blogPage.rating_help) && this.hasRatingPage()
        ? `<p class="rating-help"><a href="{P}ratings.html">${esc(smartQuotes(text(this.blogPage.rating_help)))}</a></p>` : "";
      const details = [date, this.ratings(post, { notes: true }), help,
        find ? `<div class="btn-row"><a class="btn" href="${esc(find)}">${post.screen ? "Where to watch" : "Where to find the book"}</a></div>` : ""].filter(Boolean).join("\n");
      // Cover (or poster) on the left; date, ratings, the link and then the review on the right (like a book's page).
      inner = '<div class="feature review-head">\n' +
        `  <div class="feature-media">\n${indent(this.reviewCover(post, false), 4)}\n  </div>\n` +
        '  <div class="review-main">\n' +
        `    <div class="review-details">\n${indent(details, 6)}\n    </div>\n` +
        (content ? `    <div class="prose review-body">\n${indent(content, 6)}\n    </div>\n` : "") +
        `${indent(back, 4)}\n  </div>\n</div>`;
    } else {
      inner = `<div class="prose post-body">\n${indent([date, content].filter(Boolean).join("\n"), 2)}\n</div>\n` + back;
    }
    const lede = esc(this.postByline(post));
    const comments = this.commentsSection(post, opts.comments);
    const body = this.pageHero(post.title, this.postKind(post), lede, post.favorite ? this.favMark(this.favLabel()) : "") + `

<section class="section">
  <div class="wrap">
${indent(inner, 4)}
  </div>
</section>
${comments}`;
    const words = post.rated ? ["body", ...REVIEW_PARTS.map(([k]) => k)].map((k) => text(post[k])).filter(Boolean).join("\n\n") : post.body;
    return this.shell({ p, title: post.title, body, current: "blog", description: plainText(words, 155) });
  }

  // A review's text: any older text first (from before reviews had a Synopsis and Thoughts, shown with no
  // heading), then the Synopsis and the Thoughts, each under its heading. An empty part, heading and all, is left out.
  reviewText(post) {
    // (A box with nothing but empty lines counts as empty.)
    const filled = (html) => /<img\b/i.test(html) || html.replace(/<[^>]*>|&nbsp;|\s/g, "") !== "";
    const parts = REVIEW_PARTS.map(([key, label]) => {
      const md = markdown(post[key], "{P}");
      return filled(md) ? `<h2 class="review-part">${label}:</h2>\n${md}` : "";
    });
    const before = markdown(post.body, "{P}");
    return [filled(before) ? before : "", ...parts].filter(Boolean).join("\n");
  }

  // Readers' comments under a post or review, then the form to leave one.
  // c (from functions/[[path]].js, only when the site has the comments database):
  //   { list: approved comments, token: the form's signed time, notice: "waiting" | "shown", error, draft: { name, body } }
  commentsSection(post, c) {
    if (!c || !this.commentsAllowed(post)) return "";
    const s = this.commentSettings;
    const list = arr(c.list).filter((cm) => cm && text(cm.name) && text(cm.body));
    const author = text(this.settings.author) || "Sarah Buitendyk";
    const items = list.map((cm) => {
      const date = niceDate(text(cm.created).slice(0, 10));
      const meta = `<p class="comment-meta"><span class="comment-name">${esc(cm.name)}</span>` +
        (date ? ` <time class="comment-time" datetime="${esc(cm.created)}">${esc(date)}</time>` : "") + "</p>";
      const reply = text(cm.reply) ? `\n  <div class="comment-reply">\n    <p class="comment-meta"><span class="comment-name">Reply from ${esc(author)}</span></p>\n` +
        `    <div class="comment-text">\n${indent(plainParagraphs(cm.reply), 6)}\n    </div>\n  </div>` : "";
      return `<li class="comment" id="comment-${Number(cm.id) || 0}">\n  ${meta}\n  <div class="comment-text">\n${indent(plainParagraphs(cm.body), 4)}\n  </div>${reply}\n</li>`;
    });
    const heading = text(s.heading) || "Comments";
    const parts = [`<h2 class="section-title" id="comments-title">${esc(heading)}${list.length ? ` <span class="comment-count">(${list.length})</span>` : ""}</h2>`];
    const notice = c.notice === "waiting" ? text(s.waiting_message) || "Thank you! Your comment will show here once it has been approved."
      : c.notice === "shown" ? text(s.posted_message) || "Thank you for your comment!" : "";
    if (notice && !c.error) parts.push(`<p class="comment-notice" role="status">${esc(notice)}</p>`);
    if (items.length) parts.push(`<ol class="comment-list">\n${indent(items.join("\n"), 2)}\n</ol>`);
    // What was typed comes back after a mistake. (Line breaks as &#10;, so indenting the page can't change it.)
    const draft = obj(c.draft);
    const intro = text(s.intro) ? `\n  <p class="comment-intro">${inline(text(s.intro), "{P}")}</p>` : "";
    parts.push(`<form class="comment-form" method="post" action="{P}comments/new">
  <h3 class="comment-form-title">Leave a comment</h3>${intro}
  <input type="hidden" name="slug" value="${esc(post.slug)}">
  <input type="hidden" name="t" value="${esc(text(c.token))}">
  <p class="comment-hp" aria-hidden="true"><label>Leave this box empty <input type="text" name="website" tabindex="-1" autocomplete="off"></label></p>
  <div class="comment-field">
    <label for="comment-name">Your name</label>
    <input id="comment-name" name="name" type="text" maxlength="60" required autocomplete="name" value="${esc(text(draft.name))}">
  </div>
  <div class="comment-field">
    <label for="comment-body">Your comment</label>
    <textarea id="comment-body" name="body" rows="6" maxlength="3000" required>${esc(text(draft.body)).replace(/\r?\n/g, "&#10;")}</textarea>
  </div>${c.error ? `\n  <p class="comment-error" role="alert">${esc(c.error)}</p>` : ""}
  <div class="btn-row"><button type="submit" class="btn">Post comment</button></div>${this.approveFirst() ? '\n  <p class="comment-small">Comments show here once they’ve been approved.</p>' : ""}
</form>`);
    return `
<section class="section section-alt comments" id="comments" aria-labelledby="comments-title">
  <div class="wrap">
    <div class="comments-inner">
${indent(parts.join("\n"), 6)}
    </div>
  </div>
</section>
`;
  }

  page_(pg, p, opts = {}) {
    const section = squash(pg.menu).includes("under") ? BOOKS_PAGE : null;
    if (truthy(pg.subscribers_only) && !opts.subscriber) {
      return this.shell({ p, title: pg.title, body: this.lockedView(pg.title, text(pg.eyebrow), opts.pathname, opts.error),
        current: pg.slug, section, description: text(pg.description), noindex: true });
    }
    const parts = [this.pageHero(pg.title, text(pg.eyebrow), text(pg.intro))];
    const key = squash(pg.book_list) === "own" ? pageListKey(pg) : text(pg.book_list) ? listKey(pg.book_list) : null;
    const bodyMd = text(pg.body);
    if (bodyMd || text(pg.photo)) {
      const content = markdown(bodyMd, "{P}");
      let inner;
      if (text(pg.photo)) {
        inner = '<div class="feature">\n  <div class="feature-media">\n' +
          `    <img class="portrait" src="${esc(assetUrl(pg.photo, "{P}"))}" alt="${esc(text(pg.photo_description) || pg.title)}">\n  </div>\n` +
          `  <div class="prose">\n${indent(content, 4)}\n  </div>\n</div>`;
      } else if (truthy(pg.centered)) {
        inner = `<div class="prose prose-center center">\n${indent(content, 2)}\n</div>`;
      } else {
        inner = `<div class="prose prose-center">\n${indent(content, 2)}\n</div>`;
      }
      parts.push(`\n<section class="section">\n  <div class="wrap">\n${indent(inner, 4)}\n  </div>\n</section>`);
    }
    // "Already a subscriber?" password box comes before the sign-up form.
    if (truthy(pg.unlock_box)) {
      const box = this.unlockBox(opts.pathname, opts);
      // The password box is only for people who signed up (Kit remembers that on their device), so it
      // starts hidden and subscriber-box.js shows it. It stays visible after a wrong try, and people who
      // already entered the password get the "Open the subscriber stories" button instead.
      const startHidden = box && !opts.subscriber && !opts.error;
      if (startHidden) this.usedSubscriberBox = true;
      if (box) parts.push(`\n<section class="section section-unlock"${startHidden ? " data-subscriber-box hidden" : ""}>\n  <div class="wrap">\n${indent(box, 4)}\n  </div>\n</section>`);
    }
    if (truthy(pg.signup)) {
      const signup = this.signupBox();
      if (signup) parts.push(`\n<section class="section section-signup">\n  <div class="wrap">\n${indent(signup, 4)}\n  </div>\n</section>`);
    }
    if (key) {
      const heading = text(pg.book_list_heading);
      const alt = bodyMd ? " section-alt" : "";
      const head = heading ? `    <h2 class="section-title">${esc(heading)}</h2>\n` : "";
      parts.push(`\n<section class="section${alt}">\n  <div class="wrap">\n${head}${indent(this.bookGrid(key, { noDownloads: truthy(pg.hide_card_downloads) }), 4)}\n  </div>\n</section>`);
    }
    return this.shell({ p, title: pg.title, body: parts.join("\n") + "\n", current: pg.slug, section,
      description: text(pg.description), noindex: pg.hidden });
  }

  book_(bk, p, opts = {}) {
    if (truthy(bk.subscribers_only) && !opts.subscriber) {
      return this.shell({ p, title: bk.title, body: this.lockedView(bk.title, text(bk.label), opts.pathname, opts.error),
        current: `book-${bk.id}`, section: BOOKS_PAGE, noindex: true });
    }
    let cover = this.cover(bk);
    const buy = linkUrl(bk.buy, "{P}");
    cover = buy && !bk.files.length && !truthy(bk.hide_buy)
      ? `<a class="feature-media" href="${esc(buy)}">\n${indent(cover, 2)}\n</a>`
      : `<div class="feature-media">\n${indent(cover, 2)}\n</div>`;
    const content = markdown(bk.description, "{P}") || '<p class="coming-soon">More about this book coming soon…</p>';
    let extra = "";
    if (bk.files.length) {
      // Older content has no heading field: keep Sarah's original "Docs Download:" there.
      const heading = bk.download_heading === undefined ? "Docs Download:" : text(bk.download_heading);
      if (heading) extra += `\n<h2>${esc(heading)}</h2>`;
      extra += '\n<div class="downloads">';
      for (const f of bk.files) {
        extra += '\n  <div class="download">\n' +
          `    <span class="download-name">${esc(bk.title)} <small>${esc(f.label)}</small></span>\n` +
          `    <a class="btn" href="${esc(assetUrl(f.file, "{P}"))}" download aria-label="Download ${esc(bk.title)} as ${esc(f.label)}">Download</a>\n` +
          "  </div>";
      }
      extra += "\n</div>";
      if (text(bk.download_note)) extra += `\n<p><strong>${inline(bk.download_note, "{P}")}</strong></p>`;
    } else {
      const button = this.secondButton(bk);
      if (button) extra += `\n<div class="btn-row">\n  ${button}\n</div>`;
    }
    const body = this.pageHero(bk.title, text(bk.label)) + `

<section class="section">
  <div class="wrap">
    <div class="feature">
${indent(cover, 6)}
      <div class="prose">
${indent(content + extra, 8)}
      </div>
    </div>
  </div>
</section>
`;
    return this.shell({ p, title: bk.title, body, current: `book-${bk.id}`, section: BOOKS_PAGE,
      description: text(bk.card_text).slice(0, 200), noindex: bk.hidden });
  }

  notFound_(p) {
    const body = this.pageHero("Page not found") + `

<section class="section">
  <div class="wrap center">
    <p>Sorry, that page couldn’t be found.</p>
    <div class="btn-row btn-row-center"><a class="btn" href="{P}index.html">Go to the home page</a></div>
  </div>
</section>
`;
    return this.shell({ p, title: "Page not found", body, current: "404", noindex: true });
  }

  // -- addresses ---------------------------------------------------------------
  // Returns { status, html } for a path like "/", "/about.html", "/books/igs-1.html".
  // opts.subscriber: the visitor entered the subscriber password. opts.error: message for the lock screen.
  render(pathname, opts = {}) {
    this.usedSignup = false;
    this.usedSubscriberBox = false;
    const lockOpts = { subscriber: !!opts.subscriber, error: opts.error || "", pathname: pathname || "/" };
    let path = decodeURIComponent(pathname || "/");
    const depth = Math.max(0, path.replace(/^\/+/, "").split("/").length - 1);
    const p = "../".repeat(depth);
    path = path.replace(/^\/+/, "").replace(/\.html$/, "");
    if (path === "" || path === "index") return { status: 200, html: this.home_(p) };
    if (path === "blog") return { status: 200, html: this.blog_(p, { show: opts.show, age: opts.age, genre: opts.genre, fav: opts.fav, q: opts.q, page: opts.page }) };
    if (path === "ratings" && this.hasRatingPage()) return { status: 200, html: this.ratings_(p) };
    const pm = path.match(/^blog\/([a-z0-9-]+)$/);
    if (pm) {
      const post = this.post(pm[1]);
      if (post) return { status: 200, html: this.post_(post, p, { comments: opts.comments }) };
    }
    if (path === "contact") return { status: 200, html: this.contact_(p) };
    if (path === "in-progress") return { status: 200, html: this.progress_(p) };
    const bm = path.match(/^books\/([a-z0-9-]+)$/);
    if (bm) {
      const bk = this.books.find((b) => b.id === bm[1] && b.has_page);
      if (bk) return { status: 200, html: this.book_(bk, p, lockOpts), locked: truthy(bk.subscribers_only) };
    } else if (/^[a-z0-9-]+$/.test(path)) {
      const pg = this.pages.find((x) => x.slug === path);
      if (pg) return { status: 200, html: this.page_(pg, p, lockOpts), locked: truthy(pg.subscribers_only) || truthy(pg.unlock_box) };
    }
    return { status: 404, html: this.notFound_(p) };
  }

  // Every address on the site, for the static copy used by previews.
  allPaths() {
    return ["index.html", "blog.html", "contact.html", "in-progress.html",
      ...this.pages.map((pg) => `${pg.slug}.html`),
      ...this.books.filter((b) => b.has_page).map((b) => `books/${b.id}.html`),
      ...this.posts.map((post) => `blog/${post.slug}.html`),
      ...(this.hasRatingPage() ? ["ratings.html"] : [])];
  }
}
