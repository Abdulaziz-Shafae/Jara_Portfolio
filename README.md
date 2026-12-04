# JARA Portfolio · Vinyl Player POC

`/` lists experiments. `/poc/vinyl-player` opens the interactive turntable from the Music design.

## Run locally

Use Node 22.12 or later with npm.

```sh
npm ci
npm run dev
npm run build
npm test
```

The Playwright suite uses Microsoft Edge by default and an emulated touch viewport for mobile. Set `POC_BROWSER=chrome` for installed Chrome or `POC_URL` to test a deployed build. Screenshots are saved to `test-results/`.

## Playback and motion

Each record has one persistent element. During a swap, GSAP moves it between measured crate and platter anchors. ResizeObserver updates those anchors, and IntersectionObserver suspends the spinning record and equalizer when the section leaves the viewport. The motor speed and swap timing are in `src/MusicSection.tsx`.

The six tracks stream from the R2 base URL configured in `src/tracks.ts`. The shared audio element loads metadata for the selected record and starts playback after user interaction. Playback time and duration come from the browser's media element. If a browser rejects playback after a record transfer, press Play or START to retry directly.

## Hosting

Cloudflare Pages serves the static `dist` output from `npm run build`. `public/_redirects` routes direct visits to the vinyl player through the SPA entry point. The Figma layer exports used by the player are stored in `public/music`.
