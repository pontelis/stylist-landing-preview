// Phone: the canvas moves vertically by the native scroll of the browser and not by the script.
// The canvas, the stories and the start screen used to be fixed, and the script moved them after the page every frame. Safari scrolls
// the page up to 120 times a second but gives the script 60 frames a second, so the whole canvas lagged behind the finger.
// Now they lie on the page. #stage is the segment of the page where the canvas stands, #pin inside it sticks to the top of the screen (sticky):
// it comes in from below, stands and goes up under a story by itself. Between two segments, while a story covers the whole screen, #stage
// is moved to the next one. The script only draws what is on the canvas.
// Everything that moves together with the canvas goes to its own .ov layer inside #pin; the ruler, the flights and the bottom of the finale stay in the old, fixed one.

/** where the canvas stands on the page, in screens: from is the place of its top, to is the scroll at which it starts going up; end: the last segment, nowhere to go */
export interface Pinned { from: number; to: number; end?: boolean }

/** stay fixed on the screen while the canvas moves */
const STILL = '#ruler,#up,#made,.br'

export function createStage() {
  const stage = document.createElement('div'), pin = document.createElement('div'), own = document.createElement('div')
  stage.id = 'stage'; pin.id = 'pin'; own.className = 'ov'
  const cv = document.getElementById('c')!, ov = document.querySelector('.ov')!
  cv.before(stage); stage.append(pin); pin.append(cv, own)
  for (const e of [...ov.children]) if (!e.matches(STILL)) own.append(e)
  let was = ''
  return {
    /** put segment s on the page; H is the screen height in px */
    put(s: Pinned, H: number) {
      const top = Math.round(s.from * H), key = `${top}/${Math.round((s.to - s.from + 1) * H)}`
      if (key === was) return
      was = key; stage.style.top = top + 'px'; stage.style.height = key.split('/')[1] + 'px'; stage.classList.toggle('end', !!s.end)
    },
  }
}
export type Stage = ReturnType<typeof createStage>
