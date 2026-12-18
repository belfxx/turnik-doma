// Автономный звуковой движок (Web Audio API + голосовой тренер + вибрация)

window.SOUND_ENGINE = (function () {
  let ctx = null;
  let settings = {
    sound: true,
    voice: false,
    vibration: true
  };

  function configure(next) {
    settings = { ...settings, ...next };
  }

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        ctx = new AudioCtx();
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, duration, type, gainVal, delaySec) {
    if (!settings.sound) return;
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime + (delaySec || 0);
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal || 0.14, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function vibrate(pattern) {
    if (!settings.vibration) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch (_) {}
    }
  }

  function speak(text) {
    if (!settings.voice || !text) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'ru-RU';
      utter.rate = 1.05;
      utter.pitch = 1.0;
      window.speechSynthesis.speak(utter);
    } catch (_) {}
  }

  function tick() {
    tone(660, 0.09, 'triangle', 0.12, 0);
    vibrate(25);
  }

  function go() {
    tone(523.25, 0.11, 'sine', 0.14, 0);
    tone(783.99, 0.22, 'sine', 0.18, 0.1);
    vibrate([45, 35, 70]);
  }

  function setDone() {
    tone(587.33, 0.1, 'sine', 0.13, 0);
    tone(880, 0.16, 'sine', 0.15, 0.09);
    vibrate(45);
  }

  function finish() {
    tone(523.25, 0.14, 'triangle', 0.15, 0);
    tone(659.25, 0.14, 'triangle', 0.15, 0.13);
    tone(783.99, 0.14, 'triangle', 0.15, 0.26);
    tone(1046.5, 0.35, 'triangle', 0.18, 0.39);
    vibrate([70, 50, 70, 50, 140]);
  }

  function unlock() {
    ensureContext();
  }

  return {
    configure,
    unlock,
    tick,
    go,
    setDone,
    finish,
    speak,
    vibrate
  };
})();
