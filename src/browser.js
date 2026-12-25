import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { UserError } from './options.js';

function installed() {
  const env = process.env;
  if (process.platform === 'win32') {
    return [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA]
      .filter(Boolean)
      .flatMap((root) => [join(root, 'Google/Chrome/Application/chrome.exe'), join(root, 'Microsoft/Edge/Application/msedge.exe')])
      .sort((a, b) => Number(b.includes('Chrome')) - Number(a.includes('Chrome')));
  }
  if (process.platform === 'darwin') {
    return ['', homedir()].flatMap((root) => [
      `${root}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`,
      `${root}/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge`,
      `${root}/Applications/Chromium.app/Contents/MacOS/Chromium`,
    ]);
  }
  return ['google-chrome-stable', 'google-chrome', 'microsoft-edge', 'chromium', 'chromium-browser'].map((name) => `/usr/bin/${name}`);
}

/** Fetches a private copy of Chrome once, into the user's cache folder. */
async function download(log) {
  const { Browser, detectBrowserPlatform, getInstalledBrowsers, install, resolveBuildId } = await import('@puppeteer/browsers');
  const platform = detectBrowserPlatform();
  if (!platform) throw new UserError('Install Google Chrome first: https://www.google.com/chrome/');
  const cacheDir = join(homedir(), '.cache', 'website-to-video');
  const earlier = await getInstalledBrowsers({ cacheDir }).catch(() => []);
  const ready = earlier.find((item) => existsSync(item.executablePath));
  if (ready) return ready.executablePath;
  log('Chrome was not found, downloading a private copy (about 180 MB, only once)');
  try {
    const buildId = await resolveBuildId(Browser.CHROME, platform, 'stable');
    return (await install({ browser: Browser.CHROME, buildId, cacheDir, platform })).executablePath;
  } catch (error) {
    throw new UserError(`Chrome could not be downloaded: ${error.message}\nInstall it from https://www.google.com/chrome/ and try again`);
  }
}

export async function launch({ browser: wanted, manual }, { log = () => {}, profile } = {}) {
  if (wanted && !existsSync(wanted)) throw new UserError(`There is no browser at ${wanted}`);
  const executablePath = wanted ?? installed().find((path) => existsSync(path)) ?? (await download(log));
  const args = ['--hide-scrollbars', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--ignore-gpu-blocklist', '--enable-gpu'];
  if (process.platform === 'win32') args.push('--use-angle=d3d11');
  // Chrome refuses to start as root with its sandbox on, which is how most containers run.
  if (process.getuid?.() === 0) args.push('--no-sandbox');
  try {
    return await puppeteer.launch({
      executablePath,
      headless: !manual,
      args,
      defaultViewport: null,
      protocolTimeout: 120_000,
      userDataDir: profile,
      // A page must not be able to put files on the computer.
      downloadBehavior: { policy: 'deny' },
    });
  } catch (error) {
    const hint = /sandbox/i.test(error.message) ? '\nInstalling Google Chrome from https://www.google.com/chrome/ usually helps' : '';
    throw new UserError(`The browser at ${executablePath} did not start.\n${error.message.split('\n').slice(0, 3).join('\n')}${hint}`);
  }
}

/** Closing can stall on Windows, so it gets a deadline and cannot keep the program alive. */
export async function shut(browser) {
  const child = browser.process();
  let timer;
  await Promise.race([browser.close().catch(() => {}), new Promise((done) => (timer = setTimeout(done, 4000)))]);
  clearTimeout(timer);
  if (!child || child.exitCode !== null) return;
  child.kill();
  child.unref();
  for (const pipe of child.stdio) pipe?.destroy();
}
