// "Copy for Reader's Cove": a book review or a movie/TV show review laid out like Sarah's old Reader's Cove
// posts (the cover, then the ratings and Info, then her review), ready to paste into a new WordPress post.
// Nothing is sent anywhere: it only goes on the clipboard, when Sarah presses the button.
import { esc, text, inline, markdown, smartQuotes, assetUrl } from "./markdown.js";
import { tagNames, tagsOf } from "./tags.js";

// 0–5 in halves, or null (the same rule as the website's stars).
function rating(v) {
  if (v === null || v === undefined || String(v).trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(5, Math.max(0, Math.round(n * 2) / 2)) : null;
}
// Her old posts wrote ratings as numbers: "4.5", "5".
const number = (r) => (r % 1 ? r.toFixed(1) : String(r));

// The post's title, as her old posts had it: "Illuminary by Chawna Schroeder".
export function wordpressTitle(item) {
  const title = text(item?.title);
  if (item?.type === "review" && text(item.author)) return `${title} by ${text(item.author)}`;
  return title;
}

// { html, text } for one review. data is the whole content (for the rating system line);
// origin is the website's address (e.g. https://sarah.buitendyk.ca), so pictures and links work from WordPress.
export function wordpressCopy(item, data, origin) {
  item = item && typeof item === "object" ? item : {};
  const base = String(origin || "").replace(/\/+$/, "") + "/";
  const screen = item.type === "screen";
  const title = text(item.title);
  const parts = [];

  if (text(item.cover)) {
    parts.push(`<figure><img src="${esc(assetUrl(item.cover, base))}" alt="${screen ? "Poster for" : "Cover of"} ${esc(title)}"></figure>`);
  }

  const notes = text(item.content_notes).split(/\r?\n/).map((l) => inline(l.trim(), base)).filter(Boolean);
  const content = rating(item.content_rating);
  if (content !== null || notes.length) {
    parts.push(`<p><strong>Content Rating</strong>${content !== null ? `: ${number(content)}` : ""}${notes.length ? "<br>" + notes.join("<br>") : ""}</p>`);
  }
  const personal = rating(item.personal_rating);
  if (personal !== null) parts.push(`<p><strong>Personal Rating</strong>: ${number(personal)}</p>`);
  // Info, as on the website: the age group, the genre and Faith.
  const page = data && typeof data === "object" && data.blog_page && typeof data.blog_page === "object" ? data.blog_page : {};
  const ages = tagsOf(item, "ages", tagNames(page.ages));
  const genres = tagsOf(item, "genres", tagNames(page.genres));
  const tagLine = (one, many, names) => (names.length ? `${names.length > 1 ? many : one}: ${names.map(esc).join(", ")}` : "");
  const info = [tagLine("Age group", "Age groups", ages), tagLine("Genre", "Genres", genres),
    text(item.faith) ? `Faith: ${inline(text(item.faith), base)}` : ""].filter(Boolean);
  if (info.length) parts.push(`<p><strong>Info</strong>:<br>${info.join("<br>")}</p>`);

  // The same line as under the Info on the website, linking to the rating system page there.
  const rated = ["content_rating", "personal_rating", "content_notes", "faith"].some((k) => text(item[k])) || ages.length > 0 || genres.length > 0;
  if (rated && text(page.rating_help) && text(page.reviews_intro)) {
    parts.push(`<p><a href="${esc(base + "ratings.html")}">${esc(smartQuotes(text(page.rating_help)))}</a></p>`);
  }
  const find = text(item.find_link);
  if (find && /^https?:\/\//i.test(find)) {
    parts.push(`<p><a href="${esc(find)}">${screen ? "Where to watch" : "Where to find the book"}</a></p>`);
  }

  const body = markdown(item.body, base).trim();
  if (body) parts.push(body);
  const html = parts.join("\n");
  return { html, text: htmlToText(html) };
}

// The plain-text copy, for places that don't take formatting.
export function htmlToText(html) {
  return String(html)
    .replace(/<img\b[^>]*\balt="([^"]*)"[^>]*>/gi, "[$1]")
    .replace(/<a\b[^>]*\bhref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (m, href, label) => (label.includes(href) ? label : `${label} (${href})`))
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "- ")
    .replace(/<\/li>/gi, "\n")
    .replace(/<\/(p|h[1-6]|blockquote|figure|ul|ol|div|cite)>/gi, "\n\n")
    .replace(/<hr\b[^>]*>/gi, "\n---\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&#39;/g, "'").replace(/&amp;/g, "&")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
