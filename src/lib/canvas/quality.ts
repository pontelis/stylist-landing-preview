// Quality to suit the graphics card. The scene is drawn into a canvas that may have fewer pixels than the screen:
// the browser stretches it over the whole window. The text is DOM, it stays sharp at any quality.
// The governor watches the frame time: if the page cannot keep up, it lowers the resolution by a step,
// and if everything is calm for a long time, it tries to bring the step back.

/** quality steps: a share of the full resolution on each side (0.8 is 64% of the pixels) */
export const LEVELS = [1, 0.8, 0.64, 0.5]
/** frames in one measurement */
const WINDOW = 30
/** an average frame time worse than 48 frames per second means “cannot keep up” */
const SLOW = 1 / 48
/** this many calm frames in a row before trying a higher step */
const CALM = 300
/** after two steps down a frame has to become at least 15% faster, otherwise pixels are not the problem */
const GAIN = 0.85

export function createGovernor() {
  // level the current step, best the best one allowed; from and base remember from which step and which frame time the descent began
  let level = 0, best = 0, acc = 0, n = 0, calm = 0, sinceUp = 1e9, from = -1, base = 0, locked = false
  /** frame time in seconds -> the number of the new step, or -1 if there is nothing to change */
  function tick(dt: number): number {
    if (locked) return -1
    if (dt > 0.1) { acc = 0; n = 0; return -1 }      // the tab was hidden or a large picture was being decoded: such a frame does not count
    acc += dt; sinceUp++
    if (++n < WINDOW) return -1
    const avg = acc / n; acc = 0; n = 0
    if (avg > SLOW) {
      calm = 0
      if (from < 0) { from = level; base = avg }
      // two steps down gave nothing: it is not the pixel count that holds the frames (the browser may have capped the page at 30 frames, for example).
      // The quality comes back and the governor touches nothing any more
      if (level - from >= 2 && avg > base * GAIN) { level = from; locked = true; return level }
      if (level === LEVELS.length - 1) return -1
      if (sinceUp < CALM) best = level + 1          // just went up and cannot keep up again: do not try higher any more
      return ++level
    }
    from = -1; calm += WINDOW
    if (level > best && calm >= CALM) { calm = 0; sinceUp = 0; return --level }
    return -1
  }
  /** the step can go up: a trial is on, and frames have to be drawn one after another, otherwise at rest there is no way to tell whether the graphics card keeps up */
  const eager = () => !locked && level > best
  return { tick, eager }
}
