import { createHash } from 'node:crypto';
import { relative, sep } from 'node:path';
import { LOCAL } from './options.js';

/** Runs in the page. Reads only standard tags, so there is nothing here to go out of date. */
export function readSite() {
  const meta = (...names) => {
    for (const name of names) {
      const value = document.querySelector(`meta[property="${name}" i], meta[name="${name}" i]`)?.content?.trim();
      if (value) return value.replace(/\s+/g, ' ');
    }
    return null;
  };
  const absolute = (href) => {
    try {
      return href ? new URL(href, document.baseURI).href : null;
    } catch {
      return null;
    }
  };
  const icon = document.querySelector('link[rel~="icon" i]')?.getAttribute('href');
  return {
    title: (String(document.title).trim() || meta('og:title') || location.hostname || 'Page').replace(/\s+/g, ' ').slice(0, 300),
    description: meta('description', 'og:description', 'twitter:description')?.slice(0, 500) ?? null,
    language: document.documentElement.lang || null,
    icon: absolute(icon ?? (location.protocol === 'file:' ? null : '/favicon.ico')),
    image: absolute(meta('og:image', 'twitter:image')),
  };
}

/** Page text ends up in a terminal and in Markdown, so control characters are taken out. */
const strip = (value) => String(value).replace(/[\p{Cc}\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, '');
const clean = (value) => (value === null || value === undefined ? null : strip(value).slice(0, 2000));

/** The address as it may be shown to others: no password, and no folders of this computer. */
export function publicAddress(address) {
  const url = new URL(address);
  if (url.protocol === 'file:') {
    const name = url.pathname.split('/').pop();
    try {
      return decodeURIComponent(name);
    } catch {
      return name;
    }
  }
  url.username = '';
  url.password = '';
  return url.href;
}

/** Checks what the page reported. */
export function tidySite(address, raw) {
  // Half an address leads nowhere, so one that is too long is left out as a whole.
  const link = (value) => (/^https?:/i.test(value ?? '') && value.length <= 8000 ? publicAddress(strip(value)) : null);
  return {
    url: publicAddress(address),
    title: clean(raw?.title) || 'Page',
    description: clean(raw?.description),
    language: clean(raw?.language),
    icon: link(raw?.icon),
    image: link(raw?.image),
  };
}

/** `https://www.example.com/blog/my-post/` becomes `example.com-blog-my-post`. Different pages get different names. */
export function slug(address) {
  const url = new URL(address);
  let path = url.pathname;
  try {
    path = decodeURIComponent(path);
  } catch {
    // A stray per cent sign. The raw path will do.
  }
  if (url.protocol === 'file:') path = path.split('/').pop().replace(/\.html?$/i, '');
  // `#/about` is a page of its own in many apps, `#about` is a place on the page.
  const route = /^#!?\//.test(url.hash) ? url.hash : '';
  const name = `${url.host.replace(/^www\./, '').replace(':', '-')}-${path}-${url.search}-${route}`
    .replace(/[^\p{L}\p{N}.-]+/gu, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');
  if (name.length <= 80) return name || 'page';
  // Long addresses often differ only at the end, which is cut off here.
  return `${name.slice(0, 71).replace(/[-.]+$/, '')}-${createHash('sha256').update(name).digest('hex').slice(0, 8)}`;
}

const escape = (text) => text.replace(/[\\`*_[\]<>|~]/g, '\\$&').replace(/^\s*([#+-]|\d+(?=[.)]))/, (start) => start.replace(/([#+-])$/, '\\$1'));

export const HOME = 'https://github.com/rever273/website-to-video';

/** Markdown that can be pasted into a README as it is. */
export function snippet(site, file, { credit } = {}) {
  const path = relative(process.cwd(), file).split(sep).map(encodeURIComponent).join('/');
  const title = escape(site.title);
  // A link to somebody's own computer is of no use to others.
  const link = /^https?:/i.test(site.url) && !LOCAL.test(site.url.replace(/^https?:\/\//i, '')) ? site.url.replace(/[()]/g, encodeURIComponent).replace(/\(/g, '%28').replace(/\)/g, '%29') : '';
  const linked = (text) => (link ? `[${text}](${link})` : text);
  return [
    `### ${linked(title)}`,
    linked(`![${title}](${path})`),
    site.description && escape(site.description),
    credit && `<sub>Recorded with [website-to-video](${HOME})</sub>`,
  ]
    .filter(Boolean)
    .join('\n\n')
    .concat('\n');
}
