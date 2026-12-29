// Phone: the header is always black and always on paper, it has no other look.
// On the rail there is nothing under it and no strip is needed. When a story, a close-up or a flight comes under it, it goes up with the scroll
// and leaves the whole screen to the photo. Pull the page back and it returns on a strip of paper, with a clean edge over the photo.
// The header used to turn white on a dark gradient: on an iPhone the gradient began under the clock as a flat grey bar and lay on empty paper while the photos were loading,
// and the black header ran over the headings of the stories.
// Safari itself paints the area under the clock with the colour of such a strip while it is on the screen, so the clock and the header look like one sheet.
import { PIN } from './pin'

/** this many pixels down hide the header, this many up bring it back: a trembling finger does not count */
const DOWN = 6, UP = 14

export function createHead() {
  const root = document.documentElement
  let far = 0, back = true, key = ''
  return {
    /** y: page scroll, px */
    update(y: number) {
      if (back ? y < far : y > far) far = y
      if (back ? y - far > DOWN : far - y > UP) { back = !back; far = y }
      const over = PIN.under === 2 || PIN.cover > 0, gone = over && !back
      const now = `${over || PIN.under === 1}/${gone}`
      if (now === key) return
      key = now
      root.classList.toggle('hstrip', over || PIN.under === 1); root.classList.toggle('hgone', gone)
    },
  }
}
