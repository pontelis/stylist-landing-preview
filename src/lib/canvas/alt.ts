// Descriptions of frames for alt in the HTML layer (Plain.astro): what is on the photo. Search engines and screen readers read them.
// The key is the name of the frame in public/canvas/img; the translations are in i18n.ts. A frame without a line gets the number of its placeholder.
import { T, placeholder, type Lang } from './i18n'

const ALT: Record<string, string> = {
  '0027': 'Grey placeholder: a half-length figure',
}
export const alt = (f: string, lang: Lang) => ALT[f] ? T(ALT[f], lang) : placeholder(f, lang)
