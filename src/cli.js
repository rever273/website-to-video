import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { parseArgs, styleText } from 'node:util';
import { UserError, record } from './index.js';
import { questions } from './questions.js';

const HELP = `
Turns any web page into a smooth scrolling video.

  npx website-to-video <address> [options]
  npx website-to-video                      asks a few questions instead
  npx website-to-video --yes                asks for the address only

Examples
  npx website-to-video example.com
  npx website-to-video example.com/pricing --frame browser --theme dark
  npx website-to-video localhost:3000 --frame phone --format webp,mp4

What to record
  --device <name>       desktop, tablet or phone                     [desktop]
  --viewport <size>     size of the page in the browser, as 1280x720
  --theme <name>        ask the site for its dark or light look
  --to <place>          stop at 60%, 2400 (pixels) or a CSS selector [the end]
  --short               only the first 10 screens, for a lighter file
  --duration <seconds>  length of the video, 1 to 120                [by page height]
  --wait <seconds>      let an intro finish before the video starts  [1]
  --loop                scroll back to the top, so repeats look seamless
  --hide <selector>     hide an element, can be used several times
  --keep-banners        leave cookie banners and chat bubbles in the picture

What to save
  --format <list>       webp, gif, mp4, or several with commas       [webp]
  --width <pixels>      width of the video                           [960, phone 390]
  --fps <number>        frames per second, 5 to 60                   [30]
  --quality <number>    10 to 100                                    [75]
  --max-size <size>     lower the quality until it fits, 0 for none  [10mb]
  --frame <name>        browser or phone around the page             [none]
  --background <colour> behind the frame, such as #ffffff
  --out <folder>        where to put the files                       [website-to-video]
  --no-screenshot       do not save a picture of the first frame
  --credit              add a small "Recorded with" line to the README snippet

When something is in the way
  --manual              opens a window: sign in or close pop-ups, then press Enter
  --live                films in real time, for pages that stay blank or frozen
  --browser <path>      use this Chrome or Edge

  --yes, -y             no questions, the usual answers
  --help, --version
`;

const flag = { type: 'boolean' };
const text = { type: 'string' };
const OPTIONS = {
  device: text, viewport: text, theme: text, to: text, short: flag, duration: text, wait: text, loop: flag, hide: { type: 'string', multiple: true },
  'keep-banners': flag, format: text, width: text, fps: text, quality: text, 'max-size': text, frame: text, background: text,
  out: text, 'no-screenshot': flag, credit: flag, manual: flag, live: flag, browser: text,
  yes: { type: 'boolean', short: 'y' }, help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' },
};

const size = (bytes) => (bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

/** Opens the terminal for one or more questions. */
async function talk(job) {
  const lines = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await job((question) => lines.question(question));
  } finally {
    lines.close();
  }
}

/** One line that redraws itself in a terminal, and plain lines everywhere else. */
function meter() {
  const live = process.stdout.isTTY;
  const names = { open: 'Opening the page', record: 'Recording', encode: 'Saving' };
  let last = '';
  let clock;
  return {
    show(stage, share) {
      clearInterval(clock);
      const percent = Math.round(share * 100);
      if (live) {
        const bar = '█'.repeat(Math.round(share * 24)).padEnd(24, '░');
        const line = stage === 'record' ? `${names[stage].padEnd(17)} ${bar} ${percent}%` : `${names[stage]}…`;
        process.stdout.write(`\r\x1b[K${line}`);
        // Saving a long video takes a while. The seconds show that work goes on.
        const since = Date.now();
        if (stage !== 'record') clock = setInterval(() => process.stdout.write(`\r\x1b[K${line} ${Math.round((Date.now() - since) / 1000)} s`), 1000);
      } else if (stage !== last) {
        console.log(`${names[stage]}…`);
      }
      last = stage;
    },
    clear() {
      clearInterval(clock);
      if (live) process.stdout.write('\r\x1b[K');
    },
  };
}

export async function main(argv) {
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  let parsed;
  try {
    parsed = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true });
  } catch (error) {
    const [, option] = /(--[\w-]+)/.exec(error.message) ?? [];
    if (error.code === 'ERR_PARSE_ARGS_INVALID_OPTION_VALUE' && OPTIONS[option?.slice(2)]?.type === 'string') {
      throw new UserError(`${option} needs a value after it. Put colours like "#ffffff" and anything with spaces in quotes`);
    }
    throw new UserError(`${error.message.split('. ')[0]}. All options: npx website-to-video --help`);
  }
  const { yes, ...values } = parsed.values;
  const { positionals } = parsed;
  if (values.help) return console.log(HELP);
  if (values.version) return console.log(version);
  if (positionals.length > 1) {
    throw new UserError(`One page at a time, please. Got: ${positionals.join('  ')}\nA value with spaces needs quotes, and lists are written without spaces: webp,gif`);
  }

  const terminal = process.stdin.isTTY && process.stdout.isTTY;
  const guided = !positionals.length && terminal ? await talk((ask) => questions(ask, console.log, { given: values, quick: yes })) : undefined;
  const address = positionals[0] ?? guided?.address;
  if (guided) console.log();
  const line = meter();
  const { 'keep-banners': keepBanners, 'max-size': maxSize, 'no-screenshot': plain, ...rest } = values;

  const began = Date.now();
  let result;
  try {
    result = await record(address, {
      ...guided?.options,
      ...rest,
      keepBanners,
      maxSize,
      screenshot: !plain,
      onProgress: line.show,
      onMessage(message) {
        line.clear();
        console.log(message);
      },
      waitForUser: terminal
        ? async () => {
            line.clear();
            await talk((ask) => ask('A browser window is open. Prepare the page there, then press Enter here: '));
          }
        : undefined,
    });
  } finally {
    line.clear();
  }

  const local = (file) => relative(process.cwd(), file) || file;
  console.log(styleText('green', `Done in ${Math.round((Date.now() - began) / 1000)} s\n`));
  for (const video of result.videos) {
    console.log(`  ${local(video.file)}  ${styleText('dim', `${size(video.bytes)}, ${result.seconds.toFixed(1)} s, ${video.width} px, ${video.fps} fps`)}`);
  }
  for (const file of [result.screenshot, result.info, result.snippet]) if (file) console.log(`  ${local(file)}`);
  if (result.markdown) console.log(`\nPaste this into your README:\n\n${result.markdown}`);
  if (guided) console.log(`The same again without questions:\n\n  ${guided.command}\n`);
  console.log(styleText('dim', 'Made by rever273  https://github.com/rever273'));
}
