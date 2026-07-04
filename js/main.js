// Bootstraps the page: builds the map, wires up controls, and switches
// between the two game modes (delegating actual gameplay to ModeClick/ModeDrag).
const App = (() => {
  let svg, tray, mapWrap, bannerEl, scorePill, progressBar;
  let currentMode = "click";
  let started = false;

  function init() {
    svg = document.getElementById("india-map");
    tray = document.getElementById("tray");
    mapWrap = document.getElementById("map-wrap");
    bannerEl = document.getElementById("banner");
    scorePill = document.getElementById("score-pill");
    progressBar = document.getElementById("progress-bar");

    MapRender.build(svg);

    document.getElementById("tab-click").addEventListener("click", () => switchMode("click"));
    document.getElementById("tab-drag").addEventListener("click", () => switchMode("drag"));
    document.getElementById("btn-mute").addEventListener("click", toggleMute);
    document.getElementById("btn-repeat").addEventListener("click", () => Speech.repeatLast());
    document.getElementById("btn-restart").addEventListener("click", () => {
      if (started) startCurrentMode();
    });
    document.getElementById("btn-start").addEventListener("click", () => {
      document.getElementById("start-screen").hidden = true;
      started = true;
      startCurrentMode();
    });
    document.getElementById("btn-play-again").addEventListener("click", () => {
      document.getElementById("summary-screen").hidden = true;
      startCurrentMode();
    });

    updateMuteIcon();
    if (!Speech.isSupported()) {
      const muteBtn = document.getElementById("btn-mute");
      const repeatBtn = document.getElementById("btn-repeat");
      muteBtn.disabled = true;
      repeatBtn.disabled = true;
      muteBtn.title = "Voice isn't supported in this browser";
    }
  }

  function switchMode(mode) {
    if (mode === currentMode) return;
    currentMode = mode;
    document.getElementById("tab-click").classList.toggle("active", mode === "click");
    document.getElementById("tab-click").setAttribute("aria-selected", String(mode === "click"));
    document.getElementById("tab-drag").classList.toggle("active", mode === "drag");
    document.getElementById("tab-drag").setAttribute("aria-selected", String(mode === "drag"));
    if (started) startCurrentMode();
  }

  function startCurrentMode() {
    ModeClick.stop();
    ModeDrag.stop();
    document.getElementById("summary-screen").hidden = true;
    const cb = {
      onPrompt: (text, completed, total) => {
        bannerEl.textContent = text;
        updateScore(completed, total);
      },
      onScoreUpdate: updateScore,
      onFinish: showSummary,
    };
    if (currentMode === "click") {
      ModeClick.start(svg, cb);
    } else {
      ModeDrag.start(svg, tray, mapWrap, cb);
    }
  }

  function updateScore(completed, total) {
    scorePill.textContent = `Score: ${completed}/${total}`;
    progressBar.style.width = `${(completed / total) * 100}%`;
  }

  function showSummary({ total, firstTryCorrectCount, pct }) {
    bannerEl.textContent = "All done! 🎉";
    document.getElementById("summary-text").textContent =
      `You identified all ${total} states & UTs! First-try accuracy: ${firstTryCorrectCount}/${total} (${pct}%).`;
    document.getElementById("summary-screen").hidden = false;
  }

  function toggleMute() {
    Speech.setMuted(!Speech.isMuted());
    updateMuteIcon();
  }

  function updateMuteIcon() {
    document.getElementById("btn-mute").textContent = Speech.isMuted() ? "🔇" : "🔊";
  }

  return { init };
})();

document.addEventListener("DOMContentLoaded", App.init);
