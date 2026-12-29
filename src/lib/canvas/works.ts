// The works on the canvas. This list sets the whole order of the page: change it, and the stops, the index, the field and the finale are recounted by themselves.
// These are only samples: titles, roles and handles are made up, grey placeholders stand in place of photos (scripts/placeholders).

/** sections of the canvas */
export const SECTIONS = ['Commissions', 'Projects 2026', 'Projects 2025', 'Projects 2023–2024', 'Handmade', 'Rental']

/** the site signature “… by Name”: the first words, they replace each other like a drum */
export const SIGN = ['Style', 'Made', 'Design & style', 'Photo']
/** the first word of the signature in the header for every section; where there is none, the signature begins with “by” */
export const SEC_SIGN = ['Style', '', '', '', 'Made', '']

/** the id of the work about rental: under it there is a row of pieces instead of a mosaic (rental.ts, things.ts) */
export const RENT = 'rent'

/** A layer of a look breakdown: a garment cut out of a frame of the pair with a mask. */
export interface Layer {
  /** a frame of the pair: 0 left, 1 right */
  f: 0 | 1
  /** the channel of the mask of the frame (public/canvas/mask/<frame>.png): 0 red, 1 green, 2 blue; each channel holds its own garment */
  ch: 0 | 1 | 2
  /** how high the layer rises above the frame, in shares of the frame height */
  lz: number
  /** the name of the garment, the brand and the point in shares of the frame where the line comes. Every layer has a label: only what is named rises in the frame */
  label: { n: string; by: string; uv: [number, number] }
  /** in a breakdown with volume (breakdown.ts) the garment stays in place, only the light passes over it */
  flat?: true
}

export interface Work {
  /** section: a number in SECTIONS */
  s: number
  /** year of the post, for the index */
  y: number
  /** the permanent name of a work, its own for each: addresses (addr.ts), stories (story-data.ts), figures (fig.ts), large works (xl.ts) and spreads (piece.ts) find it by this. It is not seen on the page */
  id: string
  /** the title of the work: change it freely */
  t: string
  /** the line under the pair: role, brands, date */
  d: string
  /** two frames of the pair: file names in public/canvas/img, depth and mask */
  im: [string, string]
  /** the pair is two silent loops: public/canvas/video/<name>.mp4, their first frames are in img */
  video?: true
  /** frames from a vertical video, a full-length look: the sheet is not 3:4 but 9:16, that is narrower (TALL in layout.ts) */
  tall?: true
  /**
   * More poses of the same look, for the left and for the right sheet: names of frames in public/canvas/img and depth.
   * While the pair is open, a sheet fades into the paper every few seconds and brings up the next pose (POSE in scene.ts).
   */
  more?: [string[], string[]]
  /**
   * Look breakdown: the work gets a second stop, where the garments rise above the frame in layers.
   * The layers go from the body outwards: they are drawn and rise in this order. note is the line under the pair in a breakdown.
   * Only what has a label rises.
   */
  bd?: { layers: Layer[]; note: string }
  /**
   * Close-up: one more stop of the work after the pair, where the face fills the whole screen, in relief.
   * This is the name of a frame in public/canvas/close and close/depth: a strip with the face (aspect 1.25, the face in the middle)
   */
  cu?: string
  /** a 3D stop (d3.ts) before the pair: 'gates' a flight through gates into the right frame, 'street' a flight along a night street into the left one, 'spot' a circle of light in a dark studio, 'looks' one piece in five looks, the last of which lands in the left one */
  d3?: 'gates' | 'street' | 'spot' | 'looks'
  /** a large work: at its stop the pair opens to the full screen, the frames and the places of the sheets are in xl.ts */
  xl?: true
  /** works in a row with the same row value stand at one stop: strips across the full screen, the one under the pointer opens (xl.ts). On a phone they are ordinary pairs */
  row?: string
  /** “Piece and look”: the work stands as a full-screen spread, the piece and the look side by side (frames and captions in piece.ts). Works with spread go one after another */
  spread?: true
}

export const WORKS: Work[] = [
  { s: 0, y: 2026, id: '01', t: 'Work 01', d: 'Role · photo @photo · March 2026', im: ['0027', '0028'], xl: true },
  { s: 0, y: 2025, id: '02', t: 'Work 02', d: 'Role · @brand · photo Name Surname · August 2025', im: ['0120', '0119'], xl: true, d3: 'spot' },
  { s: 0, y: 2026, id: '03', t: 'Work 03', d: 'Role · piece @brand, piece @brand', im: ['h0003a', 'h0003b'], xl: true },
  { s: 0, y: 2026, id: '04', t: 'Work 04', d: 'Role · photo @photo · June 2026', im: ['p0002a', 'p0002b'] },
  { s: 0, y: 2026, id: '05', t: 'Work 05', d: 'Role · photo @photo · November 2026', im: ['p0001a', 'p0001b'] },
  { s: 0, y: 2023, id: '06', t: 'Work 06', d: 'Role · photo @photo · April 2023', im: ['v0225a', 'v0225b'] },
  { s: 0, y: 2023, id: '07', t: 'Work 07', d: 'Role · photo @photo · September 2023', im: ['v0243a', 'v0243b'], video: true },

  // the flight along the street (street.ts) lands in the left frame of this work
  { s: 1, y: 2026, id: '08', t: 'Work 08', d: 'February 2026', im: ['0071', '0068'], d3: 'street' },
  {
    s: 1, y: 2026, id: '09', t: 'Work 09', d: 'Piece @brand · July 2026', im: ['0047', '0046'],
    bd: {
      note: 'Look breakdown · plus a piece @brand',
      layers: [
        { f: 0, ch: 1, lz: 0.075, label: { n: 'Piece 1', by: '@brand', uv: [0.45, 0.6] }, flat: true },
        { f: 0, ch: 0, lz: 0.11, label: { n: 'Piece 2', by: '@brand', uv: [0.16, 0.78] } },
        { f: 1, ch: 2, lz: 0.09, label: { n: 'Piece 3', by: '@brand', uv: [0.6, 0.6] } },
      ],
    },
  },
  // ordinary pairs from here on: two frames and a line under them
  { s: 1, y: 2026, id: '10', t: 'Work 10', d: 'Piece @brand · December 2026', im: ['0020', '0011'] },
  // a 9:16 sheet (tall): more holds two more poses per sheet, the sheet changes them calmly
  { s: 1, y: 2026, id: '11', t: 'Work 11', d: 'May 2026', im: ['t0103a', 't0103b'], tall: true, more: [['p0103a1', 'p0103a2'], ['p0103b1', 'p0103b2']] },
  { s: 1, y: 2026, id: '12', t: 'Work 12', d: 'October 2026', im: ['0034', '0033'] },
  { s: 1, y: 2026, id: '13', t: 'Work 13', d: 'Piece @brand · March 2026', im: ['0083', '0087'] },
  { s: 1, y: 2026, id: '14', t: 'Work 14 with a long title that takes two rows', d: 'August 2026', im: ['t0102a', 't0102b'], tall: true, more: [['p0102a1', 'p0102a2'], ['p0102b1', 'p0102b2']] },
  { s: 1, y: 2026, id: '15', t: 'Work 15', d: 'January 2026', im: ['0078', '0080'] },
  { s: 1, y: 2026, id: '16', t: 'Work 16 with a long title', d: 'Piece @brand · June 2026', im: ['0040', '0041'] },
  { s: 1, y: 2026, id: '17', t: 'Work 17', d: 'November 2026', im: ['0091r', '0093l'], cu: 'k0092' },
  { s: 1, y: 2026, id: '18', t: 'Work 18', d: 'April 2026', im: ['0062', '0059'], more: [['0060'], ['0063']], d3: 'looks' },
  { s: 1, y: 2026, id: '19', t: 'Work 19', d: 'Piece @brand · September 2026', im: ['0096', '0095'] },

  // six works in a row with spread: full-screen spreads, the piece on the left, the look on the right (piece.ts). Their breakdowns (bd) are seen only on the plain page (Plain.astro)
  { s: 2, y: 2025, id: '20', t: 'Work 20', d: 'February 2025', im: ['t0130b', 't0130a'], tall: true, more: [['p0130b1', 'p0130b2'], ['p0130a1', 'p0130a2']], spread: true },
  {
    s: 2, y: 2025, id: '21', t: 'Work 21', d: 'Piece @brand · July 2025', im: ['t0110a', 't0110b'], tall: true, more: [['p0110a1', 'p0110a2'], ['p0110b1', 'p0110b2']], spread: true,
    bd: {
      note: 'Look breakdown',
      layers: [
        { f: 0, ch: 2, lz: 0.05, label: { n: 'Piece 1', by: '@brand', uv: [0.37, 0.74] } },
        { f: 0, ch: 1, lz: 0.085, label: { n: 'Piece 2', by: '@brand', uv: [0.35, 0.45] } },
        { f: 0, ch: 0, lz: 0.11, label: { n: 'Piece 3', by: '@brand', uv: [0.41, 0.22] } },
        { f: 1, ch: 0, lz: 0.1, label: { n: 'Piece 4', by: '@brand', uv: [0.67, 0.48] } },
        { f: 1, ch: 1, lz: 0.12, label: { n: 'Piece 5', by: '@brand', uv: [0.5, 0.25] }, flat: true },
      ],
    },
  },
  { s: 2, y: 2025, id: '22', t: 'Work 22', d: 'Piece @brand · December 2025', im: ['t0132a', 't0132b'], tall: true, more: [['p0132a1', 'p0132a2'], ['p0132b1', 'p0132b2']], spread: true },
  { s: 2, y: 2025, id: '23', t: 'Work 23', d: 'May 2025', im: ['t0122a', 't0122b'], tall: true, more: [['p0122a1', 'p0122a2'], ['p0122b1', 'p0122b2']], spread: true },
  {
    s: 2, y: 2025, id: '24', t: 'Work 24', d: 'Piece @brand · October 2025', im: ['t0108a', 't0108b'], tall: true, more: [['p0108a1', 'p0108a2'], ['p0108b1', 'p0108b2']], spread: true,
    bd: {
      note: 'Look breakdown',
      layers: [
        { f: 0, ch: 0, lz: 0.08, label: { n: 'Piece 1', by: '@brand', uv: [0.33, 0.72] } },
        { f: 1, ch: 1, lz: 0.1, label: { n: 'Piece 2', by: '@brand', uv: [0.7, 0.36] } },
      ],
    },
  },
  { s: 2, y: 2025, id: '25', t: 'Work 25', d: 'Piece @brand · March 2025', im: ['t0145a', 't0145b'], tall: true, more: [['p0145a1', 'p0145a2'], ['p0145b1', 'p0145b2']], spread: true },
  // three works with one row value: on a computer one stop, a row of full-screen strips (xl.ts), on a phone ordinary pairs
  {
    s: 2, y: 2025, id: '26', t: 'Work 26', d: 'Piece @brand · August 2025', im: ['t0109a', 't0109b'], tall: true, more: [['p0109a1', 'p0109a2'], []], row: 'row',
    bd: {
      note: 'Look breakdown',
      layers: [
        { f: 0, ch: 1, lz: 0.05, label: { n: 'Piece 1', by: '@brand', uv: [0.47, 0.72] } },
        { f: 0, ch: 0, lz: 0.09, label: { n: 'Piece 2', by: '@brand', uv: [0.47, 0.42] } },
        { f: 1, ch: 0, lz: 0.11, label: { n: 'Piece 3', by: '@brand', uv: [0.66, 0.53] } },
      ],
    },
  },
  { s: 2, y: 2025, id: '27', t: 'Work 27', d: 'January 2025', im: ['t0106a', 't0106b'], tall: true, more: [['p0106a1', 'p0106a2'], ['p0106b1', 'p0106b2']], row: 'row' },
  { s: 2, y: 2025, id: '28', t: 'Work 28', d: 'Piece @brand · June 2025', im: ['t0135a', 't0135b'], tall: true, more: [['p0135a1', 'p0135a2'], ['p0135b1', 'p0135b2']], row: 'row' },
  { s: 2, y: 2025, id: '29', t: 'Work 29', d: 'November 2025', im: ['0159', 'h45'], cu: 'k0147' },
  { s: 2, y: 2025, id: '30', t: 'Work 30', d: 'April 2025', im: ['0125', '0123'], xl: true },
  { s: 2, y: 2025, id: '31', t: 'Work 31', d: 'Piece @brand · September 2025', im: ['0179', '0181'] },
  { s: 2, y: 2025, id: '32', t: 'Work 32', d: 'February 2025', im: ['0191', '0184'] },
  { s: 2, y: 2025, id: '33', t: 'Work 33', d: 'July 2025', im: ['0167', '0170'], d3: 'gates' },
  { s: 2, y: 2025, id: '34', t: 'Work 34', d: 'Piece @brand · December 2025', im: ['0201', '0202'] },
  { s: 2, y: 2025, id: '35', t: 'Work 35', d: 'May 2025', im: ['0210', '0211'], cu: 'k0211' },

  { s: 3, y: 2024, id: '36', t: 'Work 36', d: 'October 2024', im: ['0218', '0219'] },
  { s: 3, y: 2023, id: '37', t: 'Work 37', d: 'Piece @brand · March 2023', im: ['0226', '0227'] },
  { s: 3, y: 2023, id: '38', t: 'Work 38 with a long title', d: 'August 2023', im: ['0236', '0240'] },

  {
    s: 4, y: 2025, id: '39', t: 'Work 39', d: 'Handmade · January 2025', im: ['0137', '0142'],
    bd: {
      note: 'Look breakdown',
      layers: [
        { f: 0, ch: 0, lz: 0.09, label: { n: 'Piece 1', by: '@brand', uv: [0.44, 0.41] } },
        { f: 1, ch: 1, lz: 0.07, label: { n: 'Piece 2', by: '@brand', uv: [0.55, 0.72] } },
      ],
    },
  },
  { s: 4, y: 2026, id: '40', t: 'Work 40', d: 'Handmade · June 2026', im: ['v0055a', 'v0055b'], video: true },

  { s: 5, y: 2026, id: RENT, t: 'Pieces to rent', d: 'Rental · “One line about the rental” · November 2026', im: ['v0052a', 'v0052b'], video: true },
]
