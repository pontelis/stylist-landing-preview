// Handles in the canvas text: every “@handle” is a link to a profile (the profile address is in site.ts).
import { PHONE } from './view'
import { profile } from './site'

const NICK = /@([\w.]*\w)/g      // a dot at the end is punctuation, not part of the handle

/** puts text into an element: handles become links, the rest stays text */
export function putText(e: HTMLElement, text: string) {
  const out: (Node | string)[] = []; let i = 0
  for (const m of text.matchAll(NICK)) {
    const a = document.createElement('a')
    a.className = 'at'; a.href = profile(m[1]); a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = m[0]
    out.push(text.slice(i, m.index), a); i = m.index + m[0].length
  }
  out.push(text.slice(i)); e.replaceChildren(...out.filter(x => x !== ''))
}

/** after the frame: links in faded captions catch neither clicks nor Tab (canvas.css, .at-on) */
export function nickLinks() {
  const v = document.documentElement.style, n = (k: string) => Number(v.getPropertyValue(k)) || 0
  const cover = (1 - n(PHONE ? '--cuc' : '--cu')) * (1 - n('--sh'))
  for (const e of boxes ??= Array.from(document.querySelectorAll<HTMLElement>('#cap,#cu,.lab'))) e.classList.toggle('at-on', Number(e.style.opacity) * (e.id === 'cap' ? cover : 1) > 0.05)
}
let boxes: HTMLElement[] | null = null
