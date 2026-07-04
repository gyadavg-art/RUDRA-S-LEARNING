// Thin wrapper around the Web Speech API. Falls back gracefully (the
// on-screen banner text is always the primary channel; voice is a bonus).
const Speech = (() => {
  const supported = "speechSynthesis" in window;
  let muted = localStorage.getItem("indiaMapGame.muted") === "true";
  let preferredVoice = null;
  let lastText = "";

  function refreshVoices() {
    if (!supported) return;
    const voices = window.speechSynthesis.getVoices();
    preferredVoice = voices.find((v) => v.lang === "en-IN") || voices.find((v) => v.lang?.startsWith("en")) || null;
  }

  if (supported) {
    refreshVoices();
    window.speechSynthesis.addEventListener("voiceschanged", refreshVoices);
  }

  function speak(text, { remember = true } = {}) {
    if (remember) lastText = text;
    if (!supported || muted) return;
    // A misbehaving TTS engine must never break the calling game logic
    // (score updates, hints, etc.) that runs right after this call.
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.85; // slower, kid-friendly pace
      if (preferredVoice) utterance.voice = preferredVoice;
      window.speechSynthesis.speak(utterance);
    } catch (err) {
      console.warn("Speech synthesis failed:", err);
    }
  }

  function repeatLast() {
    if (lastText) speak(lastText, { remember: false });
  }

  function setMuted(value) {
    muted = value;
    localStorage.setItem("indiaMapGame.muted", String(muted));
    if (muted && supported) window.speechSynthesis.cancel();
  }

  return {
    isSupported: () => supported,
    isMuted: () => muted,
    setMuted,
    speak,
    repeatLast,
  };
})();
