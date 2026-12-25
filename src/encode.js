import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { UserError } from './options.js';

// The cache keeps files open, and Windows does not let anyone move or delete an open file.
sharp.cache(false);

/** Runs `job` for every item, a few at a time. */
export async function each(items, job, limit = Math.max(2, Math.min(6, availableParallelism() - 2))) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await job(items[index], index);
      }
    }),
  );
  return results;
}

/** Whole milliseconds per frame that add up to the right total. GIF counts in hundredths. */
export function delays(count, fps, unit = 1) {
  const at = (index) => Math.round((index * 1000) / fps / unit) * unit;
  return Array.from({ length: count }, (_, index) => at(index + 1) - at(index));
}

/** The most pixels a side can have in each format. */
const LONGEST_SIDE = { webp: 16_383, gif: 65_535 };

/** Asked before the recording starts, so that a refusal does not cost the finished frames. */
export function checkSize({ width, height }, formats) {
  for (const format of formats) {
    if (Math.max(width, height) > (LONGEST_SIDE[format] ?? Infinity)) {
      throw new UserError(`A ${format} of ${width}x${height} pixels is too large, the format ends at ${LONGEST_SIDE[format]} a side. Choose a smaller --width`);
    }
  }
}

function animate(files, { format, fps, quality, background }) {
  let picture = files.length > 1 ? sharp(files, { join: { animated: true }, limitInputPixels: false }) : sharp(files[0]);
  if (background) picture = picture.flatten({ background });
  if (format === 'gif') {
    return picture.gif({ loop: 0, delay: delays(files.length, fps, 10), effort: 4, colours: quality >= 60 ? 256 : 128, interFrameMaxError: quality >= 60 ? 4 : 10, dither: quality >= 60 ? 0.6 : 0.2 });
  }
  // Without `minSize` the encoder skips faint changes, and slow fades leave blocky traces.
  // Transparency stays exact. Small losses in it would pile up from frame to frame around the corners.
  return picture.webp({ loop: 0, delay: delays(files.length, fps), quality, alphaQuality: 100, effort: 2, minSize: true });
}

/** Smaller and smaller versions to try when the first one is over the limit. */
export function ladder({ format, quality, fps }) {
  const steps = [];
  // Browsers slow down a GIF with more than 50 frames a second instead of playing it.
  if (format === 'gif' && fps > 50) fps /= 2;
  const add = (step) => steps.push({ quality, fps, scale: 1, ...step });
  add({});
  const lower = fps > 20 ? fps / 2 : fps;
  if (format === 'webp') {
    for (const q of [65, 55, 45, 35]) if (q < quality) add({ quality: q });
    for (const scale of [0.85, 0.7, 0.55]) add({ quality: Math.min(quality, 40), scale });
    for (const scale of [0.7, 0.55, 0.42, 0.33]) add({ quality: Math.min(quality, 35), scale, fps: lower });
  } else {
    // A GIF gains little from fewer colours, so the frame rate and the size go first.
    if (lower < fps) add({ fps: lower });
    for (const scale of [0.85, 0.7, 0.55, 0.42, 0.33]) add({ fps: lower, scale, quality: Math.min(quality, 50) });
  }
  return steps;
}

const tooBig = (format) => `The ${format} is as small as it gets and still over the limit. Try a shorter --duration`;

/** Writes an animated WebP or GIF that fits into `maxSize` bytes. */
export async function writeAnimation({ files, temp, out, format, fps, quality, maxSize, background, width, log = () => {} }) {
  const steps = ladder({ format, quality, fps });

  const pick = (step) => {
    const every = Math.round(fps / step.fps);
    return files.filter((_, index) => index % every === 0);
  };
  /** Every small picture is made once, even when two pieces ask for it at the same time. */
  const shrunk = new Map();
  async function shrink(step, picked) {
    if (step.scale === 1) return picked;
    const folder = join(temp, `x${step.scale}`);
    await mkdir(folder, { recursive: true });
    return each(picked, async (file) => {
      const small = join(folder, file.slice(dirname(file).length + 1));
      if (!shrunk.has(small)) {
        shrunk.set(small, sharp(file).resize({ width: 2 * Math.round((width * step.scale) / 2), kernel: 'lanczos3' }).png({ compressionLevel: 1 }).toFile(small));
      }
      await shrunk.get(small);
      return small;
    });
  }
  const encode = async (step, frames) => animate(frames, { format, fps: step.fps, quality: step.quality, background }).toBuffer();

  let start = 0;
  if (Number.isFinite(maxSize) && files.length > 60) {
    // Encoding everything takes a while, so three short pieces predict the size first.
    for (; start < steps.length - 1; start++) {
      const frames = pick(steps[start]);
      const piece = Math.min(10, Math.floor(frames.length / 3));
      const parts = [0.2, 0.5, 0.8].map((at) => Math.min(frames.length - piece, Math.floor(at * frames.length)));
      // A piece starts with a complete picture, which the finished file has only once in a while.
      const sizes = await each(parts, async (at) => {
        const part = await shrink(steps[start], frames.slice(at, at + piece));
        const [whole, first] = [await encode(steps[start], part), await encode(steps[start], part.slice(0, 1))];
        return (whole.length - first.length) / (piece - 1);
      });
      const guess = (sizes.reduce((sum, size) => sum + size, 0) / parts.length) * frames.length;
      if (guess < maxSize * 1.05) break;
    }
  }
  for (let index = start; index < steps.length; index++) {
    const step = steps[index];
    const data = await encode(step, await shrink(step, pick(step)));
    if (data.length <= maxSize || index === steps.length - 1) {
      await writeFile(out, data);
      const result = { bytes: data.length, width: Math.round(width * step.scale), fps: step.fps, quality: step.quality };
      if (data.length > maxSize) log(tooBig(format));
      else if (index) log(`To fit the size limit, the ${format} was saved ${result.width} pixels wide with ${result.fps} frames a second and quality ${result.quality}`);
      return result;
    }
  }
}

/** Chrome has an H.264 encoder built in, so no extra program is needed. */
export async function writeMp4({ log = () => {}, ...job }) {
  const { files, fps, quality, maxSize, width, height, out } = job;
  const seconds = files.length / fps;
  let bitrate = Math.min(width * height * fps * (0.04 + (0.14 * quality) / 100), ((maxSize * 8) / seconds) * 0.85);
  let data;
  for (let attempt = 0; attempt < 3; attempt++) {
    data = await encodeMp4({ ...job, bitrate: Math.max(50_000, Math.round(bitrate)) });
    if (data.length <= maxSize) break;
    // The encoder takes the bitrate as a wish. Busy pages need a stricter one.
    bitrate *= (maxSize / data.length) * 0.8;
  }
  await writeFile(out, data);
  if (data.length > maxSize) log(tooBig('mp4'));
  return { bytes: data.length, width, fps, quality };
}

/** Opens a tab with the encoder library and closes it after the job. */
async function withEncoder(browser, job) {
  const library = join(dirname(createRequire(import.meta.url).resolve('mediabunny')), 'mediabunny.min.cjs');
  const page = await browser.newPage();
  try {
    // Encoders are only open to secure pages, so the tab gets an address of its own that never leaves the machine.
    await page.setRequestInterception(true);
    page.on('request', (request) => request.respond({ contentType: 'text/html', body: '<!doctype html><title>encoder</title>' }));
    await page.goto('https://encoder.invalid/');
    await page.addScriptTag({ content: await readFile(library, 'utf8') });
    return await job(page);
  } finally {
    await page.close().catch(() => {});
  }
}

const NO_MP4 = 'This browser cannot write MP4. Install Google Chrome or Microsoft Edge, or choose webp or gif';

/** Asks the browser before the recording starts, so that a refusal does not cost the finished frames. */
export async function checkMp4({ browser, width, height }) {
  const [fits, small] = await withEncoder(browser, (page) =>
    page.evaluate(
      (sizes) => Promise.all(sizes.map((size) => globalThis.Mediabunny.canEncodeVideo('avc', { ...size, bitrate: 1_000_000 }))),
      [{ width, height }, { width: 640, height: 360 }],
    ),
  );
  if (!fits) throw new UserError(small ? `An MP4 of ${width}x${height} pixels is too large for this browser. Choose a smaller --width` : NO_MP4);
}

function encodeMp4({ browser, files, fps, background, width, height, bitrate }) {
  return withEncoder(browser, async (page) => {
    const ready = await page.evaluate(
      async ({ width, height, bitrate }) => {
        const { Output, Mp4OutputFormat, BufferTarget, CanvasSource, canEncodeVideo } = globalThis.Mediabunny;
        if (!(await canEncodeVideo('avc', { width, height, bitrate }))) return false;
        const canvas = new OffscreenCanvas(width, height);
        const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
        const source = new CanvasSource(canvas, { codec: 'avc', bitrate, keyFrameInterval: 2 });
        output.addVideoTrack(source);
        await output.start();
        Object.assign(globalThis, { job: { canvas, context: canvas.getContext('2d', { alpha: false }), output, source } });
        return true;
      },
      { width, height, bitrate },
    );
    if (!ready) throw new UserError(NO_MP4);

    for (const [index, file] of files.entries()) {
      let picture = sharp(file);
      if (background) picture = picture.flatten({ background });
      const data = (await picture.jpeg({ quality: 95, chromaSubsampling: '4:4:4' }).toBuffer()).toString('base64');
      await page.evaluate(
        async (data, index, fps) => {
          const { context, source } = globalThis.job;
          const bytes = Uint8Array.from(atob(data), (sign) => sign.charCodeAt(0));
          const image = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
          context.drawImage(image, 0, 0);
          image.close();
          await source.add(index / fps, 1 / fps);
        },
        data,
        index,
        fps,
      );
    }
    const base64 = await page.evaluate(async () => {
      const { output } = globalThis.job;
      await output.finalize();
      const reader = new FileReader();
      reader.readAsDataURL(new Blob([output.target.buffer]));
      await new Promise((done) => (reader.onload = done));
      return reader.result.slice(reader.result.indexOf(',') + 1);
    });
    return Buffer.from(base64, 'base64');
  });
}
