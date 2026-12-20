(function () {
  const STORAGE_KEY = 'aimpulse_pro_state_v1';

  const SCOPES = [
    { id: 'hip', label: 'بدون سكوب', fov: 74 },
    { id: 'reddot', label: 'رد دوت / هولو', fov: 54 },
    { id: 'x2', label: 'سكوب 2x', fov: 38 },
    { id: 'x3', label: 'سكوب 3x', fov: 26 },
    { id: 'x4', label: 'سكوب 4x', fov: 19 },
    { id: 'x6', label: 'سكوب 6x', fov: 13 },
    { id: 'x8', label: 'سكوب 8x', fov: 9.5 }
  ];

  const GAME_PRESETS = {
    pubg: {
      name: 'PUBG Mobile',
      camera: { hip: 115, reddot: 60, x2: 42, x3: 28, x4: 20, x6: 14, x8: 10 },
      ads: { hip: 108, reddot: 56, x2: 38, x3: 26, x4: 18, x6: 13, x8: 9 },
      gyro: { hip: 300, reddot: 280, x2: 240, x3: 190, x4: 150, x6: 100, x8: 72 }
    },
    codm: {
      name: 'Call of Duty Mobile',
      camera: { hip: 98, reddot: 85, x2: 72, x3: 58, x4: 48, x6: 36, x8: 28 },
      ads: { hip: 94, reddot: 80, x2: 68, x3: 54, x4: 44, x6: 32, x8: 24 },
      gyro: { hip: 165, reddot: 145, x2: 125, x3: 105, x4: 88, x6: 64, x8: 48 }
    },
    other: {
      name: 'لعبة شوتر أخرى',
      camera: { hip: 105, reddot: 68, x2: 48, x3: 34, x4: 25, x6: 18, x8: 13 },
      ads: { hip: 100, reddot: 64, x2: 44, x3: 31, x4: 22, x6: 16, x8: 11 },
      gyro: { hip: 220, reddot: 200, x2: 170, x3: 135, x4: 105, x6: 75, x8: 55 }
    }
  };

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function createDefaultState() {
    const base = GAME_PRESETS.pubg;
    return {
      profile: {
        onboardingDone: false,
        game: 'pubg',
        fingers: '4',
        gyroMode: 'ads',
        gyroInvertX: false,
        gyroInvertY: false,
        fpsTarget: 90,
        weakness: 'overshoot',
        hudFireMode: 'both',
        soundEnabled: true,
        soundVolume: 0.72,
        sens: {
          camera: clone(base.camera),
          ads: clone(base.ads),
          gyro: clone(base.gyro)
        }
      },
      adaptive: {
        tier: 1,
        targetScale: 1.0,
        speedScale: 1.0,
        recoilScale: 1.0,
        microMode: false,
        recommendedDrill: 'static'
      },
      history: [],
      sensLab: {
        activeScope: 'reddot',
        presets: [
          { id: 'p_base', name: 'إعدادي الحالي (100%)', camMult: 1.0, adsMult: 1.0, gyroMult: 1.0 },
          { id: 'p_low', name: 'حساسية أهدأ للدقة (85%)', camMult: 0.85, adsMult: 0.85, gyroMult: 0.85 },
          { id: 'p_fast', name: 'حساسية أسرع للنقل (115%)', camMult: 1.15, adsMult: 1.15, gyroMult: 1.15 }
        ],
        results: []
      }
    };
  }

  let state = loadState();

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      const def = createDefaultState();
      return {
        profile: Object.assign({}, def.profile, parsed.profile || {}, {
          sens: {
            camera: Object.assign({}, def.profile.sens.camera, parsed.profile && parsed.profile.sens ? parsed.profile.sens.camera : {}),
            ads: Object.assign({}, def.profile.sens.ads, parsed.profile && parsed.profile.sens ? parsed.profile.sens.ads : {}),
            gyro: Object.assign({}, def.profile.sens.gyro, parsed.profile && parsed.profile.sens ? parsed.profile.sens.gyro : {})
          }
        }),
        adaptive: Object.assign({}, def.adaptive, parsed.adaptive || {}),
        history: Array.isArray(parsed.history) ? parsed.history.slice(0, 50) : [],
        sensLab: {
          activeScope: (parsed.sensLab && parsed.sensLab.activeScope) || def.sensLab.activeScope,
          presets: (parsed.sensLab && Array.isArray(parsed.sensLab.presets) && parsed.sensLab.presets.length)
            ? parsed.sensLab.presets
            : def.sensLab.presets,
          results: (parsed.sensLab && Array.isArray(parsed.sensLab.results)) ? parsed.sensLab.results.slice(0, 30) : []
        }
      };
    } catch (e) {
      return createDefaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function applyGamePreset(gameKey) {
    const preset = GAME_PRESETS[gameKey] || GAME_PRESETS.pubg;
    state.profile.game = gameKey;
    state.profile.sens.camera = clone(preset.camera);
    state.profile.sens.ads = clone(preset.ads);
    state.profile.sens.gyro = clone(preset.gyro);
    saveState();
  }

  function addSessionResult(session) {
    state.history.unshift(session);
    if (state.history.length > 50) state.history.length = 50;
    saveState();
  }

  function addSensLabResult(entry) {
    state.sensLab.results = state.sensLab.results.filter(
      (r) => !(r.presetId === entry.presetId && r.scope === entry.scope)
    );
    state.sensLab.results.unshift(entry);
    saveState();
  }

  function resetAll() {
    state = createDefaultState();
    saveState();
    return state;
  }

  window.AimStorage = {
    SCOPES,
    GAME_PRESETS,
    getState: () => state,
    saveState,
    applyGamePreset,
    addSessionResult,
    addSensLabResult,
    resetAll
  };
})();
