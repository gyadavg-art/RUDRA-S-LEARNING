// Mode 1: kid is told a region's name (banner + voice) and taps it on the map.
const ModeClick = (() => {
  const ROUND_DELAY_MS = 1200;
  const WRONG_FLASH_MS = 500;
  const HINT_AFTER_WRONG_TRIES = 2;

  let svg, callbacks, queue, currentId, wrongTries, completed, firstTryCorrectCount, active;

  function start(svgEl, cb) {
    svg = svgEl;
    callbacks = cb;
    queue = Utils.shuffle(MapRender.getAllIds());
    completed = 0;
    firstTryCorrectCount = 0;
    MapRender.clearFeedback(svg);
    svg.addEventListener("click", handleClick);
    nextRound();
  }

  function stop() {
    if (!svg) return;
    active = false;
    svg.removeEventListener("click", handleClick);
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
    MapRender.clearFeedback(svg);
    const region = MapRender.getRegion(currentId);
    callbacks.onPrompt(`Show me where is ${region.name}`, completed, MapRender.getTotal());
    Speech.speak(`Show me where is ${region.name}`);
  }

  function handleClick(e) {
    if (!active) return;
    const target = e.target.closest("[data-state-id]");
    if (!target) return;
    const clickedId = target.dataset.stateId;

    if (clickedId === currentId) {
      active = false;
      completed++;
      if (wrongTries === 0) firstTryCorrectCount++;
      MapRender.setFeedback(svg, currentId, "state-correct");
      Speech.speak("Correct!");
      callbacks.onScoreUpdate(completed, MapRender.getTotal());
      setTimeout(nextRound, ROUND_DELAY_MS);
    } else {
      wrongTries++;
      MapRender.setFeedback(svg, clickedId, "state-incorrect");
      Speech.speak("Try again");
      setTimeout(() => MapRender.clearFeedback(svg, clickedId), WRONG_FLASH_MS);
      if (wrongTries >= HINT_AFTER_WRONG_TRIES) {
        MapRender.setFeedback(svg, currentId, "state-hint");
      }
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
