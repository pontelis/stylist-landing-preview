// The signature of the site, “… by Name”. The first word is alive: on the first screen its words replace each other
// like a drum, in the header it depends on the section (SIGN and SEC_SIGN in works.ts).
import { SIGN, SEC_SIGN } from './works'

/** the step of the drum in ems: the line height of the column, the same as #sig .col i in canvas.css */
const ROW = 1.3

export function createSig(roll: boolean) {
  const col = document.querySelector('#sig .col') as HTMLElement, bw = document.getElementById('bw') as HTMLElement
  let k = 0, live = false, timer = 0
  // the drum: the column of words moves up by a line; after the last word there is a copy of the first,
  // from it the column returns to the start without animation, and the circle closes unnoticed
  const put = (i: number, jump: boolean) => { k = i; col.style.transition = jump ? 'none' : ''; col.style.transform = `translateY(${-i * ROW}em)` }
  const next = () => { if (k >= SIGN.length) { put(0, true); void col.offsetHeight } put(k + 1, false) }

  // the header: the word changes through a short fade, and its place smoothly shrinks and grows to the width of the new word
  const wide: Record<string, number> = { '': 0 }
  let word = '', swap = 0
  // the width of the words is measured once more when the font has arrived: in the fallback font the words have another width, and the space before by used to get lost
  const measure = () => {
    const ruler = bw.cloneNode() as HTMLElement; ruler.style.cssText = 'position:absolute;visibility:hidden;width:auto;transition:none'; bw.after(ruler)
    for (const w of [SIGN[0], ...SEC_SIGN]) if (w) { ruler.textContent = w + ' '; wide[w] = Math.ceil(ruler.getBoundingClientRect().width * 10) / 10 }
    ruler.remove(); if (word) bw.style.width = wide[word] + 'px'
  }
  measure(); void document.fonts.ready.then(measure)

  return {
    /** the widest thing the signature can hold on the first screen, in pixels at the current font size */
    width: () => Math.max(...Array.from(col.children).map(e => (e as HTMLElement).offsetWidth), (document.querySelector('#sig .by') as HTMLElement).offsetWidth),
    /** the first screen is visible: the drum runs; it has gone: the drum stands */
    live(on: boolean) {
      if (!roll || on === live) return
      live = on; clearInterval(timer)
      if (on) timer = window.setInterval(next, 2600)
    },
    /** set the word of the drum without animation (for checks) */
    set: (i: number) => put(i, true),
    /** the first word of the signature in the header: sec is the section, -1 at the name and at the end (the signature is full there) */
    head(sec: number, now: boolean) {
      const w = sec < 0 ? SIGN[0] : SEC_SIGN[sec]
      if (w === word) return
      word = w; clearTimeout(swap)
      const show = () => { bw.textContent = w ? w + ' ' : ''; bw.style.width = wide[w] + 'px'; bw.style.opacity = '1' }
      bw.style.transition = now ? 'none' : ''
      if (now) show(); else { bw.style.opacity = '0'; swap = window.setTimeout(show, 180) }
    },
  }
}
