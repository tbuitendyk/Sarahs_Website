// Age groups and genres on reviews. Shared by the website (src/render.js), the admin and goodreads.js.
//
// Sarah keeps the names under Blog and Reviews → Page settings: blog_page.ages and blog_page.genres, one name
// on each line. Each review keeps the names it has ticked: ages and genres, lists of names.
// Only names still on the list are shown, so taking a name off the list takes it off the website.

// The short form of a name, used in addresses (blog.html?age=young-adult) and on the cards (data-ages).
// Capital letters and accents don't matter, so "young adult" and "Young Adult" are the same name.
export function tagKey(name) {
  const s = String(name ?? "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (s) return s.slice(0, 60);
  // A name with no letters or digits (e.g. only an emoji): its character codes instead.
  return "x" + [...String(name ?? "")].map((c) => c.codePointAt(0).toString(36)).join("").slice(0, 40);
}

// The names in a box with one on each line: trimmed, without empty lines or repeats.
export function tagNames(raw) {
  const out = [];
  const seen = new Set();
  const lines = Array.isArray(raw) ? raw : String(raw ?? "").split(/\r?\n/);
  for (const line of lines) {
    const name = String(line ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
    if (!name) continue;
    const key = tagKey(name);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
    if (out.length >= 100) break;
  }
  return out;
}

// What a review has ticked, as a list of names (also accepts a line of names with commas).
function ticked(v) {
  if (Array.isArray(v)) return v.map((x) => String(x ?? ""));
  if (v === null || v === undefined || typeof v === "object") return [];
  return String(v).split(/\s*[,\n]\s*/);
}

// The names on the list that a review has ticked, in the list's order.
export function tagsOf(item, field, names) {
  if (!item || typeof item !== "object") return [];
  const have = new Set(ticked(item[field]).map(tagKey));
  return names.filter((n) => have.has(tagKey(n)));
}

// After Sarah changes a list of names: the ones she renamed, as [old, new] pairs. A name counts as renamed when
// the same line now holds a different name, the old name is no longer on the list and the new one wasn't there
// before (or only its capitals changed). Adding, removing or moving names renames nothing.
export function tagRenames(before, after) {
  const a = tagNames(before);
  const b = tagNames(after);
  const aKeys = new Set(a.map(tagKey));
  const bKeys = new Set(b.map(tagKey));
  const out = [];
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] === b[i]) continue;
    const ka = tagKey(a[i]);
    const kb = tagKey(b[i]);
    if (ka === kb || (!bKeys.has(ka) && !aKeys.has(kb))) out.push([a[i], b[i]]);
  }
  return out;
}

// Renames the names on every review that had them. Returns a message for the admin ("" when nothing changed).
export function applyTagRenames(data, field, before, after) {
  const pairs = tagRenames(before, after);
  if (!pairs.length) return "";
  const list = Array.isArray(data?.blog) ? data.blog : [];
  const said = [];
  for (const [from, to] of pairs) {
    const key = tagKey(from);
    let n = 0;
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const now = ticked(item[field]);
      if (!now.some((x) => tagKey(x) === key)) continue;
      // Rename it, keeping the order, without a repeat if the review already had the new name.
      const out = [];
      for (const x of now) {
        const name = tagKey(x) === key ? to : x;
        if (!out.some((y) => tagKey(y) === tagKey(name))) out.push(name);
      }
      item[field] = out;
      n++;
    }
    if (n) said.push(`Changed “${from}” to “${to}” on ${n === 1 ? "1 review" : `${n} reviews`}.`);
  }
  return said.join(" ");
}
