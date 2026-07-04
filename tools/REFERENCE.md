# Map data provenance & QA

## Source

- Raw data: `https://raw.githubusercontent.com/udit-001/india-maps-data/main/geojson/india.geojson`
  (district-level GeoJSON, 759 features, `st_nm` property holds the state/UT name), fetched 2026-07-04.
  Cached locally at `tools/source-data/india-districts.geojson`.
- Districts are dissolved into one polygon per state/UT with `mapshaper -dissolve2 st_nm`,
  then simplified with `-simplify visvalingam 8% keep-shapes -clean`.
  Intermediate output: `tools/source-data/india-states-dissolved.geojson`.

## Political-accuracy check (already verified for this source, re-check after any regeneration)

The source dataset already reflects India's current official state/UT structure — **no manual
polygon splicing was needed**:

- Exactly 36 regions: 28 states + 8 union territories.
- Jammu and Kashmir and Ladakh appear as two separate regions (post-2019 reorganization).
- Dadra and Nagar Haveli and Daman and Diu appear as one merged UT (post-2020 merger).
- Names already match current usage (Odisha, Puducherry, Uttarakhand, Telangana) — no renamed-state
  lookup patches were required, though `tools/generate-map-data.mjs`'s `NAME_TO_META` table is the
  place to add one if a future source uses older names (e.g. Orissa, Pondicherry, Uttaranchal).

`tools/generate-map-data.mjs` enforces the 28+8=36 count and a full name match against
`NAME_TO_META` at build time and throws if either check fails, so a bad future source can't
silently produce an incomplete or incorrectly-partitioned map.

**Manual visual QA checklist** (do this after every `npm run generate-map`):

- [ ] Render `js/india-states-data.js` (e.g. via a quick standalone HTML/SVG preview) and confirm
      the silhouette reads clearly as India: Northeast "chicken's neck," Kerala/Tamil Nadu coastline,
      Rajasthan's relative size, Andaman & Nicobar + Lakshadweep visible as separate island groups.
- [ ] Confirm J&K and Ladakh are visually distinct, adjacent regions near the north.
- [ ] Confirm no region is missing, duplicated, or reduced to a sliver by simplification.
- [ ] Spot-check a couple of small regions (Delhi, Chandigarh, Goa, Puducherry) still have a
      `hitRadius` in the generated data so they remain tappable at map scale.

## Regenerating

```
npm install
npm run generate-map
```

This re-reads the cached raw geojson (or re-fetches it if `tools/source-data/india-districts.geojson`
was deleted), re-dissolves/simplifies, and overwrites `js/india-states-data.js`.
