# website-to-video

[English](../README.md) · **简体中文** · [Español](README.es.md) · [Português](README.pt-BR.md) · [Русский](README.ru.md)

把任意网站录制成流畅的滚动视频、GIF 或 WebP 动图，用于 README、作品集或社交媒体。只需一条命令，无需注册。

```sh
npx website-to-video example.com
```

[![Nullarc 网站的录屏](nullarc.webp)](https://it-company-template-pink.vercel.app/)

[![Corvane Geospatial 网站的录屏](corvane.webp)](https://corvane-geospatial-demo.vercel.app/)

以上两段视频都由本工具录制：[Nullarc](https://github.com/rever273/it-company-template) 和 [Corvane Geospatial](https://github.com/rever273/nextjs-react-three-tailwind-geospatial)。

可用于 README、作品集、社交媒体、客户演示和文档，也可以在网站改版前保存它原来的样子。任何公开网页都能录制，不限于自己的网站。

## 为什么这么流畅

普通录屏是实时进行的，电脑一忙就会丢帧。本工具会暂停页面内部的时钟，每次只向前推进一帧，截一张图，然后重复。因此即使在较慢的笔记本上，CSS 动画、WebGL、视频和计数器也都能平稳播放。

## 新手快速上手

1. 安装 [Node.js](https://nodejs.org) 22.12 或更高版本：点击 **Get Node.js**，下载并运行安装程序。
2. 打开终端。Windows：按 **Win** 键，输入 `cmd`，按回车。Mac：按 **Cmd + 空格**，输入 `Terminal`，按回车。
3. 输入下面这行命令并按回车：

   ```sh
   npx website-to-video
   ```

4. 第一次运行时，npm 会询问是否安装这个包。输入 **y** 并按回车。然后输入网页地址，例如 `en.wikipedia.org/wiki/Koala`，再回答几个简短的英文问题。直接按回车即选择常用选项。
5. 等待几分钟，页面越长所需时间越久。终端会列出生成的文件。文件在终端打开时所在的文件夹中，通常是你的用户文件夹。

需要 Chrome 或 Edge。如果两者都没有，工具会自动下载一份独立的 Chrome，仅需一次。

## 你会得到什么

在 `website-to-video` 里会生成一个以网页地址命名的文件夹：

| 文件 | 说明 |
| --- | --- |
| `video.webp` | 视频。GitHub 可以直接在 README 中播放 |
| `screenshot.png` | 第一帧的图片 |
| `README-snippet.md` | 现成的 Markdown，包含视频、标题和链接（适用于 WebP 和 GIF） |
| `site.json` | 网页的标题、描述、语言、图标和社交分享图 |

**把视频放进你的 README：** 将该文件夹复制到项目中，粘贴 `README-snippet.md` 里的文字，并确认视频路径正确。

## 常用示例

```sh
# 放在浏览器窗口里，使用深色主题
npx website-to-video example.com --frame browser --theme dark

# 手机效果
npx website-to-video example.com --frame phone

# 录制正在开发的本地网站
npx website-to-video localhost:3000

# 同时生成 GIF 和 MP4，每个文件不超过 5 MB
npx website-to-video example.com --format webp,gif,mp4 --max-size 5mb

# 停在价格区块，再滚回顶部，让循环没有跳跃
npx website-to-video example.com --to "#pricing" --loop

# 去掉聊天按钮
npx website-to-video example.com --hide ".chat-button"
```

**选哪种格式？** README 用 WebP：小巧清晰。不支持 WebP 的地方用 GIF：文件更大，颜色更少。社交媒体和幻灯片用 MP4：README 无法播放仓库里的 MP4 文件。

## 选项

| 选项 | 含义 | 默认值 |
| --- | --- | --- |
| `--format` | `webp`、`gif`、`mp4`，多个用逗号分隔 | `webp` |
| `--device` | `desktop`、`tablet` 或 `phone` | `desktop` |
| `--viewport` | 网页在浏览器中的尺寸，例如 `1280x720` | 取决于设备 |
| `--frame` | 网页外框：`browser` 或 `phone` | 无 |
| `--background` | 外框背后的颜色，例如 `"#ffffff"` | WebP 透明，GIF 和 MP4 为白色 |
| `--theme` | `dark` 或 `light`，适用于跟随系统设置的网站 | 由网站决定 |
| `--to` | 停止位置：`60%`、`2400` 像素或 CSS 选择器 | 页面末尾 |
| `--short` | 只录制前 10 屏，文件更小 | 关闭 |
| `--duration` | 时长（秒），1 到 120 | 取决于页面高度 |
| `--wait` | 开始录制前等待的秒数，让开场动画播放完 | 1 |
| `--loop` | 结束时滚回顶部 | 关闭 |
| `--width` | 视频宽度（像素） | 960，平板 640，手机 390 |
| `--fps` | 每秒帧数，5 到 60 | 30 |
| `--quality` | 10 到 100 | 75 |
| `--max-size` | 降低画质、帧率和尺寸，使文件不超过上限。`0` 表示不限制 | `10mb` |
| `--hide` | 要隐藏的元素的 CSS 选择器，可多次使用 | 无 |
| `--keep-banners` | 保留 Cookie 横幅和聊天按钮 | 关闭 |
| `--no-screenshot` | 不保存 `screenshot.png` | 关闭 |
| `--credit` | 在代码片段中加一行小字 “Recorded with” | 关闭 |
| `--out` | 结果文件夹 | `website-to-video` |
| `--manual` | 打开一个窗口，让你先登录或关闭弹窗 | 关闭 |
| `--live` | 实时录制，适用于显示空白或静止不动的网页 | 关闭 |
| `--yes`, `-y` | 不提问：使用常用选项，仅在缺少地址时询问地址 | 关闭 |
| `--browser` | Chrome 或 Edge 的路径 | 自动查找 |

## 遇到问题时

| 现象 | 解决办法 |
| --- | --- |
| Windows 提示禁止运行脚本 | 用 `cmd` 代替 PowerShell |
| 地址含有 `&` 或颜色含有 `#` 时报错 | 加上引号：`"example.com/?a=1&b=2"` |
| 网站返回 403 错误，或要求证明你是真人 | 使用 `--manual`：在打开的窗口中自己完成验证，然后在终端按回车。有些网站仍会拒绝，这时只能用普通的录屏软件 |
| 网页需要密码 | 用 `--manual`：自己登录，然后在终端按回车 |
| 部分内容空白或静止 | 试试 `--live` |
| 弹窗挡住了网页 | 用 `--hide` 加上它的 CSS 选择器，或用 `--manual` |
| 深色主题没有出现 | 该网站有自己的切换按钮，用 `--manual` 点击它 |
| 视频模糊 | 调高 `--max-size`，或用 `--short`、`--duration` 缩短视频 |

Cookie 横幅只是被隐藏。工具不会点击任何按钮，因此绝不会替你同意任何内容。

网页自带的 GIF 和 WebP 动图会保持自己的速度。有些网站禁止录制其内容，发布别人的网页之前请先确认。

## 在代码中使用

```sh
npm install website-to-video
```

保存为 `record.mjs`，然后运行 `node record.mjs`：

```js
import { record } from 'website-to-video';

const { videos, site } = await record('https://example.com', { frame: 'browser', maxSize: '5mb' });
console.log(site.title, videos[0].file);
```

选项名称与上表相同，写法如 `maxSize` 和 `keepBanners`。例外：`--no-screenshot` 对应 `screenshot: false`。已包含类型定义。

## 作者的其他项目

- [Nullarc](https://github.com/rever273/it-company-template)：面向软件公司的 Astro 动画模板。[在线查看](https://it-company-template-pink.vercel.app/)
- [Corvane Geospatial](https://github.com/rever273/nextjs-react-three-tailwind-geospatial)：使用 Next.js 和 Three.js 制作的测绘公司网站。[在线查看](https://corvane-geospatial-demo.vercel.app/)
- 其他项目见 [github.com/rever273](https://github.com/rever273)

如果它帮你节省了时间，点个 Star 能让更多人找到它。

## 许可证

[MIT](../LICENSE)。支持 Windows、macOS 和 Linux。所有处理都在本机完成，网页内容不会上传。
