// Five pieces to rent: a row (rental.ts) opens them, and they are also in the HTML layer (Plain.astro).
// t the name, d what it is made of and how, q one line about the piece.
export interface Pic { f: string; v?: 1; /** what to keep in the frame when it is cropped, % */ x: number; y?: number }
export interface Thing { t: string; d: string; q: string; pics: Pic[] }
export const THINGS: Thing[] = [
  { t: 'Piece 1', d: 'material and how it was made', q: 'One line from the author about this piece', pics: [{ f: 'k1', x: 50 }, { f: 'k2', v: 1, x: 50 }, { f: 'k3', x: 50 }] },
  { t: 'Piece 2', d: 'handmade', q: 'A short line', pics: [{ f: 'b1', x: 50 }, { f: 'b2', x: 50 }, { f: 'b3', v: 1, x: 50 }] },
  { t: 'Piece 3', d: 'handmade', q: 'One line from the author about this piece', pics: [{ f: 'n1', x: 50 }, { f: 'n2', v: 1, x: 50 }, { f: 'n3', x: 50 }] },
  { t: 'Piece 4', d: 'material and how it was made', q: 'A longer line that takes two rows and shows how much room there is under an open piece', pics: [{ f: 's1', x: 50 }, { f: 's2', v: 1, x: 50 }, { f: 's3', x: 50 }] },
  { t: 'Piece 5', d: 'material and how it was made', q: 'A short line', pics: [{ f: 'g1', x: 50 }, { f: 'g2', v: 1, x: 50 }, { f: 'g3', x: 50 }] },
]
