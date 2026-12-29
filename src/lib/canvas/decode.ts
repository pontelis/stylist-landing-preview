// A separate thread that decodes and downsizes photos for a phone (load.ts, decoder): Safari does this where it was asked,
// and on the main thread every photo that arrives would hold up a frame of the rail. If it fails, the answer is null and the page decodes the file itself.
import { decode } from './load'

const me = self as unknown as { onmessage: (e: MessageEvent<{ id: number; b: Blob; wide: number }>) => void; postMessage(m: unknown, t?: Transferable[]): void }
me.onmessage = async ({ data: { id, b, wide } }) => {
  try { const im = await decode(b, wide); me.postMessage({ id, im }, [im]) } catch { me.postMessage({ id, im: null }) }
}
