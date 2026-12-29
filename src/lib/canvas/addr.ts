// Addresses of the canvas. Every language has its own address, and so does each of the seven works inside a language: /, /ru/, /work-01/, /ja/work-01/.
// All of them open one and the same canvas, the address of a work puts it on that work at once. The other works have a number at the end of the address (#13).
import { WORKS, RENT } from './works'
import { LANGS, T, type Lang } from './i18n'
import { SITE } from './site'

/** The root of the site. Files (/canvas, /fonts) are asked for from the root of the domain, so the site will not work from a folder: it needs its own domain or subdomain */
export const BASE = '/'
type Text = Record<Lang, string>
interface Page { slug: string; /** the title in the tab and in search results */ title: Text; /** the description for search engines */ desc: Text }
/** a string in every language; the translations are in i18n.ts */
const all = (s: string, tail = '') => Object.fromEntries(LANGS.map(l => [l, T(s, l) + tail])) as Text
const page = (slug: string, title: string, desc: string): Page => ({ slug, title: all(title, ` · ${SITE.name}`), desc: all(desc) })

export const HOME = page('', 'Portfolio', 'A description of the site for search engines, one or two sentences.')
/** works with their own address; the key is the id of the work (works.ts) */
export const PAGES: Record<string, Page> = {
  ...Object.fromEntries(['01', '02', '03', '04', '05', '06'].map(n => [n, page('work-' + n, `Work ${n}`, `A description of work ${n} for search engines: what it is, for whom and who shot it.`)])),
  [RENT]: page('rental', 'Pieces to rent', 'A description of the rental page for search engines.'),
}

const two = (n: number) => String(n).padStart(2, '0')
/** the address of a language or of a work in it; wi −1 is the canvas itself */
export const url = (lang: Lang, wi = -1) => {
  const p = wi < 0 ? undefined : PAGES[WORKS[wi].id]
  return BASE + (lang === LANGS[0] ? '' : lang + '/') + (wi < 0 ? '' : p ? p.slug + '/' : '#' + two(wi + 1))
}
/** the picture that messengers and social networks show next to the link (public/canvas/og) */
export const ogOf = (lang: Lang, wi: number) => `/canvas/og/${(wi < 0 ? undefined : PAGES[WORKS[wi].id]?.slug) ?? 'home'}-${lang}.jpg`
export const textOf = (wi: number) => (wi < 0 ? undefined : PAGES[WORKS[wi].id]) ?? HOME
/** the work an address points to, or −1. The number is stronger than the name: /work-01/#13 is work 13 */
export function workAt(l: { pathname: string; hash: string }) {
  if (/^#\d+$/.test(l.hash)) { const n = Number(l.hash.slice(1)); return n >= 1 && n <= WORKS.length ? n - 1 : -1 }
  const slug = l.pathname.split('/').filter(Boolean).pop()
  return slug ? WORKS.findIndex(w => PAGES[w.id]?.slug === slug) : -1      // at the root of the domain there is no name in the address, this is the canvas itself
}
