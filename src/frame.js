/** Draws a browser window or a phone around the page. Sizes are in output pixels. */

const escape = (text) => text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);

/** How large the page itself may be so that the whole picture is `width` wide. */
export function layout(kind, width, screen) {
  const even = (value) => 2 * Math.round(value / 2);
  const ratio = screen.height / screen.width;
  if (kind === 'none') {
    const w = even(width);
    return { width: w, height: even(w * ratio), page: { left: 0, top: 0, width: w, height: even(w * ratio) }, radius: [0, 0] };
  }
  const phone = kind === 'phone';
  const margin = Math.round(width * (phone ? 0.05 : 0.03));
  const bezel = phone ? Math.max(4, Math.round(width * 0.025)) : 0;
  const bar = phone ? 0 : Math.max(18, Math.round(width * 0.04));
  const w = width - 2 * (margin + bezel);
  const h = Math.round(w * ratio);
  const corner = Math.round(width * (phone ? 0.09 : 0.012));
  return {
    width: even(width),
    height: even(h + bar + 2 * (margin + bezel)),
    page: { left: margin + bezel, top: margin + bezel + bar, width: w, height: h },
    radius: phone ? [corner, corner] : [0, corner],
    bar,
    bezel,
    corner,
  };
}

export function html(kind, box, { address, dark }) {
  const { page, bar, bezel, corner } = box;
  const [ground, field, ink, line] = dark
    ? ['#26282c', '#17181b', '#b9bdc6', 'rgba(255,255,255,.14)']
    : ['#eceef2', '#ffffff', '#4a4f5a', 'rgba(0,0,0,.14)'];
  const outer = { left: page.left - bezel, top: page.top - bezel - bar, width: page.width + 2 * bezel, height: page.height + bar + 2 * bezel };
  const inside =
    kind === 'browser'
      ? `<div class="bar"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i><span>${escape(address)}</span></div>`
      : '';
  return `<!doctype html><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0}
    html,body{background:transparent;overflow:hidden}
    .box{position:absolute;left:${outer.left}px;top:${outer.top}px;width:${outer.width}px;height:${outer.height}px;
      border-radius:${corner + bezel}px;background:${kind === 'phone' ? '#101114' : ground};
      box-shadow:0 0 0 1px ${kind === 'phone' ? '#3a3d44' : line},0 ${bar / 5 + 4}px ${bar / 2 + 12}px rgba(0,0,0,.22)}
    .bar{height:${bar}px;display:flex;align-items:center;gap:${bar * 0.2}px;padding:0 ${bar * 0.4}px}
    i{width:${bar * 0.3}px;height:${bar * 0.3}px;border-radius:50%}
    span{flex:1;margin:0 ${bar * 1.6}px 0 ${bar}px;height:${bar * 0.64}px;border-radius:${bar}px;padding:0 1em;
      background:${field};color:${ink};font:${bar * 0.36}px/${bar * 0.64}px system-ui,sans-serif;
      text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  </style><div class="box">${inside}</div>`;
}

/** White where the page shows, transparent elsewhere. Cuts the rounded corners. */
export function mask({ width, height, page, radius: [top, bottom] }) {
  const { left: x, top: y, width: w, height: h } = page;
  const path = `M${x + top} ${y}h${w - 2 * top}a${top} ${top} 0 0 1 ${top} ${top}v${h - top - bottom}a${bottom} ${bottom} 0 0 1 ${-bottom} ${bottom}h${2 * bottom - w}a${bottom} ${bottom} 0 0 1 ${-bottom} ${-bottom}v${top + bottom - h}a${top} ${top} 0 0 1 ${top} ${-top}z`;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><path fill="#fff" d="${path}"/></svg>`);
}

/**
 * The WebP encoder repeats half-transparent pixels that did not change by drawing them
 * once more on top of themselves, so the shadow in the corners gets darker with every
 * frame. A difference of one step in 255 is invisible and makes it start from scratch.
 */
export function refresh(pixels, { width, page, radius }, index) {
  const size = Math.max(...radius);
  for (const top of [page.top, page.top + page.height - size]) {
    for (const left of [page.left, page.left + page.width - size]) {
      for (let y = top; y < top + size; y++) {
        for (let x = left; x < left + size; x++) {
          const at = (y * width + x) * 4 + 3;
          if (pixels[at] > 3 && pixels[at] < 255) pixels[at] -= index % 3;
        }
      }
    }
  }
}
