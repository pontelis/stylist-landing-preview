// Frames of the series behind every close-up (cu in works.ts), in order.
// f the file in public/canvas/ser (and ser/t), a width to height, v a frame from a video (the clip itself is in story/clip).
export interface SerItem { f: string; a: number; v?: 1 }
export const SER: Record<string, SerItem[]> = {
  k0092: [
    { f: '0091l', a: 0.67 }, { f: '0092r', a: 0.67 }, { f: '0093r', a: 0.67 }, { f: '0094l', a: 0.67 }, { f: '0094r', a: 0.67 },
  ],
  k0147: [
    { f: '0146', a: 0.75 }, { f: '0147', a: 0.75 }, { f: '0150', a: 0.75, v: 1 }, { f: '0152', a: 0.75, v: 1 }, { f: '0159', a: 0.75 },
  ],
  k0211: [
    { f: '0208', a: 0.8 }, { f: '0212', a: 0.8 }, { f: '0213', a: 0.8 }, { f: '0214', a: 0.8 }, { f: '0217', a: 0.8, v: 1 },
  ],
}
/** the caption of a series, if there is one */
export const SER_CAP: Record<string, string> = { k0147: 'Series caption' }
/** series that show only a part of the frames */
export const SER_PART = new Set(['k0092', 'k0147', 'k0211'])
