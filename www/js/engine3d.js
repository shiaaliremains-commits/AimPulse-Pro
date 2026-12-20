(function () {
  const PHASES_WARMUP = [
    { id: 'static', name: 'أهداف ثابتة', duration: 60 },
    { id: 'tracking', name: 'تتبّع الأهداف', duration: 60 },
    { id: 'flick', name: 'نقل الأيم', duration: 60 },
    { id: 'reaction', name: 'سرعة الاستجابة', duration: 60 },
    { id: 'recoil', name: 'التحكم بالتصويب', duration: 60 }
  ];

  const DRILL_NAMES = {
    warmup: 'تحمية ٥ دقائق الذكية',
    static: 'تدريب الأيم — أهداف ثابتة',
    tracking: 'تدريب التتبّع المستمر',
    flick: 'تدريب الأيم — نقل التصويب',
    reaction: 'اختبار سرعة الاستجابة',
    recoil: 'التحكم بالتصويب والارتداد',
    senslab: 'اختبار مقارنة الحساسية'
  };

  let THREE = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let raycaster = null;
  let hostEl = null;

  let animId = 0;
  let running = false;
  let paused = false;
  let sessionConfig = null;
  let phasePlan = [];
  let currentPhaseIdx = -1;
  let elapsedSec = 0;
  let lastFrameTime = 0;
  let lastAdaptiveCheck = 0;
  let lastShotTime = 0;
  let sprayHolding = false;
  let sprayShotIdx = 0;

  // Camera & Controls
  let camYaw = 0;
  let camPitch = 0.02;
  let activeScope = 'hip';
  let isScoped = false;
  let activeAimPointerId = null;
  let aimStartX = 0;
  let aimStartY = 0;
  let aimPrevX = 0;
  let aimPrevY = 0;
  let aimMovedDist = 0;
  let gyroListening = false;
  let lastGyroTime = 0;

  // Targets & VFX
  let activeTargets = [];
  let particlePool = [];
  let ringEffects = [];
  let reactionPendingTimer = 0;

  // Telemetry & Stats
  let stats = null;
  let adaptive = null;
  let onSessionFinish = null;
  let onHudTick = null;

  // FPS Monitor
  let fpsFrames = 0;
  let fpsLastCheck = 0;
  let liveFps = 60;

  // Approach / Overshoot tracking
  let approachTargetId = null;
  let initialApproachDir = { x: 0, y: 0 };
  let hadApproach = false;
  let crossedPastCenter = false;

  async function ensureThree() {
    if (THREE) return THREE;
    try {
      THREE = await import('./lib/three.module.min.js');
    } catch (e) {
      THREE = await import('https://cdn.jsdelivr.net/npm/three@0.172.0/build/three.module.min.js');
    }
    return THREE;
  }

  function createGridTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#070B16';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.16)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(139, 92, 246, 0.28)';
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 0, 512, 512);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 28);
    return tex;
  }

  function buildArenaScene() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060913);
    scene.fog = new THREE.FogExp2(0x060913, 0.013);

    const w = hostEl.clientWidth || window.innerWidth;
    const h = hostEl.clientHeight || window.innerHeight;
    camera = new THREE.PerspectiveCamera(74, w / h, 0.1, 140);
    camera.rotation.order = 'YXZ';
    camera.position.set(0, 1.7, 0);

    raycaster = new THREE.Raycaster();

    const hemi = new THREE.HemisphereLight(0xa5f3fc, 0x1e1b4b, 1.15);
    scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xffffff, 0.9);
    dir.position.set(6, 18, 8);
    scene.add(dir);

    // Tactical Floor
    const floorGeo = new THREE.PlaneGeometry(54, 96);
    const floorMat = new THREE.MeshBasicMaterial({ map: createGridTexture() });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -1.2, -32);
    scene.add(floor);

    // Back Range Wall
    const wallGeo = new THREE.PlaneGeometry(54, 22);
    const wallMat = new THREE.MeshBasicMaterial({ color: 0x0b1224 });
    const backWall = new THREE.Mesh(wallGeo, wallMat);
    backWall.position.set(0, 9.5, -48);
    scene.add(backWall);

    // Distance Lane Ribs & Neon Pillars
    const pillarGeo = new THREE.BoxGeometry(0.28, 12, 0.28);
    const cyanMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
    const violetMat = new THREE.MeshBasicMaterial({ color: 0x8b5cf6 });
    const lineGeo = new THREE.BoxGeometry(44, 0.05, 0.08);

    [-12, -22, -32, -42].forEach((zPos, idx) => {
      const mat = idx % 2 === 0 ? cyanMat : violetMat;
      const strip = new THREE.Mesh(lineGeo, mat);
      strip.position.set(0, -1.16, zPos);
      scene.add(strip);

      const leftP = new THREE.Mesh(pillarGeo, mat);
      leftP.position.set(-18, 4.8, zPos);
      scene.add(leftP);

      const rightP = new THREE.Mesh(pillarGeo, mat);
      rightP.position.set(18, 4.8, zPos);
      scene.add(rightP);
    });

    // Overhead Range Frame Beams
    const beamGeo = new THREE.BoxGeometry(36.5, 0.22, 0.22);
    [-18, -32, -44].forEach((zPos) => {
      const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0x1e293b }));
      beam.position.set(0, 10.6, zPos);
      scene.add(beam);
    });

    // Pre-allocate 3D Particle VFX Pool
    const pGeo = new THREE.OctahedronGeometry(0.11, 0);
    particlePool = [];
    for (let i = 0; i < 64; i++) {
      const pMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(pGeo, pMat);
      mesh.visible = false;
      scene.add(mesh);
      particlePool.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.4 });
    }
    ringEffects = [];
  }

  function spawnHitVfx(pos, isHead) {
    const color = isHead ? 0xf59e0b : 0x00e5ff;
    let spawned = 0;
    for (let i = 0; i < particlePool.length && spawned < 12; i++) {
      const p = particlePool[i];
      if (p.life <= 0) {
        p.mesh.position.copy(pos);
        p.mesh.material.color.setHex(color);
        p.mesh.material.opacity = 1;
        p.mesh.scale.setScalar(isHead ? 1.35 : 1.0);
        p.mesh.visible = true;
        const theta = Math.random() * Math.PI * 2;
        const speed = 3.5 + Math.random() * 5.5;
        p.vx = Math.cos(theta) * speed;
        p.vy = (Math.random() * 0.8 + 0.2) * speed;
        p.vz = Math.sin(theta) * speed * 0.5;
        p.maxLife = 0.34;
        p.life = p.maxLife;
        spawned++;
      }
    }

    const rGeo = new THREE.RingGeometry(0.28, 0.38, 24);
    const rMat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
    const ring = new THREE.Mesh(rGeo, rMat);
    ring.position.copy(pos);
    ring.lookAt(camera.position);
    scene.add(ring);
    ringEffects.push({ mesh: ring, life: 0.28, maxLife: 0.28 });
  }

  function clearTargets() {
    for (const t of activeTargets) {
      scene.remove(t.group);
      t.group.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      });
    }
    activeTargets = [];
  }

  function createOrbTarget(x, y, z, radius, accentHex) {
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const bodyGeo = new THREE.SphereGeometry(radius, 22, 18);
    const bodyMat = new THREE.MeshLambertMaterial({ color: accentHex || 0x00e5ff, emissive: 0x092438 });
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyMesh.userData.isTargetPart = true;
    bodyMesh.userData.isHead = false;
    group.add(bodyMesh);

    const coreGeo = new THREE.SphereGeometry(radius * 0.42, 16, 12);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.position.z = radius * 0.62;
    coreMesh.userData.isTargetPart = true;
    coreMesh.userData.isHead = true;
    group.add(coreMesh);

    const haloGeo = new THREE.RingGeometry(radius * 1.15, radius * 1.32, 28);
    const haloMat = new THREE.MeshBasicMaterial({ color: 0x8b5cf6, side: THREE.DoubleSide, transparent: true, opacity: 0.72 });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    group.add(haloMesh);

    scene.add(group);
    const targetObj = {
      id: 't_' + Math.random().toString(36).slice(2, 8),
      group,
      bodyMat,
      haloMat,
      radius,
      baseX: x,
      baseY: y,
      baseZ: z,
      vx: 0,
      vy: 0,
      spawnTime: performance.now(),
      ttl: 0,
      isSilhouette: false
    };
    bodyMesh.userData.targetId = targetObj.id;
    coreMesh.userData.targetId = targetObj.id;
    activeTargets.push(targetObj);
    return targetObj;
  }

  function createSilhouetteTarget(x, y, z, scale) {
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const torsoGeo = new THREE.BoxGeometry(1.15 * scale, 1.55 * scale, 0.35 * scale);
    const torsoMat = new THREE.MeshLambertMaterial({ color: 0x1e293b, emissive: 0x0f172a });
    const torso = new THREE.Mesh(torsoGeo, torsoMat);
    torso.userData.isTargetPart = true;
    torso.userData.isHead = false;
    group.add(torso);

    const chestGeo = new THREE.CircleGeometry(0.38 * scale, 24);
    const chestMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, side: THREE.DoubleSide });
    const chest = new THREE.Mesh(chestGeo, chestMat);
    chest.position.set(0, 0.12 * scale, 0.19 * scale);
    chest.userData.isTargetPart = true;
    chest.userData.isHead = false;
    group.add(chest);

    const headGeo = new THREE.SphereGeometry(0.34 * scale, 18, 16);
    const headMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.set(0, 1.15 * scale, 0);
    head.userData.isTargetPart = true;
    head.userData.isHead = true;
    group.add(head);

    scene.add(group);
    const targetObj = {
      id: 't_' + Math.random().toString(36).slice(2, 8),
      group,
      bodyMat: chestMat,
      haloMat: torsoMat,
      radius: 0.7 * scale,
      baseX: x,
      baseY: y,
      baseZ: z,
      vx: 0,
      vy: 0,
      spawnTime: performance.now(),
      ttl: 0,
      isSilhouette: true
    };
    torso.userData.targetId = targetObj.id;
    chest.userData.targetId = targetObj.id;
    head.userData.targetId = targetObj.id;
    activeTargets.push(targetObj);
    return targetObj;
  }

  function randomRangePos(spreadX, spreadY, minZ, maxZ) {
    const x = (Math.random() * 2 - 1) * spreadX;
    const y = 1.2 + Math.random() * spreadY;
    const z = -(minZ + Math.random() * (maxZ - minZ));
    return { x, y, z };
  }

  function startApproachTracking(target) {
    if (!target) return;
    approachTargetId = target.id;
    hadApproach = true;
    crossedPastCenter = false;
    const tAngles = getAnglesToPos(target.group.position);
    initialApproachDir = {
      x: tAngles.yaw - camYaw,
      y: tAngles.pitch - camPitch
    };
  }

  function getAnglesToPos(pos) {
    const dx = pos.x - camera.position.x;
    const dy = pos.y - camera.position.y;
    const dz = pos.z - camera.position.z;
    const horiz = Math.sqrt(dx * dx + dz * dz);
    return {
      yaw: Math.atan2(-dx, -dz),
      pitch: Math.atan2(dy, horiz)
    };
  }

  function populatePhaseTargets(phaseId) {
    clearTargets();
    reactionPendingTimer = 0;
    const tScale = adaptive.targetScale;

    if (phaseId === 'static') {
      const spread = adaptive.microMode ? 4.2 : 8.2;
      for (let i = 0; i < 3; i++) {
        const p = randomRangePos(spread, 2.8, 20, 34);
        const rad = (0.55 + (i % 3) * 0.16) * tScale;
        createOrbTarget(p.x, p.y, p.z, rad, 0x00e5ff);
      }
      startApproachTracking(activeTargets[0]);
    } else if (phaseId === 'tracking') {
      const rad = 0.78 * tScale;
      const t = createOrbTarget(0, 2.2, -24, rad, 0x00e5ff);
      t.vx = 4.6 * adaptive.speedScale;
      t.vy = adaptive.tier >= 3 ? 1.2 : 0;
    } else if (phaseId === 'flick') {
      const span = adaptive.microMode ? 4.8 : 9.8;
      const side = Math.random() > 0.5 ? 1 : -1;
      const t1 = createOrbTarget(side * span * 0.75, 1.5 + Math.random() * 2.2, -24, 0.72 * tScale, 0x8b5cf6);
      createOrbTarget(-side * span * 0.75, 1.5 + Math.random() * 2.2, -24, 0.72 * tScale, 0x00e5ff);
      startApproachTracking(t1);
    } else if (phaseId === 'reaction') {
      reactionPendingTimer = 0.55 + Math.random() * 0.85;
    } else if (phaseId === 'recoil') {
      createSilhouetteTarget(0, 1.65, -26, Math.max(0.82, tScale));
      if (!isScoped && activeScope === 'hip') {
        setScope('reddot', true);
      } else {
        setScopedState(true);
      }
    }
  }

  function respawnTargetForPhase(phaseId, hitPos) {
    const tScale = adaptive.targetScale;
    if (phaseId === 'static') {
      const spread = adaptive.microMode ? 4.2 : 8.5;
      let p = randomRangePos(spread, 2.8, 20, 35);
      if (hitPos && Math.hypot(p.x - hitPos.x, p.y - hitPos.y) < 1.8) {
        p.x = -p.x;
      }
      const rad = (0.48 + Math.random() * 0.34) * tScale;
      const t = createOrbTarget(p.x, p.y, p.z, rad, 0x00e5ff);
      startApproachTracking(t);
    } else if (phaseId === 'flick') {
      const span = adaptive.microMode ? 4.6 : 10.2;
      const side = (hitPos && hitPos.x >= 0) ? -1 : 1;
      const p = {
        x: side * (span * 0.45 + Math.random() * span * 0.55),
        y: 1.25 + Math.random() * 2.8,
        z: -(21 + Math.random() * 9)
      };
      const t = createOrbTarget(p.x, p.y, p.z, 0.7 * tScale, side > 0 ? 0x00e5ff : 0x8b5cf6);
      startApproachTracking(t);
    } else if (phaseId === 'reaction') {
      reactionPendingTimer = 0.42 + Math.random() * 0.95;
    }
  }

  function getActiveSensitivityProfile() {
    const prof = window.AimStorage.getState().profile;
    const baseSens = prof.sens;
    if (sessionConfig && sessionConfig.sensOverride) {
      return sessionConfig.sensOverride;
    }
    return baseSens;
  }

  function getEffectiveFov() {
    if (!isScoped) return 74;
    const sc = window.AimStorage.SCOPES.find((s) => s.id === activeScope);
    return sc ? sc.fov : 54;
  }

  function getTouchSensitivityRadPerPx() {
    const sens = getActiveSensitivityProfile();
    const key = isScoped ? activeScope : 'hip';
    const val = isScoped ? (sens.ads[key] || 50) : (sens.camera.hip || 100);
    const fovRatio = getEffectiveFov() / 74;
    return (val / 100) * 0.0042 * fovRatio;
  }

  function getGyroScale() {
    const prof = window.AimStorage.getState().profile;
    if (prof.gyroMode === 'off') return 0;
    if (prof.gyroMode === 'ads' && !isScoped) return 0;
    const sens = getActiveSensitivityProfile();
    const key = isScoped ? activeScope : 'hip';
    const val = sens.gyro[key] || 180;
    const fovRatio = getEffectiveFov() / 74;
    return (val / 200) * (Math.PI / 180) * Math.max(0.25, fovRatio);
  }

  function setScope(scopeId, autoScopeIn) {
    activeScope = scopeId;
    if (scopeId === 'hip') {
      isScoped = false;
    } else if (autoScopeIn) {
      isScoped = true;
    }
    updateScopeUi();
  }

  function setScopedState(flag) {
    if (flag && activeScope === 'hip') {
      activeScope = 'reddot';
    }
    isScoped = !!flag;
    updateScopeUi();
  }

  function updateScopeUi() {
    const adsBtn = document.getElementById('btn-ads');
    const vig = document.getElementById('scope-vignette');
    if (adsBtn) adsBtn.classList.toggle('active', isScoped);
    if (vig) vig.classList.toggle('scoped', isScoped && activeScope !== 'hip');

    document.querySelectorAll('.scope-chip').forEach((el) => {
      el.classList.toggle('active', el.dataset.scope === activeScope);
    });
  }

  function showAdaptiveNotice(msg) {
    const el = document.getElementById('adaptive-banner');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function showHitFeedback(isHead, labelText) {
    const hm = document.getElementById('hitmarker-x');
    const pop = document.getElementById('hit-popup');
    if (hm) {
      hm.classList.remove('show', 'head');
      void hm.offsetWidth;
      hm.classList.add('show');
      if (isHead) hm.classList.add('head');
      clearTimeout(hm._t);
      hm._t = setTimeout(() => hm.classList.remove('show', 'head'), 140);
    }
    if (pop && labelText) {
      pop.textContent = labelText;
      pop.style.color = isHead ? '#F59E0B' : '#00E5FF';
      pop.classList.remove('pop');
      void pop.offsetWidth;
      pop.classList.add('pop');
    }
  }

  function getCurrentPhaseId() {
    const cur = phasePlan[currentPhaseIdx];
    return cur ? cur.id : 'static';
  }

  function recordShotForPhase(phaseId, hit, isHead, reactionMs) {
    const ps = stats.phases[phaseId];
    if (!ps) return;
    ps.shots++;
    stats.totalShots++;
    if (hit) {
      ps.hits++;
      stats.totalHits++;
      if (isHead) stats.headshots++;
      stats.score += isHead ? 150 : 100;
      if (reactionMs > 0 && reactionMs < 5000) {
        ps.reactions.push(reactionMs);
        stats.reactions.push(reactionMs);
      }
    } else {
      ps.misses++;
      stats.totalMisses++;
    }
  }

  function fireShot(isAutoSpray) {
    if (!running || paused) return;
    const now = performance.now();
    const minInterval = isAutoSpray ? 95 : 85;
    if (now - lastShotTime < minInterval) return;
    lastShotTime = now;

    const phaseId = getCurrentPhaseId();
    window.AimAudio.shot();

    // Camera crosshair raycast
    raycaster.setFromCamera({ x: 0, y: 0 }, camera);
    const meshes = [];
    for (const t of activeTargets) {
      t.group.traverse((c) => {
        if (c.isMesh && c.userData.isTargetPart) meshes.push(c);
      });
    }
    const hits = raycaster.intersectObjects(meshes, false);

    // Apply physical weapon recoil kick during Recoil drill
    if (phaseId === 'recoil') {
      sprayShotIdx++;
      const scopeBoost = isScoped ? 1.12 : 0.85;
      const kickPitch = 0.0115 * adaptive.recoilScale * scopeBoost;
      const kickYaw = (Math.sin(sprayShotIdx * 0.7) * 0.0042 + (Math.random() - 0.5) * 0.003) * adaptive.recoilScale;
      camPitch = Math.min(0.82, camPitch + kickPitch);
      camYaw += kickYaw;
    }

    // Visual crosshair recoil kick
    const ch = document.getElementById('crosshair-svg');
    if (ch) {
      ch.style.transform = 'scale(1.18)';
      clearTimeout(ch._t);
      ch._t = setTimeout(() => { ch.style.transform = 'scale(1)'; }, 70);
    }

    if (hits.length > 0) {
      const hitObj = hits[0].object;
      const targetId = hitObj.userData.targetId;
      const isHead = !!hitObj.userData.isHead;
      const tIdx = activeTargets.findIndex((t) => t.id === targetId);
      const t = activeTargets[tIdx];

      const reactionMs = t ? Math.round(now - t.spawnTime) : 0;

      // Overshoot / Undershoot check
      if (t && approachTargetId === t.id && crossedPastCenter) {
        stats.overshoots++;
        adaptive.windowOvershoots++;
      }

      if (phaseId === 'recoil') {
        stats.recoilTotalShots++;
        stats.recoilOnTarget++;
        recordShotForPhase(phaseId, true, isHead, 0);
        spawnHitVfx(hits[0].point, isHead);
        window.AimAudio.hit(isHead);
        showHitFeedback(isHead, isHead ? 'HEAD +150' : '+100');
      } else if (phaseId === 'tracking') {
        // Tracking evaluates continuous lock; manual shot gives minor bonus feedback
        spawnHitVfx(hits[0].point, isHead);
        window.AimAudio.hit(isHead);
        showHitFeedback(isHead, 'LOCK');
      } else if (t) {
        recordShotForPhase(phaseId, true, isHead, reactionMs);
        adaptive.windowHits++;
        adaptive.windowShots++;
        if (reactionMs > 0) adaptive.windowReactions.push(reactionMs);

        const hitPos = t.group.position.clone();
        spawnHitVfx(hits[0].point, isHead);
        window.AimAudio.hit(isHead);
        showHitFeedback(isHead, (isHead ? 'HEAD ' : '') + reactionMs + 'ms');

        scene.remove(t.group);
        activeTargets.splice(tIdx, 1);
        respawnTargetForPhase(phaseId, hitPos);
      }
    } else {
      if (phaseId === 'recoil') {
        stats.recoilTotalShots++;
        recordShotForPhase(phaseId, false, false, 0);
      } else if (phaseId !== 'tracking') {
        recordShotForPhase(phaseId, false, false, 0);
        adaptive.windowShots++;
        if (activeTargets[0] && hadApproach && !crossedPastCenter) {
          stats.undershoots++;
          adaptive.windowUndershoots++;
        }
      }
      window.AimAudio.miss();
    }
  }

  function evaluateAdaptiveWindow() {
    const phaseId = getCurrentPhaseId();
    const wShots = adaptive.windowShots;
    const wHits = adaptive.windowHits;
    const acc = wShots > 0 ? (wHits / wShots) * 100 : null;
    const avgMs = adaptive.windowReactions.length
      ? adaptive.windowReactions.reduce((a, b) => a + b, 0) / adaptive.windowReactions.length
      : 0;

    let notice = '';

    if (phaseId === 'tracking') {
      const trkPct = adaptive.windowTrackFrames > 0
        ? (adaptive.windowTrackOn / adaptive.windowTrackFrames) * 100
        : 50;
      if (trkPct > 78 && adaptive.speedScale < 1.45) {
        adaptive.speedScale = Math.min(1.45, adaptive.speedScale + 0.12);
        adaptive.targetScale = Math.max(0.72, adaptive.targetScale - 0.06);
        adaptive.tier = Math.min(5, adaptive.tier + 1);
        notice = 'تتبّع ممتاز — تم رفع سرعة الهدف تدريجياً';
      } else if (trkPct < 40) {
        adaptive.speedScale = Math.max(0.68, adaptive.speedScale - 0.14);
        adaptive.targetScale = Math.min(1.3, adaptive.targetScale + 0.1);
        adaptive.tier = Math.max(1, adaptive.tier - 1);
        notice = 'تم تنعيم حركة الهدف لتحسين التتبّع السلس';
      }
    } else if (phaseId === 'recoil') {
      const recPct = stats.recoilTotalShots > 0
        ? (stats.recoilOnTarget / stats.recoilTotalShots) * 100
        : 50;
      if (recPct > 78) {
        adaptive.recoilScale = Math.min(1.38, adaptive.recoilScale + 0.1);
        notice = 'ثبات قوي — زيادة تحدي الارتداد';
      } else if (recPct < 42) {
        adaptive.recoilScale = Math.max(0.7, adaptive.recoilScale - 0.12);
        notice = 'تم تخفيف شدة الارتداد لتثبيت السحب للأسفل';
      }
    } else if (acc !== null) {
      if (adaptive.windowOvershoots >= 2) {
        adaptive.microMode = true;
        notice = 'تفعيل نمط الحركة القصيرة لضبط تجاوز الهدف';
      } else if (acc >= 85 && (avgMs === 0 || avgMs < 620)) {
        adaptive.microMode = false;
        adaptive.targetScale = Math.max(0.66, adaptive.targetScale - 0.08);
        adaptive.tier = Math.min(5, adaptive.tier + 1);
        notice = 'دقة عالية — تم تصغير الأهداف تدريجياً';
      } else if (acc < 50) {
        adaptive.targetScale = Math.min(1.32, adaptive.targetScale + 0.12);
        adaptive.tier = Math.max(1, adaptive.tier - 1);
        notice = 'تخفيف الصعوبة لضمان دقة مريحة';
      } else if (avgMs > 860 || adaptive.windowUndershoots >= 3) {
        adaptive.microMode = false;
        notice = 'ركّز على سرعة نقل التصويب للهدف';
      }
    }

    if (notice) showAdaptiveNotice(notice);

    adaptive.windowHits = 0;
    adaptive.windowShots = 0;
    adaptive.windowReactions = [];
    adaptive.windowOvershoots = 0;
    adaptive.windowUndershoots = 0;
    adaptive.windowTrackFrames = 0;
    adaptive.windowTrackOn = 0;
  }

  function updateTargetsAndTelemetry(dt, now) {
    const phaseId = getCurrentPhaseId();

    // Reaction target delayed spawn & timeout
    if (phaseId === 'reaction') {
      if (activeTargets.length === 0) {
        reactionPendingTimer -= dt;
        if (reactionPendingTimer <= 0) {
          const p = randomRangePos(7.5, 2.5, 20, 32);
          const rad = 0.68 * adaptive.targetScale;
          const t = createOrbTarget(p.x, p.y, p.z, rad, 0xf43f5e);
          t.ttl = Math.max(1.25, 2.15 - adaptive.tier * 0.15);
          startApproachTracking(t);
          window.AimAudio.click();
        }
      } else {
        const t = activeTargets[0];
        if ((now - t.spawnTime) / 1000 > t.ttl) {
          recordShotForPhase('reaction', false, false, 0);
          scene.remove(t.group);
          activeTargets.shift();
          reactionPendingTimer = 0.5 + Math.random() * 0.7;
        }
      }
    }

    // Tracking strafe motion
    if (phaseId === 'tracking' && activeTargets[0]) {
      const t = activeTargets[0];
      t.group.position.x += t.vx * dt;
      if (t.group.position.x > 8.5 || t.group.position.x < -8.5) {
        t.vx = -t.vx;
        t.group.position.x = Math.max(-8.5, Math.min(8.5, t.group.position.x));
      }
      if (t.vy !== 0) {
        t.group.position.y = 2.2 + Math.sin(now * 0.0022) * 0.9;
      }
    }

    // Recoil subtle target strafe at high tiers
    if (phaseId === 'recoil' && activeTargets[0] && adaptive.tier >= 3) {
      activeTargets[0].group.position.x = Math.sin(now * 0.0012) * 2.2;
    }

    // Continuous raycast for reticle lock + tracking accuracy
    raycaster.setFromCamera({ x: 0, y: 0 }, camera);
    const meshes = [];
    for (const t of activeTargets) {
      t.group.traverse((c) => {
        if (c.isMesh && c.userData.isTargetPart) meshes.push(c);
      });
    }
    const hover = raycaster.intersectObjects(meshes, false);
    const isLocked = hover.length > 0;

    const ch = document.getElementById('crosshair-svg');
    if (ch) ch.classList.toggle('locked', isLocked);

    if (phaseId === 'tracking') {
      stats.trackingTotalFrames++;
      adaptive.windowTrackFrames++;
      if (isLocked) {
        stats.trackingOnFrames++;
        adaptive.windowTrackOn++;
        stats.score += Math.round(dt * 120);
      }
      if (activeTargets[0]) {
        activeTargets[0].bodyMat.color.setHex(isLocked ? 0x10b981 : 0x00e5ff);
      }
    }

    // Auto-fire on lock mode (if chosen by user in settings)
    const prof = window.AimStorage.getState().profile;
    if (prof.hudFireMode === 'autofire' && isLocked && phaseId !== 'recoil') {
      fireShot(false);
    }

    // Approach overshoot detection
    if (approachTargetId) {
      const target = activeTargets.find((x) => x.id === approachTargetId);
      if (target) {
        const ang = getAnglesToPos(target.group.position);
        const curDx = ang.yaw - camYaw;
        const curDy = ang.pitch - camPitch;
        const dot = curDx * initialApproachDir.x + curDy * initialApproachDir.y;
        const distAngle = Math.hypot(curDx, curDy);
        if (dot < 0 && distAngle > 0.032) {
          crossedPastCenter = true;
        }
      }
    }

    // Off-screen target edge arrows
    const arrowL = document.getElementById('arrow-left');
    const arrowR = document.getElementById('arrow-right');
    if (activeTargets[0] && arrowL && arrowR) {
      const ang = getAnglesToPos(activeTargets[0].group.position);
      const diffYaw = ang.yaw - camYaw;
      const halfFovRad = ((camera.fov * camera.aspect) * Math.PI / 180) * 0.42;
      arrowR.classList.toggle('show', diffYaw < -halfFovRad);
      arrowL.classList.toggle('show', diffYaw > halfFovRad);
    } else if (arrowL && arrowR) {
      arrowL.classList.remove('show');
      arrowR.classList.remove('show');
    }

    // Update 3D particles & shockwave rings
    for (const p of particlePool) {
      if (p.life > 0) {
        p.life -= dt;
        p.vy -= 9.5 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.material.opacity = Math.max(0, p.life / p.maxLife);
        if (p.life <= 0) p.mesh.visible = false;
      }
    }
    for (let i = ringEffects.length - 1; i >= 0; i--) {
      const r = ringEffects[i];
      r.life -= dt;
      const prog = 1 - Math.max(0, r.life / r.maxLife);
      r.mesh.scale.setScalar(1 + prog * 2.2);
      r.mesh.material.opacity = Math.max(0, 1 - prog);
      if (r.life <= 0) {
        scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        ringEffects.splice(i, 1);
      }
    }
  }

  function formatTimer(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return String(m).padStart(2, '0') + ':' + String(rem).padStart(2, '0');
  }

  function updateHudDisplay(totalDuration) {
    const phase = phasePlan[currentPhaseIdx] || phasePlan[0];
    const remaining = Math.max(0, totalDuration - elapsedSec);
    const totalPct = Math.min(100, Math.round((elapsedSec / totalDuration) * 100));

    const timerEl = document.getElementById('hud-timer');
    const drillEl = document.getElementById('hud-drill-name');
    const scoreEl = document.getElementById('hud-score');
    const progEl = document.getElementById('hud-progress-pct');
    const fpsEl = document.getElementById('hud-fps');

    if (timerEl) timerEl.textContent = formatTimer(remaining);
    if (drillEl && phase) drillEl.textContent = phase.name;
    if (scoreEl) scoreEl.textContent = String(stats.score);
    if (progEl) progEl.textContent = totalPct + '%';
    if (fpsEl) fpsEl.textContent = liveFps + ' FPS';

    // Update 5-segment progress track
    const segFills = document.querySelectorAll('.hud-progress-fill');
    let accStart = 0;
    phasePlan.forEach((p, idx) => {
      const seg = segFills[idx];
      if (!seg) return;
      const segEnd = accStart + p.duration;
      let pct = 0;
      if (elapsedSec >= segEnd) pct = 100;
      else if (elapsedSec > accStart) pct = ((elapsedSec - accStart) / p.duration) * 100;
      seg.style.width = pct.toFixed(1) + '%';
      accStart = segEnd;
    });

    if (typeof onHudTick === 'function') {
      onHudTick({ elapsedSec, remaining, totalPct, phaseName: phase ? phase.name : '' });
    }
  }

  function getTotalDuration() {
    return phasePlan.reduce((sum, p) => sum + p.duration, 0);
  }

  function checkPhaseAdvance() {
    let acc = 0;
    let targetIdx = 0;
    for (let i = 0; i < phasePlan.length; i++) {
      acc += phasePlan[i].duration;
      if (elapsedSec < acc) {
        targetIdx = i;
        break;
      }
      targetIdx = i;
    }

    if (targetIdx !== currentPhaseIdx) {
      currentPhaseIdx = targetIdx;
      const phase = phasePlan[currentPhaseIdx];
      sprayShotIdx = 0;
      populatePhaseTargets(phase.id);
      if (currentPhaseIdx > 0) {
        window.AimAudio.phaseSwitch();
        showAdaptiveNotice('المرحلة التالية: ' + phase.name);
      }
    }
  }

  function mainLoop(now) {
    if (!running) return;
    animId = requestAnimationFrame(mainLoop);

    fpsFrames++;
    if (now - fpsLastCheck >= 500) {
      liveFps = Math.round((fpsFrames * 1000) / (now - fpsLastCheck));
      fpsFrames = 0;
      fpsLastCheck = now;
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
    lastFrameTime = now;

    if (!paused) {
      elapsedSec += dt;
      const totalDur = getTotalDuration();

      if (elapsedSec >= totalDur) {
        finishSession();
        return;
      }

      checkPhaseAdvance();

      // Smooth camera FOV zoom
      const targetFov = getEffectiveFov();
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 16);
        camera.updateProjectionMatrix();
      }

      // Clamp camera pitch/yaw within range cone
      camYaw = Math.max(-1.05, Math.min(1.05, camYaw));
      camPitch = Math.max(-0.55, Math.min(0.75, camPitch));
      camera.rotation.y = camYaw;
      camera.rotation.x = camPitch;

      // Auto-spray when holding Fire button in Recoil / Tracking
      if (sprayHolding) {
        const pid = getCurrentPhaseId();
        if (pid === 'recoil') fireShot(true);
      }

      updateTargetsAndTelemetry(dt, now);

      if (elapsedSec - lastAdaptiveCheck >= 10) {
        lastAdaptiveCheck = elapsedSec;
        evaluateAdaptiveWindow();
      }

      updateHudDisplay(totalDur);
    }

    renderer.render(scene, camera);
  }

  function buildFinalReport() {
    const accuracyPct = stats.totalShots > 0
      ? Math.round((stats.totalHits / stats.totalShots) * 100)
      : (stats.trackingTotalFrames > 0 ? Math.round((stats.trackingOnFrames / stats.trackingTotalFrames) * 100) : 0);

    const avgReactionMs = stats.reactions.length
      ? Math.round(stats.reactions.reduce((a, b) => a + b, 0) / stats.reactions.length)
      : 0;

    const trackingPct = stats.trackingTotalFrames > 0
      ? Math.round((stats.trackingOnFrames / stats.trackingTotalFrames) * 100)
      : null;

    const recoilPct = stats.recoilTotalShots > 0
      ? Math.round((stats.recoilOnTarget / stats.recoilTotalShots) * 100)
      : null;

    const phaseSummaries = [];
    for (const p of phasePlan) {
      const ps = stats.phases[p.id];
      let scorePct = 0;
      if (p.id === 'tracking') {
        scorePct = trackingPct !== null ? trackingPct : 0;
      } else if (p.id === 'recoil') {
        scorePct = recoilPct !== null ? recoilPct : 0;
      } else {
        scorePct = ps && ps.shots > 0 ? Math.round((ps.hits / ps.shots) * 100) : 0;
      }
      phaseSummaries.push({ id: p.id, name: p.name, scorePct });
    }

    const sorted = [...phaseSummaries].sort((a, b) => b.scorePct - a.scorePct);
    const bestDrill = sorted[0] || null;
    const weakestDrill = sorted[sorted.length - 1] || null;

    const overshootRate = stats.totalShots > 0 ? Math.round((stats.overshoots / stats.totalShots) * 100) : 0;

    // Pick single clear next focus drill
    let nextFocus = weakestDrill ? weakestDrill.id : 'static';
    let nextFocusReason = '';
    if (overshootRate >= 22) {
      nextFocus = 'flick';
      nextFocusReason = 'لوحظ تجاوز الهدف بنسبة ' + overshootRate + '% — ركّز على نقل الأيم بحركة قصيرة مضبوطة.';
    } else if (trackingPct !== null && trackingPct < 55) {
      nextFocus = 'tracking';
      nextFocusReason = 'نتيجة التتبّع ' + trackingPct + '% — خصص دقيقة إضافية لتمرين التتبّع السلس قبل اللعب.';
    } else if (recoilPct !== null && recoilPct < 55) {
      nextFocus = 'recoil';
      nextFocusReason = 'نسبة الثبات على الهدف ' + recoilPct + '% — ركّز على السحب التدريجي للأسفل في تمرين التحكم بالتصويب.';
    } else if (avgReactionMs > 620) {
      nextFocus = 'reaction';
      nextFocusReason = 'متوسط الاستجابة ' + avgReactionMs + ' مللي ثانية — تمرين سرعة الاستجابة سيرفع جاهزيتك في المواجهات المفاجئة.';
    } else if (weakestDrill) {
      nextFocusReason = 'أداؤك متوازن؛ تمرين "' + weakestDrill.name + '" (' + weakestDrill.scorePct + '%) هو الأفضل للتركيز في الجلسة القادمة.';
    }

    // Persist adaptive adjustments for next session
    const st = window.AimStorage.getState();
    st.adaptive.targetScale = Number(adaptive.targetScale.toFixed(2));
    st.adaptive.speedScale = Number(adaptive.speedScale.toFixed(2));
    st.adaptive.recoilScale = Number(adaptive.recoilScale.toFixed(2));
    st.adaptive.tier = adaptive.tier;
    st.adaptive.microMode = adaptive.microMode;
    st.adaptive.recommendedDrill = nextFocus;
    window.AimStorage.saveState();

    return {
      id: 's_' + Date.now(),
      timestamp: Date.now(),
      mode: sessionConfig.mode,
      title: DRILL_NAMES[sessionConfig.mode] || 'جلسة تدريب',
      durationSec: Math.round(elapsedSec),
      score: stats.score,
      accuracyPct,
      avgReactionMs,
      hits: stats.totalHits,
      misses: stats.totalMisses,
      headshots: stats.headshots,
      trackingPct,
      recoilPct,
      overshootRate,
      bestDrill,
      weakestDrill,
      nextFocus,
      nextFocusName: (PHASES_WARMUP.find((x) => x.id === nextFocus) || { name: 'أهداف ثابتة' }).name,
      nextFocusReason,
      phaseSummaries,
      sensMeta: sessionConfig.sensMeta || null
    };
  }

  function finishSession() {
    running = false;
    cancelAnimationFrame(animId);
    sprayHolding = false;
    window.AimAudio.complete();
    const report = buildFinalReport();
    if (sessionConfig.mode !== 'senslab') {
      window.AimStorage.addSessionResult(report);
    }
    if (typeof onSessionFinish === 'function') {
      onSessionFinish(report);
    }
  }

  function handleResize() {
    if (!renderer || !camera || !hostEl) return;
    const w = hostEl.clientWidth || window.innerWidth;
    const h = hostEl.clientHeight || window.innerHeight;
    if (w > 0 && h > 0) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    }
  }

  function handleGyroMotion(ev) {
    if (!running || paused || !ev.rotationRate) return;
    const scale = getGyroScale();
    if (scale <= 0) return;

    const now = performance.now();
    const dt = lastGyroTime ? Math.min(0.05, (now - lastGyroTime) / 1000) : 0.016;
    lastGyroTime = now;

    const r = ev.rotationRate;
    const alpha = r.alpha || 0;
    const beta = r.beta || 0;
    const angle = (screen.orientation && typeof screen.orientation.angle === 'number')
      ? screen.orientation.angle
      : (typeof window.orientation === 'number' ? window.orientation : 0);

    let yawRate = 0;
    let pitchRate = 0;

    if (angle === 90) {
      pitchRate = -beta;
      yawRate = alpha;
    } else if (angle === -90 || angle === 270) {
      pitchRate = beta;
      yawRate = -alpha;
    } else if (angle === 180) {
      pitchRate = -alpha;
      yawRate = -beta;
    } else {
      pitchRate = alpha;
      yawRate = beta;
    }

    const prof = window.AimStorage.getState().profile;
    if (prof.gyroInvertX) yawRate = -yawRate;
    if (prof.gyroInvertY) pitchRate = -pitchRate;

    if (Math.abs(yawRate) > 0.35 || Math.abs(pitchRate) > 0.35) {
      camYaw += yawRate * dt * scale;
      camPitch += pitchRate * dt * scale;
    }
  }

  function bindTouchControls() {
    if (!hostEl || hostEl._bound) return;
    hostEl._bound = true;

    hostEl.addEventListener('pointerdown', (e) => {
      if (!running || paused) return;
      if (e.target !== renderer.domElement && e.target !== hostEl) return;
      window.AimAudio.unlock();
      if (activeAimPointerId === null) {
        activeAimPointerId = e.pointerId;
        aimStartX = aimPrevX = e.clientX;
        aimStartY = aimPrevY = e.clientY;
        aimMovedDist = 0;
        try { hostEl.setPointerCapture(e.pointerId); } catch (err) {}
      }
    });

    hostEl.addEventListener('pointermove', (e) => {
      if (!running || paused) return;
      if (e.pointerId !== activeAimPointerId) return;
      const dx = e.clientX - aimPrevX;
      const dy = e.clientY - aimPrevY;
      aimPrevX = e.clientX;
      aimPrevY = e.clientY;
      aimMovedDist += Math.hypot(dx, dy);

      const radPerPx = getTouchSensitivityRadPerPx();
      camYaw -= dx * radPerPx;
      camPitch -= dy * radPerPx;
    });

    const releasePointer = (e) => {
      if (e.pointerId !== activeAimPointerId) return;
      const prof = window.AimStorage.getState().profile;
      if (aimMovedDist < 12 && prof.hudFireMode === 'both') {
        fireShot(false);
      }
      activeAimPointerId = null;
    };

    hostEl.addEventListener('pointerup', releasePointer);
    hostEl.addEventListener('pointercancel', releasePointer);
  }

  async function initRenderer(containerEl) {
    hostEl = containerEl;
    await ensureThree();
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      hostEl.innerHTML = '';
      hostEl.appendChild(renderer.domElement);
      window.addEventListener('resize', handleResize);
      window.addEventListener('orientationchange', () => setTimeout(handleResize, 120));
    }
    buildArenaScene();
    handleResize();
    bindTouchControls();

    if (!gyroListening && typeof window.DeviceMotionEvent !== 'undefined') {
      window.addEventListener('devicemotion', handleGyroMotion);
      gyroListening = true;
    }
  }

  function applyProfileWeaknessSeed(prof, baseAdaptive) {
    const res = Object.assign({}, baseAdaptive, {
      windowHits: 0,
      windowShots: 0,
      windowReactions: [],
      windowOvershoots: 0,
      windowUndershoots: 0,
      windowTrackFrames: 0,
      windowTrackOn: 0
    });
    if (prof.weakness === 'overshoot') res.microMode = true;
    if (prof.weakness === 'recoil') res.recoilScale = Math.max(0.82, res.recoilScale);
    return res;
  }

  function startCountdown(seconds, label, doneCb) {
    const modal = document.getElementById('countdown-modal');
    const numEl = document.getElementById('countdown-num');
    const subEl = document.getElementById('countdown-sub');
    if (!modal || !numEl || !subEl) {
      doneCb();
      return;
    }
    modal.classList.remove('hidden');
    subEl.textContent = label;
    let rem = seconds;
    numEl.textContent = String(rem);
    window.AimAudio.countdown(false);

    const timer = setInterval(() => {
      rem--;
      if (rem > 0) {
        numEl.textContent = String(rem);
        window.AimAudio.countdown(false);
      } else {
        clearInterval(timer);
        numEl.textContent = 'ابدأ!';
        window.AimAudio.countdown(true);
        setTimeout(() => {
          modal.classList.add('hidden');
          doneCb();
        }, 380);
      }
    }, 750);
  }

  async function startSession(config, callbacks) {
    sessionConfig = config || { mode: 'warmup' };
    onSessionFinish = callbacks && callbacks.onFinish;
    onHudTick = callbacks && callbacks.onTick;

    const host = document.getElementById('arena-canvas-host');
    await initRenderer(host);

    const st = window.AimStorage.getState();
    adaptive = applyProfileWeaknessSeed(st.profile, st.adaptive);

    if (sessionConfig.mode === 'warmup') {
      phasePlan = PHASES_WARMUP.map((p) => Object.assign({}, p));
    } else if (sessionConfig.mode === 'senslab') {
      phasePlan = [
        { id: 'flick', name: 'اختبار النقل السريع', duration: 10 },
        { id: 'tracking', name: 'اختبار التتبّع المستقر', duration: 10 },
        { id: 'recoil', name: 'اختبار التحكم بالارتداد', duration: 10 }
      ];
    } else {
      const single = PHASES_WARMUP.find((p) => p.id === sessionConfig.mode) || PHASES_WARMUP[0];
      phasePlan = [{ id: single.id, name: single.name, duration: 60 }];
    }

    stats = {
      score: 0,
      totalShots: 0,
      totalHits: 0,
      totalMisses: 0,
      headshots: 0,
      reactions: [],
      overshoots: 0,
      undershoots: 0,
      trackingTotalFrames: 0,
      trackingOnFrames: 0,
      recoilTotalShots: 0,
      recoilOnTarget: 0,
      phases: {
        static: { shots: 0, hits: 0, misses: 0, reactions: [] },
        tracking: { shots: 0, hits: 0, misses: 0, reactions: [] },
        flick: { shots: 0, hits: 0, misses: 0, reactions: [] },
        reaction: { shots: 0, hits: 0, misses: 0, reactions: [] },
        recoil: { shots: 0, hits: 0, misses: 0, reactions: [] }
      }
    };

    camYaw = 0;
    camPitch = 0.02;
    elapsedSec = 0;
    lastAdaptiveCheck = 0;
    currentPhaseIdx = -1;
    paused = true;
    running = true;
    sprayHolding = false;

    const initScope = sessionConfig.forceScope || 'hip';
    setScope(initScope, initScope !== 'hip');

    // Sync Fire button layout to finger count
    const fireBtn = document.getElementById('btn-fire');
    if (fireBtn) {
      const fingers = Number(st.profile.fingers) || 4;
      fireBtn.classList.toggle('right-claw', fingers >= 3);
      fireBtn.classList.toggle('left-thumb', fingers < 3);
    }

    lastFrameTime = performance.now();
    fpsLastCheck = lastFrameTime;
    fpsFrames = 0;
    checkPhaseAdvance();
    updateHudDisplay(getTotalDuration());
    renderer.render(scene, camera);

    cancelAnimationFrame(animId);
    animId = requestAnimationFrame(mainLoop);

    const introTitle = DRILL_NAMES[sessionConfig.mode] || 'استعد للتدريب';
    startCountdown(3, introTitle, () => {
      paused = false;
      lastFrameTime = performance.now();
      lastGyroTime = 0;
    });
  }

  function stopSession() {
    running = false;
    paused = false;
    sprayHolding = false;
    cancelAnimationFrame(animId);
    clearTargets();
  }

  window.AimEngine3D = {
    startSession,
    stopSession,
    setPaused: (v) => {
      paused = !!v;
      if (!paused) lastFrameTime = performance.now();
    },
    isPaused: () => paused,
    recenter: () => {
      camYaw = 0;
      camPitch = 0.02;
    },
    setScope: (id) => setScope(id, id !== 'hip'),
    toggleAds: () => setScopedState(!isScoped),
    triggerFireStart: () => {
      window.AimAudio.unlock();
      sprayHolding = true;
      fireShot(false);
    },
    triggerFireEnd: () => {
      sprayHolding = false;
    }
  };
})();
