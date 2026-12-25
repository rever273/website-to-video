import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { delays, ladder } from '../src/encode.js';
import { layout } from '../src/frame.js';
import { glide, plan } from '../src/motion.js';
import { UserError, parseSize, parseStop, parseUrl, resolveOptions } from '../src/options.js';
import { questions } from '../src/questions.js';
import { slug, snippet, tidySite } from '../src/site.js';

test('addresses can be typed the short way', () => {
  assert.equal(parseUrl('example.com'), 'https://example.com/');
  assert.equal(parseUrl(' example.com/a?b=c#d '), 'https://example.com/a?b=c#d');
  assert.equal(parseUrl('localhost:3000/x'), 'http://localhost:3000/x');
  assert.equal(parseUrl('127.0.0.1:8080'), 'http://127.0.0.1:8080/');
  for (const host of ['192.168.1.5:3000', '10.0.0.2', '172.16.0.1:80', '172.31.9.9', 'app.localhost:3000', 'my.printer.local']) assert.match(parseUrl(host), /^http:/, host);
  for (const host of ['172.32.0.1', '192.169.1.1', '10.example.com', 'localhost.example.com']) assert.match(parseUrl(host), /^https:/, host);
  assert.equal(parseUrl('http://[::1]:80/'), 'http://[::1]/');
  assert.equal(parseUrl('http://example.com'), 'http://example.com/');
  assert.equal(parseUrl('http://intranet:3000/'), 'http://intranet:3000/');
  assert.match(parseUrl('test/fixture/index.html'), /^file:\/\/\/.*index\.html$/);
});

test('wrong addresses get a readable error', () => {
  for (const bad of ['', undefined, 'foo', 'ftp://example.com', 'javascript:alert(1)', 'http://', 'chrome://version']) {
    assert.throws(() => parseUrl(bad), UserError, String(bad));
  }
});

test('sizes and stops', () => {
  assert.equal(parseSize('5mb'), 5 * 1024 * 1024);
  assert.equal(parseSize('800 KB'), 800 * 1024);
  assert.equal(parseSize(2), 2 * 1024 * 1024);
  assert.equal(parseSize('none'), Infinity);
  assert.throws(() => parseSize('big'), UserError);
  assert.throws(() => parseSize('1kb'), UserError);
  assert.deepEqual(parseStop('60%'), { share: 0.6 });
  assert.deepEqual(parseStop(1200), { pixels: 1200 });
  assert.deepEqual(parseStop('#price'), { selector: '#price' });
});

test('options are checked and filled in', () => {
  const plain = resolveOptions('example.com');
  assert.deepEqual([plain.width, plain.fps, plain.formats, plain.out], [960, 30, ['webp'], resolve('website-to-video')]);
  assert.equal(resolveOptions('example.com', { device: 'phone' }).width, 390);
  assert.equal(resolveOptions('example.com', { frame: 'phone' }).device, 'phone');
  assert.throws(() => resolveOptions('example.com', { frame: 'phone', device: 'desktop' }), /goes with --device phone/);
  assert.deepEqual(resolveOptions('example.com', { viewport: '800x600' }).screen, { width: 800, height: 600 });
  assert.deepEqual(resolveOptions('example.com', { format: 'webp, gif,webp' }).formats, ['webp', 'gif']);
  assert.deepEqual(resolveOptions('example.com', { hide: 'a:is(b, c)' }).hide, ['a:is(b, c)']);
  for (const bad of [{ fps: 0 }, { format: 'avi' }, { device: 'tv' }, { width: 'x' }, { viewport: '1x1' }, { background: 'url(x)' }, { duration: 1000 }]) {
    assert.throws(() => resolveOptions('example.com', bad), UserError, JSON.stringify(bad));
  }
});

test('the camera moves smoothly and ends where it should', () => {
  assert.equal(glide(0), 0);
  assert.equal(glide(1), 1);
  assert.ok(Math.abs(glide(0.5) - 0.5) < 1e-9);
  for (const loop of [false, true]) {
    const camera = plan({ distance: 5000, viewport: 720, loop });
    const path = Array.from({ length: 1001 }, (_, i) => camera.at((i / 1000) * camera.seconds));
    assert.equal(path[0], 0);
    assert.ok(Math.abs(Math.max(...path) - 5000) < 1e-6);
    assert.ok(Math.abs(path.at(-1) - (loop ? 0 : 5000)) < 1e-6);
    const speeds = path.slice(1).map((y, i) => y - path[i]);
    const jolt = Math.max(...speeds.slice(1).map((v, i) => Math.abs(v - speeds[i])));
    assert.ok(jolt < 5000 / 1000, `speed jumps by ${jolt}`);
  }
  assert.equal(plan({ distance: 5000, viewport: 720, duration: 7 }).seconds, 7);
  // The picture must not seem to stand still for long before the video starts again.
  const long = plan({ distance: 9000, viewport: 720 });
  assert.ok(9000 - long.at(long.seconds - 0.9) > 40);
  // A page of any height gets a whole trip in a reasonable time.
  const tall = plan({ distance: 720 * 200, viewport: 720 });
  assert.ok(tall.seconds < 35);
  assert.equal(tall.at(tall.seconds), 720 * 200);
  assert.equal(plan({ distance: 0, viewport: 720 }).at(3), 0);
});

test('frame delays add up without drifting', () => {
  assert.equal(delays(300, 30).reduce((a, b) => a + b), 10_000);
  const gif = delays(300, 30, 10);
  assert.equal(gif.reduce((a, b) => a + b), 10_000);
  assert.ok(gif.every((delay) => delay % 10 === 0 && delay >= 20));
});

test('no GIF runs faster than browsers can show', () => {
  for (const fps of [30, 50, 51, 60]) assert.ok(ladder({ format: 'gif', quality: 75, fps })[0].fps <= 50);
  assert.ok(delays(120, 30, 10).every((delay) => delay >= 20));
});

test('every step of the ladder is lighter than the one before', () => {
  for (const format of ['webp', 'gif']) {
    const weight = ({ quality, fps, scale }) => quality * fps * scale * scale;
    const steps = ladder({ format, quality: 75, fps: 30 }).map(weight);
    steps.slice(1).forEach((step, i) => assert.ok(step < steps[i], `${format} step ${i + 1}`));
  }
});

test('frames leave room for the page and keep even sizes', () => {
  for (const kind of ['none', 'browser', 'phone']) {
    for (const width of [160, 391, 960, 1921]) {
      const box = layout(kind, width, { width: 1280, height: 720 });
      assert.equal(box.width % 2 + box.height % 2, 0);
      assert.ok(box.page.left + box.page.width <= box.width && box.page.top + box.page.height <= box.height);
    }
  }
});

test('folder names are safe on every system', () => {
  assert.equal(slug('https://www.example.com/'), 'example.com');
  assert.equal(slug('https://example.com/blog/My%20post/?a=1#b'), 'example.com-blog-My-post-a-1');
  assert.equal(slug('http://localhost:3000/a/../../b'), 'localhost-3000-b');
  assert.equal(slug('https://example.com/%E4%BD%A0%E5%A5%BD'), 'example.com-你好');
  assert.equal(slug('https://example.com/%zz'), 'example.com-zz');
  assert.doesNotMatch(slug('https://example.com/a:b*c?"<>|\\'), /[:*?"<>|\\/]/);
  assert.equal(slug('https://app.example.com/#/about'), 'app.example.com-about');
  const long = ['a', 'b'].map((end) => slug(`https://example.com/${'x'.repeat(100)}${end}`));
  assert.notEqual(long[0], long[1]);
  assert.ok(long.every((name) => name.length <= 80));
});

test('the snippet cannot be broken by a page title', () => {
  const site = { title: 'A [b](c) | <i>', description: 'x_y', url: 'https://example.com/' };
  const text = snippet(site, resolve('my videos/video.webp'), { credit: true });
  assert.match(text, /^### \[A \\\[b\\\]\(c\) \\\| \\<i\\>\]\(https:\/\/example\.com\/\)/);
  assert.match(text, /\(my%20videos\/video\.webp\)/);
  assert.match(text, /Recorded with/);
  assert.doesNotMatch(snippet(site, resolve('v.webp')), /Recorded with/);
});

test('nothing private or harmful gets into the results', () => {
  const raw = { title: '\u001bc# Hi\u202e', description: '- list', language: 'en', icon: 'http://me:secret@example.com/i.png', image: 'javascript:alert(1)' };
  const site = tidySite('https://me:secret@example.com/a(b)', raw);
  assert.deepEqual(site, { url: 'https://example.com/a(b)', title: 'c# Hi', description: '- list', language: 'en', icon: 'http://example.com/i.png', image: null });
  assert.match(snippet(site, resolve('v.webp')), /\(https:\/\/example\.com\/a%28b%29\)\n\n\\- list/);
  const local = tidySite('file:///C:/Users/me/page.html', { title: '' });
  assert.equal(local.url, 'page.html');
  assert.equal(tidySite('file:///C:/Users/me/100%.html', {}).url, '100%.html');
  assert.doesNotMatch(snippet(local, resolve('v.webp')), /file:|Users\/me/);
  assert.doesNotMatch(snippet({ ...local, url: 'http://localhost:3000/' }, resolve('v.webp')), /localhost/);
  assert.doesNotMatch(snippet({ ...local, url: 'http://192.168.1.5:3000/' }, resolve('v.webp')), /192\.168/);
  const signed = `https://example.com/i.png?signature=${'a'.repeat(3000)}end`;
  assert.equal(tidySite('https://example.com/', { image: signed }).image, signed);
  assert.equal(tidySite('https://example.com/', { image: signed + 'a'.repeat(8000) }).image, null);
});

test('a run without an address asks only what fits and what is not known yet', async () => {
  const talk = async (answers, settings) => {
    const [asked, said] = [[], []];
    const ask = async (question) => {
      asked.push(question);
      return answers.shift();
    };
    const result = await questions(ask, (line) => said.push(line), settings);
    assert.equal(answers.length, 0);
    return { ...result, asked, said: said.join(' ') };
  };
  const usual = await talk(['example.com', '', '', '', '', '']);
  assert.equal(usual.command, 'npx website-to-video example.com');
  assert.match(usual.asked[2], /none.*browser window/);
  assert.doesNotMatch(usual.asked[2], /phone/);

  const phone = await talk(['foo', 'example.com/?a=1&b=2', '9', '3', '2', '2', 'MP4', '900', '20']);
  assert.match(phone.said, /foo\.com.*number from 1 to 3/s);
  assert.equal(phone.command, 'npx website-to-video "example.com/?a=1&b=2" --device phone --frame phone --short --format mp4 --duration 20');

  assert.equal((await talk(['example.com'], { quick: true })).asked.length, 1);
  const rest = await talk(['example.com', '', ''], { given: { frame: 'phone', to: '60%', hide: ['.a b'] } });
  assert.equal(rest.command, 'npx website-to-video example.com --frame phone --to 60% --hide ".a b"');
  const quoted = await talk(['example.com'], { quick: true, given: { hide: ['[title="chat widget"]'] } });
  assert.equal(quoted.command, `npx website-to-video example.com --hide "[title='chat widget']"`);
});
