// All addresses of the site: three languages, each with the canvas and the works that have their own address
import { LANGS } from './canvas/i18n'
import { BASE, PAGES, url } from './canvas/addr'
import { WORKS } from './canvas/works'

const works = [-1, ...WORKS.flatMap((w, i) => PAGES[w.id] ? [i] : [])]
export const ADDRS = LANGS.flatMap(lang => works.map(work => ({ addr: url(lang, work).slice(BASE.length, -1), lang, work })))
