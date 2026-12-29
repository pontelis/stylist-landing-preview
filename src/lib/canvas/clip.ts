// A clip on the page together with its first frame. The frame is an ordinary photo under the clip: it arrives early, like all story photos,
// and stays while the clip loads. Once the clip plays, it appears on top. It is the very same frame, so the swap cannot be seen.
// The clip has no poster attribute on purpose: Safari drops it as soon as the clip is asked to play, and until the first frame arrives
// there is a hole where the video should be. Besides, the poster used to be a frame from the middle, and the picture jumped on the first frame.
// The first frame of every clip is cut by scripts/canvas/first_frame.py.
import { playVideo, unload } from './view'

export interface Clip { /** the frame and the clip together: this is what goes on the page */ box: HTMLElement; still: HTMLImageElement; v: HTMLVideoElement }

/** name: the address without the extension, name.mp4 and name.webp lie next to each other. Nothing loads until the frame gets a src and the clip is asked to play (run) */
export function clip(name: string): Clip {
  const box = document.createElement('div'), still = document.createElement('img'), v = document.createElement('video')
  box.className = 'clip'
  still.alt = ''; still.decoding = 'async'; still.dataset.src = name + '.webp'
  v.muted = v.defaultMuted = v.loop = v.playsInline = true; v.preload = 'none'
  v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.dataset.clip = name + '.mp4'
  v.addEventListener('playing', () => v.classList.add('on'))      // appears by the .clip video.on rule in canvas.css
  box.append(still, v)
  return { box, still, v }
}
/** play the clip; it starts loading only when first asked */
export function run(v: HTMLVideoElement) {
  if (!v.getAttribute('src')) { v.src = v.dataset.clip!; v.preload = 'auto' }
  if (v.paused) playVideo(v)
}
/** let the clip go: its first frame is in its place again */
export function drop(v: HTMLVideoElement) { v.classList.remove('on'); unload(v) }
/** remove everything from the block; its clips are let go first: a video taken off the page keeps its file and player until the browser collects garbage */
export function empty(el: HTMLElement) { for (const v of el.querySelectorAll('video')) if (v.getAttribute('src')) drop(v); el.textContent = '' }
