/**
 * Mouse cursor showing the mark about to be placed. Over a playable cell the
 * pointer becomes the current player's X or O; the CSS picks it through the
 * --cursor-x and --cursor-o custom properties set here.
 *
 * Cursor images cannot read CSS variables, so the theme colours are resolved
 * in script and the images are rebuilt whenever the theme changes.
 */

const SIZE = 28;
const HOTSPOT = SIZE / 2;
const SHAPES = {
  x: '<path d="M8 8L20 20M20 8L8 20"/>',
  o: '<circle cx="14" cy="14" r="7"/>',
};

/** A CSS cursor value: the mark in `ink`, outlined in `paper` so it shows on any cell. */
function cursorValue(shape, ink, paper) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">`
    + '<g fill="none" stroke-linecap="round">'
    + `<g stroke="${paper}" stroke-width="6">${SHAPES[shape]}</g>`
    + `<g stroke="${ink}" stroke-width="3">${SHAPES[shape]}</g>`
    + '</g></svg>';
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${HOTSPOT} ${HOTSPOT}, pointer`;
}

/** The computed colour of a custom property such as --x, as rgb(). */
function resolveColour(property) {
  const probe = document.createElement('span');
  probe.style.color = `var(${property})`;
  document.body.append(probe);
  const colour = getComputedStyle(probe).color;
  probe.remove();
  return colour;
}

export function installMarkCursor(root = document.documentElement) {
  const update = () => {
    const paper = resolveColour('--bg');
    root.style.setProperty('--cursor-x', cursorValue('x', resolveColour('--x'), paper));
    root.style.setProperty('--cursor-o', cursorValue('o', resolveColour('--o'), paper));
  };
  update();
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', update);
  const themeObserver = new MutationObserver(update);
  themeObserver.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
}
