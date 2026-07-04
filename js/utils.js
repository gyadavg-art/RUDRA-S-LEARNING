// Shared helpers used by the map renderer and both game modes.
const Utils = {
  shuffle(array) {
    const a = array.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  },

  // Converts an SVG-user-space point (e.g. a region's labelPos) to viewport
  // (client) coordinates, so an HTML element positioned with `position:fixed`
  // can be placed exactly on top of a spot in the scaled/responsive SVG.
  svgPointToClient(svg, x, y) {
    const pt = svg.createSVGPoint();
    pt.x = x;
    pt.y = y;
    const screenPt = pt.matrixTransform(svg.getScreenCTM());
    return { x: screenPt.x, y: screenPt.y };
  },
};
