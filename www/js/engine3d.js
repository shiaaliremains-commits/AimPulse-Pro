(function () {
  const PHASES_WARMUP = [
    { id: 'static', name: 'أهداف ثابتة', duration: 60 },
    { id: 'tracking', name: 'تتبّع الأهداف', duration: 60 },
    { id: 'flick', name: 'نقل الأيم', duration: 60 },
    { id: 'reaction', name: 'سرعة الاستجابة', duration: 60 },
    { id: 'recoil', name: 'التحكم بالتصويب', duration: 60 }
  ];

  const DRILL_NAMES = {
    warmup: 'تحمية 5 دقائق الذكية',
    static: 'تدريب الأيم — أهداف ثابتة',
    tracking: 'تدريب التتبّع المستمر',
    flick: 'تدريب الأيم — نقل التصويب',
    reaction: 'اختبار سرعة الاستجابة',
    recoil: 'التحكم بالتصويب والارتداد',
    senslab: 'اختبار مقارنة الحساسية'
  };

  let THREE = null, renderer = null, scene = null, camera = null, raycaster = null, hostEl = null;
  let animId = 0, running = false, paused = false, cfg = null, plan = [], phaseIdx = -1;
  let elapsed = 0, lastFrame = 0, lastAdapt = 0, lastShot = 0, sprayHold = false, sprayIdx = 0;
  let camYaw = 0, camPitch = 0.02, activeScope = 'hip', isScoped = false;
  let ptrId = null, prevX = 0, prevY = 0, movedDist = 0, gyroOn = false, lastGyro = 0;
  let targets = [], particles = [], rings = [], reactTimer = 0;
  let stats = null, adapt = null, onFinishCb = null;
  let fpsCount = 0, fpsTick = 0, liveFps = 60;
  let approachId = null, initDir = { x: 0, y: 0 }, hadApproach = false, crossed = false;

  async function ensureThree() {
    if (THREE) return THREE;
    try { THREE = await import('./lib/three.module.min.js'); }
    catch (e) { THREE = await import('https://cdn.jsdelivr.net/npm/three@0.172.0/build/three.module.min.js'); }
    return THREE;
  }

  function makeGridTex() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = '#080A10'; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = 'rgba(0, 217, 255, 0.12)'; g.lineWidth = 1.5;
    for (let i = 0; i <= 512; i += 64) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(16, 28);
    return tex;
  }

  function buildScene() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x080a10);
    scene.fog = new THREE.FogExp2(0x080a10, 0.013);
    camera = new THREE.PerspectiveCamera(74, (hostEl.clientWidth || 1) / (hostEl.clientHeight || 1), 0.1, 140);
    camera.rotation.order = 'YXZ'; camera.position.set(0, 1.7, 0);
    raycaster = new THREE.Raycaster();

    scene.add(new THREE.HemisphereLight(0xa5f3fc, 0x1e1b4b, 1.15));
    const dir = new THREE.DirectionalLight(0xffffff, 0.85); dir.position.set(5, 16, 8); scene.add(dir);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(54, 96), new THREE.MeshBasicMaterial({ map: makeGridTex() }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, -1.2, -32); scene.add(floor);

    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(54, 22), new THREE.MeshBasicMaterial({ color: 0x0c111d }));
    backWall.position.set(0, 9.5, -48); scene.add(backWall);

    const pGeo = new THREE.BoxGeometry(0.22, 12, 0.22);
    const lGeo = new THREE.BoxGeometry(44, 0.04, 0.06);
    const cMat = new THREE.MeshBasicMaterial({ color: 0x00d9ff, transparent: true, opacity: 0.45 });
    const vMat = new THREE.MeshBasicMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.45 });

    [-12, -22, -32, -42].forEach((z, i) => {
      const m = i % 2 === 0 ? cMat : vMat;
      const line = new THREE.Mesh(lGeo, m); line.position.set(0, -1.16, z); scene.add(line);
      const lp = new THREE.Mesh(pGeo, m); lp.position.set(-18, 4.8, z); scene.add(lp);
      const rp = new THREE.Mesh(pGeo, m); rp.position.set(18, 4.8, z); scene.add(rp);
    });

    particles = [];
    const pg = new THREE.OctahedronGeometry(0.1, 0);
    for (let i = 0; i < 48; i++) {
      const pm = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ color: 0x00d9ff, transparent: true, opacity: 1 }));
      pm.visible = false; scene.add(pm);
      particles.push({ mesh: pm, vx: 0, vy: 0, vz: 0, life: 0, max: 0.3 });
    }
    rings = [];
  }

  function spawnVfx(pos, isHead) {
    const prof = window.AimStorage.getActiveProfile();
    if (!prof.vfxEnabled) return;
    const hex = isHead ? 0xf59e0b : 0x00d9ff;
    let n = 0;
    for (const p of particles) {
      if (p.life <= 0 && n < 10) {
        p.mesh.position.copy(pos); p.mesh.material.color.setHex(hex); p.mesh.material.opacity = 1;
        p.mesh.visible = true;
        const th = Math.random() * Math.PI * 2, sp = 3 + Math.random() * 5;
        p.vx = Math.cos(th) * sp; p.vy = (Math.random() * 0.8 + 0.2) * sp; p.vz = Math.sin(th) * sp * 0.4;
        p.life = p.max = 0.28; n++;
      }
    }
    const rm = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.38, 28),
      new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
    );
    rm.position.copy(pos); rm.lookAt(camera.position); scene.add(rm);
    rings.push({ mesh: rm, life: 0.24, max: 0.24 });
  }

  function clearTargets() {
    for (const t of targets) {
      scene.remove(t.group);
      t.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    }
    targets = [];
  }

  function createDiscTarget(x, y, z, radius, accentHex) {
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const outer = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.94, radius * 1.12, 32),
      new THREE.MeshBasicMaterial({ color: 0x8b5cf6, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
    );
    group.add(outer);

    const bodyMat = new THREE.MeshBasicMaterial({ color: accentHex || 0x00d9ff, side: THREE.DoubleSide });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.86, 32), bodyMat);
    disc.userData = { hit: true, head: false };
    group.add(disc);

    const core = new THREE.Mesh(
      new THREE.CircleGeometry(radius * 0.34, 24),
      new THREE.MeshBasicMaterial({ color: 0xf4f7ff, side: THREE.DoubleSide })
    );
    core.position.z = 0.03;
    core.userData = { hit: true, head: true };
    group.add(core);

    scene.add(group);
    const obj = { id: 't_' + Math.random().toString(36).slice(2, 8), group, bodyMat, vx: 0, vy: 0, spawn: performance.now(), ttl: 0 };
    disc.userData.tid = obj.id; core.userData.tid = obj.id;
    targets.push(obj);
    return obj;
  }

  function createSilhouette(x, y, z, scale) {
    const group = new THREE.Group(); group.position.set(x, y, z);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.15 * scale, 1.5 * scale, 0.3 * scale), new THREE.MeshLambertMaterial({ color: 0x1b2230 }));
    torso.userData = { hit: true, head: false }; group.add(torso);

    const chestMat = new THREE.MeshBasicMaterial({ color: 0x00d9ff, side: THREE.DoubleSide });
    const chest = new THREE.Mesh(new THREE.RingGeometry(0.18 * scale, 0.42 * scale, 28), chestMat);
    chest.position.set(0, 0.1 * scale, 0.17 * scale); chest.userData = { hit: true, head: false }; group.add(chest);

    const head = new THREE.Mesh(new THREE.CircleGeometry(0.34 * scale, 24), new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide }));
    head.position.set(0, 1.12 * scale, 0.12 * scale); head.userData = { hit: true, head: true }; group.add(head);

    scene.add(group);
    const obj = { id: 't_' + Math.random().toString(36).slice(2, 8), group, bodyMat: chestMat, vx: 0, vy: 0, spawn: performance.now(), ttl: 0 };
    torso.userData.tid = obj.id; chest.userData.tid = obj.id; head.userData.tid = obj.id;
    targets.push(obj);
    return obj;
  }

  function randPos(sx, sy, minZ, maxZ) {
    return { x: (Math.random() * 2 - 1) * sx, y: 1.2 + Math.random() * sy, z: -(minZ + Math.random() * (maxZ - minZ)) };
  }

  function anglesTo(pos) {
    const dx = pos.x - camera.position.x, dy = pos.y - camera.position.y, dz = pos.z - camera.position.z;
    return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
  }

  function trackApproach(t) {
    if (!t) return;
    approachId = t.id; hadApproach = true; crossed = false;
    const a = anglesTo(t.group.position);
    initDir = { x: a.yaw - camYaw, y: a.pitch - camPitch };
  }

  function populatePhase(pid) {
    clearTargets(); reactTimer = 0;
    const ts = adapt.targetScale;
    if (pid === 'static') {
      const sp = adapt.microMode ? 4.2 : 8.2;
      for (let i = 0; i < 3; i++) {
        const p = randPos(sp, 2.7, 20, 34);
        createDiscTarget(p.x, p.y, p.z, (0.52 + (i % 3) * 0.16) * ts, 0x00d9ff);
      }
      trackApproach(targets[0]);
    } else if (pid === 'tracking') {
      const t = createDiscTarget(0, 2.2, -24, 0.78 * ts, 0x00d9ff);
      t.vx = 4.6 * adapt.speedScale; t.vy = adapt.tier >= 3 ? 1.1 : 0;
    } else if (pid === 'flick') {
      const sp = adapt.microMode ? 4.8 : 9.6, s = Math.random() > 0.5 ? 1 : -1;
      const t1 = createDiscTarget(s * sp * 0.75, 1.5 + Math.random() * 2.1, -24, 0.7 * ts, 0x8b5cf6);
      createDiscTarget(-s * sp * 0.75, 1.5 + Math.random() * 2.1, -24, 0.7 * ts, 0x00d9ff);
      trackApproach(t1);
    } else if (pid === 'reaction') {
      reactTimer = 0.5 + Math.random() * 0.85;
    } else if (pid === 'recoil') {
      createSilhouette(0, 1.65, -26, Math.max(0.84, ts));
      if (!isScoped && activeScope === 'hip') setScope('reddot', true);
      else setScoped(true);
    }
  }

  function respawn(pid, prevPos) {
    const ts = adapt.targetScale;
    if (pid === 'static') {
      const p = randPos(adapt.microMode ? 4.2 : 8.4, 2.7, 20, 34);
      if (prevPos && Math.hypot(p.x - prevPos.x, p.y - prevPos.y) < 1.7) p.x = -p.x;
      trackApproach(createDiscTarget(p.x, p.y, p.z, (0.48 + Math.random() * 0.34) * ts, 0x00d9ff));
    } else if (pid === 'flick') {
      const sp = adapt.microMode ? 4.6 : 10, s = prevPos && prevPos.x >= 0 ? -1 : 1;
      trackApproach(createDiscTarget(s * (sp * 0.45 + Math.random() * sp * 0.55), 1.25 + Math.random() * 2.7, -(21 + Math.random() * 8), 0.68 * ts, s > 0 ? 0x00d9ff : 0x8b5cf6));
    } else if (pid === 'reaction') {
      reactTimer = 0.42 + Math.random() * 0.9;
    }
  }

  function getSens() {
    return (cfg && cfg.sensOverride) || window.AimStorage.getActiveProfile().sens;
  }

  function getFov() {
    if (!isScoped) return 74;
    const sc = window.AimStorage.SCOPES.find((s) => s.id === activeScope);
    return sc ? sc.fov : 56;
  }

  function touchRadPerPx(dx, dy) {
    const prof = window.AimStorage.getActiveProfile();
    const sens = getSens();
    const key = isScoped ? activeScope : 'hip';
    const tbl = sprayHold ? (sens.firing || sens.camera) : sens.camera;
    const val = (tbl && tbl[key]) || 90;
    let accel = 1;
    if (prof.rotationMode === 'accel') {
      const spd = Math.hypot(dx, dy);
      accel = Math.min(1.75, 0.85 + spd * 0.018);
    }
    return (val / 100) * 0.0041 * (getFov() / 74) * accel;
  }

  function gyroScale() {
    const prof = window.AimStorage.getActiveProfile();
    if (prof.gyroMode === 'off' || (prof.gyroMode === 'ads' && !isScoped)) return 0;
    const sens = getSens();
    const key = isScoped ? activeScope : 'hip';
    const tbl = sprayHold ? (sens.gyroFiring || sens.gyro) : sens.gyro;
    const val = (tbl && tbl[key]) || 95;
    return (val / 200) * (Math.PI / 180) * Math.max(0.22, getFov() / 74);
  }

  function setScope(id, autoAds) {
    activeScope = id;
    if (id === 'hip') isScoped = false;
    else if (autoAds) isScoped = true;
    syncScopeUi();
  }

  function setScoped(v) {
    if (v && activeScope === 'hip') activeScope = 'reddot';
    isScoped = !!v; syncScopeUi();
  }

  function syncScopeUi() {
    const ab = document.getElementById('btn-ads');
    const vg = document.getElementById('scope-vignette');
    if (ab) ab.classList.toggle('active', isScoped);
    if (vg) vg.classList.toggle('scoped', isScoped && activeScope !== 'hip');
    document.querySelectorAll('.scope-chip').forEach((el) => el.classList.toggle('active', el.dataset.scope === activeScope));
  }

  function showNotice(txt) {
    const el = document.getElementById('adaptive-banner');
    if (!el) return;
    el.textContent = txt; el.classList.add('show');
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 2500);
  }

  function showHitUi(isHead, txt) {
    const hm = document.getElementById('hitmarker-x'), pop = document.getElementById('hit-popup');
    if (hm) {
      hm.classList.remove('show', 'head'); void hm.offsetWidth;
      hm.classList.add('show'); if (isHead) hm.classList.add('head');
      clearTimeout(hm._t); hm._t = setTimeout(() => hm.classList.remove('show', 'head'), 130);
    }
    if (pop && txt) {
      pop.textContent = txt; pop.style.color = isHead ? '#F59E0B' : '#00D9FF';
      pop.classList.remove('pop'); void pop.offsetWidth; pop.classList.add('pop');
    }
  }

  function showMissUi() {
    const ch = document.getElementById('crosshair-svg'), mr = document.getElementById('miss-ring');
    if (ch) {
      ch.classList.add('miss-flash');
      clearTimeout(ch._mt); ch._mt = setTimeout(() => ch.classList.remove('miss-flash'), 160);
    }
    if (mr) {
      mr.classList.remove('show'); void mr.offsetWidth; mr.classList.add('show');
    }
  }

  function curPhaseId() { return plan[phaseIdx] ? plan[phaseIdx].id : 'static'; }

  function recordShot(pid, hit, head, ms) {
    const ps = stats.phases[pid]; if (!ps) return;
    ps.shots++; stats.totalShots++;
    if (hit) {
      ps.hits++; stats.totalHits++; if (head) stats.headshots++;
      stats.score += head ? 150 : 100;
      if (ms > 0 && ms < 5000) { ps.reactions.push(ms); stats.reactions.push(ms); }
    } else { ps.misses++; stats.totalMisses++; }
  }

  function fireShot(isSpray) {
    if (!running || paused) return;
    const now = performance.now();
    if (now - lastShot < (isSpray ? 95 : 85)) return;
    lastShot = now;
    const pid = curPhaseId();
    window.AimAudio.shot();

    raycaster.setFromCamera({ x: 0, y: 0 }, camera);
    const meshes = [];
    for (const t of targets) t.group.traverse((c) => { if (c.isMesh && c.userData.hit) meshes.push(c); });
    const hits = raycaster.intersectObjects(meshes, false);

    if (pid === 'recoil') {
      sprayIdx++;
      camPitch = Math.min(0.82, camPitch + 0.0115 * adapt.recoilScale * (isScoped ? 1.12 : 0.85));
      camYaw += (Math.sin(sprayIdx * 0.7) * 0.004 + (Math.random() - 0.5) * 0.003) * adapt.recoilScale;
    }

    const ch = document.getElementById('crosshair-svg');
    if (ch) { ch.style.transform = 'scale(1.16)'; clearTimeout(ch._t); ch._t = setTimeout(() => { ch.style.transform = 'scale(1)'; }, 65); }

    if (hits.length > 0) {
      const obj = hits[0].object, tid = obj.userData.tid, isHead = !!obj.userData.head;
      const idx = targets.findIndex((t) => t.id === tid), t = targets[idx];
      const ms = t ? Math.round(now - t.spawn) : 0;
      if (t && approachId === t.id && crossed) { stats.overshoots++; adapt.wOvershoot++; }

      if (pid === 'recoil') {
        stats.recoilTotal++; stats.recoilOn++; recordShot(pid, true, isHead, 0);
        spawnVfx(hits[0].point, isHead); window.AimAudio.hit(isHead); showHitUi(isHead, isHead ? 'HEAD +150' : '+100');
      } else if (pid === 'tracking') {
        spawnVfx(hits[0].point, isHead); window.AimAudio.hit(isHead); showHitUi(isHead, 'LOCK');
      } else if (t) {
        recordShot(pid, true, isHead, ms); adapt.wHits++; adapt.wShots++; if (ms > 0) adapt.wReact.push(ms);
        const pos = t.group.position.clone();
        spawnVfx(hits[0].point, isHead); window.AimAudio.hit(isHead);
        showHitUi(isHead, (isHead ? 'HEAD ' : '') + ms + 'ms');
        scene.remove(t.group); targets.splice(idx, 1); respawn(pid, pos);
      }
    } else {
      if (pid === 'recoil') { stats.recoilTotal++; recordShot(pid, false, false, 0); }
      else if (pid !== 'tracking') {
        recordShot(pid, false, false, 0); adapt.wShots++;
        if (targets[0] && hadApproach && !crossed) { stats.undershoots++; adapt.wUndershoot++; }
      }
      window.AimAudio.miss(); showMissUi();
    }
  }

  function evaluateAdapt() {
    const pid = curPhaseId(), acc = adapt.wShots > 0 ? (adapt.wHits / adapt.wShots) * 100 : null;
    const avg = adapt.wReact.length ? adapt.wReact.reduce((a, b) => a + b, 0) / adapt.wReact.length : 0;
    let msg = '';
    if (pid === 'tracking') {
      const tp = adapt.wTrackFrames > 0 ? (adapt.wTrackOn / adapt.wTrackFrames) * 100 : 50;
      if (tp > 78 && adapt.speedScale < 1.45) { adapt.speedScale += 0.12; adapt.targetScale = Math.max(0.72, adapt.targetScale - 0.06); adapt.tier = Math.min(5, adapt.tier + 1); msg = 'تتبّع قوي — رفع سرعة الهدف'; }
      else if (tp < 40) { adapt.speedScale = Math.max(0.68, adapt.speedScale - 0.14); adapt.targetScale = Math.min(1.3, adapt.targetScale + 0.1); adapt.tier = Math.max(1, adapt.tier - 1); msg = 'تسهيل المسار لتحسين التتبّع السلس'; }
    } else if (pid === 'recoil') {
      const rp = stats.recoilTotal > 0 ? (stats.recoilOn / stats.recoilTotal) * 100 : 50;
      if (rp > 78) { adapt.recoilScale = Math.min(1.36, adapt.recoilScale + 0.1); msg = 'ثبات ممتاز — زيادة تحدي الارتداد'; }
      else if (rp < 42) { adapt.recoilScale = Math.max(0.7, adapt.recoilScale - 0.12); msg = 'تخفيف الارتداد لتثبيت السحب للأسفل'; }
    } else if (acc !== null) {
      if (adapt.wOvershoot >= 2) { adapt.microMode = true; msg = 'تصحيح تجاوز الهدف بالحركة القصيرة'; }
      else if (acc >= 85 && (avg === 0 || avg < 620)) { adapt.microMode = false; adapt.targetScale = Math.max(0.66, adapt.targetScale - 0.08); adapt.tier = Math.min(5, adapt.tier + 1); msg = 'دقة عالية — تصغير الأهداف تدريجياً'; }
      else if (acc < 50) { adapt.targetScale = Math.min(1.32, adapt.targetScale + 0.12); adapt.tier = Math.max(1, adapt.tier - 1); msg = 'تخفيف الصعوبة للحفاظ على الدقة'; }
      else if (avg > 860 || adapt.wUndershoot >= 3) { adapt.microMode = false; msg = 'ركّز على سرعة نقل الأيم'; }
    }
    if (msg) showNotice(msg);
    adapt.wHits = adapt.wShots = adapt.wOvershoot = adapt.wUndershoot = adapt.wTrackFrames = adapt.wTrackOn = 0; adapt.wReact = [];
  }

  function stepWorld(dt, now) {
    const pid = curPhaseId();
    if (pid === 'reaction') {
      if (!targets.length) {
        reactTimer -= dt;
        if (reactTimer <= 0) {
          const p = randPos(7.5, 2.5, 20, 32);
          const t = createDiscTarget(p.x, p.y, p.z, 0.68 * adapt.targetScale, 0xf43f5e);
          t.ttl = Math.max(1.25, 2.15 - adapt.tier * 0.15); trackApproach(t); window.AimAudio.click();
        }
      } else if ((now - targets[0].spawn) / 1000 > targets[0].ttl) {
        recordShot('reaction', false, false, 0); scene.remove(targets[0].group); targets.shift(); reactTimer = 0.45 + Math.random() * 0.7;
      }
    }
    if (pid === 'tracking' && targets[0]) {
      const t = targets[0]; t.group.position.x += t.vx * dt;
      if (t.group.position.x > 8.5 || t.group.position.x < -8.5) { t.vx = -t.vx; t.group.position.x = Math.max(-8.5, Math.min(8.5, t.group.position.x)); }
      if (t.vy) t.group.position.y = 2.2 + Math.sin(now * 0.0022) * 0.85;
    }
    if (pid === 'recoil' && targets[0] && adapt.tier >= 3) targets[0].group.position.x = Math.sin(now * 0.0012) * 2.1;

    raycaster.setFromCamera({ x: 0, y: 0 }, camera);
    const meshes = [];
    for (const t of targets) t.group.traverse((c) => { if (c.isMesh && c.userData.hit) meshes.push(c); });
    const locked = raycaster.intersectObjects(meshes, false).length > 0;
    const ch = document.getElementById('crosshair-svg');
    if (ch) ch.classList.toggle('locked', locked);

    if (pid === 'tracking') {
      stats.trackTotal++; adapt.wTrackFrames++;
      if (locked) { stats.trackOn++; adapt.wTrackOn++; stats.score += Math.round(dt * 120); }
      if (targets[0]) targets[0].bodyMat.color.setHex(locked ? 0x10b981 : 0x00d9ff);
    }

    if (window.AimStorage.getActiveProfile().hudFireMode === 'autofire' && locked && pid !== 'recoil') fireShot(false);

    if (approachId) {
      const t = targets.find((x) => x.id === approachId);
      if (t) {
        const a = anglesTo(t.group.position), dx = a.yaw - camYaw, dy = a.pitch - camPitch;
        if (dx * initDir.x + dy * initDir.y < 0 && Math.hypot(dx, dy) > 0.032) crossed = true;
      }
    }

    const al = document.getElementById('arrow-left'), ar = document.getElementById('arrow-right');
    if (targets[0] && al && ar) {
      const dy = anglesTo(targets[0].group.position).yaw - camYaw;
      const half = ((camera.fov * camera.aspect) * Math.PI / 180) * 0.42;
      ar.classList.toggle('show', dy < -half); al.classList.toggle('show', dy > half);
    } else if (al && ar) { al.classList.remove('show'); ar.classList.remove('show'); }

    for (const p of particles) {
      if (p.life > 0) {
        p.life -= dt; p.vy -= 9 * dt;
        p.mesh.position.x += p.vx * dt; p.mesh.position.y += p.vy * dt; p.mesh.position.z += p.vz * dt;
        p.mesh.material.opacity = Math.max(0, p.life / p.max);
        if (p.life <= 0) p.mesh.visible = false;
      }
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i]; r.life -= dt; const pr = 1 - Math.max(0, r.life / r.max);
      r.mesh.scale.setScalar(1 + pr * 2.1); r.mesh.material.opacity = Math.max(0, 1 - pr);
      if (r.life <= 0) { scene.remove(r.mesh); r.mesh.geometry.dispose(); r.mesh.material.dispose(); rings.splice(i, 1); }
    }
  }

  function fmt(sec) { const s = Math.max(0, Math.ceil(sec)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }
  function totalDur() { return plan.reduce((a, b) => a + b.duration, 0); }

  function updateHud(tot) {
    const ph = plan[phaseIdx] || plan[0];
    const acc = stats.totalShots > 0 ? Math.round((stats.totalHits / stats.totalShots) * 100) : (stats.trackTotal > 0 ? Math.round((stats.trackOn / stats.trackTotal) * 100) : 100);
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    set('hud-timer', fmt(tot - elapsed));
    set('hud-drill-name', ph ? ph.name : '');
    set('hud-acc', acc + '%');
    set('hud-score', String(stats.score));
    set('hud-progress-pct', Math.min(100, Math.round((elapsed / tot) * 100)) + '%');
    set('hud-fps', liveFps + ' FPS');

    const fills = document.querySelectorAll('.hud-progress-fill');
    let accT = 0;
    plan.forEach((p, idx) => {
      const f = fills[idx]; if (!f) return;
      const end = accT + p.duration;
      f.style.width = (elapsed >= end ? 100 : elapsed > accT ? ((elapsed - accT) / p.duration) * 100 : 0).toFixed(1) + '%';
      accT = end;
    });
  }

  function checkPhase() {
    let acc = 0, idx = 0;
    for (let i = 0; i < plan.length; i++) { acc += plan[i].duration; idx = i; if (elapsed < acc) break; }
    if (idx !== phaseIdx) {
      phaseIdx = idx; sprayIdx = 0; populatePhase(plan[phaseIdx].id);
      if (phaseIdx > 0) { window.AimAudio.phaseSwitch(); showNotice('المرحلة التالية: ' + plan[phaseIdx].name); }
    }
  }

  function loop(now) {
    if (!running) return;
    animId = requestAnimationFrame(loop);
    fpsCount++;
    if (now - fpsTick >= 500) { liveFps = Math.round((fpsCount * 1000) / (now - fpsTick)); fpsCount = 0; fpsTick = now; }
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000)); lastFrame = now;

    if (!paused) {
      elapsed += dt; const tot = totalDur();
      if (elapsed >= tot) { finish(); return; }
      checkPhase();
      const fov = getFov();
      if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 16); camera.updateProjectionMatrix(); }
      camYaw = Math.max(-1.05, Math.min(1.05, camYaw)); camPitch = Math.max(-0.55, Math.min(0.75, camPitch));
      camera.rotation.y = camYaw; camera.rotation.x = camPitch;
      if (sprayHold && curPhaseId() === 'recoil') fireShot(true);
      stepWorld(dt, now);
      if (elapsed - lastAdapt >= 10) { lastAdapt = elapsed; evaluateAdapt(); }
      updateHud(tot);
    }
    renderer.render(scene, camera);
  }

  function buildReport() {
    const acc = stats.totalShots > 0 ? Math.round((stats.totalHits / stats.totalShots) * 100) : (stats.trackTotal > 0 ? Math.round((stats.trackOn / stats.trackTotal) * 100) : 0);
    const avgMs = stats.reactions.length ? Math.round(stats.reactions.reduce((a, b) => a + b, 0) / stats.reactions.length) : 0;
    const trackPct = stats.trackTotal > 0 ? Math.round((stats.trackOn / stats.trackTotal) * 100) : null;
    const recPct = stats.recoilTotal > 0 ? Math.round((stats.recoilOn / stats.recoilTotal) * 100) : null;

    const phases = plan.map((p) => {
      const ps = stats.phases[p.id];
      const sc = p.id === 'tracking' ? (trackPct || 0) : p.id === 'recoil' ? (recPct || 0) : (ps && ps.shots ? Math.round((ps.hits / ps.shots) * 100) : 0);
      return { id: p.id, name: p.name, scorePct: sc };
    });
    const sorted = [...phases].sort((a, b) => b.scorePct - a.scorePct);
    const overRate = stats.totalShots > 0 ? Math.round((stats.overshoots / stats.totalShots) * 100) : 0;

    let nextFocus = sorted[sorted.length - 1] ? sorted[sorted.length - 1].id : 'static';
    let reason = sorted[sorted.length - 1] ? 'ركّز على "' + sorted[sorted.length - 1].name + '" (' + sorted[sorted.length - 1].scorePct + '%) في الجلسة القادمة.' : '';
    if (overRate >= 22) { nextFocus = 'flick'; reason = 'تجاوز الهدف بنسبة ' + overRate + '% — ركّز على نقل الأيم بحركة قصيرة مضبوطة.'; }
    else if (trackPct !== null && trackPct < 55) { nextFocus = 'tracking'; reason = 'نتيجة التتبّع ' + trackPct + '% — خصص تركيزاً للتتبّع السلس.'; }
    else if (recPct !== null && recPct < 55) { nextFocus = 'recoil'; reason = 'نسبة تثبيت الارتداد ' + recPct + '% — تمرّن على السحب التدريجي للأسفل.'; }
    else if (avgMs > 620) { nextFocus = 'reaction'; reason = 'متوسط الاستجابة ' + avgMs + 'ms — تمرين سرعة الاستجابة سيرفع ردة فعلك.'; }

    const st = window.AimStorage.getState();
    st.adaptive = Object.assign({}, st.adaptive, {
      targetScale: Number(adapt.targetScale.toFixed(2)), speedScale: Number(adapt.speedScale.toFixed(2)),
      recoilScale: Number(adapt.recoilScale.toFixed(2)), tier: adapt.tier, microMode: adapt.microMode, recommendedDrill: nextFocus
    });
    window.AimStorage.saveState();

    return {
      id: 's_' + Date.now(), timestamp: Date.now(), mode: cfg.mode, title: DRILL_NAMES[cfg.mode] || 'جلسة تدريب',
      durationSec: Math.round(elapsed), score: stats.score, accuracyPct: acc, avgReactionMs: avgMs,
      hits: stats.totalHits, misses: stats.totalMisses, headshots: stats.headshots,
      trackingPct: trackPct, recoilPct: recPct, overshootRate: overRate,
      bestDrill: sorted[0] || null, weakestDrill: sorted[sorted.length - 1] || null,
      nextFocus, nextFocusName: (PHASES_WARMUP.find((x) => x.id === nextFocus) || { name: 'أهداف ثابتة' }).name,
      nextFocusReason: reason, phaseSummaries: phases
    };
  }

  function finish() {
    running = false; cancelAnimationFrame(animId); sprayHold = false; window.AimAudio.complete();
    const rep = buildReport();
    if (cfg.mode !== 'senslab') window.AimStorage.addSessionResult(rep);
    if (typeof onFinishCb === 'function') onFinishCb(rep);
  }

  function onResize() {
    if (!renderer || !camera || !hostEl) return;
    const w = hostEl.clientWidth || window.innerWidth, h = hostEl.clientHeight || window.innerHeight;
    if (w > 0 && h > 0) { camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h, false); }
  }

  function onGyro(e) {
    if (!running || paused || !e.rotationRate) return;
    const sc = gyroScale(); if (sc <= 0) return;
    const now = performance.now(), dt = lastGyro ? Math.min(0.05, (now - lastGyro) / 1000) : 0.016; lastGyro = now;
    const r = e.rotationRate, a = r.alpha || 0, b = r.beta || 0;
    const ang = (screen.orientation && typeof screen.orientation.angle === 'number') ? screen.orientation.angle : (window.orientation || 0);
    let yr = a, pr = b;
    if (ang === 90) { pr = -b; yr = a; }
    else if (ang === -90 || ang === 270) { pr = b; yr = -a; }
    else if (ang === 180) { pr = -a; yr = -b; }
    else { pr = a; yr = b; }
    const p = window.AimStorage.getActiveProfile();
    if (p.gyroInvertX) yr = -yr;
    if (p.gyroInvertY) pr = -pr;
    if (Math.abs(yr) > 0.35 || Math.abs(pr) > 0.35) { camYaw += yr * dt * sc; camPitch += pr * dt * sc; }
  }

  function bindTouch() {
    if (!hostEl || hostEl._bound) return; hostEl._bound = true;
    hostEl.addEventListener('pointerdown', (e) => {
      if (!running || paused || (e.target !== renderer.domElement && e.target !== hostEl)) return;
      window.AimAudio.unlock();
      if (ptrId === null) { ptrId = e.pointerId; prevX = e.clientX; prevY = e.clientY; movedDist = 0; try { hostEl.setPointerCapture(e.pointerId); } catch (er) {} }
    });
    hostEl.addEventListener('pointermove', (e) => {
      if (!running || paused || e.pointerId !== ptrId) return;
      const dx = e.clientX - prevX, dy = e.clientY - prevY; prevX = e.clientX; prevY = e.clientY; movedDist += Math.hypot(dx, dy);
      const rad = touchRadPerPx(dx, dy); camYaw -= dx * rad; camPitch -= dy * rad;
    });
    const end = (e) => {
      if (e.pointerId !== ptrId) return;
      if (movedDist < 12 && window.AimStorage.getActiveProfile().hudFireMode === 'both') fireShot(false);
      ptrId = null;
    };
    hostEl.addEventListener('pointerup', end); hostEl.addEventListener('pointercancel', end);
  }

  async function initRenderer(el) {
    hostEl = el; await ensureThree();
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      hostEl.innerHTML = ''; hostEl.appendChild(renderer.domElement);
      window.addEventListener('resize', onResize);
      window.addEventListener('orientationchange', () => setTimeout(onResize, 120));
    }
    buildScene(); onResize(); bindTouch();
    if (!gyroOn && typeof window.DeviceMotionEvent !== 'undefined') { window.addEventListener('devicemotion', onGyro); gyroOn = true; }
  }

  function countdown(sec, lbl, cb) {
    const m = document.getElementById('countdown-modal'), n = document.getElementById('countdown-num'), s = document.getElementById('countdown-sub');
    if (!m || !n || !s) { cb(); return; }
    m.classList.remove('hidden'); s.textContent = lbl; let c = sec; n.textContent = String(c); window.AimAudio.countdown(false);
    const iv = setInterval(() => {
      c--;
      if (c > 0) { n.textContent = String(c); window.AimAudio.countdown(false); }
      else { clearInterval(iv); n.textContent = 'ابدأ'; window.AimAudio.countdown(true); setTimeout(() => { m.classList.add('hidden'); cb(); }, 350); }
    }, 750);
  }

  async function startSession(config, cbs) {
    cfg = config || { mode: 'warmup' }; onFinishCb = cbs && cbs.onFinish;
    await initRenderer(document.getElementById('arena-canvas-host'));
    const st = window.AimStorage.getState(), prof = window.AimStorage.getActiveProfile();
    adapt = Object.assign({}, st.adaptive, { wHits: 0, wShots: 0, wReact: [], wOvershoot: 0, wUndershoot: 0, wTrackFrames: 0, wTrackOn: 0 });
    if (prof.weakness === 'overshoot') adapt.microMode = true;

    plan = cfg.mode === 'warmup' ? PHASES_WARMUP.map((p) => Object.assign({}, p)) :
           cfg.mode === 'senslab' ? [{ id: 'flick', name: 'اختبار النقل', duration: 10 }, { id: 'tracking', name: 'اختبار التتبّع', duration: 10 }, { id: 'recoil', name: 'اختبار الارتداد', duration: 10 }] :
           [Object.assign({}, PHASES_WARMUP.find((p) => p.id === cfg.mode) || PHASES_WARMUP[0], { duration: 60 })];

    stats = {
      score: 0, totalShots: 0, totalHits: 0, totalMisses: 0, headshots: 0, reactions: [],
      overshoots: 0, undershoots: 0, trackTotal: 0, trackOn: 0, recoilTotal: 0, recoilOn: 0,
      phases: { static: { shots: 0, hits: 0, misses: 0, reactions: [] }, tracking: { shots: 0, hits: 0, misses: 0, reactions: [] }, flick: { shots: 0, hits: 0, misses: 0, reactions: [] }, reaction: { shots: 0, hits: 0, misses: 0, reactions: [] }, recoil: { shots: 0, hits: 0, misses: 0, reactions: [] } }
    };

    camYaw = 0; camPitch = 0.02; elapsed = 0; lastAdapt = 0; phaseIdx = -1; paused = true; running = true; sprayHold = false;
    setScope(cfg.forceScope || 'hip', !!(cfg.forceScope && cfg.forceScope !== 'hip'));

    // Position HUD buttons matching player's Claw / Thumb setup
    const fb = document.getElementById('btn-fire'), ab = document.getElementById('btn-ads');
    if (fb && ab) {
      fb.className = 'fire-btn ' + (Number(prof.fingers) < 3 ? 'left-thumb' : (prof.clawLayout === 'right-claw' ? 'right-claw' : 'left-claw'));
      ab.className = 'ads-btn' + (Number(prof.fingers) < 3 ? ' bottom-right' : '');
    }

    lastFrame = fpsTick = performance.now(); fpsCount = 0;
    checkPhase(); updateHud(totalDur()); renderer.render(scene, camera);
    cancelAnimationFrame(animId); animId = requestAnimationFrame(loop);
    countdown(3, DRILL_NAMES[cfg.mode] || 'استعد', () => { paused = false; lastFrame = performance.now(); lastGyro = 0; });
  }

  window.AimEngine3D = {
    startSession,
    stopSession: () => { running = false; paused = false; sprayHold = false; cancelAnimationFrame(animId); clearTargets(); },
    setPaused: (v) => { paused = !!v; if (!paused) lastFrame = performance.now(); },
    recenter: () => { camYaw = 0; camPitch = 0.02; },
    setScope: (id) => setScope(id, id !== 'hip'),
    toggleAds: () => setScoped(!isScoped),
    triggerFireStart: () => { window.AimAudio.unlock(); sprayHold = true; fireShot(false); },
    triggerFireEnd: () => { sprayHold = false; }
  };
})();
