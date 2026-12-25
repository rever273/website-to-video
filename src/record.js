import { constants, rmSync } from 'node:fs';
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { CONSENT, hideBanners, styles } from './banners.js';
import { launch, shut } from './browser.js';
import { installClock } from './clock.js';
import { checkMp4, checkSize, writeAnimation, writeMp4 } from './encode.js';
import { html, layout, mask, refresh } from './frame.js';
import { SHORT, plan } from './motion.js';
import { UserError, resolveOptions } from './options.js';
import { publicAddress, readSite, slug, snippet, tidySite } from './site.js';

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
/** Gives up on a promise after `ms`, without an error. */
const within = (ms, promise) => Promise.race([Promise.resolve(promise).catch(() => {}), sleep(ms)]);

/** Counts what the page is still loading. Streams and sockets never end, so they are left out. */
function watchNetwork(page) {
  const open = new Map();
  const kinds = new Set(['document', 'stylesheet', 'image', 'font', 'script', 'fetch', 'xhr']);
  page.on('request', (request) => kinds.has(request.resourceType()) && open.set(request, Date.now()));
  for (const event of ['requestfinished', 'requestfailed']) page.on(event, (request) => open.delete(request));
  return {
    /** Waits until nothing loads. Requests older than `patience` are taken for endless ones. */
    async quiet(limit, patience = limit) {
      const end = Date.now() + limit;
      while (Date.now() < end && [...open.values()].some((since) => Date.now() - since < patience)) await sleep(15);
    },
  };
}

async function open(page, url, { strict }) {
  // Kept separately, because a page that never finishes loading has still answered.
  let response;
  const note = (item) => item.request().isNavigationRequest() && item.frame() === page.mainFrame() && (response = item);
  page.on('response', note);
  try {
    response = (await page.goto(url, { waitUntil: 'load', timeout: 45_000 })) ?? response;
  } catch (error) {
    const text = String(error.message);
    if (/ERR_NAME_NOT_RESOLVED|ERR_ADDRESS/.test(text)) throw new UserError(`There is no website at ${url}. Check the address`);
    if (/ERR_CONNECTION|ERR_INTERNET|ERR_EMPTY|ERR_TIMED_OUT/.test(text)) throw new UserError(`${url} does not answer. Is the site running?`);
    if (/ERR_CERT|ERR_SSL/.test(text)) throw new UserError(`${url} has a problem with its security certificate`);
    if (/ERR_FILE_NOT_FOUND/.test(text)) throw new UserError(`There is no file at ${url}`);
    // Some pages never finish loading. What is there by now can still be recorded.
    if (!/timeout/i.test(text)) throw new UserError(`${url} could not be opened: ${text}`);
    // With --manual the browser may be asking the user for a password at this point.
    if (strict && !response) throw new UserError(`${url} does not answer. Is the site running?`);
  } finally {
    page.off('response', note);
  }
  const status = response?.status() ?? 200;
  if (strict && status >= 400) {
    const why = [401, 403, 429, 503].includes(status)
      ? 'The site does not let automatic browsers in. With --manual you can open it yourself and then start the recording'
      : 'Check the address in a normal browser';
    throw new UserError(`${url} answered with error ${status}. ${why}`);
  }
}

/**
 * Runs in the page. Some sites send a "prove you are human" page and still report success.
 * Such pages are short, which tells them from an article that uses the same words.
 * Phrases that ordinary pages and cookie banners use as well only count in the title.
 */
function refused() {
  const text = `${document.title}\n${document.body?.innerText ?? ''}`;
  const words =
    /prove your humanity|(verify|confirm)( that)? you('re| are) (a )?(real person|human|not a (ro)?bot)|are you a (human|robot)|blocked by network security|you have been blocked|checking your browser|detected unusual traffic|pardon our interruption/i;
  const titles = /^\s*(just a moment\.\.\.|attention required|access denied|access to this page has been denied)|security checkpoint/i;
  return text.length < 1500 && (words.test(text) || titles.test(document.title) || Boolean(document.querySelector('#px-captcha')));
}

const REFUSED = 'The site wants proof that a person is visiting, so there is nothing to record yet';

/** Applies the style rules without touching the page's HTML, which frameworks keep an eye on. */
function dress(css) {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  // Parts skipped by the browser report a guessed height, which would make the scroll jump.
  for (const element of document.querySelectorAll('body *')) {
    if (getComputedStyle(element).contentVisibility === 'auto') element.style.contentVisibility = 'visible';
  }
}

/** Loads the pictures further down. Without a set size they have no height yet, and the page would seem shorter than it is. */
async function wakePictures(ms) {
  const lazy = [...document.querySelectorAll('img[loading="lazy" i]')];
  for (const image of lazy) image.loading = 'eager';
  const loaded = lazy
    .filter((image) => !image.complete)
    .map((image) => new Promise((done) => ['load', 'error'].forEach((event) => image.addEventListener(event, done, { once: true }))));
  await Promise.race([Promise.all(loaded), globalThis.__websiteToVideo.sleep(ms)]);
}

/** Finds how far to scroll. */
function measure(stop) {
  const tool = globalThis.__websiteToVideo;
  tool.findScroller();
  const range = tool.range();
  if (!stop) return range;
  if (stop.share !== undefined) return range * stop.share;
  if (stop.pixels !== undefined) return Math.min(range, stop.pixels);
  let target;
  try {
    target = document.querySelector(stop.selector);
  } catch {
    return `"${stop.selector}" is not a valid CSS selector`;
  }
  if (!target) return `Nothing on the page matches "${stop.selector}"`;
  const inner = tool.scroller === document.scrollingElement ? 0 : tool.scroller.getBoundingClientRect().top;
  return Math.max(0, Math.min(range, target.getBoundingClientRect().top - inner + tool.scroller.scrollTop));
}

/** Only the picture library knows every colour name, so it is asked before the work starts. */
function checkColour(background) {
  try {
    sharp({ create: { width: 1, height: 1, channels: 3, background } });
  } catch {
    throw new UserError(`--background: "${background}" is not a colour. Try #ffffff or white`);
  }
}

/**
 * Records a scroll through a web page.
 * @param {string} url
 * @param {object} [given] options, see `index.d.ts`
 */
export async function record(url, given = {}) {
  const options = resolveOptions(url, given);
  if (options.background) checkColour(options.background);
  checkSize(layout(options.frame, options.width, options.screen), options.formats);
  const log = given.onMessage ?? (() => {});
  const progress = given.onProgress ?? (() => {});
  const temp = await mkdtemp(join(tmpdir(), 'website-to-video-'));
  const state = { moved: false };
  let browser;
  // Ctrl+C ends the program at once, which leaves time for this and nothing more.
  const stop = () => {
    browser?.process()?.kill();
    try {
      rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch {
      // Something still holds a file. The system empties its temporary folder in time.
    }
  };
  process.once('exit', stop);
  try {
    browser = await launch(options, { log, profile: join(temp, 'profile') });
    return await run({ state, options, browser, temp, log, progress, waitForUser: given.waitForUser });
  } catch (error) {
    if (error instanceof UserError) throw error;
    if (state.moved || /context was destroyed|cannot find context/i.test(error.message)) {
      throw new UserError('The page reloaded or moved to another address while it was being recorded. Open it in a normal browser, copy the address it ends up at and use that one');
    }
    if (/target closed|session closed|page crashed|connection closed/i.test(error.message)) {
      throw new UserError('The browser tab was closed or crashed. Try again with fewer programs open, or with a smaller --width');
    }
    throw error;
  } finally {
    process.off('exit', stop);
    if (browser) await shut(browser);
    await rm(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {});
  }
}

async function run({ state, options, browser, temp, log, progress, waitForUser }) {
  const { screen, fps } = options;
  const box = layout(options.frame, options.width, screen);
  const page = (await browser.pages())[0] ?? (await browser.newPage());
  const client = await page.createCDPSession();

  /* ---- Clock in the page and its workers ---- */
  const workers = new Set();
  // Iframes from other sites run in processes of their own, each with its own animation speed.
  const outside = new Set();
  let frozen = false;
  const freeze = async (session) => {
    await session.send('Animation.enable');
    await session.send('Animation.setPlaybackRate', { playbackRate: 0 });
  };
  if (!options.live) {
    const expression = `typeof WorkerGlobalScope !== 'undefined' && ((${installClock})(), true)`;
    client.connection().on('sessionattached', (session) => {
      // This message is first in line, so it runs before the worker's own script.
      session
        .send('Runtime.evaluate', { expression })
        .then(({ result }) => {
          if (result.value) return void workers.add(session);
          outside.add(session);
          if (frozen) return freeze(session);
        })
        .catch(() => {});
    });
    client.connection().on('sessiondetached', (session) => {
      workers.delete(session);
      outside.delete(session);
    });
  }
  await page.evaluateOnNewDocument(installClock);

  /* ---- Page ---- */
  const network = watchNetwork(page);
  // At least as many pixels as the result needs, so that nothing is stretched.
  const density = Math.max(1, Math.min(3, Math.ceil((box.page.width / screen.width) * 100) / 100));
  await page.setViewport({ width: screen.width, height: screen.height, deviceScaleFactor: density, isMobile: Boolean(screen.mobile), hasTouch: Boolean(screen.mobile) });
  // Without this, a computer with animations switched off would record a still page.
  const media = [{ name: 'prefers-reduced-motion', value: 'no-preference' }];
  if (options.theme) media.push({ name: 'prefers-color-scheme', value: options.theme });
  await page.emulateMediaFeatures(media);
  if (screen.mobile) {
    // Many sites choose their phone version by this line. Tablets leave out the word "Mobile".
    const phone = options.device === 'phone';
    const userAgent = (await browser.userAgent()).replace(/\([^)]*\)/, '(Linux; Android 10; K)').replace(/ Safari\//, phone ? ' Mobile Safari/' : ' Safari/');
    await page.setUserAgent({ userAgent, userAgentMetadata: { platform: 'Android', platformVersion: '10.0.0', architecture: '', model: '', mobile: phone } });
  }

  // While the user prepares the page, its questions are theirs to answer.
  let attended = options.manual;
  let filming = false;
  let asked;
  const answer = (dialog) => {
    // "Leave this page?" is a yes for our own reload. During the recording the page has to stay.
    const leave = dialog.type() === 'beforeunload' && !filming;
    return (leave ? dialog.accept() : dialog.dismiss()).catch(() => {});
  };
  page.on('dialog', (dialog) => (attended ? (asked = dialog) : answer(dialog)));

  const admitted = async () => {
    let blocked;
    let timer;
    const late = new Promise((_, fail) => {
      timer = setTimeout(() => fail(new UserError(`${options.url} is too busy to answer, so it cannot be recorded. Check that it works in a normal browser`)), 20_000);
    });
    try {
      // Such pages like to reload themselves, and the question is lost then.
      for (let attempt = 0; blocked === undefined && attempt < 6; attempt++) {
        const question = page.evaluate(refused).catch((error) => {
          if (!/context|navigated|detached/i.test(error.message)) throw error;
          return sleep(1000);
        });
        blocked = await Promise.race([question, late]);
      }
    } finally {
      clearTimeout(timer);
    }
    if (blocked) {
      throw new UserError(`${REFUSED}. Add --manual: a window opens, you pass the check yourself and press Enter here`);
    }
  };
  progress('open', 0);
  await open(page, options.url, { strict: !options.manual });
  if (options.manual) {
    if (!waitForUser) throw new UserError('--manual needs a terminal to press Enter in');
    await waitForUser();
    attended = false;
    // A box that is still open would hold up everything below.
    if (asked) await answer(asked);
    if (await page.evaluate(refused)) log(`${REFUSED}. The video may show only that notice`);
  } else {
    await network.quiet(5000);
    await admitted();
  }
  for (const selector of options.hide) {
    const valid = await page.evaluate((text) => { try { document.querySelector(text); return true; } catch { return false; } }, selector);
    if (!valid) throw new UserError(`--hide: "${selector}" is not a valid CSS selector`);
  }

  if (!options.manual) {
    // A quick trip down the page fills the cache. The page then starts afresh, with its entrance effects unspent.
    await page.evaluate(dress, styles(options));
    await page.evaluate(async () => {
      const tool = globalThis.__websiteToVideo;
      tool.findScroller();
      for (let y = 0, count = 0; y < tool.range() && count < 40; y += innerHeight, count++) {
        tool.scrollTo(y);
        await tool.sleep(120);
      }
    });
    await network.quiet(4000, 3000);
    // By way of an empty page, or the browser would restore the old scroll position.
    await page.goto('about:blank');
    await open(page, options.url, { strict: true });
    await network.quiet(5000);
    await admitted();
  }
  await within(3000, page.evaluate(() => document.fonts.ready.then(() => {})));
  await page.evaluate(dress, styles(options));
  await sleep(options.wait * 1000);
  if (!options.keepBanners) await within(5000, page.evaluate(hideBanners, CONSENT));
  if (options.manual) await page.evaluate(() => scrollTo(0, 0));
  await page.evaluate(wakePictures, 10_000);

  // Only new documents count. Many pages change their address while they scroll and stay where they are.
  await client.send('Page.enable');
  client.on('Page.frameNavigated', ({ frame }) => !frame.parentId && (state.moved = true));
  filming = true;
  const site = tidySite(options.url, await page.evaluate(readSite));
  let distance = await page.evaluate(measure, options.stop);
  if (typeof distance === 'string') throw new UserError(`--to: ${distance}`);
  if (options.short) distance = Math.min(distance, SHORT * screen.height);
  else if (!options.stop && !options.duration && distance > 25 * screen.height) {
    log(`This page is ${Math.round(distance / screen.height)} screens tall, so it passes by quickly. Add --short for its first ${SHORT} screens, or --duration 60 for more time`);
  }
  if (!distance) log('This page fits on one screen, so the video shows it without scrolling');
  const camera = plan({ distance, viewport: screen.height, duration: options.duration, loop: options.loop });
  const count = Math.max(2, Math.round(camera.seconds * fps));

  /* ---- Picture around the page ---- */
  const framed = options.frame !== 'none';
  if (options.background && !framed) log('--background only shows together with --frame');
  let extras = [];
  if (framed) {
    const tab = await browser.newPage();
    await tab.setViewport({ width: box.width, height: box.height });
    const address = publicAddress(options.url).replace(/^https?:\/\//, '').replace(/[?#].*$/, '').replace(/\/$/, '');
    await tab.setContent(html(options.frame, box, { address, dark: options.theme === 'dark' }));
    const base = Buffer.from(await tab.screenshot({ omitBackground: true }));
    await tab.close();
    extras = [{ input: mask(box), blend: 'dest-in' }, { input: base, blend: 'dest-over' }];
  }
  if (options.formats.includes('mp4')) await checkMp4({ browser, width: box.width, height: box.height });
  await page.bringToFront();

  // Before the long part, so that a folder without write access does not cost a whole recording.
  const target = join(options.out, slug(options.url));
  try {
    await mkdir(target, { recursive: true });
    await access(target, constants.W_OK);
  } catch (error) {
    throw new UserError(`The results cannot be saved in ${target}: ${error.message}. Choose another folder with --out`);
  }

  const folder = join(temp, 'frames');
  await mkdir(folder, { recursive: true });
  async function finish(data, index) {
    let picture = sharp(data).resize({ width: box.page.width, height: box.page.height, fit: 'fill', kernel: 'lanczos3' });
    if (framed) {
      const { left, top, width, height } = box.page;
      const placed = await picture
        .ensureAlpha()
        .extend({ left, top, right: box.width - left - width, bottom: box.height - top - height, background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .raw()
        .toBuffer({ resolveWithObject: true });
      const whole = await sharp(placed.data, { raw: placed.info }).composite(extras).raw().toBuffer({ resolveWithObject: true });
      refresh(whole.data, box, index);
      picture = sharp(whole.data, { raw: whole.info });
    } else {
      picture = picture.removeAlpha();
    }
    const file = join(folder, `${String(index).padStart(5, '0')}.png`);
    await picture.png({ compressionLevel: 1 }).toFile(file);
    return file;
  }
  const shoot = async () => {
    const { data } = await client.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
    return Buffer.from(data, 'base64');
  };

  /* ---- Frames ---- */
  const files = options.live ? await shootLive() : await shootSteady();

  /** One frame at a time, with the clock of the page in our hands. */
  async function shootSteady() {
    frozen = true;
    await freeze(client);
    await Promise.all([...outside].map((session) => within(600, freeze(session))));
    const ms = 1000 / fps;
    const slow = new Set();
    let patience = 20_000;
    /** Moves an iframe or a worker. One that does not answer is left alone until it does. */
    const nudge = (target, move) => {
      if (slow.has(target)) return;
      slow.add(target);
      return within(600, move().catch(() => {}).then(() => slow.delete(target)));
    };
    const step = async (y) => {
      const frames = page.frames().filter((frame) => frame !== page.mainFrame()).slice(0, 12);
      await Promise.all([
        page.evaluate((ms, y) => globalThis.__websiteToVideo.step(ms, y), ms, y),
        ...frames.map((frame) => nudge(frame, () => frame.evaluate((ms) => globalThis.__websiteToVideo?.step(ms), ms))),
        ...[...workers].map((worker) =>
          nudge(worker, () => worker.send('Runtime.evaluate', { expression: `__websiteToVideo.step(${ms})`, awaitPromise: true })),
        ),
      ]);
      // Pages full of adverts load without end, so the waiting has a limit for the whole video.
      const asked = Date.now();
      await network.quiet(Math.min(1200, patience), 900);
      patience -= Date.now() - asked;
      await page.evaluate(() => globalThis.__websiteToVideo.settle(1500));
      if (workers.size) await page.evaluate(() => globalThis.__websiteToVideo.paint());
    };
    const saved = [];
    const busy = new Set();
    for (let index = 0; index < count; index++) {
      // Some boxes take their time to appear.
      if (index % 10 === 5 && !options.keepBanners) await within(1000, page.evaluate(hideBanners, CONSENT));
      await step(camera.at(index / fps));
      const job = finish(await shoot(), index).then((file) => {
        saved[index] = file;
        busy.delete(job);
      });
      // The error is reported by the wait below. This keeps Node from ending the program first.
      job.catch(() => {});
      busy.add(job);
      if (busy.size > 3) await Promise.race(busy);
      progress('record', (index + 1) / count);
    }
    await Promise.all(busy);
    if (await page.evaluate(() => globalThis.__websiteToVideo.stuckVideos())) log('A video on this page stands still, because its server does not let the recorder move it. Try --live');
    return saved;
  }

  /** Plain filming in real time, for pages that do not get along with a stopped clock. */
  async function shootLive() {
    const shots = [];
    const began = performance.now();
    for (let t = 0; t < camera.seconds; t = (performance.now() - began) / 1000) {
      await page.evaluate((y) => globalThis.__websiteToVideo.scrollTo(y), camera.at(t));
      const at = (performance.now() - began) / 1000;
      const file = join(temp, `live-${shots.length}.png`);
      await writeFile(file, await shoot());
      shots.push({ at, file });
      progress('record', t / camera.seconds);
    }
    const saved = [];
    let shot = 0;
    for (const [index, item] of shots.entries()) item.file = await finish(await readFile(item.file), index);
    for (let index = 0; index < count; index++) {
      while (shots[shot + 1]?.at <= index / fps) shot++;
      saved.push(shots[shot].file);
    }
    return saved;
  }

  /* ---- Files ---- */
  const result = { folder: target, site, seconds: count / fps, videos: [] };
  for (const [index, format] of options.formats.entries()) {
    progress('encode', index / options.formats.length, format);
    const out = join(target, `video.${format}`);
    // WebP keeps the space around a frame transparent. The other two need a colour there.
    const background = framed ? (options.background ?? (format === 'webp' ? undefined : '#ffffff')) : undefined;
    const common = { files, out, format, fps, quality: options.quality, maxSize: options.maxSize, background, width: box.width, height: box.height };
    const details = format === 'mp4' ? await writeMp4({ ...common, browser, log }) : await writeAnimation({ ...common, temp: join(temp, format), log });
    result.videos.push({ format, file: out, ...details });
  }
  progress('encode', 1);
  if (options.screenshot) {
    result.screenshot = join(target, 'screenshot.png');
    let picture = sharp(files[0]);
    if (framed && options.background) picture = picture.flatten({ background: options.background });
    await picture.png({ compressionLevel: 9 }).toFile(result.screenshot);
  }
  result.info = join(target, 'site.json');
  await writeFile(result.info, `${JSON.stringify(site, null, 2)}\n`);
  const shown = result.videos.find(({ format }) => format !== 'mp4');
  if (shown) {
    result.markdown = snippet(site, shown.file, options);
    result.snippet = join(target, 'README-snippet.md');
    await writeFile(result.snippet, result.markdown);
  }
  return result;
}
