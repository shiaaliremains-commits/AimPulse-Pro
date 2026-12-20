(function () {
  const WEAKNESS = { slow: 'بطء التصويب', overshoot: 'تجاوز الهدف', tracking: 'ضعف التتبّع', recoil: 'التحكم بالارتداد' };
  const GAMES = { codm: 'COD Mobile', pubg: 'PUBG Mobile', other: 'أخرى' };

  const HOME_GRID = [
    { id: 'warmup', title: 'تحمية 5 دقائق', desc: 'جلسة ذكية شاملة قبل القيم', icon: 'flame', feat: true, go: () => launch('warmup') },
    { id: 'static', title: 'تدريب الأيم', desc: 'دقة وإصابة الأهداف الثابتة', icon: 'crosshair', go: () => launch('static') },
    { id: 'tracking', title: 'تدريب التتبّع', desc: 'ملاحقة مستمرة للأهداف المتحركة', icon: 'track', go: () => launch('tracking') },
    { id: 'reaction', title: 'سرعة الاستجابة', desc: 'إصابة أهداف مفاجئة بأقل ms', icon: 'bolt', go: () => launch('reaction') },
    { id: 'recoil', title: 'التحكم بالتصويب', desc: 'تثبيت السكوب ومقاومة الارتداد', icon: 'recoil', go: () => launch('recoil') },
    { id: 'senslab', title: 'اختبار الحساسية', desc: 'مقارنة إعدادات الحساسية بدقة', icon: 'sliders', go: () => openView('drills') },
    { id: 'history', title: 'سجل النتائج', desc: 'تطور الدقة والأرقام الشخصية', icon: 'chart', go: () => openView('history') },
    { id: 'settings', title: 'الإعدادات', desc: 'الملفات والحساسية والصوت', icon: 'gear', go: () => openView('settings') }
  ];

  const SOLO_DRILLS = [
    { id: 'static', title: 'أهداف ثابتة (60 ث)', desc: 'تصويب دقيق بأحجام متغيرة', icon: 'crosshair' },
    { id: 'tracking', title: 'تتبّع الأهداف (60 ث)', desc: 'إبقاء المؤشر على الهدف المتحرك', icon: 'track' },
    { id: 'flick', title: 'نقل الأيم السريع (60 ث)', desc: 'انتقال سريع بين زوايا متباعدة', icon: 'flick' },
    { id: 'reaction', title: 'سرعة الاستجابة (60 ث)', desc: 'ردة فعل فورية للأهداف المفاجئة', icon: 'bolt' },
    { id: 'recoil', title: 'التحكم بالارتداد (60 ث)', desc: 'محاكاة السحب للأسفل أثناء الرش', icon: 'recoil' }
  ];

  let obStep = 1, lastReport = null, activeSensTab = 'camera';

  function renderHome() {
    const p = window.AimStorage.getActiveProfile(), hist = window.AimStorage.getState().history;
    document.getElementById('brand-subtitle').textContent = p.name + ' · ' + p.fingers + ' أصابع · ' + p.fpsTarget + ' FPS';

    document.getElementById('hero-profile-tags').innerHTML =
      '<span class="tag-chip accent">' + (GAMES[p.game] || p.game) + '</span>' +
      '<span class="tag-chip">' + p.fingers + ' أصابع</span>' +
      '<span class="tag-chip">' + (p.rotationMode === 'fixed' ? 'سرعة ثابتة' : 'تسارع') + '</span>' +
      '<span class="tag-chip">التركيز: ' + (WEAKNESS[p.weakness] || '') + '</span>';

    const last = hist[0] || null;
    document.getElementById('last-stats-grid').innerHTML =
      '<div class="stat-mini"><span>دقة آخر جلسة</span><strong>' + (last ? last.accuracyPct + '%' : '—') + '</strong></div>' +
      '<div class="stat-mini"><span>سرعة الاستجابة</span><strong>' + (last && last.avgReactionMs ? last.avgReactionMs + ' ms' : '—') + '</strong></div>' +
      '<div class="stat-mini"><span>نتيجة التتبّع</span><strong>' + (last && last.trackingPct !== null ? last.trackingPct + '%' : '—') + '</strong></div>';

    const grid = document.getElementById('sections-grid'); grid.innerHTML = '';
    HOME_GRID.forEach((c, idx) => {
      const b = document.createElement('button'); b.type = 'button';
      b.className = 'drill-card' + (c.feat ? ' featured' : '');
      b.style.animationDelay = (idx * 0.03) + 's';
      b.innerHTML = '<div class="drill-icon">' + window.AimUI.ICONS[c.icon] + '</div><div><h3>' + c.title + '</h3><p>' + c.desc + '</p></div>';
      b.onclick = () => { window.AimAudio.click(); c.go(); };
      grid.appendChild(b);
    });
  }

  function renderDrillsView() {
    const host = document.getElementById('drills-list-grid'); host.innerHTML = '';
    SOLO_DRILLS.forEach((d, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'drill-card';
      b.style.animationDelay = (i * 0.04) + 's';
      b.innerHTML = '<div class="drill-icon">' + window.AimUI.ICONS[d.icon] + '</div><div><h3>' + d.title + '</h3><p>' + d.desc + '</p></div>';
      b.onclick = () => { window.AimAudio.click(); launch(d.id); };
      host.appendChild(b);
    });
    renderSensLab();
  }

  function renderSensLab() {
    const st = window.AimStorage.getState(), lab = st.sensLab, p = window.AimStorage.getActiveProfile();
    window.AimUI.createCustomSelect(
      document.getElementById('lab-scope-select'),
      window.AimStorage.SCOPES.map((s) => ({ value: s.id, label: s.label })),
      lab.activeScope,
      (v) => { lab.activeScope = v; window.AimStorage.saveState(); renderSensLab(); }
    );

    const grid = document.getElementById('lab-presets-grid'); grid.innerHTML = '';
    const resList = lab.results.filter((r) => r.scope === lab.activeScope);
    const best = resList.length ? [...resList].sort((a, b) => b.score - a.score)[0] : null;

    lab.presets.forEach((pr) => {
      const cv = Math.round((p.sens.camera[lab.activeScope] || 90) * pr.mult);
      const fv = Math.round((p.sens.firing[lab.activeScope] || 90) * pr.mult);
      const gv = Math.round((p.sens.gyro[lab.activeScope] || 95) * pr.mult);
      const r = resList.find((x) => x.presetId === pr.id);
      const win = best && r && best.presetId === pr.id;
      const card = document.createElement('div'); card.className = 'lab-card' + (win ? ' winner' : '');
      card.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;"><strong>' + pr.name + '</strong>' +
        (win ? '<span class="tag-chip accent" style="border-color:var(--emerald);color:var(--emerald);">الأفضل لك</span>' : '') + '</div>' +
        '<div class="lab-line"><span>كاميرا: <strong>' + cv + '</strong></span><span>إطلاق: <strong>' + fv + '</strong></span><span>جايرو: <strong>' + gv + '</strong></span></div>' +
        (r ? '<div class="lab-line"><span>الدقة: <strong>' + r.accuracyPct + '%</strong></span><span>الاستجابة: <strong>' + (r.avgReactionMs || '—') + 'ms</strong></span><span>تتبّع: <strong>' + r.trackingPct + '%</strong></span></div>'
           : '<div class="sub-note">لم يُختبر بعد على هذا السكوب.</div>') +
        '<button type="button" class="tac-btn tac-secondary" style="width:100%;">اختبار 30 ثانية</button>';

      card.querySelector('button').onclick = () => {
        window.AimAudio.click();
        const scaled = { camera: {}, firing: {}, gyro: {}, gyroFiring: {} };
        window.AimStorage.SCOPES.forEach((sc) => {
          scaled.camera[sc.id] = Math.round((p.sens.camera[sc.id] || 90) * pr.mult);
          scaled.firing[sc.id] = Math.round((p.sens.firing[sc.id] || 90) * pr.mult);
          scaled.gyro[sc.id] = Math.round((p.sens.gyro[sc.id] || 95) * pr.mult);
          scaled.gyroFiring[sc.id] = Math.round((p.sens.gyroFiring[sc.id] || 95) * pr.mult);
        });
        launch('senslab', { preset: pr, scope: lab.activeScope, forceScope: lab.activeScope, sensOverride: scaled });
      };
      grid.appendChild(card);
    });
  }

  function renderReport() {
    const host = document.getElementById('report-content');
    if (!lastReport) { host.innerHTML = '<div class="panel">لا توجد جلسة مكتملة بعد.</div>'; return; }
    const r = lastReport, hist = window.AimStorage.getState().history;
    const prev = hist.find((x) => x.id !== r.id && x.mode === r.mode) || hist.find((x) => x.id !== r.id);
    const bestScore = hist.reduce((m, x) => Math.max(m, x.score || 0), r.score);
    const bestAcc = hist.reduce((m, x) => Math.max(m, x.accuracyPct || 0), r.accuracyPct);

    const circ = 2 * Math.PI * 46;
    const offset = circ - (Math.max(0, Math.min(100, r.accuracyPct)) / 100) * circ;
    let comp = 'أول جلسة مسجلة — أكمل جلسة ثانية لعرض المقارنة.';
    if (prev) {
      const ad = r.accuracyPct - prev.accuracyPct;
      const md = (r.avgReactionMs && prev.avgReactionMs) ? (r.avgReactionMs - prev.avgReactionMs) : 0;
      comp = 'الدقة: ' + (ad >= 0 ? '+' : '') + ad + '%' + (md ? ' · الاستجابة: ' + (md <= 0 ? 'أسرع بـ ' + Math.abs(md) + 'ms' : 'أبطأ بـ ' + md + 'ms') : '');
    }

    host.innerHTML =
      '<div class="panel-head"><h2>نتائج ' + r.title + '</h2></div>' +
      '<div class="report-hero">' +
        '<div class="ring-box"><svg viewBox="0 0 110 110">' +
          '<circle cx="55" cy="55" r="46" fill="none" stroke="#293244" stroke-width="9"/>' +
          '<circle id="rep-ring-prog" cx="55" cy="55" r="46" fill="none" stroke="#00D9FF" stroke-width="9" stroke-linecap="round" stroke-dasharray="' + circ.toFixed(1) + '" stroke-dashoffset="' + circ.toFixed(1) + '" style="transition:stroke-dashoffset 0.9s ease-out;"/>' +
        '</svg><div class="ring-center"><strong>' + r.accuracyPct + '%</strong><span>الدقة الفعلية</span></div></div>' +
        '<div style="flex:1;min-width:200px;">' +
          '<div class="metrics-grid" style="margin-bottom:0;">' +
            '<div class="metric-box"><span>متوسط الاستجابة</span><strong>' + (r.avgReactionMs ? r.avgReactionMs + ' ms' : '—') + '</strong></div>' +
            '<div class="metric-box"><span>إصابة / فقدان</span><strong>' + r.hits + ' / ' + r.misses + '</strong></div>' +
            '<div class="metric-box"><span>أفضل دقة شخصية</span><strong style="color:var(--emerald);">' + bestAcc + '%</strong></div>' +
            '<div class="metric-box"><span>أعلى نتيجة</span><strong style="color:var(--secondary);">' + bestScore + '</strong></div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="chart-box" id="rep-trend-chart"></div>' +
      '<div class="callout"><h4>مقارنة بالجلسة السابقة</h4><p>' + comp + '</p></div>' +
      '<div class="callout"><h4>أفضل تمرين: ' + (r.bestDrill ? r.bestDrill.name + ' (' + r.bestDrill.scorePct + '%)' : '—') + ' · التركيز القادم: ' + r.nextFocusName + '</h4><p>' + r.nextFocusReason + '</p></div>' +
      '<div class="sub-note" style="margin-bottom:0.85rem;">تقيس هذه الأرقام أداءك الفعلي داخل ساحة التدريب فقط.</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:0.65rem;">' +
        '<button type="button" id="rep-retry" class="tac-btn tac-primary">إعادة التمرين</button>' +
        '<button type="button" id="rep-home" class="tac-btn tac-secondary">العودة للرئيسية</button>' +
      '</div>';

    setTimeout(() => {
      const ring = document.getElementById('rep-ring-prog');
      if (ring) ring.style.strokeDashoffset = offset.toFixed(1);
    }, 50);
    window.AimUI.renderTrendChart(document.getElementById('rep-trend-chart'), hist);
    document.getElementById('rep-retry').onclick = () => { window.AimAudio.click(); launch(r.mode); };
    document.getElementById('rep-home').onclick = () => { window.AimAudio.click(); openView('home'); };
  }

  function renderHistory() {
    const hist = window.AimStorage.getState().history;
    const bestScore = hist.reduce((m, x) => Math.max(m, x.score || 0), 0);
    const bestAcc = hist.reduce((m, x) => Math.max(m, x.accuracyPct || 0), 0);
    const avgMsList = hist.filter((x) => x.avgReactionMs > 0);
    const avgMs = avgMsList.length ? Math.round(avgMsList.reduce((a, b) => a + b.avgReactionMs, 0) / avgMsList.length) : 0;

    document.getElementById('stats-summary-grid').innerHTML =
      '<div class="metric-box"><span>إجمالي الجلسات</span><strong>' + hist.length + '</strong></div>' +
      '<div class="metric-box"><span>أفضل دقة</span><strong style="color:var(--primary);">' + (hist.length ? bestAcc + '%' : '—') + '</strong></div>' +
      '<div class="metric-box"><span>متوسط الاستجابة</span><strong>' + (avgMs ? avgMs + ' ms' : '—') + '</strong></div>' +
      '<div class="metric-box"><span>أعلى نتيجة</span><strong style="color:var(--secondary);">' + (hist.length ? bestScore : '—') + '</strong></div>';

    window.AimUI.renderTrendChart(document.getElementById('history-chart-wrap'), hist);
    const list = document.getElementById('history-list');
    if (!hist.length) { list.innerHTML = '<div class="sub-note" style="text-align:center;padding:1rem;">لا توجد جلسات محفوظة بعد.</div>'; return; }
    list.innerHTML = '';
    hist.forEach((it) => {
      const d = new Date(it.timestamp).toLocaleDateString('ar-IQ', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      const row = document.createElement('div'); row.className = 'history-row';
      row.innerHTML = '<div><strong>' + it.title + '</strong><div class="sub-note">' + d + ' · ' + it.hits + '/' + (it.hits + it.misses) + '</div></div>' +
        '<div style="display:flex;gap:0.4rem;"><span class="tag-chip accent">' + it.accuracyPct + '%</span><span class="tag-chip">' + (it.avgReactionMs ? it.avgReactionMs + 'ms' : it.score + ' نقطة') + '</span></div>';
      list.appendChild(row);
    });
  }

  function bindPills(id, cur, cb) {
    const el = document.getElementById(id); if (!el) return;
    el.querySelectorAll('.pill-opt').forEach((b) => {
      b.classList.toggle('active', String(b.dataset.val) === String(cur));
      b.onclick = () => {
        window.AimAudio.click();
        el.querySelectorAll('.pill-opt').forEach((x) => x.classList.remove('active'));
        b.classList.add('active'); cb(b.dataset.val);
      };
    });
  }

  function bindSwitch(id, val, cb) {
    const b = document.getElementById(id); if (!b) return;
    b.classList.toggle('on', !!val);
    b.onclick = () => { window.AimAudio.click(); cb(!b.classList.contains('on')); renderSettings(); };
  }

  function renderSettings() {
    const st = window.AimStorage.getState(), p = window.AimStorage.getActiveProfile();

    // Player Profiles Dropdown
    window.AimUI.createCustomSelect(
      document.getElementById('profiles-select'),
      st.profiles.map((x) => ({ value: x.id, label: x.name })),
      p.id,
      (id) => { st.activeProfileId = id; window.AimStorage.saveState(); renderSettings(); renderHome(); window.AimUI.showToast('تم تبديل الملف'); }
    );

    bindPills('set-game-pills', p.game, (v) => { p.game = v; window.AimStorage.saveState(); renderHome(); });
    bindPills('set-fingers-pills', p.fingers, (v) => { p.fingers = v; window.AimStorage.saveState(); renderHome(); });
    bindPills('set-claw-pills', p.clawLayout, (v) => { p.clawLayout = v; window.AimStorage.saveState(); });
    bindPills('set-gyro-pills', p.gyroMode, (v) => { p.gyroMode = v; window.AimStorage.saveState(); });
    bindPills('set-rot-pills', p.rotationMode, (v) => { p.rotationMode = v; window.AimStorage.saveState(); renderHome(); });
    bindPills('set-fps-pills', p.fpsTarget, (v) => { p.fpsTarget = Number(v); window.AimStorage.saveState(); renderHome(); });
    bindPills('set-weakness-pills', p.weakness, (v) => { p.weakness = v; window.AimStorage.saveState(); renderHome(); });
    bindPills('set-firemode-pills', p.hudFireMode, (v) => { p.hudFireMode = v; window.AimStorage.saveState(); });
    bindPills('set-gyro-inv-pills', p.gyroInvertX ? 'invX' : (p.gyroInvertY ? 'invY' : 'normal'), (v) => { p.gyroInvertX = v === 'invX'; p.gyroInvertY = v === 'invY'; window.AimStorage.saveState(); });

    bindSwitch('set-sound-switch', p.soundEnabled, (nv) => { p.soundEnabled = nv; window.AimStorage.saveState(); document.getElementById('top-sound-btn').classList.toggle('active', nv); });
    bindSwitch('set-vfx-switch', p.vfxEnabled, (nv) => { p.vfxEnabled = nv; window.AimStorage.saveState(); });
    bindSwitch('set-haptic-switch', p.hapticEnabled, (nv) => { p.hapticEnabled = nv; window.AimStorage.saveState(); });

    const vol = document.getElementById('set-sound-vol'), vLbl = document.getElementById('set-sound-vol-lbl');
    vol.value = String(Math.round(p.soundVolume * 100)); vLbl.textContent = vol.value + '%';
    vol.oninput = () => { p.soundVolume = Number(vol.value) / 100; vLbl.textContent = vol.value + '%'; window.AimStorage.saveState(); };

    bindPills('set-sens-tab-pills', activeSensTab, (tab) => { activeSensTab = tab; renderSensTab(); });
    renderSensTab();
  }

  function renderSensTab() {
    const p = window.AimStorage.getActiveProfile();
    const maxV = (activeSensTab === 'gyro' || activeSensTab === 'gyroFiring') ? 400 : 300;
    window.AimUI.renderSensitivityGroup(document.getElementById('set-sens-list'), p.sens[activeSensTab], maxV, () => window.AimStorage.saveState());
  }

  function openView(id) {
    document.querySelectorAll('.app-view').forEach((v) => v.classList.add('hidden'));
    const el = document.getElementById('view-' + id);
    if (el) el.classList.remove('hidden');

    const mapNav = { home: 'home', drills: 'drills', history: 'history', settings: 'settings', report: 'history' };
    document.querySelectorAll('.nav-item[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === mapNav[id]));

    if (id === 'home') renderHome();
    if (id === 'drills') renderDrillsView();
    if (id === 'history') renderHistory();
    if (id === 'settings') renderSettings();
    if (id === 'report') renderReport();
  }

  function launch(mode, extra) {
    const ov = document.getElementById('arena-overlay'); ov.classList.remove('hidden');
    const strip = document.getElementById('hud-scope-strip'); strip.innerHTML = '';
    window.AimStorage.SCOPES.forEach((sc) => {
      const c = document.createElement('button'); c.type = 'button'; c.className = 'scope-chip';
      c.dataset.scope = sc.id; c.textContent = sc.short;
      c.onclick = () => { window.AimAudio.click(); window.AimEngine3D.setScope(sc.id); };
      strip.appendChild(c);
    });
    window.AimEngine3D.startSession(Object.assign({ mode }, extra || {}), {
      onFinish: (rep) => {
        ov.classList.add('hidden');
        if (mode === 'senslab' && extra && extra.preset) {
          const base = window.AimStorage.getActiveProfile().sens, sc = extra.scope, mult = extra.preset.mult;
          window.AimStorage.addSensLabResult({
            presetId: extra.preset.id, presetName: extra.preset.name, scope: sc,
            accuracyPct: rep.accuracyPct, avgReactionMs: rep.avgReactionMs,
            trackingPct: rep.trackingPct !== null ? rep.trackingPct : rep.accuracyPct,
            score: Math.round(rep.accuracyPct * 0.65 + (rep.trackingPct || rep.accuracyPct) * 0.35 - Math.min(20, (rep.avgReactionMs || 400) / 80)),
            cam: Math.round(base.camera[sc] * mult)
          });
          openView('drills'); window.AimUI.showToast('تم حفظ نتيجة اختبار الحساسية');
        } else {
          lastReport = rep; openView('report');
        }
      }
    });
  }

  function renderOnboarding() {
    const st = window.AimStorage.getState(), m = document.getElementById('onboarding-modal'), p = window.AimStorage.getActiveProfile();
    if (st.onboardingDone) { m.classList.add('hidden'); return; }
    m.classList.remove('hidden');
    [1, 2, 3].forEach((i) => {
      document.getElementById('ob-step-' + i).classList.toggle('hidden', i !== obStep);
      document.getElementById('ob-dot-' + i).classList.toggle('active', i <= obStep);
    });
    document.getElementById('ob-prev-btn').classList.toggle('hidden', obStep === 1);
    document.getElementById('ob-next-btn').textContent = obStep === 3 ? 'حفظ والبدء' : 'التالي';

    if (obStep === 1) {
      bindPills('ob-game-pills', p.game, (v) => window.AimStorage.applyGamePreset(v));
      bindPills('ob-fingers-pills', p.fingers, (v) => { p.fingers = v; window.AimStorage.saveState(); });
      bindPills('ob-gyro-pills', p.gyroMode, (v) => { p.gyroMode = v; window.AimStorage.saveState(); });
    } else if (obStep === 2) {
      window.AimUI.renderSensitivityGroup(document.getElementById('ob-sens-list'), p.sens.camera, 300, () => window.AimStorage.saveState());
    } else {
      bindPills('ob-fps-pills', p.fpsTarget, (v) => { p.fpsTarget = Number(v); window.AimStorage.saveState(); });
      bindPills('ob-weakness-pills', p.weakness, (v) => { p.weakness = v; window.AimStorage.saveState(); });
    }
  }

  function bindEvents() {
    document.getElementById('hero-start-btn').onclick = () => { window.AimAudio.unlock(); window.AimAudio.click(); launch('warmup'); };
    document.getElementById('top-settings-btn').onclick = () => { window.AimAudio.click(); openView('settings'); };
    document.getElementById('top-sound-btn').onclick = () => {
      const p = window.AimStorage.getActiveProfile(); p.soundEnabled = !p.soundEnabled; window.AimStorage.saveState();
      document.getElementById('top-sound-btn').classList.toggle('active', p.soundEnabled);
      window.AimUI.showToast(p.soundEnabled ? 'تم تفعيل الصوت' : 'تم كتم الصوت');
    };
    document.getElementById('top-fullscreen-btn').onclick = () => {
      window.AimAudio.click();
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
      else if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    };

    document.querySelectorAll('.nav-item[data-tab]').forEach((b) => {
      b.onclick = () => {
        window.AimAudio.unlock(); window.AimAudio.click();
        if (b.dataset.tab === 'warmup') launch('warmup');
        else openView(b.dataset.tab);
      };
    });

    document.getElementById('lab-add-preset-btn').onclick = () => {
      const lab = window.AimStorage.getState().sensLab, n = document.getElementById('lab-new-name'), m = document.getElementById('lab-new-mult');
      lab.presets.push({ id: 'p_' + Date.now(), name: (n.value.trim() || ('إعداد #' + (lab.presets.length + 1))), mult: Math.max(0.4, Math.min(2, (Number(m.value) || 100) / 100)) });
      n.value = ''; window.AimStorage.saveState(); renderSensLab(); window.AimUI.showToast('تمت إضافة الإعداد');
    };

    document.getElementById('profile-add-btn').onclick = () => {
      const n = document.getElementById('profile-new-name');
      window.AimStorage.addProfile(n.value.trim()); n.value = ''; renderSettings(); renderHome(); window.AimUI.showToast('تم إنشاء ملف إعدادات جديد');
    };
    document.getElementById('profile-delete-btn').onclick = () => {
      if (window.AimStorage.getState().profiles.length <= 1) { window.AimUI.showToast('لا يمكن حذف الملف الوحيد'); return; }
      window.AimUI.showConfirm('حذف الملف الحالي', 'هل تريد حذف ملف الإعدادات النشط؟', () => {
        window.AimStorage.deleteActiveProfile(); renderSettings(); renderHome(); window.AimUI.showToast('تم حذف الملف');
      });
    };
    document.getElementById('set-apply-preset-btn').onclick = () => {
      const p = window.AimStorage.getActiveProfile(); window.AimStorage.applyGamePreset(p.game); renderSettings(); renderHome(); window.AimUI.showToast('تم تحميل حساسية ' + (GAMES[p.game] || p.game));
    };
    document.getElementById('set-reset-defaults-btn').onclick = () => {
      window.AimUI.showConfirm('استعادة الافتراضي', 'سيتم إرجاع كافة إعدادات هذا الملف إلى القيم الافتراضية (إعدادات الفيديو).', () => {
        window.AimStorage.restoreDefaults(); renderSettings(); renderHome(); window.AimUI.showToast('تمت استعادة الإعدادات الافتراضية');
      });
    };
    document.getElementById('set-save-btn').onclick = () => { window.AimStorage.saveState(); renderHome(); window.AimUI.showToast('تم حفظ الإعدادات بنجاح'); };

    document.getElementById('ob-quick-btn').onclick = () => {
      window.AimAudio.unlock(); window.AimAudio.click();
      window.AimStorage.getState().onboardingDone = true; window.AimStorage.saveState();
      document.getElementById('onboarding-modal').classList.add('hidden'); renderHome();
    };
    document.getElementById('ob-prev-btn').onclick = () => { if (obStep > 1) { obStep--; renderOnboarding(); } };
    document.getElementById('ob-next-btn').onclick = () => {
      window.AimAudio.unlock(); window.AimAudio.click();
      if (obStep < 3) { obStep++; renderOnboarding(); }
      else { window.AimStorage.getState().onboardingDone = true; window.AimStorage.saveState(); document.getElementById('onboarding-modal').classList.add('hidden'); renderHome(); }
    };

    const fb = document.getElementById('btn-fire');
    fb.addEventListener('pointerdown', (e) => { e.preventDefault(); fb.classList.add('firing'); window.AimEngine3D.triggerFireStart(); });
    const fEnd = () => { fb.classList.remove('firing'); window.AimEngine3D.triggerFireEnd(); };
    fb.addEventListener('pointerup', fEnd); fb.addEventListener('pointercancel', fEnd); fb.addEventListener('pointerleave', fEnd);
    document.getElementById('btn-ads').onclick = () => { window.AimAudio.click(); window.AimEngine3D.toggleAds(); };
    document.getElementById('btn-recenter').onclick = () => { window.AimAudio.click(); window.AimEngine3D.recenter(); };
    document.getElementById('btn-pause').onclick = () => { window.AimAudio.click(); window.AimEngine3D.setPaused(true); document.getElementById('pause-modal').classList.remove('hidden'); };
    document.getElementById('pause-resume-btn').onclick = () => { window.AimAudio.click(); document.getElementById('pause-modal').classList.add('hidden'); window.AimEngine3D.setPaused(false); };
    document.getElementById('pause-exit-btn').onclick = () => {
      window.AimAudio.click(); document.getElementById('pause-modal').classList.add('hidden');
      document.getElementById('arena-overlay').classList.add('hidden'); window.AimEngine3D.stopSession(); openView('home');
    };
  }

  window.addEventListener('DOMContentLoaded', () => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
    document.getElementById('top-sound-btn').classList.toggle('active', window.AimStorage.getActiveProfile().soundEnabled);
    bindEvents();
    openView('home');
    renderOnboarding();
  });
})();
