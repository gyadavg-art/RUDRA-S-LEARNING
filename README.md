# India Map Explorer

A simple offline browser game to help kids learn the states and union territories of India.

- **Find the State**: the game names a state/UT (banner + voice) and the kid taps it on the map,
  turning green if correct or red if wrong. After a couple of misses, the correct region glows as a hint.
- **Drag & Drop**: the kid drags a state name from the tray onto its spot on the map.

Voice narration uses the browser's built-in Web Speech API — no internet connection is needed once
the page is loaded, and the game stays fully playable (via the on-screen text) if the browser doesn't
support speech.

## Running it

No build step or server required — just open `index.html` in a browser. If your browser blocks
local `file://` scripts, serve it locally instead:

```
npm run serve
```

then visit `http://localhost:8080`.

## Regenerating the map data

The state/UT boundaries in `js/india-states-data.js` are generated from public geodata by
`tools/generate-map-data.mjs`. See `tools/REFERENCE.md` for the data source and the political-accuracy
QA checklist. To regenerate:

```
npm install
npm run generate-map
```
