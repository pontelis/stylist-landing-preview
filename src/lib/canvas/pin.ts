/**
 * The pin of a large stop (the Show, a close-up): the picture stands still and the text scrolls over it.
 * show, cu: how many pixels the page has moved from the stop inside its pin (minus on the way in, plus on the way out).
 * story.ts writes, show.ts reads (the section title in WebGL); the DOM text is shifted by --pin.
 */
export const PIN = { show: 0, cu: 0, ser: 0, sy: 0, gaze: 0, fly: [] as number[], head: 0, pan: 0, out: 0, outW: -1, xl: -1, row: 0, away: false, under: 0, cover: 0, shut: false }
/** shut: the index or the “All works” field covers the whole page: the clips on it cannot be seen and stand still (main.ts writes; story.ts, closeup.ts and start.ts read) */
/** under: phone, what is under the header in a story: 0 nothing, 1 the edge of a leaving story (the header is already in place, but on a strip of paper), 2 a story or a leaving pair (story.ts writes, head.ts reads) */
/** cover: phone, how far a full-screen photo covers the header: a close-up, a flight, a large work, from 0 to 1 (closeup.ts writes, head.ts reads) */
/** away: the canvas is entirely off the screen, a story covers it, and it is half a screen away from coming back: no need to draw it (story.ts writes, main.ts reads) */
/** row: a row of works at one stop, what share of its pin is passed, from 0 to 1: without a pointer the strips open by it (story.ts writes, scene.ts reads) */
/** xl: the number of the work that does not open now (xl.ts): on the way out of its story the canvas rises from below with the pair already on the rail; -1 if there is none (story.ts writes, scene.ts reads) */
/** head: how white the header is over the mosaic of a story, 0..1 (story.ts writes, closeup.ts paints) */
/** fly: how many pixels the page has moved from the stop of each flight (FLIGHTS, d3.ts), minus on the way in */
/** gaze: the live pin, from −1 to 1: where the scroll near a stop turns the gaze, the relief of the photo answers from the first click of the wheel (story.ts writes, scene.ts reads) */
/** sy: vertical shift of the canvas in a story, px (the same as --sy) */
/** ser: where the person is in the close-up series, from 0 (first frame of the post) to 1 (last); it scrolls inside the pin while the caption stands */
/** out: by what share of the screen the close-up tape of work outW has already gone up with the page; the next stop is right under it: any on a phone, a flight on a large screen (story.ts writes, scene.ts reads) */
/** pan: phone, which frame of the pair is in the middle now: −0.5 the first, 0.5 the second, between them the rail is moving (story.ts writes, scene.ts and show.ts read) */
