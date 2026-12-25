# website-to-video

**English** · [简体中文](docs/README.zh-CN.md) · [Español](docs/README.es.md) · [Português](docs/README.pt-BR.md) · [Русский](docs/README.ru.md)

Record any website as a smooth scrolling video, GIF or animated WebP for your README, portfolio or social media. One command, no account.

```sh
npx website-to-video example.com
```

[![Recording of the Nullarc website](docs/nullarc.webp)](https://it-company-template-pink.vercel.app/)

[![Recording of the Corvane Geospatial website](docs/corvane.webp)](https://corvane-geospatial-demo.vercel.app/)

Both videos were made with this tool: [Nullarc](https://github.com/rever273/it-company-template) and [Corvane Geospatial](https://github.com/rever273/nextjs-react-three-tailwind-geospatial).

People use it for README files, portfolios, posts on social media, client presentations, documentation, and to keep a record of a site before a redesign. It works on any public page, not only on your own.

## Why it is smooth

A screen recorder films in real time, so a busy computer drops frames. This tool stops the clock inside the page, moves it forward by exactly one frame, takes a picture and repeats. CSS animations, WebGL, videos and counters all move evenly, even on a slow laptop.

## Quick start for beginners

1. Install [Node.js](https://nodejs.org), version 22.12 or newer. Press **Get Node.js**, then download and run the installer.
2. Open a terminal. On Windows press **Win**, type `cmd` and press Enter. On a Mac press **Cmd + Space**, type `Terminal` and press Enter.
3. Type this line and press Enter:

   ```sh
   npx website-to-video
   ```

4. The first time, npm asks whether to install the package. Press **y** and Enter. Then type the address of a page, such as `en.wikipedia.org/wiki/Koala`, and answer a few short questions. Enter takes the usual answer.
5. Wait a few minutes. Tall pages take longer. The terminal then lists the new files. They are in the folder where the terminal opened, usually your user folder.

You need Chrome or Edge. If you have neither, the tool downloads its own copy of Chrome once.

## What you get

A folder named after the page, inside `website-to-video`:

| File | What it is |
| --- | --- |
| `video.webp` | The video. GitHub plays it right inside a README |
| `screenshot.png` | The first frame as a picture |
| `README-snippet.md` | Ready Markdown with the video, title and link (for WebP and GIF) |
| `site.json` | Title, description, language, icon and social image of the page |

**To put the video into your README,** copy the folder into your project, paste the text from `README-snippet.md` and check that the path to the video is right.

## Recipes

```sh
# Inside a browser window, in dark colours
npx website-to-video example.com --frame browser --theme dark

# A phone
npx website-to-video example.com --frame phone

# Your own site while you work on it
npx website-to-video localhost:3000

# GIF and MP4 as well, each no larger than 5 MB
npx website-to-video example.com --format webp,gif,mp4 --max-size 5mb

# Stop at the pricing section and scroll back up, so that the loop has no jump
npx website-to-video example.com --to "#pricing" --loop

# Remove a chat button
npx website-to-video example.com --hide ".chat-button"
```

**Which format?** WebP for a README: small and sharp. GIF where WebP is not accepted: heavier, with fewer colours. MP4 for social media and slides: a README does not play an MP4 file from the repository.

## Options

| Option | Meaning | Default |
| --- | --- | --- |
| `--format` | `webp`, `gif`, `mp4`, or several with commas | `webp` |
| `--device` | `desktop`, `tablet` or `phone` | `desktop` |
| `--viewport` | Size of the page in the browser, such as `1280x720` | by device |
| `--frame` | `browser` or `phone` drawn around the page | none |
| `--background` | Colour behind the frame, such as `"#ffffff"` | transparent in WebP, white in GIF and MP4 |
| `--theme` | `dark` or `light`, for sites that follow the system setting | the site's choice |
| `--to` | Where to stop: `60%`, `2400` pixels or a CSS selector | the end of the page |
| `--short` | Only the first 10 screens, for a lighter file | off |
| `--duration` | Length in seconds, 1 to 120 | by page height |
| `--wait` | Seconds to let an intro finish before the video starts | 1 |
| `--loop` | Scroll back to the top at the end | off |
| `--width` | Width of the video in pixels | 960, tablet 640, phone 390 |
| `--fps` | Frames per second, 5 to 60 | 30 |
| `--quality` | 10 to 100 | 75 |
| `--max-size` | Lowers quality, frame rate and size to fit the limit. `0` for no limit | `10mb` |
| `--hide` | CSS selector of something to hide. Can be used several times | none |
| `--keep-banners` | Leave cookie banners and chat bubbles in the picture | off |
| `--no-screenshot` | Do not save `screenshot.png` | off |
| `--credit` | Add a small "Recorded with" line to the snippet | off |
| `--out` | Folder for the results | `website-to-video` |
| `--manual` | Opens a window where you sign in or close pop-ups first | off |
| `--live` | Films in real time, for pages that stay blank or frozen | off |
| `--yes`, `-y` | No questions: takes the usual answers and asks only for a missing address | off |
| `--browser` | Path to Chrome or Edge | found automatically |

## If something goes wrong

| What you see | What to do |
| --- | --- |
| Windows says that running scripts is disabled | Use `cmd` instead of PowerShell |
| Errors about an address with `&` or a colour with `#` | Put it in quotes: `"example.com/?a=1&b=2"` |
| The site answered with error 403 or wants proof that you are human | Use `--manual`: pass the check yourself in the window, then press Enter in the terminal. Some sites still refuse, and then only an ordinary screen recorder helps |
| The page needs a password | `--manual`: sign in yourself, then press Enter in the terminal |
| Parts of the page are blank or frozen | Try `--live` |
| A pop-up covers the page | `--hide` with its CSS selector, or `--manual` |
| The dark theme does not appear | The site has its own switch. Use `--manual` and press it |
| The video is blurry | Raise `--max-size`, or make it shorter with `--short` or `--duration` |

Cookie banners are only hidden. Nothing is clicked, so the tool never agrees to anything for you.

Animated GIF and WebP pictures that are part of the page keep their own pace. Some sites forbid recording their content, so check before you publish a page that is not yours.

## Use it from code

```sh
npm install website-to-video
```

Save this as `record.mjs` and run `node record.mjs`:

```js
import { record } from 'website-to-video';

const { videos, site } = await record('https://example.com', { frame: 'browser', maxSize: '5mb' });
console.log(site.title, videos[0].file);
```

The options have the same names as in the table, written like `maxSize` and `keepBanners`. The exception is `--no-screenshot`: write `screenshot: false`. Types are included.

## More from the author

- [Nullarc](https://github.com/rever273/it-company-template): animated Astro template for a software company. [Live](https://it-company-template-pink.vercel.app/)
- [Corvane Geospatial](https://github.com/rever273/nextjs-react-three-tailwind-geospatial): Next.js and Three.js website of a surveying company. [Live](https://corvane-geospatial-demo.vercel.app/)
- Everything else is at [github.com/rever273](https://github.com/rever273)

If this saved you time, a star helps other people find it.

## Licence

[MIT](LICENSE). Works on Windows, macOS and Linux. Your pages never leave your computer.
