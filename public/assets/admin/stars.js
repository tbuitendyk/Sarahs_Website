// Star ratings, shared by the website (render.js), the admin's star boxes and the Goodreads copy.
// A rating is any number from 0 to 5, kept as Sarah wrote it (to two decimals): 4, 4.5, 4.75, 3.8. The user
// asked for no rounding (December 2026).

// The rating as a number from 0 to 5, or null when there is none. "4,5" is read as 4.5.
export function rating(v) {
  if (v === null || v === undefined || String(v).trim() === "") return null;
  const n = Number(String(v).trim().replace(",", "."));
  return Number.isFinite(n) ? Math.round(Math.min(5, Math.max(0, n)) * 100) / 100 : null;
}

// For screen readers and tooltips: "4", "4½", "4¾", "3.8".
const PARTS = { 25: "¼", 50: "½", 75: "¾" };
export function ratingWords(r) {
  const part = PARTS[Math.round((r % 1) * 100)];
  return part ? `${Math.floor(r) || ""}${part}` : String(r);
}

// One star: 24 wide, its points at 11.6 and 4.7 from the middle (the same shape the website draws).
export const STAR = Array.from({ length: 10 }, (_, k) => {
  const r = k % 2 ? 4.7 : 11.6, a = -Math.PI / 2 + (k * Math.PI) / 5;
  return [12 + r * Math.cos(a), 12.7 + r * Math.sin(a)];
});

// The star's area to the left of x (the shape cut by an upright line).
function areaLeftOf(x) {
  const pts = [];
  for (let i = 0; i < STAR.length; i++) {
    const [ax, ay] = STAR[i], [bx, by] = STAR[(i + 1) % STAR.length];
    if (ax <= x) pts.push([ax, ay]);
    if ((ax <= x) !== (bx <= x)) pts.push([x, ay + ((x - ax) * (by - ay)) / (bx - ax)]);
  }
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
    a += ax * by - bx * ay;
  }
  return Math.abs(a) / 2;
}
const WHOLE = areaLeftOf(24);
// FILL[k]: how far across the star (0 to 24) covers k% of its area. Worked out once.
const FILL = Array.from({ length: 101 }, (_, k) => {
  let lo = 0, hi = 24;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (areaLeftOf(mid) / WHOLE < k / 100) lo = mid; else hi = mid;
  }
  return k === 0 ? 0 : k === 100 ? 24 : (lo + hi) / 2;
});

// How far across one star (0 to 24) to fill for a part f (0 to 1) of it. This splits the star's area, not its
// width, so a quarter star looks like a quarter: ¼ is 8.94, ½ is 12 and ¾ is 15.06.
export function starFill(f) {
  const p = Math.min(100, Math.max(0, f * 100)), k = Math.floor(p), t = p - k;
  return k >= 100 ? 24 : FILL[k] + (FILL[k + 1] - FILL[k]) * t;
}
