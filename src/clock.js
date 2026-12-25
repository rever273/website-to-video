/**
 * Runs inside the page and inside its workers, before any of the site's code.
 *
 * Until the first `step` time flows as usual. From then on it stands still and
 * moves only when the recorder says so, which makes the video equally smooth on
 * a fast and on a slow computer: a frame may take as long as it needs.
 *
 * The function is sent to the browser as text, so it cannot use anything from
 * outside its own body.
 */
export function installClock() {
  const G = globalThis;
  if (G.__websiteToVideo) return;

  const inPage = typeof document !== 'undefined';
  const RealDate = G.Date;
  // Kept from the start, because some sites replace `Date.now` with a function of their own.
  const realDateNow = RealDate.now.bind(RealDate);
  const realNow = performance.now.bind(performance);
  const realSetTimeout = G.setTimeout.bind(G);
  const realClearTimeout = G.clearTimeout.bind(G);
  const realFrame = G.requestAnimationFrame?.bind(G);
  const realFetch = G.fetch?.bind(G);
  const realCancelFrame = G.cancelAnimationFrame?.bind(G);

  let held = false;
  let time = 0;
  let latest = 0;
  let drift = 0;
  let epoch = 0;

  /** Creeps forward by a hair on every call, so that `while (now() < end)` still ends. */
  function now() {
    if (!held) return realNow();
    drift += 0.005;
    latest = Math.max(latest, time + drift);
    return latest;
  }
  function moveTo(t) {
    time = Math.max(time, t);
    drift = 0;
  }

  /* ---- performance.now and Date ---- */

  performance.now = now;
  const dateNow = () => (held ? Math.floor(epoch + now()) : realDateNow());
  const FakeDate = new Proxy(RealDate, {
    construct: (target, args, newTarget) =>
      Reflect.construct(target, args.length ? args : [dateNow()], newTarget === FakeDate ? target : newTarget),
    apply: () => new RealDate(dateNow()).toString(),
    get: (target, key) => (key === 'now' ? dateNow : Reflect.get(target, key)),
  });
  RealDate.prototype.constructor = FakeDate;
  G.Date = FakeDate;

  /* ---- setTimeout and setInterval ---- */

  // Far away from the numbers the browser hands out itself.
  let nextId = 1_000_000_000;
  let depth = 0;
  const timers = new Map();

  function arm(timer) {
    if (!held) timer.handle = realSetTimeout(() => !held && fire(timer), Math.max(0, timer.due - now()));
  }
  function fire(timer) {
    if (timers.get(timer.id) !== timer) return;
    if (timer.every === undefined) {
      timers.delete(timer.id);
    } else {
      timer.due += timer.every;
      arm(timer);
    }
    const outer = depth;
    depth = timer.depth;
    try {
      timer.run.apply(G, timer.args);
    } catch (error) {
      G.reportError?.(error);
    } finally {
      depth = outer;
    }
  }
  function schedule(run, delay, args, repeat) {
    const wait = Math.max(Number(delay) || 0, depth >= 5 || repeat ? 4 : 1);
    const timer = { id: nextId++, run, args, due: now() + wait, depth: depth + 1 };
    if (repeat) timer.every = wait;
    timers.set(timer.id, timer);
    arm(timer);
    return timer.id;
  }
  function clear(id) {
    const timer = timers.get(Number(id));
    if (timer) realClearTimeout(timer.handle);
    if (!timers.delete(Number(id))) realClearTimeout(id);
  }
  const { setTimeout: plainTimeout, setInterval: plainInterval } = G;
  G.setTimeout = function setTimeout(run, delay, ...args) {
    return typeof run === 'function' ? schedule(run, delay, args, false) : plainTimeout.call(G, run, delay);
  };
  G.setInterval = function setInterval(run, delay, ...args) {
    return typeof run === 'function' ? schedule(run, delay, args, true) : plainInterval.call(G, run, delay);
  };
  G.clearTimeout = function clearTimeout(id) {
    clear(id);
  };
  G.clearInterval = function clearInterval(id) {
    clear(id);
  };

  async function runTimers(until) {
    // The limit protects against pages that keep adding timers without end.
    for (let count = 0; count < 4000; count++) {
      let next;
      for (const timer of timers.values()) {
        if (timer.due <= until && (!next || timer.due < next.due)) next = timer;
      }
      if (!next) break;
      moveTo(next.due);
      fire(next);
      // Lets promises settle between two callbacks, as the browser does.
      await null;
    }
    moveTo(until);
  }

  /* ---- requestAnimationFrame ---- */

  const frames = new Map();
  if (realFrame) {
    G.requestAnimationFrame = function requestAnimationFrame(run) {
      const id = nextId++;
      frames.set(id, run);
      if (!held) realFrame((at) => !held && frames.delete(id) && run(at));
      return id;
    };
    G.cancelAnimationFrame = function cancelAnimationFrame(id) {
      if (!frames.delete(id)) realCancelFrame(id);
    };
  }
  async function runFrames() {
    for (const id of [...frames.keys()]) {
      const run = frames.get(id);
      if (!run) continue;
      frames.delete(id);
      try {
        run(time);
      } catch (error) {
        G.reportError?.(error);
      }
      await null;
    }
  }

  /* ---- CSS and Web Animations, SVG animations, video ---- */

  const roots = new Set(inPage ? [document] : []);
  if (inPage) {
    const attach = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function attachShadow(init) {
      const root = attach.call(this, init);
      roots.add(root);
      return root;
    };
  }
  const all = (selector) => [...roots].flatMap((root) => [...root.querySelectorAll(selector)]);

  // Libraries line animations up by `startTime`. The browser would measure it against its stopped timeline.
  const clock = inPage && Object.getOwnPropertyDescriptor(AnimationTimeline.prototype, 'currentTime');
  const start = inPage && Object.getOwnPropertyDescriptor(Animation.prototype, 'startTime');
  if (inPage) {
    const ours = (timeline) => held && timeline instanceof DocumentTimeline;
    Object.defineProperty(AnimationTimeline.prototype, 'currentTime', {
      ...clock,
      get() {
        return ours(this) ? time : clock.get.call(this);
      },
    });
    Object.defineProperty(Animation.prototype, 'startTime', {
      ...start,
      get() {
        const value = start.get.call(this);
        if (!ours(this.timeline) || value === null || !this.playbackRate) return value;
        return time - Number(this.currentTime ?? 0) / this.playbackRate;
      },
      set(value) {
        start.set.call(this, value);
        if (ours(this.timeline) && typeof value === 'number') this.currentTime = (time - value) * this.playbackRate;
      },
    });
  }

  /**
   * A new animation waits for the browser to give it a start time. In an iframe from another site
   * that time comes from the wrong clock once the timeline stands still, and the animation is lost.
   */
  function startAnimations() {
    for (const root of roots) {
      for (const animation of root.getAnimations()) {
        if (!animation.pending || animation.playState !== 'running' || !animation.playbackRate || !(animation.timeline instanceof DocumentTimeline)) continue;
        const at = clock.get.call(animation.timeline);
        if (at !== null) start.set.call(animation, at - Number(animation.currentTime ?? 0) / animation.playbackRate);
      }
    }
  }

  /** The recorder has stopped the document timeline, so each animation is moved by hand. */
  function moveAnimations(ms) {
    for (const root of roots) {
      for (const animation of root.getAnimations()) {
        if (animation.playState !== 'running' || !(animation.timeline instanceof DocumentTimeline)) continue;
        try {
          animation.currentTime = Number(animation.currentTime ?? 0) + ms * animation.playbackRate;
        } catch {
          // An animation without a resolved time has nothing to move.
        }
      }
    }
  }

  const drawings = new WeakSet();
  function moveDrawings(ms) {
    for (const part of all('animate, animateTransform, animateMotion, set')) {
      let svg = part.ownerSVGElement;
      while (svg?.ownerSVGElement) svg = svg.ownerSVGElement;
      if (!svg || svg.__moved === time) continue;
      if (!drawings.has(svg)) {
        drawings.add(svg);
        svg.pauseAnimations();
      }
      svg.setCurrentTime(svg.getCurrentTime() + ms / 1000);
      svg.__moved = time;
    }
  }

  /**
   * Some servers send a file only from its start, and the browser cannot jump around in it then.
   * A copy in memory has no such limit.
   */
  const copied = new WeakSet();
  let stuck = 0;
  async function copyVideo(video) {
    copied.add(video);
    const { playbackRate, currentTime } = video;
    const given = video.getAttribute('src');
    /** Loads what the element now points at and goes on playing from the same place. */
    const reload = async (change) => {
      const ready = new Promise((done, fail) => {
        video.addEventListener('loadeddata', done, { once: true });
        video.addEventListener('error', fail, { once: true });
        realSetTimeout(fail, 5000);
      });
      change();
      await ready;
      video.playbackRate = playbackRate;
      video.play().catch(() => {});
    };
    const limit = new AbortController();
    const timer = realSetTimeout(() => limit.abort(), 15_000);
    let address;
    try {
      const response = await realFetch(video.currentSrc, { signal: limit.signal });
      if (!response.ok || Number(response.headers.get('content-length')) > 200 * 1024 * 1024) throw new Error('no copy');
      address = URL.createObjectURL(await response.blob());
    } catch {
      // Another site's file may be shown but not read.
      stuck++;
      return;
    } finally {
      realClearTimeout(timer);
    }
    try {
      await reload(() => (video.src = address));
      video.currentTime = currentTime;
    } catch {
      // The site's security rules can forbid the copy. Its own file is better than none.
      stuck++;
      await reload(() => {
        if (given === null) video.removeAttribute('src');
        else video.setAttribute('src', given);
        video.load();
      }).catch(() => {});
    }
  }

  const speeds = new WeakMap();
  const plays = (video) => !video.paused && !video.ended && Number.isFinite(video.duration) && video.duration > 0;
  const onScreen = (video) => {
    const box = video.getBoundingClientRect();
    return box.bottom >= 0 && box.top <= innerHeight && box.width > 0;
  };
  async function moveVideos(ms) {
    const fixed = (video) => !video.seekable.length || video.seekable.end(video.seekable.length - 1) === 0;
    await Promise.all(all('video').filter((video) => plays(video) && !copied.has(video) && onScreen(video) && fixed(video)).map(copyVideo));
    const jobs = [];
    for (const video of all('video')) {
      if (!plays(video)) continue;
      // A speed of zero stops the picture without a `pause` event, which players would react to.
      if (video.playbackRate !== 0) {
        speeds.set(video, video.playbackRate);
        video.playbackRate = 0;
      }
      if (!onScreen(video)) continue;
      const next = video.currentTime + (ms / 1000) * (speeds.get(video) ?? 1);
      jobs.push(
        new Promise((done) => {
          video.addEventListener('seeked', done, { once: true });
          realSetTimeout(done, 800);
          video.currentTime = video.loop ? next % video.duration : Math.min(next, video.duration);
        }),
      );
    }
    await Promise.all(jobs);
  }

  /* ---- What the recorder calls ---- */

  const waited = new WeakSet();
  const nextFrame = () =>
    realFrame &&
    new Promise((done) => {
      realFrame(done);
      // Frames never come in a hidden iframe.
      realSetTimeout(done, 300);
    });

  function hold() {
    time = latest = realNow();
    epoch = realDateNow() - time;
    held = true;
    for (const timer of timers.values()) realClearTimeout(timer.handle);
    if (inPage) {
      for (const element of document.querySelectorAll('*')) if (element.shadowRoot) roots.add(element.shadowRoot);
    }
  }

  Object.defineProperty(G, '__websiteToVideo', {
    value: {
      /** Moves the page forward by `ms`, optionally scrolling it first. */
      async step(ms, y) {
        if (!held) hold();
        if (inPage) {
          if (y !== undefined) this.scrollTo(y);
          startAnimations();
          moveAnimations(ms);
          moveDrawings(ms);
          await moveVideos(ms);
          // Everything below runs inside this frame, after the browser has sent its scroll events.
          await nextFrame();
        }
        const from = time;
        // Sites expect about 60 frames a second, whatever the video uses.
        const parts = Math.max(1, Math.round(ms / (1000 / 60)));
        for (let part = 1; part <= parts; part++) {
          await runTimers(from + (ms * part) / parts);
          await runFrames();
        }
        if (inPage) startAnimations();
      },

      /** Waits for pictures on screen. Nobody sees the wait, because time stands still. */
      async settle(ms) {
        const late = all('img').filter((image) => {
          if (image.complete || waited.has(image)) return false;
          const box = image.getBoundingClientRect();
          return box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth;
        });
        if (!late.length) return;
        await Promise.race([
          new Promise((done) => realSetTimeout(done, ms)),
          Promise.all(
            late.map((image) => {
              waited.add(image);
              return new Promise((done) => {
                image.addEventListener('load', done, { once: true });
                image.addEventListener('error', done, { once: true });
              });
            }),
          ),
        ]);
      },
      paint: nextFrame,
      /** How many videos could not be moved. */
      stuckVideos: () => stuck,
      sleep: (ms) => new Promise((done) => realSetTimeout(done, ms)),

      /* The scroller is the page itself, or the large box that scrolls in its place. */
      scroller: undefined,
      findScroller() {
        const page = document.scrollingElement ?? document.documentElement;
        this.scroller = page;
        if (page.scrollHeight - innerHeight > 40) return;
        let best = 0;
        // The body scrolls by itself when both it and the html element have an `overflow` rule.
        for (const element of document.querySelectorAll('body, body *')) {
          if (element.scrollHeight - element.clientHeight < 40) continue;
          const area = element.clientWidth * element.clientHeight;
          if (area <= best || area < innerWidth * innerHeight * 0.5) continue;
          if (!/auto|scroll|overlay/.test(getComputedStyle(element).overflowY)) continue;
          best = area;
          this.scroller = element;
        }
      },
      range() {
        const page = this.scroller === document.scrollingElement;
        return Math.max(0, this.scroller.scrollHeight - (page ? innerHeight : this.scroller.clientHeight));
      },
      scrollTo(y) {
        const { scroller } = this;
        scroller.scrollTo({ top: y, behavior: 'instant' });
        if (scroller !== document.scrollingElement || Math.abs(scroller.scrollTop - y) < 2 || this.range() < y) return;
        // A dialog, visible or hidden, has locked the page.
        this.unlock();
        scroller.scrollTo({ top: y, behavior: 'instant' });
      },
      unlock() {
        for (const root of [document.documentElement, document.body]) {
          const { position, overflowY } = getComputedStyle(root);
          if (position === 'fixed') root.style.setProperty('position', 'static', 'important');
          if (/hidden|clip/.test(overflowY)) root.style.setProperty('overflow', 'visible', 'important');
        }
      },
    },
  });
}
