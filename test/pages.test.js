import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import sharp from 'sharp';
import { UserError, record } from '../src/index.js';

const tall = '<!doctype html><style>body{margin:0;background:#fff}section{height:900px}</style><section></section><section></section>';
const agents = [];
const picture = await sharp({ create: { width: 300, height: 500, channels: 3, background: '#0f0' } }).png().toBuffer();
let film;
const pages = {
  '/leave': () => `${tall}<script>addEventListener('beforeunload', (event) => { event.preventDefault(); event.returnValue = 'x'; })</script>`,
  '/lazy': () => `<!doctype html><style>body{margin:0}p{height:700px;margin:0}img{display:block}footer{height:400px;background:#00f}</style>
    ${Array.from({ length: 15 }, (_, i) => `<p>Text</p><img loading="lazy" src="/picture?${i}">`).join('')}<footer></footer>`,
  '/cookies': () => `${tall}<div style="position:fixed;bottom:0">Please accept cookies to continue. <button>Accept</button></div>`,
  '/spy': () => `${tall}<script>let n = 0; addEventListener('scroll', () => history.replaceState(null, '', '#part' + n++))</script>`,
  '/film': () => '<!doctype html><style>body{margin:0}</style><video src="/film.mp4" autoplay muted loop playsinline width="640" height="400"></video>',
};
const server = createServer((request, response) => {
  const path = request.url.split('?')[0];
  // Without `accept-ranges` the browser cannot jump around in the file.
  if (path === '/film.mp4') return response.writeHead(200, { 'content-type': 'video/mp4', 'content-length': film.length }).end(film);
  if (path === '/picture') return response.writeHead(200, { 'content-type': 'image/png' }).end(picture);
  if (path === '/spy') agents.push(request.headers);
  response.writeHead(pages[path] ? 200 : 404, { 'content-type': 'text/html' }).end(pages[path]?.() ?? '');
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const home = `127.0.0.1:${server.address().port}`;
const out = await mkdtemp(join(tmpdir(), 'wtv-pages-'));
after(async () => {
  server.closeAllConnections();
  server.close();
  await rm(out, { recursive: true, force: true, maxRetries: 5 });
});
const options = { out, viewport: '640x400', width: 320, duration: 1, screenshot: false };

test('a page that asks before it is left can be recorded', async () => {
  assert.equal((await record(`${home}/leave`, options)).videos.length, 1);
});

test('lazy pictures without a size do not cut the video short', async () => {
  const { videos } = await record(`${home}/lazy`, options);
  const { pages: count } = await sharp(videos[0].file).metadata();
  const [r, g, b] = await sharp(videos[0].file, { page: count - 1 }).removeAlpha().raw().toBuffer().then((data) => data.subarray(-3));
  assert.ok(b > 180 && r < 60 && g < 60, `${r} ${g} ${b}`);
});

test('a cookie banner is not taken for a check for robots', async () => {
  assert.equal((await record(`${home}/cookies`, options)).videos.length, 1);
});

test('a page that only updates its address does not hide the real error', async () => {
  const onProgress = (stage) => {
    if (stage === 'encode') throw new Error('disk full');
  };
  await assert.rejects(record(`${home}/spy`, { ...options, onProgress }), /disk full/);
});

test('phones and tablets introduce themselves as such', async () => {
  for (const [device, mobile] of [['phone', '?1'], ['tablet', '?0']]) {
    agents.length = 0;
    await record(`${home}/spy`, { ...options, viewport: undefined, device });
    assert.match(agents[0]['user-agent'], /Android/);
    assert.equal(/Mobile/.test(agents[0]['user-agent']), device === 'phone');
    assert.equal(agents[0]['sec-ch-ua-mobile'] ?? mobile, mobile);
  }
});

test('a video moves even if its server cannot send parts of it', async () => {
  const source = await record('test/fixture/index.html', { ...options, width: 640, out: join(out, 'source'), duration: 2, format: 'mp4' });
  film = await readFile(source.videos[0].file);
  const messages = [];
  const { videos } = await record(`${home}/film`, { ...options, quality: 95, onMessage: (text) => messages.push(text) });
  assert.ok((await sharp(videos[0].file).metadata()).pages > 15);
  assert.doesNotMatch(messages.join(), /stands still/);
});

test('a picture too tall for the format is refused before the recording', async () => {
  let started = false;
  await assert.rejects(
    record(`${home}/cookies`, { ...options, viewport: '390x3840', width: 1920, onProgress: () => (started = true) }),
    (error) => error instanceof UserError && /smaller --width/.test(error.message),
  );
  assert.equal(started, false);
});
