// The index: a list of all works over the canvas. The list itself is built on the server in Canvas.astro,
// so it is in the HTML without scripts too. Here are only the opening, the preview under the pointer and the choice.
import { WORKS } from './works'
import { T } from './i18n'
import { PHONE } from './view'

/** onOpen: the list opens, time to put away whatever else is open */
export function createToc(onPick: (wi: number) => void, onOpen: () => void) {
  const root = document.documentElement
  const btn = document.getElementById('ibtn') as HTMLButtonElement
  const prev = document.getElementById('iprev') as HTMLImageElement
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('#index .cols a'))
  const isOpen = () => root.classList.contains('idx')
  let since = 0

  function set(on: boolean) {
    if (on !== isOpen()) since = performance.now()
    root.classList.toggle('idx', on)
    btn.textContent = T(on ? 'Close' : 'Index')
    btn.setAttribute('aria-expanded', String(on))
    if (on) onOpen(); else prev.style.opacity = '0'
  }
  /** to the right of the list stands the first frame of the work being looked at; on a phone there is no room for it */
  const show = (wi: number) => { if (PHONE) return; prev.src = `/canvas/img/${WORKS[wi].im[0]}.webp`; prev.style.opacity = '1' }

  btn.addEventListener('click', () => set(!isOpen()))
  addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen()) { set(false); btn.focus() } })
  links.forEach((a, wi) => {
    a.addEventListener('pointerenter', () => show(wi))
    a.addEventListener('focus', () => show(wi))
    a.addEventListener('click', e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); set(false); onPick(wi) })      // with a modifier key the browser itself opens the work in a new tab
  })
  return { isOpen, set, /** the list has appeared and covers the whole page (the transition of #index, 0.25 s) */ covers: () => isOpen() && performance.now() - since > 400 }
}
