// The TRI-SARAH-TOPS picks dinosaur: a walking triceratops in gold lines, like the logo. Drawn for this site,
// in the pose of a picture the user chose (December 2026), not copied from it, and in the simple, friendly style
// of the first drawings (their round head, frill, eye and smile, tilted down). Its lines take the text colour
// around it (CSS color). Its shapes are filled with --dino-bg, so the lines behind them are hidden: that should
// be the colour of the background it sits on.
// The line thickness stays the same at every size (--dino-line). Shared by the website (render.js) and the
// admin (its list badge); both style sheets have the .dino rules.
import { esc } from "./markdown.js";

const PATHS = "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.4\" stroke-linejoin=\"round\" stroke-linecap=\"round\"><path class=\"dino-fill\" fill=\"#fff\" d=\"M 74.5 17.4 C 77.9 13.3 82.8 9.7 88.1 7.8 C 85.8 12.2 82.8 16.2 79.7 19.8 Z\"/><path class=\"dino-fill\" fill=\"#fff\" d=\"M 27.6 32 L 33.6 32 L 28.9 44 Q 28.4 45.4 26.9 45.4 L 24.7 45.4 Q 23.2 45.4 23.7 44 L 27.6 32 Z\"/><path class=\"dino-fill\" fill=\"#fff\" d=\"M 52.3 33 L 58.1 33 L 57.3 44.1 Q 57.2 45.6 55.7 45.6 L 53.5 45.6 Q 52 45.6 52 44.1 L 52.3 33 Z\"/><path class=\"dino-fill\" fill=\"#fff\" d=\"M 2.6 33.4 C 8.2 34.2 14.2 31.4 19 26.6 C 24.2 18.6 32.8 12.4 42.6 11.8 C 50.6 11.4 57.8 13.8 63.6 18 L 66.4 32.6 C 61.6 37.4 53.6 39.2 45.4 39 C 36.8 38.8 29.2 37.2 24.2 34.2 C 17.6 35.6 9.6 36.2 2.6 33.4 Z\"/><path class=\"dino-fill\" fill=\"#fff\" stroke=\"none\" d=\"M 32 35.6 L 39.2 35.6 L 40.1 44.5 Q 40.3 46 38.8 46 L 35.6 46 Q 34.1 46 33.8 44.5 L 32 35.6 Z\"/><path d=\"M 39.2 35.6 L 40.1 44.5 Q 40.3 46 38.8 46 L 35.6 46 Q 34.1 46 33.8 44.5 L 32 35.6\"/><path class=\"dino-fill\" fill=\"#fff\" stroke=\"none\" d=\"M 58.3 33.4 L 64.9 33.4 L 67.3 41.2 Q 67.8 42.6 66.3 42.6 L 63.7 42.6 Q 62.2 42.6 61.6 41.2 L 58.3 33.4 Z\"/><path d=\"M 64.9 33.4 L 67.3 41.2 Q 67.8 42.6 66.3 42.6 L 63.7 42.6 Q 62.2 42.6 61.6 41.2 L 58.3 33.4\"/><path class=\"dino-fill\" fill=\"#fff\" d=\"M 57.6 12.8 Q 56.8 11.9 57.5 11 Q 58.1 10 59.3 10.4 Q 58.6 9.4 59.5 8.6 Q 60.3 7.7 61.3 8.4 Q 60.9 7.3 61.9 6.7 Q 62.8 5.9 63.7 6.8 Q 63.5 5.6 64.6 5.2 Q 65.6 4.7 66.3 5.7 Q 66.3 4.4 67.5 4.3 Q 68.6 3.9 69.1 5 Q 69.4 3.8 70.5 3.9 Q 71.7 3.8 72 5 Q 72.5 3.8 73.6 4.1 Q 74.8 4.2 74.8 5.4 Q 75.5 4.4 76.6 4.9 Q 77.7 5.2 77.6 6.4 Q 78.4 5.5 79.3 6.2 Q 80.4 6.7 80 7.9 Q 81 7.1 81.8 8 Q 82.8 8.7 82.2 9.8 L 71.2 27.4 Q 62.1 25.8 57.6 12.8 Z\"/><path d=\"M 61.3 12.9 A 12.2 12.2 17 0 1 78 10.2\"/><path class=\"dino-fill\" fill=\"#fff\" d=\"M 66.3 22.4 C 67.9 17.1 73.1 15.6 78 17.6 C 82.9 19.5 85.5 24.2 87.7 28.9 C 88.3 30.5 88.5 32 87.8 32.7 C 86.4 33.1 85.1 32.5 84.2 31.9 C 81.5 35.1 76.3 36.4 71.5 34.9 C 66.5 33.4 64.4 28.7 66.3 22.4 Z\"/><path class=\"dino-fill\" fill=\"#fff\" d=\"M 77.5 19.1 C 81.4 15 86.7 11.8 92.4 10.3 C 89.7 14.6 86.3 18.4 82.8 22 Z\"/><path class=\"dino-fill\" fill=\"#fff\" d=\"M 84.5 25.3 C 85.9 23.7 87.2 22.6 88.7 22 C 88.2 23.9 87.7 25.8 86.8 27.4 Z\"/><circle class=\"dino-dot\" fill=\"currentColor\" stroke=\"none\" cx=\"79.0\" cy=\"25.1\" r=\"1.2\"/><path d=\"M 82.5 33.3 Q 80.1 34 78.1 32.8\"/></g>";

export const DINO_VIEWBOX = "0 0 96 48";

// label: what screen readers say, and the tooltip (e.g. "TRI-SARAH-TOPS picks"). No label: hidden from them,
// for when the words are already next to it.
export function dinoSvg(label = "", cls = "dino") {
  const name = String(label ?? "").trim();
  const a11y = name ? ` role="img" aria-label="${esc(name)}"` : ' aria-hidden="true" focusable="false"';
  return `<svg class="${esc(cls)}" viewBox="${DINO_VIEWBOX}"${a11y}>${name ? `<title>${esc(name)}</title>` : ""}${PATHS}</svg>`;
}
