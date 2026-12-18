// The TRI-SARAH-TOPS picks dinosaur: a small triceratops in gold lines, like the logo, drawn for this site
// (no outside pictures). Two later drawings (December 2026, a walking one from a picture the user chose) were
// tried and taken back out: the user chose this first one. Its lines take the text colour around it (CSS color).
// Its shapes are filled with --dino-bg, so the lines behind them are hidden: that should be the colour of the
// background it sits on. The line thickness stays the same at every size (--dino-line). Shared by the website
// (render.js) and the admin (its list badge); both style sheets have the .dino rules.
import { esc } from "./markdown.js";

const PATHS = "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.4\" stroke-linejoin=\"round\" stroke-linecap=\"round\"><path class=\"dino-fill\" fill=\"#fff\" d=\"M 45.6 18.2 C 47.4 13.8 50.6 9.6 54.6 6.6 C 53.8 10.9 52.3 15 50.6 18.8 Z\"/><path class=\"dino-fill\" fill=\"#fff\" d=\"M 21.8 31 H 26.2 L 25.9 38.6 Q 25.9 40 24.5 40 H 23.1 Q 21.7 40 21.9 38.6 Z\"/><path class=\"dino-fill\" fill=\"#fff\" d=\"M 39 31 H 43.2 L 42.9 38.6 Q 42.9 40 41.5 40 H 40.3 Q 38.9 40 39.1 38.6 Z\"/><path class=\"dino-fill\" fill=\"#fff\" d=\"M 4 27.2 C 7.5 28.6 11.5 27.4 14.3 24.6 C 17.5 18.6 24.5 15.8 31.5 16.2 C 36.5 16.6 40.5 19 42.5 22 L 42.5 31 C 39.5 35 33.5 36.6 26.5 36.6 C 19.5 36.6 15.2 34.6 13.2 31.6 C 10 30.6 6.2 29.6 4 27.2 Z\"/><path class=\"dino-fill\" fill=\"#fff\" d=\"M 16 31 H 21.4 L 21.1 39.2 Q 21.1 40.6 19.7 40.6 H 17.3 Q 15.9 40.6 16.1 39.2 Z\"/><path class=\"dino-fill\" fill=\"#fff\" d=\"M 33.2 31 H 38.6 L 38.3 39.2 Q 38.3 40.6 36.9 40.6 H 34.5 Q 33.1 40.6 33.3 39.2 Z\"/><path class=\"dino-fill\" fill=\"#fff\" d=\"M 30.3 18.6 Q 29.4 18.1 29.8 17.1 Q 30 16.1 31.1 16.2 Q 30.2 15.5 30.8 14.6 Q 31.2 13.7 32.2 14 Q 31.6 13.1 32.3 12.4 Q 32.9 11.5 33.8 12 Q 33.3 11.1 34.2 10.5 Q 34.9 9.7 35.8 10.4 Q 35.4 9.4 36.4 8.9 Q 37.2 8.3 38 9.2 Q 37.8 8.1 38.8 7.8 Q 39.8 7.4 40.3 8.3 Q 40.4 7.3 41.5 7.2 Q 42.5 7 42.8 8 Q 43.1 7 44.1 7.1 Q 45.2 7.1 45.4 8.1 Q 45.8 7.2 46.8 7.5 Q 47.8 7.7 47.8 8.8 Q 48.5 7.9 49.4 8.4 Q 50.3 8.7 50.1 9.8 L 45.4 27.4 Q 37.4 28.4 30.3 18.6 Z\"/><path d=\"M 33.4 17.7 A 10.7 10.7 0 0 1 46.7 11.2\"/><path class=\"dino-fill\" fill=\"#fff\" d=\"M 40 24.5 C 40 19.6 44 17 48.6 17.4 C 53.2 17.8 56.6 21 59.6 24.4 C 60.6 25.6 61.1 26.8 60.7 27.6 C 59.6 28.3 58.4 28.1 57.5 27.8 C 56 31.2 52 33.6 47.6 33.6 C 43 33.6 40 30.2 40 24.5 Z\"/><path class=\"dino-fill\" fill=\"#fff\" d=\"M 48.6 18.8 C 50.8 14.4 54.4 10.3 58.8 7.6 C 57.6 11.9 55.8 16 53.8 19.9 Z\"/><path class=\"dino-fill\" fill=\"#fff\" d=\"M 56 22.2 C 56.8 20.5 57.6 19.3 58.7 18.4 C 58.8 20.1 58.8 21.8 58.5 23.4 Z\"/><circle class=\"dino-dot\" fill=\"currentColor\" stroke=\"none\" cx=\"51.4\" cy=\"23.4\" r=\"1.15\"/><path d=\"M 56.4 29.4 Q 54.6 30.6 52.6 30.1\"/></g>";

export const DINO_VIEWBOX = "0 0 64 44";

// label: what screen readers say, and the tooltip (e.g. "TRI-SARAH-TOPS picks"). No label: hidden from them,
// for when the words are already next to it.
export function dinoSvg(label = "", cls = "dino") {
  const name = String(label ?? "").trim();
  const a11y = name ? ` role="img" aria-label="${esc(name)}"` : ' aria-hidden="true" focusable="false"';
  return `<svg class="${esc(cls)}" viewBox="${DINO_VIEWBOX}"${a11y}>${name ? `<title>${esc(name)}</title>` : ""}${PATHS}</svg>`;
}
