// Mode 2: kid drags a state-name piece from the tray onto its spot on the map.
// Uses Pointer Events (not HTML5 drag-and-drop, which has poor touch support).
const ModeDrag = (() => {
  const ROUND_DELAY_MS = 900;
  const BOUNCE_MS = 300;
  const WRONG_FLASH_MS = 500;
  const HINT_AFTER_WRONG_TRIES = 2;

  let svg, tray, mapWrap, callbacks;
  let queue, currentId, wrongTries, completed, firstTryCorrectCount, active;
  let dragState = null;
  let placedLabels = [];

  function start(svgEl, trayEl, mapWrapEl, cb) {
    svg = svgEl;
    tray = trayEl;
    mapWrap = mapWrapEl;
    callbacks = cb;
    queue = Utils.shuffle(MapRender.getAllIds());
    completed = 0;
    firstTryCorrectCount = 0;
    placedLabels = [];
    MapRender.clearFeedback(svg);
    tray.hidden = false;
    tray.addEventListener("pointerdown", onPointerDown);
    tray.addEventListener("pointermove", onPointerMove);
    tray.addEventListener("pointerup", onPointerUp);
    tray.addEventListener("pointercancel", onPointerCancel);
    window.addEventListener("resize", repositionLabels);
    nextRound();
  }

  function stop() {
    if (!tray) return;
    active = false;
    tray.removeEventListener("pointerdown", onPointerDown);
    tray.removeEventListener("pointermove", onPointerMove);
    tray.removeEventListener("pointerup", onPointerUp);
    tray.removeEventListener("pointercancel", onPointerCancel);
    window.removeEventListener("resize", repositionLabels);
    if (dragState?.ghost) dragState.ghost.remove();
    dragState = null;
    tray.innerHTML = "";
    tray.hidden = true;
    for (const { el } of placedLabels) el.remove();
    placedLabels = [];
    MapRender.clearFeedback(svg);
  }

  function nextRound() {
    if (queue.length === 0) {
      finish();
      return;
    }
    currentId = queue.shift();
    wrongTries = 0;
    active = true;
    const region = MapRender.getRegion(currentId);
    renderPiece(region);
    callbacks.onPrompt(`Drag ${region.name} to its place on the map`, completed, MapRender.getTotal());
    Speech.speak(`Drag ${region.name} to its place on the map`);
  }

  function renderPiece(region) {
    tray.innerHTML = "";
    const piece = document.createElement("div");
    piece.className = "tray-piece";
    piece.textContent = region.name;
    piece.dataset.stateId = region.id;
    tray.appendChild(piece);
  }

  function onPointerDown(e) {
    const piece = e.target.closest(".tray-piece");
    if (!piece || !active || dragState) return;
    e.preventDefault();
    piece.setPointerCapture(e.pointerId);
    const rect = piece.getBoundingClientRect();
    const ghost = piece.cloneNode(true);
    ghost.classList.add("tray-piece-ghost");
    ghost.style.left = `${rect.left}px`;
    ghost.style.top = `${rect.top}px`;
    ghost.style.width = `${rect.width}px`;
    ghost.style.height = `${rect.height}px`;
    document.body.appendChild(ghost);
    piece.classList.add("dragging-source");

    dragState = {
      pointerId: e.pointerId,
      piece,
      ghost,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
      originLeft: rect.left,
      originTop: rect.top,
    };
  }

  function onPointerMove(e) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    e.preventDefault();
    dragState.ghost.style.left = `${e.clientX - dragState.offsetX}px`;
    dragState.ghost.style.top = `${e.clientY - dragState.offsetY}px`;
  }

  function onPointerUp(e) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    dragState.piece.releasePointerCapture(e.pointerId);
    const dropEl = document.elementFromPoint(e.clientX, e.clientY);
    const stateTarget = dropEl?.closest("[data-state-id]");
    handleDrop(stateTarget);
  }

  function onPointerCancel(e) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    bounceBack();
  }

  function handleDrop(stateTarget) {
    const droppedId = stateTarget?.dataset.stateId;
    if (droppedId === currentId) {
      active = false;
      completed++;
      if (wrongTries === 0) firstTryCorrectCount++;
      placeLabel(currentId);
      MapRender.setFeedback(svg, currentId, "state-correct");
      Speech.speak("Correct!");
      callbacks.onScoreUpdate(completed, MapRender.getTotal());
      dragState.ghost.remove();
      dragState.piece.remove();
      dragState = null;
      setTimeout(nextRound, ROUND_DELAY_MS);
    } else {
      wrongTries++;
      Speech.speak("Try again");
      if (droppedId) {
        MapRender.setFeedback(svg, droppedId, "state-incorrect");
        setTimeout(() => MapRender.clearFeedback(svg, droppedId), WRONG_FLASH_MS);
      }
      if (wrongTries >= HINT_AFTER_WRONG_TRIES) {
        MapRender.setFeedback(svg, currentId, "state-hint");
      }
      bounceBack();
    }
  }

  function bounceBack() {
    const { ghost, piece, originLeft, originTop } = dragState;
    ghost.style.transition = "left .3s ease, top .3s ease";
    requestAnimationFrame(() => {
      ghost.style.left = `${originLeft}px`;
      ghost.style.top = `${originTop}px`;
    });
    setTimeout(() => {
      ghost.remove();
      piece.classList.remove("dragging-source");
      dragState = null;
    }, BOUNCE_MS);
  }

  function placeLabel(stateId) {
    const region = MapRender.getRegion(stateId);
    const label = document.createElement("div");
    label.className = "map-label";
    label.textContent = region.name;
    mapWrap.appendChild(label);
    placedLabels.push({ stateId, el: label });
    positionLabel(label, region);
  }

  function positionLabel(label, region) {
    const client = Utils.svgPointToClient(svg, region.labelPos.x, region.labelPos.y);
    const wrapRect = mapWrap.getBoundingClientRect();
    label.style.left = `${client.x - wrapRect.left}px`;
    label.style.top = `${client.y - wrapRect.top}px`;
  }

  function repositionLabels() {
    for (const { stateId, el } of placedLabels) {
      positionLabel(el, MapRender.getRegion(stateId));
    }
  }

  function finish() {
    active = false;
    const t = MapRender.getTotal();
    const pct = Math.round((firstTryCorrectCount / t) * 100);
    callbacks.onFinish({ total: t, firstTryCorrectCount, pct });
  }

  return { start, stop };
})();
