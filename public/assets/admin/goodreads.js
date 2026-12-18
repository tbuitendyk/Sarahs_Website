// "Copy for Goodreads": a book review laid out like Sarah's Reader's Cove posts (the ratings and Info, then her
// review), ready to paste into the review box for that book on Goodreads. Goodreads shows the book's own cover,
// so there's no cover here.
// Goodreads' review box is plain text that keeps line breaks and takes a little HTML ("some html is ok"):
// <b>, <i>, <a href> and <blockquote>. So the plain-text copy uses those tags; the HTML copy is for editors
// that take formatting.
// Nothing is sent anywhere: it only goes on the clipboard, when Sarah presses the button.
import { esc, text, inline, markdown, smartQuotes } from "./markdown.js";
import { tagNames, tagsOf } from "./tags.js";
import { rating } from "./stars.js";

// Her posts write ratings as numbers: "4.5", "5", "3.8" (0–5, the same rule as the website's stars).
const number = (r) => String(r);

// { html, text } for one review. data is the whole content (for the age groups, genres and the rating system
// line); origin is the website's address (e.g. https://sarah.buitendyk.ca), so links work from Goodreads.
export function goodreadsCopy(item, data, origin) {
  item = item && typeof item === "object" ? item : {};
  const base = String(origin || "").replace(/\/+$/, "") + "/";
  const parts = [];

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

  // The review: any older text first, then the Synopsis and the Thoughts under their headings (as on the website).
  // (A box with nothing but empty lines counts as empty.)
  const filled = (html) => /<img\b/i.test(html) || html.replace(/<[^>]*>|&nbsp;|\s/g, "") !== "";
  const body = markdown(item.body, base).trim();
  if (filled(body)) parts.push(body);
  for (const [key, label] of [["synopsis", "Synopsis"], ["thoughts", "Thoughts"]]) {
    const md = markdown(item[key], base).trim();
    if (filled(md)) parts.push(`<p><strong>${label}</strong>:</p>\n${md}`);
  }
  const html = parts.join("\n");
  return { html, text: goodreadsText(html) };
}

// Turns the review's HTML into Goodreads' kind of text: line breaks as they are, and only <b>, <i>, <a href>
// and <blockquote>. Headings become bold lines, lists become "- " (or "1. ") lines, pictures are left out.
export function goodreadsText(html) {
  return String(html)
    .replace(/<img\b[^>]*>/gi, "")
    .replace(/<(\/?)strong\b[^>]*>/gi, "<$1b>")
    .replace(/<(\/?)em\b[^>]*>/gi, "<$1i>")
    .replace(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/gi, "<b>$1</b>\n\n")
    .replace(/<p class="feature-title">([\s\S]*?)<\/p>/gi, "<b>$1</b>\n\n")
    .replace(/<a\b[^>]*\bhref="([^"]*)"[^>]*>/gi, '<a href="$1">')
    // Quotes (and Bible verses): the lines inside one <blockquote>, the reference on its own line.
    .replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>|<div class="callout">([\s\S]*?)<\/div>/gi, (m, a, b) =>
      "<blockquote>" + (a ?? b).replace(/<\/p>\s*(?=<(p|cite)\b)/gi, "\n").replace(/<\/?(p|cite)\b[^>]*>/gi, "").trim() + "</blockquote>\n\n")
    .replace(/<(ul|ol)\b[^>]*>([\s\S]*?)<\/\1>/gi, (m, kind, inner) => {
      let n = 0;
      return inner.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (x, item) => `${kind.toLowerCase() === "ol" ? `${++n}.` : "-"} ${item.trim()}\n`) + "\n";
    })
    .replace(/<hr\b[^>]*>/gi, "---\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    // Everything else (paragraph starts, lists, spans…) goes; the four kinds Goodreads takes stay.
    .replace(/<(?!\/?(b|i|blockquote)>|a href="|\/a>)[^>]*>/gi, "")
    // Characters as they are (but < and > stay written as &lt; and &gt;, so they can't turn into tags).
    .replace(/&nbsp;/g, " ").replace(/&quot;/g, "\"").replace(/&#39;/g, "'").replace(/&amp;(?![a-z]+;|#\d+;)/gi, "&")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
