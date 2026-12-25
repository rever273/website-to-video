/** How far a short video goes. */
export const SHORT = 10;
/** Longest scroll in seconds when nobody asks for a length. Taller pages pass by faster. */
const LONGEST = 30;

/** Speeds up, keeps an even pace and slows down. Long pages look calm this way. */
export function glide(x, ramp = 0.2) {
  const top = 1 / (1 - ramp);
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  if (x < ramp) return (top * x * x) / (2 * ramp);
  if (x > 1 - ramp) return 1 - (top * (1 - x) ** 2) / (2 * ramp);
  return top * (x - ramp / 2);
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/**
 * Plans the camera: rest at the top, scroll, rest at the end and, for a loop, return.
 * All times are in seconds.
 */
export function plan({ distance, viewport, duration, loop }) {
  const screens = distance / viewport;
  const down = distance > 0 ? clamp(screens * 1.5, 1.5, LONGEST) : 0;
  const back = loop && distance > 0 ? clamp(screens * 0.8, 1.2, 4) : 0;
  const parts = { start: distance > 0 ? 0.8 : 2, down, end: distance > 0 ? 0.5 : 2, back, rest: back ? 0.5 : 0 };
  const natural = Object.values(parts).reduce((sum, part) => sum + part, 0);
  const total = duration ?? natural;
  for (const key of Object.keys(parts)) parts[key] *= total / natural;

  // Braking takes under a second however long the page is. A share of the whole trip would feel like a stop.
  const ramp = (seconds) => Math.min(0.2, 0.8 / seconds);

  return {
    seconds: total,
    at(time) {
      let t = time - parts.start;
      if (t <= 0 || !distance) return 0;
      if (t < parts.down) return distance * glide(t / parts.down, ramp(parts.down));
      t -= parts.down + parts.end;
      if (t <= 0 || !back) return distance;
      return distance * (1 - glide(t / parts.back, ramp(parts.back)));
    },
  };
}
