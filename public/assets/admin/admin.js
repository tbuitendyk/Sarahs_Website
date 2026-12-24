// Sarah's Books admin: edit everything on the website, then press Save.
import { SECTIONS, BUILT_IN_PICTURES, listChoices } from "./schema.js";
import { createRichEditor } from "./editor.js";
import { api } from "./api.js";
import { assetUrl } from "./markdown.js";
import { tarGz } from "./tar.js";
import { goodreadsCopy } from "./goodreads.js";
import { dinoSvg } from "./dino.js";
import { rating, ratingWords, starFill } from "./stars.js";

const app = document.getElementById("app");
const state = {
  data: null, version: 0, savedJSON: "", savedAt: null,
  section: (location.hash.slice(1) || "books"),
  open: new WeakSet(), saving: false, editors: new Set(),
};

// ---------------------------------------------------------------- small helpers

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "html") el.innerHTML = v;
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid.nodeType ? kid : String(kid));
  return el;
}
let uid = 0;
const nextId = (p) => `${p}-${++uid}`;
const slugify = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "page";
const preview = (v) => assetUrl(v, "");
const isDirty = () => state.data && JSON.stringify(state.data) !== state.savedJSON;
const when = (iso) => {
  if (!iso) return "the starting version";
  const d = new Date(iso);
  return d.toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
};

// A button that asks "are you sure?" by needing a second click.
function confirmButton(label, confirmLabel, onConfirm, cls = "btn btn-small btn-danger-quiet") {
  let armed = false, timer;
  const b = h("button", { type: "button", class: cls }, label);
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!armed) {
      armed = true; b.textContent = confirmLabel; b.classList.add("armed");
      timer = setTimeout(() => { armed = false; b.textContent = label; b.classList.remove("armed"); }, 4000);
      return;
    }
    clearTimeout(timer);
    onConfirm();
  });
  return b;
}

// ---------------------------------------------------------------- status bar & saving

let statusEl, saveBtn, msgEl;
function setMessage(text, kind = "") {
  if (!msgEl) return;
  msgEl.textContent = text;
  msgEl.className = "status-msg " + kind;
}
function refreshStatus() {
  if (!saveBtn) return;
  const dirty = isDirty();
  saveBtn.disabled = !dirty || state.saving;
  saveBtn.textContent = state.saving ? "Saving…" : dirty ? "Save changes" : "Saved";
  statusEl.textContent = dirty ? "You have unsaved changes" : state.savedAt ? `Last saved ${when(state.savedAt)}` : "No changes yet";
  statusEl.className = "status-text" + (dirty ? " dirty" : "");
}
const changed = () => { refreshStatus(); if (isDirty()) setMessage(""); };

// Blog posts and reviews keep their web address once saved, even if the title changes later.
function fillPostSlugs(data) {
  const posts = Array.isArray(data?.blog) ? data.blog : [];
  const taken = new Set(posts.map((p) => p && p.slug).filter(Boolean));
  for (const p of posts) {
    if (!p || typeof p !== "object" || p.slug || !String(p.title || "").trim()) continue;
    const base = slugify(p.title);
    let s = base;
    for (let n = 2; taken.has(s); n++) s = `${base}-${n}`;
    p.slug = s;
    taken.add(s);
  }
}

async function save() {
  if (state.saving || !isDirty()) return;
  state.editors.forEach((ed) => ed.isConnected && ed.flush());
  fillPostSlugs(state.data);
  state.saving = true;
  refreshStatus();
  try {
    const res = await api.saveContent(state.data, state.version);
    state.version = res.version;
    state.savedAt = res.savedAt;
    state.savedJSON = JSON.stringify(state.data);
    const warn = (res.warnings || []).join(" ");
    const done = api.demo ? "Saved (practice only: the real website isn’t changed)." : "Saved! The website is updated.";
    setMessage(warn ? `${done} Note: ${warn}` : done, warn ? "warn" : "ok");
  } catch (err) {
    setMessage(err.message, "error");
  } finally {
    state.saving = false;
    refreshStatus();
  }
}

window.addEventListener("beforeunload", (e) => { if (isDirty()) { e.preventDefault(); e.returnValue = ""; } });
window.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); }
});

// ---------------------------------------------------------------- fields

function fieldRow(f, control, id, inline = false) {
  const help = f.help ? h("p", { class: "help", id: `${id}-help` }, f.help) : null;
  if (help && control.setAttribute && !control.getAttribute("aria-describedby")) control.setAttribute("aria-describedby", `${id}-help`);
  if (inline) return h("div", { class: "field field-inline" }, control, h("label", { for: id }, f.label), help);
  return h("div", { class: "field" }, h("label", { for: id, class: "field-label" }, f.label, f.required ? h("span", { class: "req" }, " (needed)") : null), control, help);
}

// Puts text on the clipboard, with formatting when html is given (so it pastes as a formatted post).
// Uses the copy event first (works everywhere straight from a click), then the newer clipboard API.
async function copyToClipboard(html, plain) {
  let done = false;
  const onCopy = (e) => {
    e.clipboardData.setData("text/plain", plain);
    if (html) e.clipboardData.setData("text/html", html);
    e.preventDefault();
    done = true;
  };
  // Some browsers only copy when something is selected, so select a hidden box for a moment.
  const box = h("textarea", { "aria-hidden": "true", tabindex: "-1", readonly: true });
  box.value = plain || " ";
  box.style.position = "fixed"; box.style.top = "0"; box.style.left = "-9999px"; box.style.opacity = "0";
  const focused = document.activeElement;
  document.body.append(box);
  box.select();
  document.addEventListener("copy", onCopy);
  try { document.execCommand("copy"); } catch { /* try the other way below */ }
  document.removeEventListener("copy", onCopy);
  box.remove();
  if (focused && focused.focus) focused.focus({ preventScroll: true });
  if (done) return true;
  try {
    if (html && window.ClipboardItem) {
      await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([plain], { type: "text/plain" }) })]);
    } else await navigator.clipboard.writeText(plain);
    return true;
  } catch { return false; }
}

// "Copy for Goodreads" on a book review: the review laid out like her Reader's Cove posts, as Goodreads text.
function goodreadsCopyField(obj, f, id) {
  const status = h("p", { class: "pic-status", role: "status" });
  const copy = async () => {
    const c = goodreadsCopy(obj, state.data, location.origin);
    const ok = await copyToClipboard(c.html, c.text);
    status.textContent = !ok ? "Your browser didn’t allow copying. Please try again, or try another browser."
      : "Copied the review. On Goodreads, click in the review box for this book and paste it.";
  };
  const btn = h("button", { type: "button", class: "btn", onclick: copy }, "Copy the review");
  const help = f.help ? h("p", { class: "help", id: `${id}-help` }, f.help) : null;
  if (help) btn.setAttribute("aria-describedby", `${id}-help`);
  return h("div", { class: "field grcopy", role: "group", "aria-labelledby": `${id}-label` },
    h("p", { class: "field-label", id: `${id}-label` }, f.label), h("div", { class: "btn-row" }, btn), status, help);
}

// A "Pick" badge: the picks' picture Sarah chose (Blog and Reviews page settings), or else the little dinosaur.
function fillPickBadge(pick) {
  pick.title = String(state.data?.blog_page?.favorite_label ?? "").trim() || "TRI-SARAH-TOPS picks";
  const pic = String(state.data?.blog_page?.favorite_image ?? "").trim();
  if (pic) pick.replaceChildren(h("img", { class: "dino dino-pic", src: preview(pic), alt: "" }));
  else pick.innerHTML = dinoSvg();
  pick.append(" Pick");
  return pick;
}

function renderField(obj, f0, onAnyChange) {
  // A box's label or help can depend on the item (e.g. "Book title" for a review, "Title" for a post).
  const f = { ...f0, label: typeof f0.label === "function" ? f0.label(obj) : f0.label, help: typeof f0.help === "function" ? f0.help(obj) : f0.help };
  const id = nextId(f.key);
  const set = (v) => {
    obj[f.key] = v; f.onSet?.(obj, v, state.data); onAnyChange?.(f.key);
    // The picks' name or picture changed: the Pick badges in the list below show it straight away.
    if (f.pickBadges) document.querySelectorAll(".badge-fav").forEach(fillPickBadge);
    changed();
  };
  const choices = typeof f.choices === "function" ? f.choices(state.data) : f.choices;
  const val = obj[f.key];

  switch (f.type) {
    case "string": case "url": case "slug": {
      const input = h("input", {
        id, type: "text", value: val ?? "", spellcheck: f.type === "string" ? "true" : "false",
        inputmode: f.type === "url" ? "url" : null, placeholder: f.type === "url" ? "https://…" : null,
        oninput: (e) => set(e.target.value),
      });
      return fieldRow(f, input, id);
    }
    case "text": {
      const ta = h("textarea", { id, rows: String(f.rows || 3), oninput: (e) => set(e.target.value) });
      ta.value = val ?? "";
      if (!f.onCommit) return fieldRow(f, ta, id);
      // When the box is left after a change (e.g. renaming an age group), onCommit can change other things and say so.
      let before = ta.value;
      const note = h("p", { class: "pic-status", role: "status" });
      ta.addEventListener("focus", () => { before = ta.value; });
      ta.addEventListener("change", () => {
        const msg = f.onCommit(before, ta.value, state.data);
        before = ta.value;
        if (msg) { note.textContent = msg; changed(); }
      });
      const row = fieldRow(f, ta, id);
      row.insertBefore(note, ta.nextSibling);
      return row;
    }
    case "rich": {
      const ed = createRichEditor(val ?? "", (md) => { if (md !== (obj[f.key] ?? "")) set(md); }, { id });
      state.editors.add(ed);
      return fieldRow(f, ed, id);
    }
    case "number": {
      const input = h("input", { id, type: "number", step: f.step ? String(f.step) : "any", min: f.min !== undefined ? String(f.min) : null, value: val ?? "", oninput: (e) => set(e.target.value === "" ? "" : Number(e.target.value)) });
      return fieldRow(f, input, id);
    }
    case "percent": {
      const num = Math.max(0, Math.min(100, Number(val) || 0));
      const out = h("output", { for: id, class: "pct-out" }, `${num}%`);
      const fill = h("div", { class: "progress-preview-fill" });
      fill.style.width = `${num}%`; // set directly: the admin's security rules block style="" attributes
      const preview = h("div", { class: "progress-preview" }, fill);
      const range = h("input", {
        id, type: "range", min: "0", max: "100", step: "1", value: String(num),
        oninput: (e) => { const n = Number(e.target.value); out.textContent = `${n}%`; preview.firstChild.style.width = `${n}%`; set(n); },
      });
      return fieldRow({ ...f, help: f.help || "Drag to move the bar. 0% is empty and 100% is full." }, h("div", { class: "pct" }, range, out, preview), id);
    }
    case "boolean": {
      const cb = h("input", { id, type: "checkbox", checked: val === true || val === "true", onchange: (e) => set(e.target.checked) });
      return fieldRow(f, cb, id, true);
    }
    case "date": {
      const input = h("input", { id, type: "date", value: val ?? "", oninput: (e) => set(e.target.value) });
      return fieldRow(f, input, id);
    }
    case "select": {
      const sel = h("select", { id, onchange: (e) => set(e.target.value) });
      const opts = [...choices];
      if (val && !opts.some((c) => c.value === val)) opts.push({ value: val, label: val });
      for (const c of opts) sel.append(h("option", { value: c.value, selected: c.value === val }, c.label));
      if (!val) sel.value = opts[0].value;
      return fieldRow(f, sel, id);
    }
    case "multiselect": {
      const current = () => (Array.isArray(obj[f.key]) ? obj[f.key] : String(obj[f.key] || "").split(/\s*,\s*/).filter(Boolean));
      const box = h("div", { class: "checks", id, role: "group" });
      for (const c of choices) {
        const cid = nextId("opt");
        const cb = h("input", {
          id: cid, type: "checkbox", checked: current().includes(c.value),
          onchange: (e) => {
            const now = current().filter((x) => x !== c.value);
            if (e.target.checked) now.push(c.value);
            // Keep ticks for lists not shown here (e.g. a page's list while that page is switched off).
            const shown = choices.map((x) => x.value);
            set([...shown.filter((x) => now.includes(x)), ...now.filter((x) => !shown.includes(x))]);
          },
        });
        box.append(h("label", { for: cid, class: "check" }, cb, " ", c.label));
      }
      return h("div", { class: "field" }, h("span", { class: "field-label" }, f.label), box, f.help ? h("p", { class: "help" }, f.help) : null);
    }
    case "stars": {
      // Any number from 0 to 5, as Sarah writes it (4, 4.5, 3.8), or empty for no rating. Not rounded.
      // Like the website: no rating shows no stars; 0 shows five empty stars.
      const preview = h("span", { class: "star-preview", "aria-hidden": "true" });
      const words = h("span", { class: "star-words" });
      const draw = (v) => {
        preview.replaceChildren(...[1, 2, 3, 4, 5].map((i) => {
          const star = h("span", { class: `star${v !== null && v >= i ? " full" : ""}` }, "★");
          const part = v === null ? 0 : v - (i - 1);
          // A part star: gold up to the same point as on the website (by area, not width).
          if (part > 0 && part < 1) {
            const at = ((starFill(part) / 24) * 100).toFixed(1);
            star.classList.add("part");
            star.style.backgroundImage = `linear-gradient(90deg, #a86c10 ${at}%, #dfd3bf ${at}%)`;
          }
          return star;
        }));
        preview.hidden = v === null;
        words.textContent = v === null ? "No rating: left off the website" : `${ratingWords(v)} out of 5`;
      };
      const start = rating(val);
      const box = h("input", {
        // A text box (with the number keypad on phones), so a half-typed "4." isn't thrown away by the browser.
        id, type: "text", inputmode: "decimal", autocomplete: "off", spellcheck: "false", class: "stars-input",
        value: start === null ? "" : String(start),
        oninput: (e) => { const v = rating(e.target.value); draw(v); set(v === null ? "" : v); },
        // Leaving the box tidies it to what's kept (e.g. 7 becomes 5).
        onchange: (e) => { const v = rating(e.target.value); e.target.value = v === null ? "" : String(v); },
      });
      draw(start);
      return fieldRow(f, h("div", { class: "stars-field" }, box, preview, words), id);
    }
    case "image": return fieldRow(f, pictureField(obj, f, set), id);
    case "grcopy": return goodreadsCopyField(obj, f, id);
    case "file": return fieldRow(f, fileField(obj, f, set), id);
    case "group": {
      if (!obj[f.key] || typeof obj[f.key] !== "object") obj[f.key] = {};
      const fs = h("fieldset", { class: "group" }, h("legend", {}, f.label));
      const shown = [];
      const refresh = () => { for (const [sub, el] of shown) el.hidden = !sub.showIf(obj[f.key]); };
      for (const sub of f.fields) {
        const el = renderField(obj[f.key], sub, refresh);
        if (sub.showIf) shown.push([sub, el]);
        fs.append(el);
      }
      refresh();
      return fs;
    }
    case "list": {
      if (!Array.isArray(obj[f.key])) obj[f.key] = [];
      return h("div", { class: "field" }, h("span", { class: "field-label" }, f.label), f.help ? h("p", { class: "help" }, f.help) : null, listEditor(obj[f.key], f));
    }
    default: return h("p", {}, `(Unknown box type: ${f.type})`);
  }
}

// ---------------------------------------------------------------- pictures & files

async function prepareImage(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return { blob: file, name: file.name };
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { return { blob: file, name: file.name }; }
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  if (scale === 1 && file.size <= 400 * 1024) return { blob: file, name: file.name };
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  let keepPng = false;
  if (file.type === "image/png") {
    const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 3; i < px.length; i += 16) if (px[i] < 250) { keepPng = true; break; }
  }
  if (!keepPng) {
    // Pictures without see-through parts become smaller JPEGs.
    const flat = document.createElement("canvas");
    flat.width = canvas.width; flat.height = canvas.height;
    const fctx = flat.getContext("2d");
    fctx.fillStyle = "#fff"; fctx.fillRect(0, 0, flat.width, flat.height); fctx.drawImage(canvas, 0, 0);
    const blob = await new Promise((r) => flat.toBlob(r, "image/jpeg", 0.85));
    return { blob, name: file.name.replace(/\.[^.]+$/, "") + ".jpg" };
  }
  const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
  return { blob, name: file.name.replace(/\.[^.]+$/, "") + ".png" };
}

function pictureField(obj, f, set) {
  const box = h("div", { class: "pic" });
  const status = h("p", { class: "pic-status", "aria-live": "polite" });
  const input = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp,image/gif", hidden: true });
  input.addEventListener("change", async () => {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    status.textContent = "Uploading…";
    try {
      const { blob, name } = await prepareImage(file);
      const res = await api.upload(blob, name);
      set(res.url);
      status.textContent = "Uploaded. Press Save changes to put it on the website.";
      draw();
    } catch (err) {
      status.textContent = err.message;
    }
  });
  function draw() {
    const v = obj[f.key] || "";
    box.replaceChildren(
      v ? h("img", { src: preview(v), alt: "", class: "pic-img" }) : h("div", { class: "pic-empty" }, "No picture"),
      h("div", { class: "pic-actions" },
        h("button", { type: "button", class: "btn btn-small btn-primary", onclick: () => input.click() }, v ? "Upload a different picture" : "Upload a picture"),
        h("button", { type: "button", class: "btn btn-small", onclick: () => choosePicture((url) => { set(url); draw(); }) }, "Choose an uploaded picture"),
        v ? h("button", { type: "button", class: "btn btn-small btn-danger-quiet", onclick: () => { set(""); draw(); } }, "Remove picture") : null,
      ),
      status, input,
    );
  }
  draw();
  return box;
}

function fileField(obj, f, set) {
  const box = h("div", { class: "pic" });
  const status = h("p", { class: "pic-status", "aria-live": "polite" });
  const input = h("input", { type: "file", accept: ".pdf,.doc,.docx,.epub,.txt", hidden: true });
  input.addEventListener("change", async () => {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    status.textContent = "Uploading…";
    try {
      const res = await api.upload(file, file.name);
      set(res.url);
      status.textContent = "Uploaded. Press Save changes to put it on the website.";
      draw();
    } catch (err) {
      status.textContent = err.message;
    }
  });
  function draw() {
    const v = obj[f.key] || "";
    box.replaceChildren(
      v ? h("p", { class: "file-name" }, "Current file: ", h("a", { href: preview(v), target: "_blank", rel: "noopener" }, v.split("/").pop())) : h("p", { class: "pic-empty small" }, "No file"),
      h("div", { class: "pic-actions" },
        h("button", { type: "button", class: "btn btn-small btn-primary", onclick: () => input.click() }, v ? "Upload a different file" : "Upload a file"),
        v ? h("button", { type: "button", class: "btn btn-small btn-danger-quiet", onclick: () => { set(""); draw(); } }, "Remove file") : null,
      ),
      status, input,
    );
  }
  draw();
  return box;
}

async function choosePicture(onPick) {
  const close = () => dlg.remove();
  const grid = h("div", { class: "chooser-grid" }, h("p", {}, "Loading pictures…"));
  const dlg = h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": "Choose a picture", onclick: (e) => { if (e.target === dlg) close(); } },
    h("div", { class: "modal-card" },
      h("div", { class: "modal-head" }, h("h2", {}, "Choose a picture"), h("button", { type: "button", class: "btn btn-small", onclick: close }, "Close")),
      grid));
  document.body.append(dlg);
  dlg.querySelector("button").focus();
  dlg.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  let uploaded = [];
  try { uploaded = (await api.listFiles()).files.filter((x) => /^image\//.test(x.type || "") || /\.(jpe?g|png|webp|gif)$/i.test(x.name)); } catch { /* show built-ins only */ }
  const all = [...uploaded, ...BUILT_IN_PICTURES];
  grid.replaceChildren(...all.map((p) => h("button", { type: "button", class: "chooser-item", onclick: () => { onPick(p.url); close(); } },
    h("img", { src: preview(p.url), alt: "" }), h("span", {}, p.name))));
}

// ---------------------------------------------------------------- lists (books, posts, pages…)

function listEditor(arr, cfg, sectionCfg) {
  const box = h("div", { class: "list" });
  const summaryOf = (item) => (cfg.summary ? cfg.summary(item) : item.title) || "(no title yet)";

  function badges(item) {
    const out = [];
    if (sectionCfg?.id === "books") {
      const names = { "my-books": "My Books", anthologies: "Anthologies", "igs-files": "IGS: Files", subscribers: "Subscribers" };
      for (const c of listChoices(state.data)) if (c.value.startsWith("page:")) names[c.value] = c.label;
      const lists = Array.isArray(item.show_on) ? item.show_on : String(item.show_on || "").split(/\s*,\s*/).filter(Boolean);
      lists.filter((l) => !String(l).startsWith("page:") || names[l]).forEach((l) => out.push(h("span", { class: "badge" }, names[l] || l)));
      if (!lists.length) out.push(h("span", { class: "badge badge-muted" }, "Not on any list"));
      if (item.subscribers_only === true) out.push(h("span", { class: "badge badge-lock" }, "🔒 Subscribers only"));
    }
    if (sectionCfg?.id === "pages") {
      if (item.subscribers_only === true) out.push(h("span", { class: "badge badge-lock" }, "🔒 Subscribers only"));
      if (item.hidden === true) out.push(h("span", { class: "badge badge-muted" }, "Hidden"));
      else if (item.menu === "no") out.push(h("span", { class: "badge badge-muted" }, "Not in menu"));
      else out.push(h("span", { class: "badge" }, item.menu === "under-my-books" ? "Under My Books" : "Main menu"));
    }
    if (sectionCfg?.id === "blog") {
      const kind = item.type === "review" ? "Book review" : item.type === "screen" ? (item.screen_kind === "tv" ? "TV show review" : "Movie review") : "Blog post";
      out.push(h("span", { class: item.type === "review" ? "badge badge-review" : item.type === "screen" ? "badge badge-screen" : "badge" }, kind));
      if (item.favorite === true && item.type !== "post" && item.type) {
        // A TRI-SARAH-TOPS pick: the same mark as on the website.
        out.push(fillPickBadge(h("span", { class: "badge badge-fav" })));
      }
      if (item.date) out.push(h("span", { class: "badge badge-muted" }, item.date));
    }
    return out;
  }

  function card(item, i) {
    const open = state.open.has(item);
    const titleEl = h("span", { class: "item-title" }, summaryOf(item));
    const badgeEl = h("span", { class: "item-badges" }, badges(item));
    const bodyId = nextId("item");
    const toggle = h("button", { type: "button", class: "item-toggle", "aria-expanded": String(open), "aria-controls": bodyId,
      onclick: () => { if (state.open.has(item)) state.open.delete(item); else state.open.add(item); render(); } },
    h("span", { class: "chev", "aria-hidden": "true" }, open ? "▾" : "▸"), titleEl);
    const url = sectionCfg?.pageUrl?.(item, slugify);
    const controls = h("span", { class: "item-controls" },
      url ? h("a", { class: "btn btn-small", href: api.siteUrl(url), target: "_blank", rel: "noopener", title: "Opens the saved version of this page" }, "View ↗") : null,
      h("button", { type: "button", class: "btn btn-small", title: "Move up", "aria-label": `Move “${summaryOf(item)}” up`, disabled: i === 0,
        onclick: () => { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; changed(); render(); } }, "↑"),
      h("button", { type: "button", class: "btn btn-small", title: "Move down", "aria-label": `Move “${summaryOf(item)}” down`, disabled: i === arr.length - 1,
        onclick: () => { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; changed(); render(); } }, "↓"),
      confirmButton("Delete", "Click again to delete", () => { arr.splice(i, 1); changed(); render(); }),
    );
    const el = h("div", { class: "item" + (open ? " open" : "") }, h("div", { class: "item-head" }, toggle, badgeEl, controls));
    if (open) {
      const body = h("div", { class: "item-body", id: bodyId });
      const conditional = [];
      for (const f of cfg.fields) {
        const fieldEl = renderField(item, f, (key) => {
          if (key === "title" || cfg.summary) titleEl.textContent = summaryOf(item);
          if (["show_on", "menu", "hidden", "date", "subscribers_only", "type", "screen_kind", "favorite"].includes(key)) badgeEl.replaceChildren(...badges(item));
          for (const [g, gEl] of conditional) gEl.hidden = !g.showIf(item);
        });
        if (f.showIf) { fieldEl.hidden = !f.showIf(item); conditional.push([f, fieldEl]); }
        body.append(fieldEl);
      }
      el.append(body);
    }
    return el;
  }

  function addButtons() {
    const kinds = cfg.adds || [{ label: cfg.addLabel, newItem: cfg.newItem }];
    return h("div", { class: "add-row" }, kinds.map((k) => addButton(k)));
  }

  // Long lists (like 160 book reviews) get a box to find an item by its title.
  const search = cfg.search ? h("input", { type: "search", class: "list-search", placeholder: cfg.search, "aria-label": cfg.search,
    oninput: () => filter() }) : null;
  function filter() {
    if (!search) return;
    const q = search.value.trim().toLowerCase();
    const els = box.querySelectorAll(":scope > .item");
    arr.forEach((item, i) => { if (els[i]) els[i].hidden = Boolean(q) && !summaryOf(item).toLowerCase().includes(q); });
  }

  function addButton(kind) {
    return h("button", { type: "button", class: "btn btn-primary add-btn", onclick: () => {
      if (search) search.value = "";
      const item = kind.newItem();
      if (cfg.addAt === "start") arr.unshift(item); else arr.push(item);
      state.open.add(item);
      changed();
      render();
      const idx = arr.indexOf(item);
      const el = box.querySelectorAll(".item")[idx];
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
      el?.querySelector(".item-body input, .item-body textarea")?.focus({ preventScroll: true });
    } }, `+ ${kind.label || "Add"}`);
  }

  function render() {
    const items = arr.map(card);
    box.replaceChildren(...[
      cfg.addAt === "start" ? addButtons() : null,
      search,
      ...(items.length ? items : [h("p", { class: "empty" }, "Nothing here yet.")]),
      cfg.addAt !== "start" ? addButtons() : null,
    ].filter(Boolean));
    filter();
  }
  render();
  return box;
}

// ---------------------------------------------------------------- the special sections

function filesSection() {
  const wrap = h("div", { class: "files" }, h("p", {}, "Loading…"));
  const input = h("input", { type: "file", multiple: true, hidden: true, accept: "image/jpeg,image/png,image/webp,image/gif,.pdf,.doc,.docx,.epub,.txt" });
  const status = h("p", { class: "pic-status", "aria-live": "polite" });
  input.addEventListener("change", async () => {
    const files = [...input.files];
    input.value = "";
    for (const file of files) {
      status.textContent = `Uploading ${file.name}…`;
      try {
        const ready = /^image\//.test(file.type) ? await prepareImage(file) : { blob: file, name: file.name };
        await api.upload(ready.blob, ready.name);
        status.textContent = `Uploaded ${file.name}.`;
      } catch (err) { status.textContent = err.message; }
    }
    load();
  });
  async function load() {
    let files = [];
    try { files = (await api.listFiles()).files; } catch (err) { wrap.replaceChildren(h("p", { class: "error" }, err.message)); return; }
    wrap.replaceChildren(
      h("div", { class: "files-top" }, h("button", { type: "button", class: "btn btn-primary", onclick: () => input.click() }, "+ Upload pictures or files"), status, input),
      files.length ? h("div", { class: "file-grid" }, files.map((f) => h("div", { class: "file-card" },
        /^image\//.test(f.type || "") ? h("img", { src: preview(f.url), alt: "" }) : h("div", { class: "file-icon" }, (f.name.split(".").pop() || "").toUpperCase()),
        h("p", { class: "file-card-name" }, f.name),
        h("div", { class: "pic-actions" },
          h("button", { type: "button", class: "btn btn-small", onclick: async (e) => {
            const link = new URL(api.siteUrl(f.url), location.href).href;
            try { await navigator.clipboard.writeText(link); e.target.textContent = "Copied!"; } catch { e.target.textContent = link; }
          } }, "Copy link"),
          confirmButton("Delete", "Click again to delete", async () => { try { await api.deleteFile(f.name); } catch (err) { status.textContent = err.message; } load(); }),
        )))) : h("p", { class: "empty" }, "No pictures or files uploaded yet. Pictures you upload in any picture box show up here too."),
    );
  }
  load();
  return wrap;
}

function historySection() {
  const wrap = h("div", {}, h("p", {}, "Loading…"));
  (async () => {
    let backups = [];
    try { backups = (await api.history()).backups; } catch (err) { wrap.replaceChildren(h("p", { class: "error" }, err.message)); return; }
    wrap.replaceChildren(
      h("p", {}, "Each time you save, the version before is kept here for 6 months. Restoring a version puts the whole website back the way it was then (you can undo that too)."),
      backups.length ? h("ul", { class: "history" }, backups.map((b) => h("li", {},
        h("span", {}, `Version saved ${when(b.savedAt)}`),
        confirmButton("Restore this version", "Click again to restore", async () => {
          try {
            await api.restore(b.key);
            await loadContent();
            setMessage("Restored. The website is back to that version.", "ok");
          } catch (err) { setMessage(err.message, "error"); }
        }, "btn btn-small"),
      ))) : h("p", { class: "empty" }, "Nothing here yet. Older versions appear after your first save."),
    );
  })();
  return wrap;
}

// ---------------------------------------------------------------- Visitors

const SVG_NS = "http://www.w3.org/2000/svg";
function svg(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) el.setAttribute(k, String(v));
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined) el.append(kid.nodeType ? kid : String(kid));
  return el;
}
const pad2 = (n) => String(n).padStart(2, "0");
const utcHour = (d) => d.toISOString().slice(0, 13);
const localDay = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const fmtNum = (n) => Number(n || 0).toLocaleString();
const plural = (n, one, many) => `${fmtNum(n)} ${Number(n) === 1 ? one : many}`;

// The period shown, as whole days (or months) in this computer's own time zone.
function statsRange(period) {
  const now = new Date();
  const buckets = [];
  if (period === "year") {
    const start = new Date(now.getFullYear(), now.getMonth() - 11, 1);
    for (let i = 0; i < 12; i++) {
      const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
      buckets.push({ key: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`, date: d });
    }
    return { from: utcHour(start), to: utcHour(new Date(now.getFullYear(), now.getMonth() + 1, 1)), by: "day", unit: "month", buckets };
  }
  const days = Number(period);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1));
  for (let i = 0; i < days; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    buckets.push({ key: localDay(d), date: d });
  }
  return { from: utcHour(start), to: utcHour(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)), by: "hour", unit: "day", buckets };
}

const FILE_KINDS = { pdf: "PDF", doc: "Word document", docx: "Word document", epub: "EPUB", txt: "Text" };
function statsPageName(path) {
  const d = state.data || {};
  if (path === "/") return "Home page";
  if (path === "/blog.html") return d.blog_page?.title || "Blog and Reviews";
  if (path === "/ratings.html") return d.blog_page?.rating_page_title || "My Rating System";
  if (path === "/contact.html") return d.contact?.title || "Contact";
  if (path === "/in-progress.html") return d.progress?.title || "In Progress";
  const bm = path.match(/^\/blog\/([^/]+)\.html$/);
  if (bm) {
    const post = (Array.isArray(d.blog) ? d.blog : []).find((x) => x && x.title && slugify(x.slug || x.title) === bm[1]);
    return post ? (post.type === "review" ? `${post.title} (book review)` : post.type === "screen" ? `${post.title} (${post.screen_kind === "tv" ? "TV show" : "movie"} review)` : post.title) : path;
  }
  let m = path.match(/^\/books\/([^/]+)\.html$/);
  if (m) {
    const b = (Array.isArray(d.books) ? d.books : []).find((x) => x && x.title && slugify(x.id || x.title) === m[1]);
    return b ? `${b.title} (its own page)` : path;
  }
  m = path.match(/^\/([^/]+)\.html$/);
  if (m) {
    const p = (Array.isArray(d.pages) ? d.pages : []).find((x) => x && x.title && slugify(x.slug || x.title) === m[1]);
    if (p) return p.title;
  }
  return path;
}
function statsFileName(path) {
  const ext = (path.split(".").pop() || "").toLowerCase();
  const kind = FILE_KINDS[ext] || ext.toUpperCase();
  for (const b of Array.isArray(state.data?.books) ? state.data.books : []) {
    if (!b || !b.title) continue;
    const f = (Array.isArray(b.downloads) ? b.downloads : []).find((x) => x && x.file === path);
    if (f || b.download === path) return `${b.title} (${(f && f.label) || kind})`;
  }
  try { return decodeURIComponent(path.split("/").pop()); } catch { return path; }
}
let regionNames = null;
function countryName(code) {
  try {
    regionNames ||= new Intl.DisplayNames(["en"], { type: "region" });
    return regionNames.of(code) || code;
  } catch { return code; }
}

function niceStep(max) {
  if (max <= 4) return 1;
  const raw = max / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw);
}

// Visitors per day (or month) as columns, with a pop-up for each one and the same numbers as a table.
function visitorsChart(buckets, unit) {
  const box = h("div", { class: "chart" });
  const tip = h("div", { class: "chart-tip", "aria-hidden": "true" });
  const short = (b) => (unit === "month"
    ? b.date.toLocaleDateString("en", { month: "short" })
    : buckets.length <= 7 ? b.date.toLocaleDateString("en", { weekday: "short" }) : b.date.toLocaleDateString("en", { month: "short", day: "numeric" }));
  const long = (b) => (unit === "month"
    ? b.date.toLocaleDateString("en", { month: "long", year: "numeric" })
    : b.date.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }));
  const tipText = (b) => `${long(b)}: ${plural(b.visitor, "visitor", "visitors")} · ${plural(b.view, "page view", "page views")} · ${plural(b.download, "download", "downloads")}`;
  let lastWidth = 0;
  function draw() {
    const W = Math.max(280, Math.floor(box.clientWidth));
    if (W === lastWidth) return;
    lastWidth = W;
    const H = 220, left = 40, right = 8, top = 14, bottom = 28;
    const pw = W - left - right, ph = H - top - bottom;
    const max = Math.max(0, ...buckets.map((b) => b.visitor));
    const step = niceStep(max);
    const yMax = Math.max(step, step * Math.ceil(max / step));
    const y = (v) => top + ph - (v / yMax) * ph;
    const slot = pw / buckets.length;
    const bw = Math.max(2, Math.min(24, slot - 2));
    const total = buckets.reduce((s, b) => s + b.visitor, 0);
    const chart = svg("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img",
      "aria-label": `Visitors per ${unit}: ${fmtNum(total)} in all. The table below has every number.` });
    for (let v = step; v <= yMax; v += step) {
      chart.append(svg("line", { x1: left, x2: W - right, y1: y(v), y2: y(v), class: "grid" }));
      chart.append(svg("text", { x: left - 8, y: y(v) + 4, class: "tick", "text-anchor": "end" }, fmtNum(v)));
    }
    chart.append(svg("text", { x: left - 8, y: y(0) + 4, class: "tick", "text-anchor": "end" }, "0"));
    const every = Math.max(1, Math.ceil(52 / slot)); // room for each date label
    const bars = [];
    buckets.forEach((b, i) => {
      const cx = left + slot * i + slot / 2;
      let bar = null;
      if (b.visitor > 0) {
        const x0 = cx - bw / 2, y0 = y(b.visitor), base = y(0), r = Math.min(4, base - y0, bw / 2);
        bar = svg("path", { class: "bar", d: `M${x0},${base}V${y0 + r}Q${x0},${y0} ${x0 + r},${y0}H${x0 + bw - r}Q${x0 + bw},${y0} ${x0 + bw},${y0 + r}V${base}Z` });
        chart.append(bar);
      }
      bars.push(bar);
      if ((buckets.length - 1 - i) % every === 0) {
        // Keep the first and last labels inside the chart instead of cut off at its edges.
        const text = short(b), half = text.length * 3.4;
        const anchor = cx + half > W - 2 ? "end" : cx - half < 2 ? "start" : "middle";
        const x = anchor === "end" ? W - 2 : anchor === "start" ? 2 : cx;
        chart.append(svg("text", { x, y: H - 8, class: "tick", "text-anchor": anchor }, text));
      }
    });
    chart.append(svg("line", { x1: left, x2: W - right, y1: y(0), y2: y(0), class: "axis" }));
    // Hover and keyboard targets: the whole column, bigger than the bar.
    buckets.forEach((b, i) => {
      const cx = left + slot * i + slot / 2;
      const hit = svg("rect", { x: left + slot * i, y: top, width: slot, height: ph, class: "hit" });
      const show = () => {
        bars.forEach((x) => x?.classList.remove("on"));
        bars[i]?.classList.add("on");
        tip.textContent = tipText(b);
        tip.classList.add("show");
        const half = tip.offsetWidth / 2;
        tip.style.left = `${Math.min(W - half, Math.max(half, cx))}px`;
        tip.style.top = `${Math.max(top, y(b.visitor)) - 8}px`;
      };
      const hide = () => { bars[i]?.classList.remove("on"); tip.classList.remove("show"); };
      hit.addEventListener("mouseenter", show);
      hit.addEventListener("mouseleave", hide);
      hit.addEventListener("click", show);
      chart.append(hit);
    });
    box.replaceChildren(chart, tip);
  }
  new ResizeObserver(() => draw()).observe(box);

  const table = h("table", { class: "top-table chart-table" },
    h("thead", {}, h("tr", {}, h("th", {}, unit === "month" ? "Month" : "Day"), h("th", { class: "num" }, "Visitors"),
      h("th", { class: "num" }, "Page views"), h("th", { class: "num" }, "Downloads"), h("th", { class: "num" }, "Subscriber password"))),
    h("tbody", {}, [...buckets].reverse().map((b) => h("tr", {}, h("td", {}, long(b)), h("td", { class: "num" }, fmtNum(b.visitor)),
      h("td", { class: "num" }, fmtNum(b.view)), h("td", { class: "num" }, fmtNum(b.download)), h("td", { class: "num" }, fmtNum(b.unlock))))));
  return [box, h("details", { class: "chart-details" }, h("summary", {}, "Show the numbers as a table"), table)];
}

function topList(title, rows, nameOf, empty, note) {
  const card = h("div", { class: "stats-card" }, h("h3", {}, title));
  if (!rows.length) card.append(h("p", { class: "help" }, empty));
  else {
    card.append(h("table", { class: "top-table" }, h("tbody", {},
      rows.slice(0, 10).map((r) => h("tr", {}, h("td", {}, nameOf(r.item)), h("td", { class: "num" }, fmtNum(r.n)))))));
    if (rows.length > 10) card.append(h("p", { class: "help" }, `and ${rows.length - 10} more`));
  }
  if (note) card.append(h("p", { class: "help" }, note));
  return card;
}

function visitorsSection() {
  let period = "30";
  let token = 0;
  const body = h("div", {}, h("p", {}, "Loading…"));
  const bar = h("div", { class: "period", role: "group", "aria-label": "Period shown" });
  for (const [value, label] of [["7", "Last 7 days"], ["30", "Last 30 days"], ["year", "Last 12 months"]]) {
    const b = h("button", { type: "button", class: "btn btn-small", "aria-pressed": String(value === period), onclick: () => {
      period = value;
      for (const x of bar.children) x.setAttribute("aria-pressed", String(x === b));
      load();
    } }, label);
    bar.append(b);
  }

  async function load() {
    const mine = ++token;
    const r = statsRange(period);
    let res;
    try { res = await api.stats(r.from, r.to, r.by); } catch (err) {
      if (mine === token) body.replaceChildren(h("p", { class: "error" }, err.message));
      return;
    }
    if (mine !== token) return;
    if (!res.enabled) {
      bar.hidden = true;
      body.replaceChildren(
        h("p", { class: "backup-state warn" }, "Visitor counting isn’t switched on yet."),
        h("p", {}, "It needs a free database in Cloudflare, set up once (step 9 in SETUP.md). The website works normally without it, and counting starts on the day it’s switched on."));
      return;
    }
    const byKey = new Map(r.buckets.map((b) => [b.key, Object.assign(b, { visitor: 0, view: 0, download: 0, unlock: 0 })]));
    for (const row of res.series || []) {
      const key = r.unit === "month" ? String(row.t).slice(0, 7) : localDay(new Date(`${row.t}:00:00Z`));
      const b = byKey.get(key);
      if (b && row.kind in b) b[row.kind] += Number(row.n) || 0;
    }
    const sum = (k) => r.buckets.reduce((s, b) => s + b[k], 0);
    const top = (kind) => (res.top || []).filter((t) => t.kind === kind);
    const tile = (label, value) => h("div", { class: "tile" }, h("p", { class: "tile-label" }, label), h("p", { class: "tile-value" }, fmtNum(value)));
    const since = res.since ? new Date(`${res.since}:00:00Z`).toLocaleDateString("en", { month: "long", day: "numeric", year: "numeric" }) : null;
    body.replaceChildren(
      ...(res.practice ? [h("p", { class: "backup-state warn" }, "Practice numbers, made up for the preview. The real admin shows real visits.")] : []),
      h("div", { class: "tiles" },
        tile("Visitors", sum("visitor")), tile("Page views", sum("view")), tile("Downloads", sum("download")), tile("Subscriber password entered", sum("unlock"))),
      h("div", { class: "stats-card" }, h("h2", {}, r.unit === "month" ? "Visitors per month" : "Visitors per day"), ...visitorsChart(r.buckets, r.unit)),
      h("div", { class: "stats-grid" },
        topList("Most-read pages", top("view"), statsPageName, "No pages read in this period."),
        topList("Downloads", top("download"), statsFileName, "No downloads in this period."),
        topList("Where visitors came from", top("ref"), (x) => x, "No visits from links on other websites in this period.",
          "Only visits from a link on another website. People who typed the address, used a bookmark, or clicked a link in an e-mail or app aren’t listed."),
        topList("Countries", top("country"), countryName, "No visitors in this period.")),
      h("p", { class: "help" }, [
        since && !res.practice ? `Counting since ${since}. ` : "",
        "A person counts as one visitor a day, however many pages they read. Your own visits while you’re logged in here aren’t counted. ",
        "Search-engine robots are left out, but a few disguised ones may still be counted, so take the numbers as a good guide rather than exact. ",
        "Days are in this computer’s time zone. Newsletter sign-ups are counted in Kit.",
      ].join("")),
    );
  }
  load();
  return h("div", { class: "visitors" }, bar, body);
}

function sizeText(bytes) {
  const n = Number(bytes) || 0;
  return n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

function backupsSection() {
  const wrap = h("div", { class: "backups" }, h("p", {}, "Loading…"));
  let newKey = "";

  async function load() {
    let st;
    try { st = await api.backupStatus(); } catch (err) { wrap.replaceChildren(h("p", { class: "error" }, err.message)); return; }
    draw(st);
  }

  function lastRunText(st) {
    if (!st.lastFinished) {
      return h("p", { class: "backup-state warn" }, st.lastStarted
        ? `A backup started ${when(st.lastStarted)} but hasn’t finished. Check the NAS.`
        : "No automatic backup has finished yet.");
    }
    const ageDays = (Date.now() - Date.parse(st.lastFinished)) / 86400000;
    const failedSince = st.lastStarted && Date.parse(st.lastStarted) > Date.parse(st.lastFinished) + 60 * 60 * 1000;
    const msg = `Last backup to your NAS: ${when(st.lastFinished)} (${st.lastFiles ?? "?"} items, ${sizeText(st.lastBytes)}).`;
    if (failedSince) return h("p", { class: "backup-state warn" }, msg + ` A newer one started ${when(st.lastStarted)} but didn’t finish.`);
    if (ageDays > 3) return h("p", { class: "backup-state warn" }, msg + " That’s more than 3 days ago: check the NAS.");
    return h("p", { class: "backup-state ok" }, msg);
  }

  function keyPart(st) {
    const status = h("p", { class: "pic-status", "aria-live": "polite" });
    const make = async () => {
      try { newKey = (await api.createBackupKey()).key; await load(); } catch (err) { status.textContent = err.message; }
    };
    const parts = [];
    if (newKey) {
      const id = nextId("key");
      const input = h("input", { id, type: "text", readonly: true, value: newKey, class: "key-input", onfocus: (e) => e.target.select() });
      parts.push(h("div", { class: "key-box" },
        h("label", { for: id, class: "field-label" }, "Your new backup key (shown only this once)"),
        h("div", { class: "key-row" }, input,
          h("button", { type: "button", class: "btn btn-small btn-primary", onclick: async (e) => {
            try { await navigator.clipboard.writeText(newKey); e.target.textContent = "Copied!"; } catch { input.select(); e.target.textContent = "Press Ctrl+C to copy"; }
          } }, "Copy")),
        h("p", { class: "help" }, "Paste it into the NAS settings file (sarahs-books-backup.conf) after BACKUP_KEY=. If it gets lost, just create a new one here.")));
    }
    if (st.key) {
      parts.push(h("p", {}, `Automatic backups are on. The backup key was created ${when(st.key.created)}.`),
        h("div", { class: "pic-actions" },
          confirmButton("Replace the key", "Click again: the NAS will need the new key", make, "btn btn-small"),
          confirmButton("Turn off automatic backups", "Click again to turn off", async () => {
            try { await api.deleteBackupKey(); newKey = ""; await load(); } catch (err) { status.textContent = err.message; }
          })));
    } else {
      parts.push(h("p", {}, "Automatic backups are off. Create a backup key and put it in the NAS settings to turn them on."),
        h("button", { type: "button", class: "btn btn-primary", onclick: make }, "Create a backup key"));
    }
    parts.push(status);
    return parts;
  }

  function downloadPart() {
    const status = h("p", { class: "pic-status", "aria-live": "polite" });
    const btn = h("button", { type: "button", class: "btn btn-primary", onclick: async () => {
      btn.disabled = true;
      try {
        const lines = (await api.backupList()).split("\n").filter((l) => l && !l.startsWith("#"));
        const entries = [];
        for (let i = 0; i < lines.length; i++) {
          const [, , path, url] = lines[i].split("\t");
          status.textContent = `Collecting ${i + 1} of ${lines.length}: ${path}`;
          entries.push({ path, data: await api.backupItem(url) });
        }
        status.textContent = "Packing…";
        const blob = await tarGz(entries);
        const d = new Date();
        const p2 = (n) => String(n).padStart(2, "0");
        const name = `sarahs-books-${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}_${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}.tar.gz`;
        const a = h("a", { href: URL.createObjectURL(blob), download: name });
        document.body.append(a);
        a.click();
        a.remove();
        status.textContent = api.demo
          ? `Practice only: the real admin saves ${name} (${sizeText(blob.size)}) to your computer.`
          : `Saved ${name} (${sizeText(blob.size)}, ${entries.length} items) to your Downloads.`;
      } catch (err) {
        status.textContent = err.message;
      } finally {
        btn.disabled = false;
      }
    } }, "Download a backup now");
    return [h("p", {}, "Saves the same complete backup to this computer as one .tar.gz file."), btn, status];
  }

  function draw(st) {
    wrap.replaceChildren(
      h("p", {}, "A backup holds everything the website keeps: all the words and settings, every uploaded picture and file, and the earlier versions from Undo & history."),
      h("div", { class: "backup-card" }, h("h2", {}, "Automatic backups to your NAS"), lastRunText(st), ...keyPart(st)),
      h("div", { class: "backup-card" }, h("h2", {}, "Download a backup now"), ...downloadPart()),
      h("p", { class: "help" }, "To put a backup back on the website, use the restore script on the NAS (see BACKUP.md)."),
    );
  }

  load();
  return wrap;
}

// ---------------------------------------------------------------- comments

// The number of comments waiting, beside "Comments" in the sidebar.
const commentBadge = h("span", { class: "nav-count", hidden: true });
function showCommentCount(counts) {
  const n = Number(counts?.waiting) || 0;
  commentBadge.hidden = !n;
  commentBadge.textContent = String(n);
  commentBadge.setAttribute("aria-label", `${n} waiting`);
}
async function refreshCommentBadge() {
  try {
    const res = await api.commentCounts();
    if (res.enabled) showCommentCount(res.counts);
  } catch { /* the badge is only a reminder */ }
}

function postBySlug(slug) {
  const posts = Array.isArray(state.data.blog) ? state.data.blog : [];
  return posts.find((p) => p && typeof p === "object" && (p.slug || slugify(p.title)) === slug) || null;
}

function commentsSection() {
  let status = "waiting";
  let token = 0;
  let counts = { waiting: 0, shown: 0 };
  const msg = h("p", { class: "pic-status", role: "status", "aria-live": "polite" });
  const body = h("div", { class: "comment-cards" }, h("p", {}, "Loading…"));
  const bar = h("div", { class: "period", role: "group", "aria-label": "Which comments" });
  const tabs = {};
  for (const [value, label] of [["waiting", "Waiting for you"], ["shown", "On the website"]]) {
    tabs[value] = h("button", { type: "button", class: "btn btn-small", "aria-pressed": String(value === status), onclick: () => {
      status = value;
      for (const [k, b] of Object.entries(tabs)) b.setAttribute("aria-pressed", String(k === status));
      msg.textContent = "";
      load();
    } }, label);
    bar.append(tabs[value]);
  }
  const tabLabels = () => {
    tabs.waiting.textContent = `Waiting for you (${counts.waiting})`;
    tabs.shown.textContent = `On the website (${counts.shown})`;
  };
  const wrap = h("div", { class: "comments-admin" }, bar, msg, body);

  async function act(promise, done) {
    try {
      await promise;
      msg.textContent = done;
      await load();
    } catch (err) {
      msg.textContent = err.message;
    }
  }

  function replyEditor(c, card) {
    const id = nextId("reply");
    const ta = h("textarea", { id, rows: "4", maxlength: "3000" });
    ta.value = c.reply || "";
    const box = h("div", { class: "reply-editor" },
      h("label", { for: id, class: "field-label" }, "Your reply"),
      ta,
      h("p", { class: "help" }, c.status === "shown"
        ? "Shown under the comment, as “Reply from” your author name (Site settings)."
        : "Shown under the comment once the comment is on the website."),
      h("div", { class: "pic-actions" },
        h("button", { type: "button", class: "btn btn-small btn-primary", onclick: () =>
          act(api.commentAction(c.id, "reply", ta.value), ta.value.trim() ? "Reply saved." : "Reply removed.") }, "Save reply"),
        h("button", { type: "button", class: "btn btn-small", onclick: () => box.replaceWith(actionsFor(c, card)) }, "Cancel")));
    return box;
  }

  function actionsFor(c, card) {
    const row = h("div", { class: "pic-actions" });
    if (c.status === "waiting") {
      row.append(h("button", { type: "button", class: "btn btn-small btn-primary", onclick: () =>
        act(api.commentAction(c.id, "show"), `${c.name}’s comment is on the website now.`) }, "Show on the website"));
    }
    row.append(h("button", { type: "button", class: "btn btn-small", onclick: () => {
      const ed = replyEditor(c, card);
      row.replaceWith(ed);
      ed.querySelector("textarea").focus();
    } }, c.reply ? "Change reply" : "Reply"));
    if (c.status === "shown") {
      row.append(h("button", { type: "button", class: "btn btn-small", onclick: () =>
        act(api.commentAction(c.id, "hide"), `${c.name}’s comment is off the website (under Waiting for you).`) }, "Take off the website"));
    }
    row.append(confirmButton("Delete", "Click again to delete", () => act(api.deleteComment(c.id), "Comment deleted.")));
    return row;
  }

  function card(c) {
    const post = postBySlug(c.slug);
    const where = post
      ? h("a", { href: api.siteUrl(`/blog/${c.slug}.html#comments`), target: "_blank", rel: "noopener" }, `${post.type === "review" || post.type === "screen" ? "Review" : "Post"}: ${post.title || c.slug} ↗`)
      : h("span", {}, `${c.slug} (this post isn’t on the website any more)`);
    const el = h("article", { class: `comment-card${c.status === "waiting" ? " is-waiting" : ""}` },
      h("p", { class: "comment-head" }, h("strong", {}, c.name), h("span", { class: "comment-when" }, when(c.created))),
      h("p", { class: "comment-where" }, "On ", where),
      h("div", { class: "comment-body" }, c.body),
      c.reply ? h("div", { class: "comment-reply-admin" }, h("p", { class: "comment-reply-label" }, `Your reply (${when(c.replied)})`), h("div", { class: "comment-body" }, c.reply)) : null);
    el.append(actionsFor(c, el));
    return el;
  }

  async function load() {
    const mine = ++token;
    let res;
    try { res = await api.comments(status); } catch (err) {
      if (mine === token) body.replaceChildren(h("p", { class: "error" }, err.message));
      return;
    }
    if (mine !== token) return;
    if (!res.enabled) {
      bar.hidden = true;
      body.replaceChildren(
        h("p", { class: "backup-state warn" }, "Comments aren’t switched on yet."),
        h("p", {}, "They need the same free database in Cloudflare as the visitor counts, set up once (step 9 in SETUP.md). Until then, posts and reviews show no comment form."));
      return;
    }
    counts = res.counts || counts;
    showCommentCount(counts);
    tabLabels();
    const list = res.comments || [];
    const parts = [];
    if (res.practice) parts.push(h("p", { class: "backup-state warn" }, "Practice comments, made up for the preview. The real admin shows what readers send."));
    if (!list.length) {
      parts.push(h("p", { class: "empty" }, status === "waiting" ? "No comments are waiting. New ones appear here." : "No comments are on the website yet."));
    } else {
      parts.push(...list.map(card));
      if (status === "waiting" && list.length > 1) {
        parts.push(h("div", { class: "pic-actions comment-bulk" },
          confirmButton("Delete all waiting comments", `Click again to delete all ${list.length}`, () => act(api.deleteWaitingComments(), "All waiting comments deleted."))));
      }
    }
    body.replaceChildren(...parts);
  }

  load();
  return wrap;
}

function accountSection() {
  const ids = { cur: nextId("pw"), next: nextId("pw"), again: nextId("pw") };
  const msg = h("p", { class: "pic-status", "aria-live": "polite" });
  const form = h("form", { class: "pw-form", onsubmit: async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    if (fd.get("next") !== fd.get("again")) { msg.textContent = "The two new passwords don’t match."; return; }
    if (String(fd.get("next")).length < 10) { msg.textContent = "Please choose a password of at least 10 characters."; return; }
    try {
      await api.changePassword(fd.get("current"), fd.get("next"));
      form.reset();
      msg.textContent = "Password changed. Use the new one next time you log in.";
    } catch (err) { msg.textContent = err.message; }
  } },
  h("div", { class: "field" }, h("label", { for: ids.cur, class: "field-label" }, "Current password"), h("input", { id: ids.cur, name: "current", type: "password", autocomplete: "current-password", required: true })),
  h("div", { class: "field" }, h("label", { for: ids.next, class: "field-label" }, "New password (at least 10 characters)"), h("input", { id: ids.next, name: "next", type: "password", autocomplete: "new-password", required: true, minlength: "10" })),
  h("div", { class: "field" }, h("label", { for: ids.again, class: "field-label" }, "New password again"), h("input", { id: ids.again, name: "again", type: "password", autocomplete: "new-password", required: true })),
  h("button", { type: "submit", class: "btn btn-primary" }, "Change password"), msg);
  return h("div", {}, h("p", {}, "Changing the password logs out any other devices."), form);
}

// ---------------------------------------------------------------- layout

function renderMain(main) {
  state.editors.clear();
  const sec = SECTIONS.find((s) => s.id === state.section) || SECTIONS[0];
  const head = h("div", { class: "main-head" }, h("h1", {}, sec.label),
    sec.kind === "object" && sec.pageUrl ? h("a", { class: "btn btn-small", href: api.siteUrl(sec.pageUrl()), target: "_blank", rel: "noopener" }, "View on the website ↗") : null);
  const parts = [head];
  if (sec.intro) parts.push(h("p", { class: "intro" }, sec.intro));
  if (sec.settings) {
    // Settings for the whole section (e.g. the Blog and Reviews page's name), folded away at the top.
    const st = sec.settings;
    const fold = h("details", { class: "list-settings" }, h("summary", {}, st.label));
    fold.append(renderField(state.data, { key: st.key, label: "", type: "group", fields: st.fields }));
    parts.push(fold);
  }
  if (sec.kind === "list") {
    if (!Array.isArray(state.data[sec.key])) state.data[sec.key] = [];
    parts.push(listEditor(state.data[sec.key], sec, sec));
  } else if (sec.kind === "object") {
    let obj = state.data[sec.key];
    if (Array.isArray(obj)) obj = state.data[sec.key] = { items: obj };
    if (!obj || typeof obj !== "object") obj = state.data[sec.key] = {};
    const form = h("div", { class: "object-form" });
    for (const f of sec.fields) form.append(renderField(obj, f));
    parts.push(form);
  } else if (sec.kind === "files") parts.push(filesSection());
  else if (sec.kind === "history") parts.push(historySection());
  else if (sec.kind === "backups") parts.push(backupsSection());
  else if (sec.kind === "visitors") parts.push(visitorsSection());
  else if (sec.kind === "comments") parts.push(commentsSection());
  else if (sec.kind === "account") parts.push(accountSection());
  main.replaceChildren(...parts);
  main.scrollTop = 0;
}

function renderApp() {
  statusEl = h("span", { class: "status-text" });
  msgEl = h("span", { class: "status-msg", role: "status", "aria-live": "polite" });
  saveBtn = h("button", { type: "button", class: "btn btn-primary save-btn", onclick: save }, "Saved");
  const main = h("main", { class: "main", id: "main", tabindex: "-1" });

  const nav = h("nav", { class: "side", "aria-label": "Sections" }, h("ul", {}, SECTIONS.map((s) => h("li", {},
    h("a", { href: `#${s.id}`, "aria-current": s.id === state.section ? "page" : null, onclick: (e) => {
      e.preventDefault();
      state.section = s.id;
      history.replaceState(null, "", `#${s.id}`);
      nav.querySelectorAll("a").forEach((a) => a.removeAttribute("aria-current"));
      e.currentTarget.setAttribute("aria-current", "page");
      renderMain(main);
    } }, s.label, s.id === "comments" ? commentBadge : null)))));

  const top = h("header", { class: "topbar" },
    h("a", { class: "top-brand", href: api.siteUrl("/"), target: "_blank", rel: "noopener", title: "Open the website" },
      h("img", { src: "assets/images/logo.png".replace(/^/, api.demo ? "" : "/"), alt: "", width: "36", height: "35" }),
      h("span", {}, "Sarah’s Books ", h("small", {}, "Admin"))),
    h("div", { class: "top-status" }, statusEl, msgEl),
    h("div", { class: "top-actions" },
      h("a", { class: "btn btn-small btn-ghost", href: api.siteUrl("/"), target: "_blank", rel: "noopener" }, "View website ↗"),
      saveBtn,
      api.demo ? h("a", { class: "btn btn-small btn-ghost", href: api.logoutUrl }, "Log out")
        : h("form", { method: "post", action: api.logoutUrl, class: "logout" }, h("button", { type: "submit", class: "btn btn-small btn-ghost" }, "Log out"))));

  const demo = api.demo ? h("div", { class: "demo-note" }, "Preview of the admin. You can try everything, but nothing here changes the real website, and changes disappear when you close this page.") : null;
  app.className = "app";
  app.replaceChildren(...[demo, top, h("div", { class: "layout" }, nav, main)].filter(Boolean));
  renderMain(main);
  refreshStatus();
  refreshCommentBadge();
}

function upgradeContent(data) {
  // Comments are on, and checked first, unless Sarah has switched that off.
  if (data && typeof data === "object") {
    if (!data.comments || typeof data.comments !== "object" || Array.isArray(data.comments)) data.comments = {};
    if (data.comments.allow === undefined) data.comments.allow = true;
    if (data.comments.approve_first === undefined) data.comments.approve_first = true;
    // 10 posts and reviews to a page, shown in the box so Sarah can see what it is.
    if (!data.blog_page || typeof data.blog_page !== "object" || Array.isArray(data.blog_page)) data.blog_page = {};
    if (data.blog_page.per_page === undefined) data.blog_page.per_page = 10;
    // The Movie & TV Reviews button is off until Sarah ticks it; its name is filled in ready for then.
    if (data.blog_page.show_screen === undefined) data.blog_page.show_screen = false;
    if (data.blog_page.screen_label === undefined) data.blog_page.screen_label = "Movie & TV Reviews";
    if (data.blog_page.show_ages === undefined) data.blog_page.show_ages = true;
    if (data.blog_page.ages === undefined) data.blog_page.ages = "";
    if (data.blog_page.show_genres === undefined) data.blog_page.show_genres = true;
    if (data.blog_page.genres === undefined) data.blog_page.genres = "";
    // The TRI-SARAH-TOPS picks choice is on, with its name filled in.
    if (data.blog_page.show_favorites === undefined) data.blog_page.show_favorites = true;
    if (data.blog_page.favorite_label === undefined) data.blog_page.favorite_label = "TRI-SARAH-TOPS picks";
  }
  for (const p of Array.isArray(data?.pages) ? data.pages : []) {
    if (p && typeof p === "object" && p.book_list === "own" && !p.list_id) p.list_id = p.slug || "";
  }
  for (const b of Array.isArray(data?.books) ? data.books : []) {
    if (!b || typeof b !== "object") continue;
    if (!Array.isArray(b.downloads)) b.downloads = [];
    if (b.download) {
      if (!b.downloads.some((d) => d && d.file === b.download)) b.downloads.unshift({ file: b.download, label: "" });
      delete b.download;
      if (b.download_heading === undefined) b.download_heading = "Docs Download:";
    }
  }
  return data;
}

async function loadContent() {
  const res = await api.loadContent();
  state.data = upgradeContent(res.data);
  state.version = res.version;
  state.savedAt = res.savedAt;
  state.savedJSON = JSON.stringify(res.data);
  state.open = new WeakSet();
  renderApp();
}

loadContent().catch((err) => {
  app.className = "app-loading";
  app.replaceChildren(h("p", { class: "error" }, err.message), h("p", {}, h("a", { href: "/admin" }, "Try again")));
});
