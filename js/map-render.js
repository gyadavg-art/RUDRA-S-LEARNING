// Builds the India SVG from INDIA_STATES_DATA and provides small helpers
// both game modes share for looking up regions and toggling feedback classes.
const MapRender = (() => {
  const SVG_NS = "http://www.w3.org/2000/svg";
  const FEEDBACK_CLASSES = ["state-correct", "state-incorrect", "state-hint"];
  let regionsById = null;

  function build(svg) {
    svg.setAttribute("viewBox", INDIA_STATES_DATA.viewBox);
    svg.innerHTML = "";
    regionsById = {};

    for (const region of INDIA_STATES_DATA.regions) {
      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute("d", region.path);
      path.setAttribute("id", region.id);
      path.classList.add("state-shape");
      path.dataset.stateId = region.id;
      path.dataset.name = region.name;
      svg.appendChild(path);
      regionsById[region.id] = region;
    }

    // Enlarged invisible hit-targets for small/scattered parts (e.g. each
    // island of an archipelago), layered on top so taps/drops near -- not
    // just exactly on -- them still register.
    for (const region of INDIA_STATES_DATA.regions) {
      for (const circlePos of region.hitCircles || []) {
        const circle = document.createElementNS(SVG_NS, "circle");
        circle.setAttribute("cx", circlePos.x);
        circle.setAttribute("cy", circlePos.y);
        circle.setAttribute("r", circlePos.r);
        circle.classList.add("hit-overlay");
        circle.dataset.stateId = region.id;
        circle.dataset.name = region.name;
        svg.appendChild(circle);
      }
    }

    return regionsById;
  }

  function elementsFor(svg, stateId) {
    return svg.querySelectorAll(`[data-state-id="${stateId}"]`);
  }

  function setFeedback(svg, stateId, className) {
    for (const el of elementsFor(svg, stateId)) {
      el.classList.remove(...FEEDBACK_CLASSES);
      el.classList.add(className);
    }
  }

  function clearFeedback(svg, stateId) {
    const els = stateId ? elementsFor(svg, stateId) : svg.querySelectorAll("[data-state-id]");
    for (const el of els) el.classList.remove(...FEEDBACK_CLASSES);
  }

  function getAllIds() {
    return INDIA_STATES_DATA.regions.map((r) => r.id);
  }

  function getRegion(id) {
    return regionsById[id];
  }

  function getTotal() {
    return INDIA_STATES_DATA.regions.length;
  }

  return { build, setFeedback, clearFeedback, getAllIds, getRegion, getTotal };
})();
