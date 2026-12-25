import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import sharp from 'sharp';
import { record } from '../src/index.js';

const out = await mkdtemp(join(tmpdir(), 'website-to-video-test-'));
after(() => rm(out, { recursive: true, force: true }));
const page = 'test/fixture/index.html';
const small = { viewport: '640x400', width: 640, screenshot: false };

const pixels = (file, index) => sharp(file, { page: index }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
/** Left edge of the red or blue square, which move at 200 pixels a second. */
async function edge(file, index, row, wanted) {
  const { data, info } = await pixels(file, index);
  for (let x = 0; x < info.width; x++) {
    const at = (row * info.width + x) * 3;
    const [r, g, b] = data.subarray(at, at + 3);
    if (wanted === 'red' ? r > 180 && g < 90 && b < 90 : b > 180 && r < 90 && g < 90) return x;
  }
}

test('animations move by the same distance in every frame', async () => {
  const result = await record(page, { ...small, out: join(out, 'steady'), duration: 3, quality: 95, maxSize: 0 });
  const [video] = result.videos;
  const { pages, delay } = await sharp(video.file, { animated: true }).metadata();
  assert.equal(pages, 90);
  assert.equal(delay.reduce((a, b) => a + b), 3000);
  for (const [row, colour] of [[10, 'red'], [50, 'blue']]) {
    const path = [];
    for (let index = 0; index < 30; index++) path.push(await edge(video.file, index, row, colour));
    const steps = path.slice(1).map((x, i) => (x - path[i] + 400) % 400);
    // 200 pixels a second at 30 frames is 6.67 pixels a frame.
    assert.ok(steps.every((step) => step >= 5 && step <= 9), `${colour}: ${steps}`);
  }
  assert.deepEqual(
    [result.site.title, result.site.language, result.site.description],
    ['Test page', 'en', 'A page with everything that moves'],
  );
  assert.match(await readFile(result.snippet, 'utf8'), /Test page/);
});

test('animations in an iframe from another site keep the same pace', async () => {
  const square = '<!doctype html><style>body{margin:0}div{width:20px;height:20px;background:#f00;animation:go 20s linear infinite}@keyframes go{to{transform:translateX(4000px)}}</style><div></div>';
  const server = createServer((request, response) => {
    const { port } = server.address();
    const body = request.url === '/inner' ? square : `<!doctype html><style>body{margin:0}iframe{border:0;width:640px;height:100px}</style><iframe src="http://localhost:${port}/inner"></iframe>`;
    response.writeHead(200, { 'content-type': 'text/html' }).end(body);
  });
  await new Promise((done) => server.listen(0, done));
  try {
    const { videos } = await record(`127.0.0.1:${server.address().port}`, { ...small, out: join(out, 'iframe'), duration: 1, wait: 0, quality: 95, maxSize: 0 });
    const [first, last] = [await edge(videos[0].file, 2, 10, 'red'), await edge(videos[0].file, 17, 10, 'red')];
    // 15 frames at 30 a second are half a second, which is 100 pixels.
    assert.ok(Math.abs(last - first - 100) <= 14, `moved from ${first} to ${last}`);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test('hides the cookie banner, follows the theme and stops at an element', async () => {
  const at = async (options, y) => {
    const { videos } = await record(page, { ...small, out: join(out, JSON.stringify(options).replace(/\W/g, '')), duration: 1.5, ...options });
    const { pages } = await sharp(videos[0].file).metadata();
    const { data, info } = await pixels(videos[0].file, pages - 1);
    return [...data.subarray((y * info.width + 600) * 3, (y * info.width + 600) * 3 + 3)].map((value) => Math.round(value / 64));
  };
  const [plain, kept, dark] = [await at({}, 380), await at({ keepBanners: true }, 380), await at({ theme: 'dark', to: '#two' }, 380)];
  assert.deepEqual(plain, [4, 4, 4]);
  assert.deepEqual(kept, [4, 4, 0]);
  assert.deepEqual(dark, [0, 0, 0]);
});
