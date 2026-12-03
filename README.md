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

All six entries currently use silent simulation with a provisional three-minute duration. Add authorized URLs to the `audio` fields in `src/tracks.ts` to use the HTML Audio engine. Track timing then follows the media metadata. If a browser rejects delayed playback, the player returns the arm and offers a retry through Play. Before shipping audio, verify delayed playback and volume on target mobile browsers and mount the playback service above portfolio routes to keep it alive across navigation.

## Hosting

Cloudflare Pages serves the static `dist` output from `npm run build`. `public/_redirects` routes direct visits to the vinyl player through the SPA entry point. The Figma layer exports used by the player are stored in `public/music`.
