export interface RecordOptions {
  /** Folder for the results. Default: `website-to-video` in the current folder. */
  out?: string;
  /** One format, several with commas, or an array of `webp`, `gif`, `mp4`. Default: `webp`. */
  format?: string | string[];
  device?: 'desktop' | 'tablet' | 'phone';
  /** Size of the page in the browser, such as `1280x720`. */
  viewport?: string;
  /** Asks the site for its dark or light look. */
  theme?: 'dark' | 'light';
  /** Where to stop: `60%`, a number of pixels or a CSS selector. Default: the end of the page. */
  to?: string | number;
  /** Only the first 10 screens. */
  short?: boolean;
  /** Length of the video in seconds, 1 to 120. Default: by the height of the page. */
  duration?: number;
  /** Seconds to let an intro finish before the video starts. Default: 1. */
  wait?: number;
  /** Scroll back to the top at the end. */
  loop?: boolean;
  /** CSS selectors of elements to hide. */
  hide?: string | string[];
  keepBanners?: boolean;
  /** Width of the video in pixels. */
  width?: number;
  /** Frames per second, 5 to 60. */
  fps?: number;
  /** 10 to 100. */
  quality?: number;
  /** Such as `5mb` or `800kb`. `0` switches the limit off. Default: `10mb`. */
  maxSize?: string | number;
  frame?: 'none' | 'browser' | 'phone';
  /** Colour behind the frame. WebP is transparent there unless this is set. */
  background?: string;
  /** Save a picture of the first frame. Default: `true`. */
  screenshot?: boolean;
  /** Add a small "Recorded with" line to the README snippet. */
  credit?: boolean;
  /** Film in real time instead of frame by frame. */
  live?: boolean;
  /** Open a visible window and call `waitForUser` before recording. */
  manual?: boolean;
  waitForUser?: () => Promise<void>;
  /** Path to Chrome or Edge. */
  browser?: string;
  onProgress?: (stage: 'open' | 'record' | 'encode', share: number) => void;
  onMessage?: (message: string) => void;
}

export interface Site {
  url: string;
  title: string;
  description: string | null;
  language: string | null;
  icon: string | null;
  image: string | null;
}

export interface Recording {
  folder: string;
  seconds: number;
  site: Site;
  videos: { format: 'webp' | 'gif' | 'mp4'; file: string; bytes: number; width: number; fps: number; quality: number }[];
  screenshot?: string;
  /** Path to `site.json`. */
  info: string;
  /** Path to `README-snippet.md`. */
  snippet?: string;
  markdown?: string;
}

/** A mistake the caller can fix, such as a wrong address. */
export class UserError extends Error {}

export function record(url: string, options?: RecordOptions): Promise<Recording>;
