// The picture loading queue. Several files travel at once; the next one taken is the one needed most now
// (near is smaller), and those farther than their limit wait until the page comes closer.
// Chrome decodes a picture (createImageBitmap) off the main thread, Safari does it in the very thread that asked. So on a phone
// a separate thread decodes (decode.ts), and pictures go to the graphics card one per frame and, if possible, while the rail stands still (flush).

/**
 * While the start screen holds the page and the photos of the first screen are still on their way (shut), nothing else starts loading: no far sheets,
 * no stories, no flights, no video on the start screen. Otherwise on a slow network they take bandwidth from what the person is waiting for. start.ts closes and opens it
 */
export const GATE = { shut: false }

/** The file did not arrive: how many ms to wait before asking again. The pauses grow, but not beyond 20 s */
const pause = (n: number) => Math.min(20000, 1000 * 2 ** n)
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
/** there is no such file, no point in asking again; everything else (a dropped connection, a server error) will pass by itself */
const gone = (s: number) => s >= 400 && s < 500 && s !== 408 && s !== 429

/** The response body in pieces: part learns what share of the file has arrived (from 0 to 1). The start screen counts the loading percent from these shares */
export async function read(r: Response, part?: (x: number) => void): Promise<Blob> {
  const all = Number(r.headers.get('content-length')), from = part && all && r.body?.getReader()
  if (!from) return r.blob()
  const bits: Uint8Array<ArrayBuffer>[] = []
  for (let n = 0; ;) {
    const { done, value } = await from.read(); if (done) break
    bits.push(value); n += value.length; part(Math.min(1, n / all))
  }
  return new Blob(bits, { type: r.headers.get('content-type') ?? '' })
}

/** a file with retries until it arrives; null if the server does not have it */
export async function grab(src: string): Promise<Blob | null> {
  for (let n = 0; ; n++) {
    try { const r = await fetch(src); if (r.ok) return await r.blob(); if (gone(r.status)) return null } catch { /* the network dropped */ }
    await sleep(pause(n))
  }
}

/** Photos of stories and tapes are ordinary <img>: the browser does not ask for them a second time. If one did not arrive, we ask again, as many times as TRIES has, and once more when the network is back */
const TRIES = 8
export function retryImages() {
  const tries = new Map<HTMLImageElement, number>()
  // The address is first removed, then set again: if the same one is set, Safari remembers that it failed and does not go to the server a second time
  const again = (im: HTMLImageElement, src: string) => { if (im.isConnected && im.getAttribute('src') === src && im.complete && !im.naturalWidth) { im.removeAttribute('src'); im.src = src } }
  addEventListener('error', e => {
    const im = e.target; if (!(im instanceof HTMLImageElement)) return
    const src = im.getAttribute('src'), n = tries.get(im) ?? 0
    if (!src || src.startsWith('blob:')) return
    tries.set(im, n + 1); if (n < TRIES) setTimeout(() => again(im, src), pause(n))
  }, true)
  addEventListener('load', e => { if (e.target instanceof HTMLImageElement) tries.delete(e.target) }, true)
  addEventListener('online', () => { for (const im of [...tries.keys()]) { tries.set(im, 0); again(im, im.getAttribute('src') ?? '') } })
}

export interface Job {
  src: string
  /** how far the file is from the viewer now: smaller means needed more */
  near: () => number
  /** beyond this distance the file does not start loading */
  limit: number
  /** a picture never goes into memory wider than this: the browser downsizes it right after it arrives. 0 means as is */
  wide: number
  /** needed for the first screen: travels even while the gate is shut (GATE) */
  first?: boolean
  /** true: while moving, the page can do without this file, it waits until the rail stops */
  later?: () => boolean
  /** a spare file: 'idle' travels one at a time and only when nothing else does, 'wait' does not travel at all; without the field or with 'now' it is the ordinary queue */
  spare?: () => 'now' | 'idle' | 'wait'
  /** what share of the file has arrived, from 0 to 1 */
  part?: (x: number) => void
  /** the file has arrived (or was not found: then null) */
  done: (im: ImageBitmap | null) => void
}

/** a picture from a file, no wider than wide (0 means as is) */
export async function decode(b: Blob, wide: number): Promise<ImageBitmap> {
  const full = await createImageBitmap(b, { premultiplyAlpha: 'none' })
  if (!wide || full.width <= wide) return full
  const im = await createImageBitmap(full, { resizeWidth: wide, resizeHeight: Math.round(full.height * wide / full.width), resizeQuality: 'high', premultiplyAlpha: 'none' })
  full.close()
  return im
}

/** The same in a separate thread. The thread did not start or could not handle the file: the page decodes the picture itself */
function decoder(): typeof decode {
  let w: Worker | null = null, n = 0
  const asked = new Map<number, { b: Blob; wide: number; ok: (im: ImageBitmap | Promise<ImageBitmap>) => void }>()
  const here = (id: number) => { const a = asked.get(id); if (a) { asked.delete(id); a.ok(decode(a.b, a.wide)) } }
  try {
    w = new Worker(new URL('./decode.ts', import.meta.url), { type: 'module' })
    w.onmessage = (e: MessageEvent<{ id: number; im: ImageBitmap | null }>) => {
      const { id, im } = e.data, a = asked.get(id)
      if (!im) here(id); else if (a) { asked.delete(id); a.ok(im) }
    }
    w.onerror = w.onmessageerror = () => { w = null; for (const id of [...asked.keys()]) here(id) }
  } catch { w = null }
  return (b, wide) => w ? new Promise(ok => { asked.set(++n, { b, wide, ok }); w!.postMessage({ id: n, b, wide }) }) : decode(b, wide)
}

/** while moving, pictures go to the graphics card no more often than once in this many ms */
const GAP = 100
/** this many finished pictures may wait for their turn to the graphics card; beyond that only those needed soon (closer than SOON) travel */
const HOLD = 6, SOON = 6

/**
 * parallel: how many files travel at once; slow: an artificial delay of every file in ms, to see the page as on a slow network.
 * calm: a phone. A separate thread decodes the pictures and flush hands them over, one per frame; without it a file is handed over as soon as it arrives
 */
export function createLoader(parallel: number, slow: number, calm: boolean) {
  const wait: Job[] = [], ready: { job: Job; im: ImageBitmap }[] = [], open = calm ? decoder() : decode
  let given = -Infinity
  let busy = 0
  /** how many times the file has failed so far */
  const fails = new Map<Job, number>()
  async function run(job: Job) {
    let im: ImageBitmap | null = null, lost = false
    try {
      if (slow) await new Promise(r => setTimeout(r, slow))
      const res = await fetch(job.src)
      lost = !res.ok && !gone(res.status)
      if (res.ok) im = await open(await read(res, job.part), job.wide)
    } catch { lost = !im }
    busy--
    // the network dropped: the place in the queue is free, the file comes back to it after a pause; meanwhile the sheet hangs as paper or as a thumbnail
    if (lost) { const n = fails.get(job) ?? 0; fails.set(job, n + 1); setTimeout(() => { wait.push(job); pump() }, pause(n)) }
    else { fails.delete(job); if (calm && im) ready.push({ job, im }); else job.done(im) }
    pump()
  }
  /** start as many files as there are free places; the scene calls this every frame, because “closer” changes with the scroll */
  function pump() {
    while (busy < parallel && wait.length) {
      let b = -1, best = Infinity
      for (let i = 0; i < wait.length; i++) { if (GATE.shut && !wait[i].first) continue; const s = wait[i].spare?.(); if (s === 'wait' || s === 'idle' && busy) continue; const n = wait[i].near(); if (n < (ready.length < HOLD ? wait[i].limit : Math.min(wait[i].limit, SOON)) && n < best) { best = n; b = i } }
      if (b < 0) return
      busy++; void run(wait.splice(b, 1)[0])
    }
  }
  /**
   * Hand over one finished picture, the one needed most; the scene calls this every frame. moving: the rail is moving, then pictures go less often,
   * and those the page can do without (later) wait for a stop. Pictures whose sheet has been left behind are closed and queued again
   */
  function flush(moving: boolean) {
    for (let i = ready.length - 1; i >= 0; i--) { const { job, im } = ready[i]; if (job.near() > job.limit + 1) { im.close(); ready.splice(i, 1); wait.push(job) } }
    const now = performance.now(); if (!ready.length || moving && now - given < GAP) return
    let b = -1, best = Infinity
    ready.forEach(({ job }, i) => { const n = job.near(); if (n < best && !(moving && job.later?.())) { best = n; b = i } })
    if (b < 0) return
    given = now; const { job, im } = ready.splice(b, 1)[0]; job.done(im)
  }
  return { add: (job: Job) => { wait.push(job) }, pump, flush }
}
