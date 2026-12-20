(function () {
  let ctx = null;
  function ac() {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (C) ctx = new C();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  function prof() { return window.AimStorage.getActiveProfile(); }
  function tone(f1, f2, dur, type, g) {
    const p = prof();
    if (!p.soundEnabled) return;
    const vol = Math.max(0, Math.min(1, Number(p.soundVolume) || 0.7));
    if (vol <= 0) return;
    const c = ac(); if (!c) return;
    const t = c.currentTime, osc = c.createOscillator(), gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(f1, t);
    if (f2) osc.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + dur);
    gain.gain.setValueAtTime(vol * (g || 0.24), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain); gain.connect(c.destination);
    osc.start(t); osc.stop(t + dur);
  }
  function vibrate(ms) {
    const p = prof();
    if (p.hapticEnabled && navigator.vibrate) {
      try { navigator.vibrate(ms); } catch (e) {}
    }
  }

  window.AimAudio = {
    unlock: ac,
    vibrate,
    click: () => { vibrate(10); tone(640, 440, 0.04, 'triangle', 0.14); },
    countdown: (go) => tone(go ? 990 : 540, go ? 1340 : 520, go ? 0.16 : 0.09, 'sine', 0.26),
    shot: () => tone(210, 70, 0.06, 'sawtooth', 0.12),
    hit: (head) => {
      vibrate(head ? 24 : 14);
      if (head) { tone(1180, 1700, 0.08, 'triangle', 0.32); setTimeout(() => tone(1680, 2100, 0.07, 'sine', 0.2), 26); }
      else tone(900, 1200, 0.065, 'triangle', 0.24);
    },
    miss: () => tone(140, 90, 0.07, 'sine', 0.11),
    phaseSwitch: () => { tone(580, 880, 0.11, 'triangle', 0.24); setTimeout(() => tone(880, 1180, 0.14, 'triangle', 0.2), 90); },
    complete: () => {
      vibrate([20, 40, 30]);
      tone(523, 523, 0.12, 'triangle', 0.24);
      setTimeout(() => tone(659, 659, 0.12, 'triangle', 0.24), 110);
      setTimeout(() => tone(784, 1046, 0.26, 'triangle', 0.28), 220);
    }
  };
})();
