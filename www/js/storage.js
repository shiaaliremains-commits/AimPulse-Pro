(function () {
  const STORAGE_KEY = 'aimpulse_pro_state_v2';

  const SCOPES = [
    { id: 'hip', label: 'التوجيه (بدون سكوب)', short: 'توجيه', fov: 74 },
    { id: 'reddot', label: 'نقطة حمراء / هولوغرافي', short: 'رد دوت', fov: 56 },
    { id: 'ads', label: 'حساسية التصويب', short: 'تصويب', fov: 52 },
    { id: 'tactical', label: 'منظار تكتيكي', short: 'تكتيكي', fov: 40 },
    { id: 'sniper', label: 'منظار القناصة', short: 'قناصة', fov: 18 },
    { id: 'x3', label: 'منظار تكتيكي 3x', short: '3x', fov: 26 },
    { id: 'x4', label: 'منظار تكتيكي 4x', short: '4x', fov: 19 },
    { id: 'x6', label: 'منظار تكتيكي 6X', short: '6x', fov: 13 },
    { id: 'x8', label: 'منظار تكتيكي 8X', short: '8x', fov: 9.5 }
  ];

  // Exact CODM Settings transcribed from user's video (00:00 - 00:31)
  const CODM_VIDEO_SENS = {
    camera:     { hip: 100, reddot: 90, ads: 90, tactical: 120, sniper: 60, x3: 65, x4: 80, x6: 40, x8: 40 },
    firing:     { hip: 100, reddot: 90, ads: 90, tactical: 120, sniper: 60, x3: 65, x4: 80, x6: 40, x8: 40 },
    gyro:       { hip: 100, reddot: 95, ads: 95, tactical: 8,   sniper: 26, x3: 45, x4: 8,  x6: 7,  x8: 60 },
    gyroFiring: { hip: 100, reddot: 95, ads: 95, tactical: 8,   sniper: 28, x3: 45, x4: 8,  x6: 7,  x8: 66 }
  };

  const PUBG_DEFAULT_SENS = {
    camera:     { hip: 115, reddot: 60, ads: 58, tactical: 42, sniper: 16, x3: 28, x4: 20, x6: 14, x8: 10 },
    firing:     { hip: 108, reddot: 56, ads: 54, tactical: 38, sniper: 15, x3: 26, x4: 18, x6: 13, x8: 9 },
    gyro:       { hip: 300, reddot: 280, ads: 270, tactical: 240, sniper: 80, x3: 190, x4: 150, x6: 100, x8: 72 },
    gyroFiring: { hip: 300, reddot: 285, ads: 275, tactical: 245, sniper: 80, x3: 195, x4: 155, x6: 105, x8: 75 }
  };

  const clone = (o) => JSON.parse(JSON.stringify(o));

  function makeProfile(id, name, gameKey) {
    const sens = clone(gameKey === 'pubg' ? PUBG_DEFAULT_SENS : CODM_VIDEO_SENS);
    return {
      id,
      name,
      game: gameKey || 'codm',
      fingers: '4',
      clawLayout: 'left-claw',
      gyroMode: 'always',
      rotationMode: 'fixed',
      gyroInvertX: false,
      gyroInvertY: false,
      fpsTarget: 90,
      weakness: 'recoil',
      hudFireMode: 'both',
      soundEnabled: true,
      soundVolume: 0.72,
      vfxEnabled: true,
      hapticEnabled: true,
      sens
    };
  }

  function createDefaultState() {
    return {
      onboardingDone: false,
      activeProfileId: 'prof_codm_video',
      profiles: [makeProfile('prof_codm_video', 'ملفي الأساسي (إعدادات الفيديو)', 'codm')],
      adaptive: { tier: 1, targetScale: 1.0, speedScale: 1.0, recoilScale: 1.0, microMode: false, recommendedDrill: 'static' },
      history: [],
      sensLab: {
        activeScope: 'reddot',
        presets: [
          { id: 'p_base', name: 'إعدادي الحالي (100%)', mult: 1.0 },
          { id: 'p_low', name: 'دقة أعلى (85%)', mult: 0.85 },
          { id: 'p_fast', name: 'نقل أسرع (115%)', mult: 1.15 }
        ],
        results: []
      }
    };
  }

  let state = load();

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      const def = createDefaultState();
      const profiles = Array.isArray(parsed.profiles) && parsed.profiles.length ? parsed.profiles : def.profiles;
      return {
        onboardingDone: !!parsed.onboardingDone,
        activeProfileId: parsed.activeProfileId || profiles[0].id,
        profiles: profiles.map((p) => Object.assign(makeProfile(p.id, p.name, p.game), p, {
          sens: {
            camera: Object.assign({}, CODM_VIDEO_SENS.camera, p.sens && p.sens.camera),
            firing: Object.assign({}, CODM_VIDEO_SENS.firing, p.sens && p.sens.firing),
            gyro: Object.assign({}, CODM_VIDEO_SENS.gyro, p.sens && p.sens.gyro),
            gyroFiring: Object.assign({}, CODM_VIDEO_SENS.gyroFiring, p.sens && p.sens.gyroFiring)
          }
        })),
        adaptive: Object.assign({}, def.adaptive, parsed.adaptive || {}),
        history: Array.isArray(parsed.history) ? parsed.history.slice(0, 60) : [],
        sensLab: Object.assign({}, def.sensLab, parsed.sensLab || {})
      };
    } catch (e) {
      return createDefaultState();
    }
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  function getActiveProfile() {
    return state.profiles.find((p) => p.id === state.activeProfileId) || state.profiles[0];
  }

  function applyGamePreset(gameKey) {
    const p = getActiveProfile();
    p.game = gameKey;
    p.sens = clone(gameKey === 'pubg' ? PUBG_DEFAULT_SENS : CODM_VIDEO_SENS);
    if (gameKey === 'codm') {
      p.rotationMode = 'fixed';
      p.fingers = '4';
      p.clawLayout = 'left-claw';
      p.gyroMode = 'always';
    }
    save();
  }

  function addProfile(name) {
    const cur = getActiveProfile();
    const copy = clone(cur);
    copy.id = 'prof_' + Date.now();
    copy.name = name || ('ملف #' + (state.profiles.length + 1));
    state.profiles.push(copy);
    state.activeProfileId = copy.id;
    save();
    return copy;
  }

  function deleteActiveProfile() {
    if (state.profiles.length <= 1) return false;
    state.profiles = state.profiles.filter((p) => p.id !== state.activeProfileId);
    state.activeProfileId = state.profiles[0].id;
    save();
    return true;
  }

  function restoreDefaults() {
    const p = getActiveProfile();
    const fresh = makeProfile(p.id, p.name, p.game);
    Object.assign(p, fresh);
    save();
  }

  function addSessionResult(session) {
    state.history.unshift(session);
    if (state.history.length > 60) state.history.length = 60;
    save();
  }

  function addSensLabResult(entry) {
    state.sensLab.results = state.sensLab.results.filter((r) => !(r.presetId === entry.presetId && r.scope === entry.scope));
    state.sensLab.results.unshift(entry);
    save();
  }

  window.AimStorage = {
    SCOPES,
    getState: () => state,
    getActiveProfile,
    saveState: save,
    applyGamePreset,
    addProfile,
    deleteActiveProfile,
    restoreDefaults,
    addSessionResult,
    addSensLabResult
  };
})();
