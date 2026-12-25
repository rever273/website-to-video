import { parseUrl } from './options.js';

const NONE = ['none', 'none'];
const BROWSER = ['browser', 'browser window'];
const PHONE = ['phone', 'phone'];

/** In this order. The first answer is the one Enter gives, and later questions follow from earlier answers. */
const CHOICES = [
  { name: 'device', title: 'Device', answers: () => [['desktop', 'computer'], ['tablet', 'tablet'], ['phone', 'phone']] },
  { name: 'frame', title: 'Frame', answers: ({ device }) => (device === 'phone' ? [NONE, PHONE] : [NONE, BROWSER]) },
  { name: 'part', title: 'Length', answers: () => [['whole', 'the whole page'], ['short', 'only the top, a lighter file']] },
  { name: 'format', title: 'Format', answers: () => [['webp', 'WebP, for a README'], ['gif', 'GIF'], ['mp4', 'MP4, for social media and slides']] },
];

/**
 * Asks for the address and for the main options that were not given yet.
 * @param {(question: string) => Promise<string>} ask
 * @param {(line: string) => void} say
 * @param {{ given?: object, quick?: boolean }} [settings] `quick` asks for the address only
 */
export async function questions(ask, say, { given = {}, quick = false } = {}) {
  let address;
  while (!address) {
    const text = (await ask('Address of the page: ')).trim();
    try {
      parseUrl(text);
      address = text;
    } catch (error) {
      say(error.message);
    }
  }

  const answers = {};
  if (!quick) {
    say('\nPress Enter to take the first answer.');
    // Somebody who asked for a phone frame has already said which device.
    const known = { ...given, device: given.device ?? (given.frame === 'phone' ? 'phone' : undefined) };
    if (given.short || given.to !== undefined) known.part = 'given';
    for (const { name, title, answers: offer } of CHOICES) {
      if (known[name] !== undefined) continue;
      known[name] = answers[name] = await choose(title, offer(known));
    }
    if (given.duration === undefined) answers.duration = await seconds();
  }

  async function choose(title, offered) {
    const list = offered.map(([, label], index) => `${index + 1} ${label}`).join('   ');
    for (;;) {
      const text = (await ask(`${title.padEnd(8)}${list}: `)).trim().toLowerCase();
      const answer = text ? (offered[Number(text) - 1] ?? offered.find(([value]) => value === text)) : offered[0];
      if (answer) return answer[0];
      say(`Type a number from 1 to ${offered.length}`);
    }
  }
  async function seconds() {
    for (;;) {
      const text = (await ask('Seconds Enter for automatic, or a number from 1 to 120: ')).trim();
      if (!text) return undefined;
      if (Number(text) >= 1 && Number(text) <= 120) return text;
      say('Type a number from 1 to 120, or just press Enter');
    }
  }

  // Answers that match the defaults are left out, so the command for next time stays short.
  const options = {};
  if (answers.device && answers.device !== 'desktop') options.device = answers.device;
  if (answers.frame && answers.frame !== 'none') options.frame = answers.frame;
  if (answers.part === 'short') options.short = true;
  if (answers.format && answers.format !== 'webp') options.format = answers.format;
  if (answers.duration) options.duration = answers.duration;
  return { address, options, command: command(address, { ...given, ...options }) };
}

/** The same choice as one line, for next time. */
function command(address, options) {
  // Selectors may contain double quotes. Single ones mean the same there and work in every terminal.
  const inner = (text) => (text.includes("'") ? text.replaceAll('"', '\\"') : text.replaceAll('"', "'"));
  const quote = (text) => (/^[\w./:,%-]+$/.test(text) ? text : `"${inner(text)}"`);
  const words = Object.entries(options).flatMap(([name, value]) =>
    [value].flat().map((item) => (item === true ? `--${name}` : `--${name} ${quote(String(item))}`)),
  );
  return ['npx website-to-video', quote(address), ...words].join(' ');
}
