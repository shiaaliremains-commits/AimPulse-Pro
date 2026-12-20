(function () {
  let ctx = null;

  function ensureCtx() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function getVol() {
    const st = window.AimStorage.getState().profile;
    if (!st.soundEnabled) return 0;
    return Math.max(0, Math.min(1, Number(st.soundVolume) || 0.7));
  }

  function playTone(freq, endFreq, dur, type, gainScale) {
    const vol = getVol();
    if (vol <= 0) return;
    const ac = ensureCtx();
    if (!ac) return;

    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + dur);
    }
    gain.gain.setValueAtTime(vol * (gainScale || 0.25), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + dur);
  }

  window.AimAudio = {
    unlock: ensureCtx,
    click: () => playTone(620, 420, 0.045, 'triangle', 0.16),
    countdown: (isGo) => playTone(isGo ? 980 : 540, isGo ? 1320 : 520, isGo ? 0.18 : 0.09, 'sine', 0.28),
    shot: () => playTone(210, 68, 0.065, 'sawtooth', 0.14),
    hit: (isHead) => {
      if (isHead) {
        playTone(1150, 1680, 0.09, 'triangle', 0.34);
        setTimeout(() => playTone(1650, 2100, 0.08, 'sine', 0.22), 28);
      } else {
        playTone(880, 1180, 0.07, 'triangle', 0.26);
      }
    },
    miss: () => playTone(145, 95, 0.08, 'sine', 0.12),
    phaseSwitch: () => {
      playTone(580, 880, 0.12, 'triangle', 0.26);
      setTimeout(() => playTone(880, 1180, 0.14, 'triangle', 0.22), 95);
    },
    complete: () => {
      playTone(523, 523, 0.12, 'triangle', 0.25);
      setTimeout(() => playTone(659, 659, 0.12, 'triangle', 0.25), 110);
      setTimeout(() => playTone(784, 1046, 0.28, 'triangle', 0.28), 220);
    }
  };
})();
