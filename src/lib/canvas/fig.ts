// The figures of the Show (show.ts): every work has one frame with a person cut out of it (mask public/canvas/fig/<frame>.png, half the size of the frame).
// R: the mask of the figure, G: a narrow halo around it, B: a wide halo (the room appears outwards from the figure).
// For your own photos any model that separates a person from the background gives the mask, BiRefNet for example. A work without a figure: frame = null.
// kind: full the whole figure, near feet at the edge of the frame, hem cropped at the knees or hips, bust to the waist or above, none no figure.

export type FigKind = 'full' | 'near' | 'hem' | 'bust' | 'none'

export interface Fig {
  /** the frame in public/canvas/img and the mask in public/canvas/fig */
  frame: string | null
  kind: FigKind
  /** the box of the figure in shares of the frame: x0, y0, x1, y1 */
  bb?: [number, number, number, number]
  /** where the feet or the bottom of the figure stand: x from and to in shares of the frame */
  foot?: [number, number]
  /** frame size in pixels */
  size?: [number, number]
}

/** key: the work id (works.ts) */
export const FIGS: Record<string, Fig> = {
  '01': { frame: '0027', kind: 'bust', bb: [0, 0.15, 1, 1], foot: [0.26, 0.72], size: [1050, 1400] },
  '06': { frame: 'v0225b', kind: 'hem', bb: [0.11, 0.16, 0.79, 1], foot: [0.34, 0.6], size: [1050, 1400] },
  '08': { frame: '0071', kind: 'hem', bb: [0.25, 0.43, 0.72, 1], foot: [0.41, 0.59], size: [1050, 1400] },
  '09': { frame: '0047', kind: 'bust', bb: [0.06, 0.14, 0.94, 1], foot: [0.27, 0.73], size: [1050, 1400] },
  '10': { frame: '0011', kind: 'hem', bb: [0.09, 0.13, 0.7, 1], foot: [0.33, 0.6], size: [1050, 1400] },
  '11': { frame: 't0103a', kind: 'full', bb: [0.16, 0.12, 0.78, 0.94], foot: [0.36, 0.58], size: [720, 1280] },
  '12': { frame: '0034', kind: 'bust', bb: [0.11, 0.16, 1, 1], foot: [0.29, 0.75], size: [1050, 1400] },
  '13': { frame: '0083', kind: 'near', bb: [0.29, 0.16, 0.71, 1], foot: [0.41, 0.58], size: [1050, 1400] },
  '14': { frame: 't0102b', kind: 'full', bb: [0.24, 0.17, 0.75, 0.94], foot: [0.39, 0.6], size: [720, 1280] },
  '15': { frame: '0080', kind: 'hem', bb: [0.22, 0.17, 0.79, 1], foot: [0.38, 0.63], size: [1050, 1400] },
  '16': { frame: '0040', kind: 'bust', bb: [0.06, 0.17, 0.87, 1], foot: [0.24, 0.69], size: [1050, 1400] },
  '17': { frame: '0093l', kind: 'full', bb: [0.38, 0.12, 0.68, 0.94], foot: [0.45, 0.61], size: [1050, 1400] },
  '18': { frame: '0062', kind: 'hem', bb: [0.62, 0.28, 0.97, 1], foot: [0.68, 0.83], size: [1050, 1400] },
  '20': { frame: 't0130b', kind: 'full', bb: [0.21, 0.13, 0.71, 0.94], foot: [0.36, 0.58], size: [720, 1280] },
  '21': { frame: 't0110a', kind: 'full', bb: [0.3, 0.17, 0.78, 0.94], foot: [0.43, 0.64], size: [720, 1280] },
  '22': { frame: 't0132a', kind: 'full', bb: [0.24, 0.14, 0.78, 0.94], foot: [0.4, 0.62], size: [720, 1280] },
  '23': { frame: 't0122a', kind: 'full', bb: [0.22, 0.15, 0.71, 0.94], foot: [0.37, 0.58], size: [720, 1280] },
  '24': { frame: 'p0108b2', kind: 'hem', bb: [0.2, 0.14, 0.92, 1], foot: [0.33, 0.68], size: [720, 1280] },
  '25': { frame: 't0145b', kind: 'full', bb: [0.24, 0.13, 0.73, 0.94], foot: [0.38, 0.59], size: [720, 1280] },
  '26': { frame: 't0109b', kind: 'hem', bb: [0.1, 0.15, 0.84, 1], foot: [0.34, 0.69], size: [720, 1280] },
  '28': { frame: 't0135a', kind: 'full', bb: [0.3, 0.15, 0.73, 0.94], foot: [0.39, 0.6], size: [720, 1280] },
  '29': { frame: '0159', kind: 'full', bb: [0.3, 0.13, 0.68, 0.94], foot: [0.41, 0.57], size: [1050, 1400] },
  '30': { frame: '0123', kind: 'hem', bb: [0.21, 0.17, 0.74, 1], foot: [0.38, 0.63], size: [1050, 1400] },
  '31': { frame: '0179', kind: 'full', bb: [0.28, 0.13, 0.66, 0.94], foot: [0.43, 0.6], size: [1050, 1400] },
  '32': { frame: '0191', kind: 'near', bb: [0.32, 0.17, 0.63, 1], foot: [0.39, 0.56], size: [1050, 1400] },
  '33': { frame: '0167', kind: 'near', bb: [0.23, 0.11, 0.64, 1], foot: [0.39, 0.57], size: [1050, 1400] },
  '34': { frame: '0201', kind: 'near', bb: [0.26, 0.14, 0.67, 1], foot: [0.42, 0.59], size: [1050, 1400] },
  '36': { frame: '0218', kind: 'full', bb: [0.34, 0.12, 0.68, 0.94], foot: [0.41, 0.57], size: [1050, 1400] },
  '38': { frame: '0236', kind: 'hem', bb: [0.18, 0.16, 0.77, 1], foot: [0.35, 0.61], size: [1050, 1400] },
  '39': { frame: '0137', kind: 'full', bb: [0.32, 0.14, 0.65, 0.94], foot: [0.42, 0.58], size: [1053, 1400] },
}
