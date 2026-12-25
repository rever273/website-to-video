import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';
import sharp from 'sharp';
import { layout } from '../src/frame.js';
import { UserError, record } from '../src/index.js';

const out = await mkdtemp(join(tmpdir(), 'website-to-video-test-'));
after(() => rm(out, { recursive: true, force: true }));
const page = 'test/fixture/index.html';
const small = { viewport: '640x400', width: 640, screenshot: false };

/** Milliseconds. Frames that look the same are stored once, so counting them says little. */
const length = async (file) => (await sharp(file, { animated: true }).metadata()).delay.reduce((a, b) => a + b);

test('writes GIF and MP4, draws a frame and keeps to the size limit', async () => {
  const limit = 400 * 1024;
  const result = await record(page, { ...small, out: join(out, 'formats'), duration: 1.5, format: ['gif', 'webp', 'mp4'], frame: 'browser', maxSize: '400kb', screenshot: true });
  assert.deepEqual(result.videos.map(({ format }) => format), ['gif', 'webp', 'mp4']);
  for (const { file, bytes } of result.videos) {
    assert.equal((await stat(file)).size, bytes);
    assert.ok(bytes <= limit, `${file} has ${bytes} bytes`);
  }
  assert.equal((await readFile(result.videos[2].file)).toString('latin1', 4, 8), 'ftyp');
  const alphas = [];
  const { pages, width, pageHeight } = await sharp(result.videos[1].file, { animated: true }).metadata();
  for (const page of [0, pages - 1]) {
    const picture = await sharp(result.videos[1].file, { page }).ensureAlpha().raw().toBuffer();
    // Lower left corner of the page, just outside its rounded edge.
    const { page: box } = layout('browser', 640, { width: 640, height: 400 });
    alphas.push(picture[((box.top + box.height - 1) * width + box.left) * 4 + 3]);
    for (const pixel of [0, width - 1, (pageHeight - 1) * width]) {
      // The soft edge of the shadow may leave a trace here, but no more than that.
      assert.ok(picture[pixel * 4 + 3] <= 4, `frame ${page} is not transparent around the window`);
    }
  }
  assert.ok(Math.abs(alphas[0] - alphas[1]) < 12, `the shadow changes from ${alphas[0]} to ${alphas[1]}`);
  assert.ok((await sharp(result.screenshot).metadata()).height > 360);
});

test('films in real time as well', async () => {
  const { videos } = await record(page, { ...small, out: join(out, 'live'), duration: 1.5, live: true });
  assert.equal(await length(videos[0].file), 1500);
});

test('explains what went wrong', async () => {
  await assert.rejects(record('http://localhost:59999/'), (error) => error instanceof UserError && /does not answer/.test(error.message));
  await assert.rejects(record(page, { ...small, out, to: '#nothing' }), /Nothing on the page matches/);
  await assert.rejects(record(page, { ...small, out, hide: '((' }), /not a valid CSS selector/);
  await assert.rejects(record(page, { ...small, out, background: 'blurple' }), (error) => error instanceof UserError && /not a colour/.test(error.message));
  await assert.rejects(record(page, { ...small, out: resolve('package.json') }), (error) => error instanceof UserError && /cannot be saved/.test(error.message));
});
