# stylist-landing-preview

A one-page fashion portfolio drawn on a single WebGL 2 canvas: Astro, TypeScript, hand-written shaders, no 3D library and no UI framework.

**Live site: [skirakosian.com](https://skirakosian.com)**

[![Beads fly together into a cape on the loading screen](docs/beads.webp)](https://skirakosian.com)

This is the code of that site, published as it is. Its photos, videos and texts are **not** part of the code: the pictures on this page are screenshots of the live site. When you run the project, grey mannequins stand in for the photos, at the same sizes and with matching depth maps and masks, so every animation plays.

## What is inside

**A loading screen made of beads.** They fill the screen as the files arrive, then fly together into a cape (the picture above).

**A rail of photos.** Frames turn like clothes on hangers, with relief from depth maps.

![Two frames of one look in the middle, the neighbours turned edge-on](docs/rail.webp)

**Four scroll flights that land exactly in a photo.** A night street, a gate corridor, a circle of light, one garment in five looks.

<p>
<img src="docs/street.webp" width="49%" alt="A flight along a night street with neon signs">
<img src="docs/gates.webp" width="49%" alt="A flight through a corridor of red gates">
</p>

**A line-up of cut-out figures** that turn into rail cards and back.

![A line of cut-out figures next to a large section title](docs/lineup.webp)

**Look breakdowns.** A garment lifts off the photo and follows the pointer.

![Two photos with the labelled garments in colour and the rest faded](docs/breakdown.webp)

**A separate phone version**, with its own layout, native scrolling and a memory budget.

![Four phone screens: beads, rail, line-up, gates](docs/phone.webp)

Also here:

- full-screen spreads, close-ups, stories under the works, a field with all the works
- three languages (English, Russian, Japanese), an address for each of the first works, and a plain HTML layer for search engines and browsers without WebGL
- adaptive render quality and a loader that asks for files in order of need

## Run it

Node 22.23.4 or newer.

```sh
npm ci
npm run dev        # http://localhost:4321
npm run build      # static site in dist/
npm test           # reads dist/, so build first
```

## Make it yours

| What | Where |
| --- | --- |
| domain | `site` in `astro.config.mjs`. The site has to stand at the root of a domain or subdomain, not in a folder |
| name, handle, links | `src/lib/canvas/site.ts` |
| works, sections, order | `src/lib/canvas/works.ts`. Change titles freely, but keep the `id`: addresses, stories, cut-out figures, large works and spreads find the work by it. Removed a work? Remove its rows there too, `npm test` names them |
| stories under the works, close-up series, rental pieces | `story-data.ts`, `ser-data.ts`, `things.ts` in `src/lib/canvas` |
| translations | `src/lib/canvas/i18n.ts`. The code and `works.ts` hold the English text, the Russian and Japanese versions are only here |
| page addresses and descriptions | `src/lib/canvas/addr.ts` |

The page works out its stops, index, field and finale from `works.ts`.

### Photos

Files live in `public/canvas`. Replace a placeholder with your own file of the same name. Each placeholder shows its name at the top.

`python3 scripts/canvas/webp.py photos` turns your `.jpg` files (`photos/img/0027.jpg` and so on) into the WebP files the page asks for, with thumbnails and phone copies. After replacing videos, run `python3 scripts/canvas/first_frame.py`: it saves the first frame of every video, which stands in its place while it loads.

| Folder | What it holds |
| --- | --- |
| `img`, `thumb`, `m` | the two frames of each work, their thumbnails, phone copies |
| `depth` | depth maps, half size, near is light (`scripts/canvas/depth.py`) |
| `mask`, `vol` | garments for the breakdowns, one per channel (`scripts/canvas/sam.py`); formats are described in `breakdown.ts` |
| `fig` | the person cut out of the frame (`fig.ts`) |
| `story`, `ser`, `close`, `xl`, `piece`, `rental` | stories, series, close-ups, large frames, spreads, rental pieces |
| `video`, `story/clip` | silent loops |
| `start`, `3d` | the loading screen and the four flights |

`npm run placeholders` draws every placeholder again and **overwrites** the files in `public/canvas`. Pass names to redraw only some: `npm run placeholders -- img/0027 thumb/`. It needs `ffmpeg` for the videos.

The flights and breakdowns are fitted to their pictures: vanishing points, garment boxes and landing positions are numbers in `gates.ts`, `street.ts`, `spot.ts`, `looks.ts` and `breakdown.ts`. With other photos, set these numbers again or remove `d3` and `bd` from the work in `works.ts`.

## For debugging

Add to the address: `?qa` jumps instead of animating and gives `window.canvasQA`, `?slow=400` delays every photo by 400 ms, `?lite` shows the light phone version, `?q=` fixes the render quality.

## Licence

Code and placeholders: [MIT](LICENSE). The Inter Tight font in `public/fonts` has its own licence, [SIL OFL 1.1](public/fonts/OFL.txt).

The screenshots in `docs` are **not** under MIT. The photos in them belong to their authors and are shown only to present the site; please do not reuse them.
