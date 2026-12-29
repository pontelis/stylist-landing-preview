// A story under a work: a mosaic of the other frames of the series, the team and the pieces. Not every work has a story.
// f is a file in public/canvas/story, a width to height, v a clip (story/clip/<f>.mp4 and its first frame .webp).
import { RENT } from './works'

export interface StoryItem { f: string; a: number; v?: 1 }
export interface StoryPost { /** year, month, day */ date: [number, number, number] | null; /** the caption of the series */ cap: string; /** the caption is not shown in full */ cut: boolean; items: StoryItem[] }
export interface Story extends StoryPost {
  /** the work the story stands under (id in works.ts) */
  id: string
  /** how many frames the series has, the two frames of the pair included */
  n: number
  /** the pieces: what it is and whose */
  credits: [string, string][]
  /** more series of the same look: their frames come next in the mosaic */
  extra: StoryPost[]
  /** the team of the shoot: role, name, handle */
  team?: [string, string, string][]
  /** the line on the right above the ruler instead of “the whole post, N frames · date” */
  note?: string
  /** only a part of the frames of the series is in the mosaic */
  part?: 1
  /** a mosaic laid out by hand: a row is a part of the series (c: its name above the ruler) and columns with frame numbers from items */
  rows?: { c: string; cols: number[][] }[]
}

export const STORIES: Story[] = [
  {
    id: '01', n: 8, date: [2026, 3, 20], cap: 'Series caption', cut: false,
    credits: [],
    team: [['Role', '', '@name'], ['Photo', '', '@photo'], ['Production', '', '@studio'], ['Models', '@model @model', '']],
    items: [
      { f: '0023', a: 0.75 }, { f: '0024', a: 0.75, v: 1 }, { f: '0025', a: 0.75 }, { f: '0026', a: 0.75 }, { f: '0029', a: 0.75, v: 1 }, { f: '0030', a: 0.75 },
    ],
    extra: [],
  },
  {
    id: '02', n: 10, date: [2025, 8, 20], cap: '', cut: false,
    credits: [],
    team: [['Role', '', '@name'], ['Photo', 'Name Surname', '@photo'], ['Model', 'Name Surname', '@model'], ['Video', 'Name Surname', '@video'], ['Lighting', 'Name Surname', '@light'], ['Hair', 'Name Surname', '@hair'], ['Make-up', 'Name Surname', '@makeup'], ['Nails', 'Name Surname', '@nails']],
    items: [
      { f: '0111', a: 0.75 }, { f: '0112', a: 0.75 }, { f: '0113', a: 0.75 }, { f: '0114', a: 0.75 }, { f: '0115', a: 0.75 }, { f: '0116', a: 0.75 },
      { f: '0117', a: 0.75 }, { f: '0118', a: 0.75 },
    ],
    extra: [],
  },
  {
    id: '04', n: 5, date: [2026, 6, 20], cap: '', cut: false,
    credits: [],
    team: [['Role', '', '@name'], ['Photo', '', '@photo'], ['Make-up and hair', '', '@makeup'], ['Thanks to', '@studio @brand', '']],
    rows: [{ c: '', cols: [[0, 2], [3, 1]] }],
    items: [
      { f: 'p0002-1', a: 1.82 }, { f: 'p0002-2', a: 1.43 }, { f: 'p0002-4', a: 0.8 }, { f: 'p0002-5', a: 0.8 },
    ],
    extra: [],
  },
  {
    id: '09', n: 5, date: [2026, 7, 20], cap: 'Series caption', cut: false,
    credits: [['Piece 1', '@brand'], ['Piece 2', '@brand'], ['Piece 3', '@brand'], ['Piece 4', '@brand'], ['Piece 5', '@brand']],
    part: 1,
    items: [
      { f: '0044', a: 0.75 }, { f: '0045', a: 0.75 }, { f: '0048', a: 0.75 },
    ],
    extra: [{ date: [2026, 7, 10], cap: '', cut: false, items: [
      { f: '0049-1', a: 0.56, v: 1 }, { f: '0049-2', a: 0.56, v: 1 }, { f: '0049-4', a: 0.56, v: 1 },
    ] }],
  },
  {
    id: '10', n: 10, date: [2026, 12, 20], cap: '', cut: false,
    credits: [],
    note: 'from two series, 4 frames',
    part: 1,
    rows: [{ c: '', cols: [[2], [0]] }, { c: '', cols: [[1], [3]] }],
    items: [
      { f: '0019', a: 0.75 },
    ],
    extra: [{ date: [2026, 12, 10], cap: '', cut: false, items: [
      { f: '0012', a: 1.34 }, { f: '0013', a: 1.34 }, { f: '0015', a: 1.34 },
    ] }],
  },
  {
    id: '13', n: 9, date: [2026, 3, 20], cap: 'Series caption', cut: false,
    credits: [],
    part: 1,
    rows: [{ c: '', cols: [[0], [2, 3], [1]] }],
    items: [
      { f: '0081', a: 0.75 }, { f: '0082', a: 0.75 }, { f: '0085', a: 0.75 }, { f: '0089', a: 0.75 },
    ],
    extra: [],
  },
  {
    id: '31', n: 9, date: [2025, 9, 20], cap: 'Series caption', cut: false,
    credits: [],
    part: 1,
    rows: [{ c: '', cols: [[1], [0, 3], [2]] }],
    items: [
      { f: '0173', a: 0.75 }, { f: '0174', a: 0.75 }, { f: '0177', a: 0.75 }, { f: '0180', a: 0.75 },
    ],
    extra: [],
  },
  {
    id: '32', n: 15, date: [2025, 2, 20], cap: '', cut: false,
    credits: [],
    part: 1,
    items: [
      { f: '0183', a: 0.75 }, { f: '0185', a: 0.75 }, { f: '0187', a: 0.75 }, { f: '0190', a: 0.75 }, { f: '0193', a: 0.75 }, { f: '0195', a: 0.75 },
    ],
    extra: [],
  },
  {
    id: '37', n: 10, date: [2023, 3, 20], cap: 'Series caption', cut: false,
    credits: [],
    items: [
      { f: '0228', a: 0.8 }, { f: '0229', a: 0.8 }, { f: '0230', a: 0.8 }, { f: '0231', a: 0.8 }, { f: '0232', a: 0.8 }, { f: '0233', a: 0.8 },
      { f: '0234', a: 0.8 }, { f: '0235', a: 0.8 },
    ],
    extra: [],
  },
  {
    id: RENT, n: 1, date: [2026, 11, 20], cap: 'Series caption', cut: false,
    credits: [],
    items: [],      // instead of a mosaic there is a row of pieces here (rental.ts, things.ts)
    extra: [],
  },
  {
    id: '29', n: 11, date: null, cap: 'Series caption', cut: false,
    credits: [],
    note: 'one trip, 11 frames',
    rows: [{ c: 'Part 1', cols: [[0], [1], [2]] }, { c: 'Part 2', cols: [[3], [4], [5], [6], [7]] }, { c: 'Part 3', cols: [[8], [9], [10]] }],
    items: [
      { f: 'h18', a: 0.56 }, { f: 'h07', a: 0.56 }, { f: 'h10', a: 0.56 }, { f: 'h17', a: 0.56 }, { f: 'h11', a: 0.56, v: 1 }, { f: 'h31', a: 0.56, v: 1 },
      { f: 'h34', a: 0.56 }, { f: 'h38', a: 0.56, v: 1 }, { f: 'h41', a: 0.56 }, { f: 'h49', a: 0.56 }, { f: 'h44', a: 0.56, v: 1 },
    ],
    extra: [],
  },
]
