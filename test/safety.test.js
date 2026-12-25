import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import sharp from 'sharp';
import { UserError, record } from '../src/index.js';

const visits = {};
const tall = '<style>body{margin:0;background:#fff}section{height:900px}</style><section></section><section></section>';
const pages = {
  // A script that wraps Date.now, as many analytics tools do, and a scroll lock that comes late.
  '/locked': () => [200, `<style>body{margin:0}section{height:900px}</style><section style="background:#f00"></section><section style="background:#00f"></section>
    <script>const now = Date.now; Date.now = () => now(); setTimeout(() => (document.body.style.cssText = 'position:fixed;overflow:hidden;width:100%'), 900)</script>`],
  '/limited': (n) => [n > 1 ? 429 : 200, tall],
  '/moves': () => [200, `${tall}<script>addEventListener('scroll', () => (location.href = '/moved'))</script>`],
  '/robot': () => [200, '<title>Shop</title><h1>Prove your humanity</h1><p>Complete the challenge below</p>'],
  '/article': () => [200, `${tall}<p>Sites that ask "are you a robot"</p>${'<p>A long story about the web and its doors.</p>'.repeat(60)}`],
  '/moved': () => [200, tall],
  // The whole page sits in one fixed box, and its footer has a link about cookies.
  '/wrapped': () => [200, `<style>.all{position:fixed;inset:0;overflow:auto;background:#00f}.in{height:2000px}</style>
    <div class="all"><div class="in">A page about bread<br /><button>Order</button></div><a href="/cookies">Cookie policy</a></div>`],
  // Both elements have an overflow rule, so the body scrolls and the page does not.
  '/body': () => [200, `<!doctype html><style>html,body{height:100%;margin:0;overflow-x:hidden}section{height:900px}</style>
    <section style="background:#f00"></section><section style="background:#00f"></section>`],
  // A consent tool from the list has locked the page to the height of the window.
  '/consent': () => [200, `<!doctype html><style>body{margin:0}html,body{height:100%;overflow:hidden}section{height:900px}</style>
    <section style="background:#f00"></section><section style="background:#00f"></section>
    <div id="onetrust-consent-sdk">We use cookies <button>Accept</button></div>`],
  '/rude': () => [200, `${tall}<script>
    Object.defineProperty(document, 'title', { get: () => 7 });
    const link = Object.assign(document.createElement('a'), { href: 'data:text/plain,x', download: 'website-to-video-rude.txt' });
    link.click();
  </script>`],
};
const server = createServer((request, response) => {
  visits[request.url] = (visits[request.url] ?? 0) + 1;
  const [status, body] = pages[request.url]?.(visits[request.url]) ?? [404, ''];
  response.writeHead(status, { 'content-type': 'text/html' }).end(body);
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const home = `127.0.0.1:${server.address().port}`;
const out = await mkdtemp(join(tmpdir(), 'wtv-safety-'));
after(async () => {
  server.closeAllConnections();
  server.close();
  await rm(out, { recursive: true, force: true, maxRetries: 5 });
});
const options = { out, viewport: '640x400', width: 320, duration: 1 };

test('a page that refuses the second visit is not recorded as a success', async () => {
  await assert.rejects(record(`${home}/limited`, options), (error) => error instanceof UserError && /429/.test(error.message));
});

test('a check for robots is not recorded as if it were the page', async () => {
  await assert.rejects(record(`${home}/robot`, options), (error) => error instanceof UserError && /--manual/.test(error.message));
  assert.equal((await record(`${home}/article`, options)).videos.length, 1);
});

test('a page that moves on gets an explanation', async () => {
  await assert.rejects(record(`${home}/moves`, { ...options, duration: 6 }), (error) => error instanceof UserError && /moved to another address/.test(error.message));
});

test('a page inside a fixed box is not mistaken for a cookie banner', async () => {
  const { videos } = await record(`${home}/wrapped`, options);
  const [r, g, b] = await sharp(videos[0].file, { page: 0 }).removeAlpha().raw().toBuffer().then((data) => data.subarray(-3));
  assert.ok(b > 180 && r < 60 && g < 60, `${r} ${g} ${b}`);
});

for (const [name, path] of [['a locked page with a wrapped clock still scrolls', 'locked'], ['a page whose body scrolls is recorded to its end', 'body'], ['a page locked by a known consent tool scrolls', 'consent']]) {
  test(name, async () => {
    const { videos } = await record(`${home}/${path}`, options);
    const { pages: count } = await sharp(videos[0].file).metadata();
    const [r, , b] = await sharp(videos[0].file, { page: count - 1 }).removeAlpha().raw().toBuffer().then((data) => data.subarray(-3));
    assert.ok(b > 180 && r < 60, `${r} ${b}`);
  });
}

test('a rude page leaves nothing behind and passwords stay private', async () => {
  const before = (await readdir(tmpdir())).filter((name) => name.startsWith('website-to-video-'));
  const result = await record(`http://me:secret@${home}/rude`, options);
  assert.equal(result.site.title, '7');
  assert.doesNotMatch(result.markdown + (await readFile(result.info, 'utf8')), /secret/);
  const left = (await readdir(tmpdir())).filter((name) => name.startsWith('website-to-video-') && !before.includes(name));
  assert.ok(left.length <= 2, `left in the temporary folder: ${left}`);
});
