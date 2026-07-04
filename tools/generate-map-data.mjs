#!/usr/bin/env node
// One-time/rerunnable build script: turns public India district-boundary
// GeoJSON into the static js/india-states-data.js file the game ships with.
// See tools/REFERENCE.md for source provenance and the political-accuracy QA checklist.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const RAW_PATH = path.join(ROOT, "tools/source-data/india-districts.geojson");
const DISSOLVED_PATH = path.join(ROOT, "tools/source-data/india-states-dissolved.geojson");
const OUTPUT_PATH = path.join(ROOT, "js/india-states-data.js");
const MAPSHAPER_BIN = path.join(ROOT, "node_modules/.bin/mapshaper");

const SOURCE_URL = "https://raw.githubusercontent.com/udit-001/india-maps-data/main/geojson/india.geojson";

// Maps each state/UT name exactly as it appears in the source dataset's
// `st_nm` property to its ISO 3166-2:IN code and type. The source already
// reflects the post-2019 J&K/Ladakh split and the post-2020 DNH+DD merger,
// so no manual polygon splicing is needed here (see tools/REFERENCE.md).
const NAME_TO_META = {
  "Andhra Pradesh": { code: "AP", type: "state" },
  "Arunachal Pradesh": { code: "AR", type: "state" },
  "Assam": { code: "AS", type: "state" },
  "Bihar": { code: "BR", type: "state" },
  "Chhattisgarh": { code: "CT", type: "state" },
  "Goa": { code: "GA", type: "state" },
  "Gujarat": { code: "GJ", type: "state" },
  "Haryana": { code: "HR", type: "state" },
  "Himachal Pradesh": { code: "HP", type: "state" },
  "Jharkhand": { code: "JH", type: "state" },
  "Karnataka": { code: "KA", type: "state" },
  "Kerala": { code: "KL", type: "state" },
  "Madhya Pradesh": { code: "MP", type: "state" },
  "Maharashtra": { code: "MH", type: "state" },
  "Manipur": { code: "MN", type: "state" },
  "Meghalaya": { code: "ML", type: "state" },
  "Mizoram": { code: "MZ", type: "state" },
  "Nagaland": { code: "NL", type: "state" },
  "Odisha": { code: "OR", type: "state" },
  "Punjab": { code: "PB", type: "state" },
  "Rajasthan": { code: "RJ", type: "state" },
  "Sikkim": { code: "SK", type: "state" },
  "Tamil Nadu": { code: "TN", type: "state" },
  "Telangana": { code: "TG", type: "state" },
  "Tripura": { code: "TR", type: "state" },
  "Uttar Pradesh": { code: "UP", type: "state" },
  "Uttarakhand": { code: "UT", type: "state" },
  "West Bengal": { code: "WB", type: "state" },
  "Andaman and Nicobar Islands": { code: "AN", type: "ut" },
  "Chandigarh": { code: "CH", type: "ut" },
  "Dadra and Nagar Haveli and Daman and Diu": { code: "DH", type: "ut" },
  "Delhi": { code: "DL", type: "ut" },
  "Jammu and Kashmir": { code: "JK", type: "ut" },
  "Ladakh": { code: "LA", type: "ut" },
  "Lakshadweep": { code: "LD", type: "ut" },
  "Puducherry": { code: "PY", type: "ut" },
};

const EXPECTED_STATE_COUNT = 28;
const EXPECTED_UT_COUNT = 8;

// SVG layout tuning
const TARGET_WIDTH = 900; // projected-units width before margin
const MARGIN = 40;
const COORD_DECIMALS = 2;
const TINY_REGION_MAX_DIAGONAL = 55; // svg units; below this we add a hitRadius overlay

async function ensureRawData() {
  if (existsSync(RAW_PATH)) {
    console.log(`[1/5] Using cached raw geojson at ${path.relative(ROOT, RAW_PATH)}`);
    return;
  }
  console.log(`[1/5] Fetching raw geojson from ${SOURCE_URL}`);
  const res = await fetch(SOURCE_URL);
  if (!res.ok) throw new Error(`Failed to fetch source geojson: HTTP ${res.status}`);
  const text = await res.text();
  writeFileSync(RAW_PATH, text);
}

function dissolveAndSimplify() {
  console.log("[2/5] Dissolving districts into states/UTs and simplifying with mapshaper");
  execFileSync(
    MAPSHAPER_BIN,
    [
      RAW_PATH,
      "-dissolve2", "st_nm",
      "-simplify", "visvalingam", "8%", "keep-shapes",
      "-clean",
      "-o", DISSOLVED_PATH, "format=geojson",
    ],
    { stdio: "inherit" }
  );
}

function loadDissolved() {
  console.log("[3/5] Loading dissolved geojson and validating region coverage");
  const geojson = JSON.parse(readFileSync(DISSOLVED_PATH, "utf8"));
  const features = geojson.features;

  const seen = new Set();
  for (const f of features) {
    const name = f.properties.st_nm;
    const meta = NAME_TO_META[name];
    if (!meta) throw new Error(`Unrecognized region name from source data: "${name}"`);
    seen.add(name);
  }
  const missing = Object.keys(NAME_TO_META).filter((n) => !seen.has(n));
  if (missing.length) throw new Error(`Missing expected regions in source data: ${missing.join(", ")}`);

  const stateCount = features.filter((f) => NAME_TO_META[f.properties.st_nm].type === "state").length;
  const utCount = features.filter((f) => NAME_TO_META[f.properties.st_nm].type === "ut").length;
  if (stateCount !== EXPECTED_STATE_COUNT || utCount !== EXPECTED_UT_COUNT) {
    throw new Error(
      `Expected ${EXPECTED_STATE_COUNT} states + ${EXPECTED_UT_COUNT} UTs, got ${stateCount} states + ${utCount} UTs. ` +
      `See tools/REFERENCE.md political-accuracy checklist before proceeding.`
    );
  }
  console.log(`      OK: ${stateCount} states + ${utCount} UTs = ${features.length} regions`);
  return features;
}

// Ring-only helper: iterate every [lon, lat] pair in a Polygon/MultiPolygon geometry
function forEachCoordinate(geometry, fn) {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  for (const rings of polygons) {
    for (const ring of rings) {
      for (const coord of ring) fn(coord);
    }
  }
}

function computeProjection(features) {
  let lonMin = Infinity, lonMax = -Infinity, latMin = Infinity, latMax = -Infinity;
  for (const f of features) {
    forEachCoordinate(f.geometry, ([lon, lat]) => {
      if (lon < lonMin) lonMin = lon;
      if (lon > lonMax) lonMax = lon;
      if (lat < latMin) latMin = lat;
      if (lat > latMax) latMax = lat;
    });
  }
  const centerLat = (latMin + latMax) / 2;
  const cosCorrection = Math.cos((centerLat * Math.PI) / 180);

  // Raw equirectangular projection (single cosine correction at the dataset's
  // center latitude -- a standard cheap approximation, fine for a schematic
  // teaching map, not for precise measurement).
  const project = (lon, lat) => [lon * cosCorrection, -lat];

  let pxMin = Infinity, pxMax = -Infinity, pyMin = Infinity, pyMax = -Infinity;
  for (const f of features) {
    forEachCoordinate(f.geometry, ([lon, lat]) => {
      const [px, py] = project(lon, lat);
      if (px < pxMin) pxMin = px;
      if (px > pxMax) pxMax = px;
      if (py < pyMin) pyMin = py;
      if (py > pyMax) pyMax = py;
    });
  }
  const scale = TARGET_WIDTH / (pxMax - pxMin);
  const width = (pxMax - pxMin) * scale;
  const height = (pyMax - pyMin) * scale;

  const toSvg = (lon, lat) => {
    const [px, py] = project(lon, lat);
    const x = (px - pxMin) * scale + MARGIN;
    const y = (py - pyMin) * scale + MARGIN;
    return [round(x), round(y)];
  };

  const viewBox = `0 0 ${round(width + 2 * MARGIN)} ${round(height + 2 * MARGIN)}`;
  return { toSvg, viewBox };
}

function round(n) {
  return Math.round(n * 10 ** COORD_DECIMALS) / 10 ** COORD_DECIMALS;
}

function ringToPath(ring, toSvg) {
  return ring
    .map(([lon, lat], i) => {
      const [x, y] = toSvg(lon, lat);
      return `${i === 0 ? "M" : "L"}${x},${y}`;
    })
    .join(" ") + " Z";
}

function geometryToPathD(geometry, toSvg) {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  return polygons.map((rings) => rings.map((ring) => ringToPath(ring, toSvg)).join(" ")).join(" ");
}

// Shoelace-based centroid of a single (already-projected) exterior ring.
function ringCentroid(points) {
  let area = 0, cx = 0, cy = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const cross = x0 * y1 - x1 * y0;
    area += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  area /= 2;
  if (area === 0) {
    // degenerate ring fallback: plain vertex average
    const n = points.length - 1;
    const sum = points.slice(0, n).reduce((a, [x, y]) => [a[0] + x, a[1] + y], [0, 0]);
    return { x: round(sum[0] / n), y: round(sum[1] / n), area: 0 };
  }
  cx /= 6 * area;
  cy /= 6 * area;
  return { x: round(cx), y: round(cy), area: Math.abs(area) };
}

function ringBbox(points) {
  let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
  for (const [x, y] of points) {
    if (x < xMin) xMin = x;
    if (x > xMax) xMax = x;
    if (y < yMin) yMin = y;
    if (y > yMax) yMax = y;
  }
  return { width: xMax - xMin, height: yMax - yMin };
}

// Picks the largest exterior ring of a (possibly multi-part) geometry for
// label placement, so drag-drop pieces land inside the visible shape rather
// than at a bbox midpoint that could fall outside oddly-shaped/split regions.
// Also gives every individually-small part (e.g. each island in an
// archipelago like Andaman & Nicobar) its own forgiving hit-circle -- a
// single circle sized off the *largest* part alone would leave scattered
// smaller parts with no nearby enlarged tap target at all.
function computeLabelInfo(geometry, toSvg) {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  let best = null;
  const hitCircles = [];
  for (const rings of polygons) {
    const exterior = rings[0].map(([lon, lat]) => toSvg(lon, lat));
    const centroid = ringCentroid(exterior);
    const bbox = ringBbox(exterior);
    if (!best || centroid.area > best.area) best = centroid;
    if (Math.hypot(bbox.width, bbox.height) < TINY_REGION_MAX_DIAGONAL) {
      hitCircles.push({ x: centroid.x, y: centroid.y, r: 16 });
    }
  }
  return { labelPos: { x: best.x, y: best.y }, hitCircles };
}

function buildRegions(features, toSvg) {
  return features
    .map((f) => {
      const meta = NAME_TO_META[f.properties.st_nm];
      const { labelPos, hitCircles } = computeLabelInfo(f.geometry, toSvg);
      const region = {
        id: `IN-${meta.code}`,
        name: f.properties.st_nm,
        type: meta.type,
        path: geometryToPathD(f.geometry, toSvg),
        labelPos,
      };
      if (hitCircles.length) region.hitCircles = hitCircles;
      return region;
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function writeOutput(regions, viewBox) {
  console.log("[5/5] Writing js/india-states-data.js");
  const payload = {
    generatedAt: new Date().toISOString(),
    sourceNote: `Dissolved from ${SOURCE_URL} (district-level, st_nm property) via mapshaper -dissolve2, simplified visvalingam 8% keep-shapes. See tools/REFERENCE.md.`,
    viewBox,
    regions,
  };
  const js = `// GENERATED FILE -- do not hand-edit. Regenerate with \`npm run generate-map\`.\n` +
    `// See tools/generate-map-data.mjs and tools/REFERENCE.md.\n` +
    `const INDIA_STATES_DATA = ${JSON.stringify(payload, null, 2)};\n`;
  writeFileSync(OUTPUT_PATH, js);
}

async function main() {
  await ensureRawData();
  dissolveAndSimplify();
  const features = loadDissolved();
  const { toSvg, viewBox } = computeProjection(features);
  const regions = buildRegions(features, toSvg);
  writeOutput(regions, viewBox);
  console.log(`Done: ${regions.length} regions, viewBox="${viewBox}"`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
