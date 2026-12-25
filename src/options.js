import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** An error the user can act on. The command line prints its message without a stack trace. */
export class UserError extends Error {}

export const FORMATS = ['webp', 'gif', 'mp4'];
export const DEVICES = {
  desktop: { width: 1280, height: 720 },
  tablet: { width: 820, height: 1100, mobile: true },
  phone: { width: 390, height: 844, mobile: true },
};
export const FRAMES = ['none', 'browser', 'phone'];
/** Width of the finished video when none is given. */
const WIDTHS = { desktop: 960, tablet: 640, phone: 390 };

/** This computer and the local network, where servers rarely have a certificate. */
export const LOCAL =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|0\.0\.0\.0|\[::1\]|([\w-]+\.)+local(host)?)(:|\/|$)/i;

/** Accepts `example.com`, `localhost:3000`, a full address or a path to an HTML file. */
export function parseUrl(input) {
  const text = String(input ?? '').trim();
  if (!text) throw new UserError('Which page? Add its address, for example: npx website-to-video https://example.com');
  if (/\.html?$/i.test(text) && existsSync(text)) return pathToFileURL(resolve(text)).href;
  const complete = /^[a-z][a-z\d+.-]*:\/\//i.test(text);
  const full = complete ? text : `${LOCAL.test(text) ? 'http' : 'https'}://${text}`;
  let url;
  try {
    url = new URL(full);
  } catch {
    throw new UserError(`"${text}" is not a web address. Try something like https://example.com`);
  }
  if (!['http:', 'https:', 'file:'].includes(url.protocol)) {
    throw new UserError(`Only http and https pages can be recorded, not "${url.protocol}"`);
  }
  // With http:// in front, a single word is a computer on the local network.
  if (!complete && !url.hostname.includes('.') && !LOCAL.test(url.host) && !url.hostname.startsWith('[')) {
    throw new UserError(`"${text}" is not a full web address. Did you mean ${url.hostname}.com?`);
  }
  return url.href;
}

/** `8mb`, `500 KB` or a number of megabytes, in bytes. `0` or `none` means no limit. */
export function parseSize(input) {
  if (/^(0|none|off)$/i.test(String(input).trim())) return Infinity;
  const match = /^\s*(\d+(?:\.\d+)?)\s*(kb|mb|k|m)?\s*$/i.exec(String(input));
  if (!match) throw new UserError(`"${input}" is not a size. Try 5mb or 800kb`);
  const bytes = Number(match[1]) * (/^k/i.test(match[2] ?? 'm') ? 1024 : 1024 * 1024);
  if (bytes < 50 * 1024) throw new UserError('The smallest size limit is 50kb');
  return bytes;
}

/** Where to stop: `60%`, `2400` pixels or a CSS selector. */
export function parseStop(input) {
  if (input === undefined) return undefined;
  const text = String(input).trim();
  const match = /^(\d+(?:\.\d+)?)(%|px)?$/.exec(text);
  if (!match) return { selector: text };
  return match[2] === '%' ? { share: Math.min(1, Number(match[1]) / 100) } : { pixels: Number(match[1]) };
}

function number(value, name, min, max) {
  const result = Number(value);
  if (!Number.isFinite(result) || result < min || result > max) {
    throw new UserError(`--${name} must be a number from ${min} to ${max}, not "${value}"`);
  }
  return result;
}

function oneOf(value, name, allowed) {
  const text = String(value).toLowerCase();
  if (!allowed.includes(text)) throw new UserError(`--${name} can be ${allowed.join(', ')}, not "${value}"`);
  return text;
}

const list = (value) =>
  [value ?? []].flat().flatMap((item) => String(item).split(',')).map((item) => item.trim()).filter(Boolean);

/** Checks everything a caller passed and fills in the rest. */
export function resolveOptions(url, given = {}) {
  const frame = oneOf(given.frame ?? 'none', 'frame', FRAMES);
  // A phone frame asks for the phone version of the page.
  const device = oneOf(given.device ?? (frame === 'phone' ? 'phone' : 'desktop'), 'device', Object.keys(DEVICES));
  if (frame === 'phone' && device !== 'phone') throw new UserError(`--frame phone goes with --device phone. For a ${device} page use --frame browser`);
  const screen = { ...DEVICES[device] };
  if (given.viewport !== undefined) {
    const match = /^(\d{2,4})\s*[x×*]\s*(\d{2,4})$/i.exec(String(given.viewport));
    if (!match) throw new UserError(`--viewport looks like 1280x720, not "${given.viewport}"`);
    screen.width = number(match[1], 'viewport', 200, 3840);
    screen.height = number(match[2], 'viewport', 200, 3840);
  }

  const formats = [...new Set(list(given.format ?? 'webp').map((item) => oneOf(item, 'format', FORMATS)))];
  if (!formats.length) throw new UserError(`--format can be ${FORMATS.join(', ')}`);
  const background = given.background === undefined ? undefined : String(given.background).trim();
  if (background && !/^(#[\da-f]{3,8}|[a-z]+)$/i.test(background)) {
    throw new UserError(`--background takes a colour such as #ffffff or white, not "${background}"`);
  }

  if (given.short && given.to !== undefined) throw new UserError('--short and --to both say where to stop. Use one of them');

  return {
    url: parseUrl(url),
    out: resolve(String(given.out ?? 'website-to-video')),
    formats,
    device,
    screen,
    width: Math.round(number(given.width ?? Math.min(WIDTHS[device], screen.width), 'width', 160, 3840)),
    fps: number(given.fps ?? 30, 'fps', 5, 60),
    quality: Math.round(number(given.quality ?? 75, 'quality', 10, 100)),
    maxSize: parseSize(given.maxSize ?? '10mb'),
    duration: given.duration === undefined ? undefined : number(given.duration, 'duration', 1, 120),
    wait: number(given.wait ?? 1, 'wait', 0, 60),
    stop: parseStop(given.to),
    short: Boolean(given.short),
    loop: Boolean(given.loop),
    theme: given.theme === undefined ? undefined : oneOf(given.theme, 'theme', ['dark', 'light']),
    frame,
    background,
    // Commas are common inside selectors, so these are never split.
    hide: [given.hide ?? []].flat().map(String),
    keepBanners: Boolean(given.keepBanners),
    screenshot: given.screenshot !== false,
    manual: Boolean(given.manual),
    live: Boolean(given.live),
    credit: Boolean(given.credit),
    browser: given.browser || process.env.CHROME_PATH,
  };
}
