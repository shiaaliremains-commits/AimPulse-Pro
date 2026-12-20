(function () {
  const WEAKNESS_LABELS = {
    slow: 'بطء التصويب',
    overshoot: 'تجاوز الهدف',
    tracking: 'ضعف التتبّع',
    recoil: 'صعوبة التحكم بالارتداد'
  };

  const GAME_LABELS = {
    pubg: 'PUBG Mobile',
    codm: 'Call of Duty Mobile',
    other: 'ألعاب شوتر أخرى'
  };

  const GYRO_LABELS = {
    off: 'بدون جايروسكوب',
    ads: 'عند فتح السكوب (ADS)',
    always: 'جايروسكوب دائم'
  };

  const SECTIONS = [
    { id: 'warmup', title: 'تحمية ٥ دقائق', desc: 'جلسة ذكية متكاملة في 5 مراحل', icon: 'flame', highlight: true, action: () => launchSession('warmup') },
    { id: 'static', title: 'تدريب الأيم', desc: 'أهداف ثابتة ونقل تصويب دقيق', icon: 'crosshair', action: () => launchSession('static') },
    { id: 'tracking', title: 'تدريب التتبّع', desc: 'ملاحقة مستمرة للأهداف المتحركة', icon: 'track', action: () => launchSession('tracking') },
    { id: 'reaction', title: 'سرعة الاستجابة', desc: 'إصابة أهداف مفاجئة بأقل ms', icon: 'bolt', action: () => launchSession('reaction') },
    { id: 'recoil', title: 'التحكم بالتصويب', desc: 'تثبيت المؤشر ومحاكاة الارتداد', icon: 'recoil', action: () => launchSession('recoil') },
    { id: 'senslab', title: 'اختبار الحساسية', desc: 'مقارنة إعدادات الحساسية بدقة', icon: 'sliders', action: () => openView('senslab') },
    { id: 'history', title: 'سجل النتائج', desc: 'تتبع الأداء ومنحنى التحسّن', icon: 'chart', action: () => openView('history') },
    { id: 'settings', title: 'الإعدادات', desc: 'تخصيص اللاعب والحساسية والصوت', icon: 'gear', action: () => openView('settings') }
  ];

  let onboardingStep = 1;
  let lastReport = null;

  function renderMainGrid() {
    const grid = document.getElementById('sections-grid');
    if (!grid) return;
    grid.innerHTML = '';
    SECTIONS.forEach((sec) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'menu-card' + (sec.highlight ? ' highlight' : '');
      btn.innerHTML =
        '<div class="card-icon">' + (window.AimUI.ICONS[sec.icon] || '') + '</div>' +
        '<div><h3>' + sec.title + '</h3><p>' + sec.desc + '</p></div>';
      btn.addEventListener('click', () => {
        window.AimAudio.click();
        sec.action();
      });
      grid.appendChild(btn);
    });
  }

  function renderHeroProfileSummary() {
    const st = window.AimStorage.getState();
    const p = st.profile;
    const tagsEl = document.getElementById('hero-profile-tags');
    const subEl = document.getElementById('brand-subtitle');
    if (subEl) {
      subEl.textContent = (GAME_LABELS[p.game] || p.game) + ' · ' + p.fingers + ' أصابع · ' + p.fpsTarget + ' FPS';
    }
    if (tagsEl) {
      tagsEl.innerHTML =
        '<span class="tag-chip">' + (GAME_LABELS[p.game] || p.game) + '</span>' +
        '<span class="tag-chip">' + p.fingers + ' أصابع</span>' +
        '<span class="tag-chip">' + (GYRO_LABELS[p.gyroMode] || '') + '</span>' +
        '<span class="tag-chip">تركيز: ' + (WEAKNESS_LABELS[p.weakness] || '') + '</span>';
    }
  }

  function openView(viewId) {
    document.querySelectorAll('.app-view').forEach((el) => el.classList.add('hidden'));
    const target = document.getElementById('view-' + viewId);
    if (target) target.classList.remove('hidden');

    const backBtn = document.getElementById('top-back-btn');
    if (backBtn) backBtn.classList.toggle('hidden', viewId === 'home');

    if (viewId === 'senslab') renderSensLabView();
    if (viewId === 'history') renderHistoryView();
    if (viewId === 'settings') renderSettingsView();
    if (viewId === 'report') renderReportView();
  }

  function toggleFullscreen() {
    const doc = document.documentElement;
    if (!document.fullscreenElement) {
      if (doc.requestFullscreen) doc.requestFullscreen().catch(() => {});
    } else {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
    }
  }

  function launchSession(mode, extraConfig) {
    const overlay = document.getElementById('arena-overlay');
    if (!overlay) return;
    overlay.classList.remove('hidden');

    // Build scope chips in HUD
    const strip = document.getElementById('hud-scope-strip');
    if (strip) {
      strip.innerHTML = '';
      window.AimStorage.SCOPES.forEach((sc) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'scope-chip';
        chip.dataset.scope = sc.id;
        chip.textContent = sc.label;
        chip.addEventListener('click', () => {
          window.AimAudio.click();
          window.AimEngine3D.setScope(sc.id);
        });
        strip.appendChild(chip);
      });
    }

    const cfg = Object.assign({ mode }, extraConfig || {});
    window.AimEngine3D.startSession(cfg, {
      onFinish: (report) => {
        overlay.classList.add('hidden');
        if (mode === 'senslab' && extraConfig && extraConfig.preset) {
          saveSensLabEntry(extraConfig.preset, extraConfig.scope, report);
          openView('senslab');
          window.AimUI.showToast('تم حفظ نتيجة اختبار الحساسية');
        } else {
          lastReport = report;
          openView('report');
        }
      }
    });
  }

  function saveSensLabEntry(preset, scope, report) {
    const base = window.AimStorage.getState().profile.sens;
    const camVal = Math.round((base.camera[scope] || 60) * preset.camMult);
    const adsVal = Math.round((base.ads[scope] || 55) * preset.adsMult);
    const gyroVal = Math.round((base.gyro[scope] || 200) * preset.gyroMult);
    const score = Math.round(
      (report.accuracyPct * 0.65) +
      ((report.trackingPct || report.accuracyPct) * 0.35) -
      Math.min(20, (report.avgReactionMs || 400) / 80)
    );

    window.AimStorage.addSensLabResult({
      presetId: preset.id,
      presetName: preset.name,
      scope,
      camVal,
      adsVal,
      gyroVal,
      accuracyPct: report.accuracyPct,
      avgReactionMs: report.avgReactionMs,
      trackingPct: report.trackingPct !== null ? report.trackingPct : report.accuracyPct,
      overshootRate: report.overshootRate,
      score,
      timestamp: Date.now()
    });
  }

  function renderReportView() {
    const host = document.getElementById('report-content');
    if (!host) return;
    if (!lastReport) {
      host.innerHTML = '<div class="panel">لا توجد جلسة مكتملة لعرض تقريرها بعد.</div>';
      return;
    }

    const r = lastReport;
    const history = window.AimStorage.getState().history;
    const prev = history.find((item) => item.id !== r.id && item.mode === r.mode) || history.find((item) => item.id !== r.id);

    let compHtml = '<p>هذه أول جلسة مسجلة لك — أكمل جلسة أخرى لعرض المقارنة المباشرة.</p>';
    if (prev) {
      const accDiff = r.accuracyPct - prev.accuracyPct;
      const msDiff = (r.avgReactionMs && prev.avgReactionMs) ? (r.avgReactionMs - prev.avgReactionMs) : 0;
      const accText = (accDiff >= 0 ? '+' : '') + accDiff + '% في الدقة';
      const msText = msDiff === 0 ? '' : (' · ' + (msDiff <= 0 ? 'تحسّن ' + Math.abs(msDiff) + 'ms في الاستجابة' : 'أبطأ بـ ' + msDiff + 'ms'));
      compHtml = '<p>مقارنة بالجلسة السابقة: <strong>' + accText + '</strong>' + msText + '</p>';
    }

    const breakdownHtml = (r.phaseSummaries || []).map((ps) =>
      '<div class="metric-box"><span>' + ps.name + '</span><strong>' + ps.scorePct + '%</strong></div>'
    ).join('');

    host.innerHTML =
      '<div class="panel-header"><h2>تقرير نهاية الجلسة — ' + r.title + '</h2>' +
        '<div style="display:flex;gap:0.5rem;">' +
          '<button type="button" class="cta-secondary" id="rep-retry-btn">إعادة التمرين</button>' +
          '<button type="button" class="cta-primary" id="rep-home-btn" style="min-width:auto;padding:0.65rem 1.2rem;">الرئيسية</button>' +
        '</div>' +
      '</div>' +
      '<div class="metrics-grid">' +
        '<div class="metric-box"><span>نسبة الدقة</span><strong>' + r.accuracyPct + '%</strong><small>محسوبة من طلقاتك الفعلية</small></div>' +
        '<div class="metric-box"><span>متوسط الاستجابة</span><strong>' + (r.avgReactionMs ? r.avgReactionMs + ' ms' : '—') + '</strong><small>زمن رد الفعل الفعلي</small></div>' +
        '<div class="metric-box"><span>الأهداف (إصابة / فقدان)</span><strong>' + r.hits + ' / ' + r.misses + '</strong><small>إصابات الرأس: ' + r.headshots + '</small></div>' +
        '<div class="metric-box"><span>نتيجة التتبّع</span><strong>' + (r.trackingPct !== null ? r.trackingPct + '%' : '—') + '</strong><small>تثبيت المؤشر على الهدف</small></div>' +
      '</div>' +
      '<div class="metrics-grid">' +
        '<div class="metric-box"><span>أفضل تمرين</span><strong style="color:var(--emerald);font-size:1.05rem;">' + (r.bestDrill ? r.bestDrill.name + ' (' + r.bestDrill.scorePct + '%)' : '—') + '</strong></div>' +
        '<div class="metric-box"><span>أضعف تمرين</span><strong style="color:var(--amber);font-size:1.05rem;">' + (r.weakestDrill ? r.weakestDrill.name + ' (' + r.weakestDrill.scorePct + '%)' : '—') + '</strong></div>' +
        '<div class="metric-box"><span>تجاوز الهدف</span><strong>' + r.overshootRate + '%</strong></div>' +
        '<div class="metric-box"><span>التحكم بالارتداد</span><strong>' + (r.recoilPct !== null ? r.recoilPct + '%' : '—') + '</strong></div>' +
      '</div>' +
      '<div class="callout-box"><h4>المقارنة بالجلسة السابقة</h4>' + compHtml + '</div>' +
      '<div class="callout-box"><h4>اقتراح الجلسة القادمة: ' + r.nextFocusName + '</h4><p>' + r.nextFocusReason + '</p></div>' +
      (r.phaseSummaries && r.phaseSummaries.length > 1 ? '<h3 style="margin:0.8rem 0 0.5rem;">تفصيل المراحل</h3><div class="metrics-grid">' + breakdownHtml + '</div>' : '') +
      '<div class="disclaimer-note">ملاحظة: تقيس هذه الأرقام أداءك الفعلي داخل ساحة التدريب هنا فقط، ولا تدّعي قياس مستواك داخل اللعبة الأصلية.</div>';

    document.getElementById('rep-home-btn').addEventListener('click', () => openView('home'));
    document.getElementById('rep-retry-btn').addEventListener('click', () => launchSession(r.mode));
  }

  function renderSensLabView() {
    const st = window.AimStorage.getState();
    const lab = st.sensLab;

    // Scope selector using Custom Dropdown
    const scopeHost = document.getElementById('lab-scope-select');
    const scopeOpts = window.AimStorage.SCOPES.map((s) => ({ value: s.id, label: s.label }));
    window.AimUI.createCustomSelect(scopeHost, scopeOpts, lab.activeScope, (val) => {
      lab.activeScope = val;
      window.AimStorage.saveState();
      renderSensLabView();
    });

    const cardsHost = document.getElementById('lab-presets-grid');
    if (!cardsHost) return;
    cardsHost.innerHTML = '';

    const scopeResults = lab.results.filter((r) => r.scope === lab.activeScope);
    let bestResult = null;
    if (scopeResults.length > 0) {
      bestResult = [...scopeResults].sort((a, b) => b.score - a.score)[0];
    }

    const base = st.profile.sens;
    lab.presets.forEach((preset) => {
      const camVal = Math.round((base.camera[lab.activeScope] || 60) * preset.camMult);
      const adsVal = Math.round((base.ads[lab.activeScope] || 55) * preset.adsMult);
      const gyroVal = Math.round((base.gyro[lab.activeScope] || 200) * preset.gyroMult);
      const res = scopeResults.find((r) => r.presetId === preset.id);
      const isWinner = bestResult && res && bestResult.presetId === preset.id;

      const card = document.createElement('div');
      card.className = 'lab-card' + (isWinner ? ' winner' : '');
      card.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:0.4rem;">' +
          '<strong>' + preset.name + '</strong>' +
          (isWinner ? '<span class="tag-chip" style="background:rgba(16,185,129,0.2);border-color:#10B981;color:#A7F3D0;">أفضل دقة لك هنا</span>' : '') +
        '</div>' +
        '<div class="lab-stats-line"><span>كاميرا: <strong>' + camVal + '</strong></span><span>ADS: <strong>' + adsVal + '</strong></span><span>جايرو: <strong>' + gyroVal + '</strong></span></div>' +
        (res
          ? '<div class="lab-stats-line"><span>الدقة: <strong>' + res.accuracyPct + '%</strong></span><span>الاستجابة: <strong>' + (res.avgReactionMs || '—') + 'ms</strong></span><span>التتبّع: <strong>' + res.trackingPct + '%</strong></span></div>'
          : '<div class="field-hint">لم يُختبر هذا الإعداد على هذا السكوب بعد.</div>') +
        '<button type="button" class="cta-secondary" style="width:100%;">ابدأ اختبار 30 ثانية</button>';

      card.querySelector('button').addEventListener('click', () => {
        window.AimAudio.click();
        const scaledSens = { camera: {}, ads: {}, gyro: {} };
        window.AimStorage.SCOPES.forEach((sc) => {
          scaledSens.camera[sc.id] = Math.round((base.camera[sc.id] || 60) * preset.camMult);
          scaledSens.ads[sc.id] = Math.round((base.ads[sc.id] || 55) * preset.adsMult);
          scaledSens.gyro[sc.id] = Math.round((base.gyro[sc.id] || 200) * preset.gyroMult);
        });
        launchSession('senslab', {
          preset,
          scope: lab.activeScope,
          forceScope: lab.activeScope,
          sensOverride: scaledSens
        });
      });
      cardsHost.appendChild(card);
    });

    const addBtn = document.getElementById('lab-add-preset-btn');
    if (addBtn && !addBtn._bound) {
      addBtn._bound = true;
      addBtn.addEventListener('click', () => {
        const nameEl = document.getElementById('lab-new-name');
        const multEl = document.getElementById('lab-new-mult');
        const name = (nameEl && nameEl.value.trim()) || ('إعداد مخصص #' + (lab.presets.length + 1));
        const mult = Math.max(0.4, Math.min(2.0, (Number(multEl && multEl.value) || 100) / 100));
        lab.presets.push({
          id: 'p_' + Date.now(),
          name,
          camMult: mult,
          adsMult: mult,
          gyroMult: mult
        });
        if (nameEl) nameEl.value = '';
        window.AimStorage.saveState();
        renderSensLabView();
        window.AimUI.showToast('تمت إضافة الإعداد للمقارنة');
      });
    }
  }

  function renderHistoryView() {
    const history = window.AimStorage.getState().history;
    window.AimUI.renderHistoryChart(document.getElementById('history-chart-wrap'), history);

    const list = document.getElementById('history-list');
    if (!list) return;
    if (!history.length) {
      list.innerHTML = '<div class="field-hint" style="text-align:center;padding:1.2rem;">لم تُسجل أي جلسة بعد.</div>';
      return;
    }

    list.innerHTML = '';
    history.forEach((item) => {
      const d = new Date(item.timestamp);
      const dateStr = d.toLocaleDateString('ar-IQ', { month: 'short', day: 'numeric' }) + ' · ' + d.toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' });
      const row = document.createElement('div');
      row.className = 'history-item';
      row.innerHTML =
        '<div><strong>' + item.title + '</strong><div class="field-hint">' + dateStr + ' · الإصابات ' + item.hits + '/' + (item.hits + item.misses) + '</div></div>' +
        '<div style="display:flex;gap:0.75rem;align-items:center;">' +
          '<span class="tag-chip">الدقة: ' + item.accuracyPct + '%</span>' +
          '<span class="tag-chip">' + (item.avgReactionMs ? item.avgReactionMs + ' ms' : (item.trackingPct !== null ? 'تتبّع ' + item.trackingPct + '%' : item.score + ' نقطة')) + '</span>' +
        '</div>';
      list.appendChild(row);
    });
  }

  function bindPillGroup(containerId, initialVal, onPick) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.querySelectorAll('.pill-btn').forEach((btn) => {
      btn.classList.toggle('active', String(btn.dataset.val) === String(initialVal));
      btn.onclick = () => {
        window.AimAudio.click();
        el.querySelectorAll('.pill-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        onPick(btn.dataset.val);
      };
    });
  }

  function renderSettingsView() {
    const prof = window.AimStorage.getState().profile;

    bindPillGroup('set-game-pills', prof.game, (val) => {
      prof.game = val;
      window.AimStorage.saveState();
      renderHeroProfileSummary();
    });
    bindPillGroup('set-fingers-pills', prof.fingers, (val) => {
      prof.fingers = val;
      window.AimStorage.saveState();
      renderHeroProfileSummary();
    });
    bindPillGroup('set-gyro-pills', prof.gyroMode, (val) => {
      prof.gyroMode = val;
      window.AimStorage.saveState();
      renderHeroProfileSummary();
    });
    bindPillGroup('set-fps-pills', prof.fpsTarget, (val) => {
      prof.fpsTarget = Number(val);
      window.AimStorage.saveState();
      renderHeroProfileSummary();
    });
    bindPillGroup('set-weakness-pills', prof.weakness, (val) => {
      prof.weakness = val;
      window.AimStorage.saveState();
      renderHeroProfileSummary();
    });
    bindPillGroup('set-firemode-pills', prof.hudFireMode, (val) => {
      prof.hudFireMode = val;
      window.AimStorage.saveState();
    });
    bindPillGroup('set-gyro-inv-pills', prof.gyroInvertX ? 'invX' : (prof.gyroInvertY ? 'invY' : 'normal'), (val) => {
      prof.gyroInvertX = val === 'invX';
      prof.gyroInvertY = val === 'invY';
      window.AimStorage.saveState();
    });

    const soundToggle = document.getElementById('set-sound-toggle');
    const soundVol = document.getElementById('set-sound-vol');
    const soundVolLbl = document.getElementById('set-sound-vol-lbl');
    if (soundToggle) {
      soundToggle.textContent = prof.soundEnabled ? 'الأصوات: مفعّلة' : 'الأصوات: مكتومة';
      soundToggle.classList.toggle('active', prof.soundEnabled);
      soundToggle.onclick = () => {
        prof.soundEnabled = !prof.soundEnabled;
        window.AimStorage.saveState();
        renderSettingsView();
        window.AimAudio.click();
      };
    }
    if (soundVol && soundVolLbl) {
      soundVol.value = String(Math.round(prof.soundVolume * 100));
      soundVolLbl.textContent = soundVol.value + '%';
      soundVol.oninput = () => {
        prof.soundVolume = Number(soundVol.value) / 100;
        soundVolLbl.textContent = soundVol.value + '%';
        window.AimStorage.saveState();
      };
    }

    const applyPresetBtn = document.getElementById('set-apply-preset-btn');
    if (applyPresetBtn) {
      applyPresetBtn.onclick = () => {
        window.AimStorage.applyGamePreset(prof.game);
        renderSettingsView();
        window.AimUI.showToast('تم تحميل حساسية ' + (GAME_LABELS[prof.game] || prof.game));
      };
    }

    window.AimUI.renderSensitivityRows(document.getElementById('set-sens-list'), prof.sens, () => {
      window.AimStorage.saveState();
    });

    const saveBtn = document.getElementById('set-save-btn');
    if (saveBtn) {
      saveBtn.onclick = () => {
        window.AimStorage.saveState();
        renderHeroProfileSummary();
        window.AimUI.showToast('تم حفظ الإعدادات محلياً');
      };
    }
  }

  function renderOnboardingStep() {
    const modal = document.getElementById('onboarding-modal');
    const prof = window.AimStorage.getState().profile;
    if (!modal || prof.onboardingDone) {
      if (modal) modal.classList.add('hidden');
      return;
    }

    modal.classList.remove('hidden');
    for (let i = 1; i <= 3; i++) {
      const panel = document.getElementById('ob-step-' + i);
      const dot = document.getElementById('ob-dot-' + i);
      if (panel) panel.classList.toggle('hidden', i !== onboardingStep);
      if (dot) dot.classList.toggle('active', i <= onboardingStep);
    }

    const prevBtn = document.getElementById('ob-prev-btn');
    const nextBtn = document.getElementById('ob-next-btn');
    if (prevBtn) prevBtn.classList.toggle('hidden', onboardingStep === 1);
    if (nextBtn) nextBtn.textContent = onboardingStep === 3 ? 'حفظ وبدء التدريب' : 'التالي';

    if (onboardingStep === 1) {
      bindPillGroup('ob-game-pills', prof.game, (val) => {
        window.AimStorage.applyGamePreset(val);
      });
      bindPillGroup('ob-fingers-pills', prof.fingers, (val) => {
        prof.fingers = val;
        prof.hudFireMode = Number(val) >= 3 ? 'button' : 'both';
        window.AimStorage.saveState();
      });
      bindPillGroup('ob-gyro-pills', prof.gyroMode, (val) => {
        prof.gyroMode = val;
        window.AimStorage.saveState();
      });
    } else if (onboardingStep === 2) {
      window.AimUI.renderSensitivityRows(document.getElementById('ob-sens-list'), prof.sens, () => {
        window.AimStorage.saveState();
      });
    } else if (onboardingStep === 3) {
      bindPillGroup('ob-fps-pills', prof.fpsTarget, (val) => {
        prof.fpsTarget = Number(val);
        window.AimStorage.saveState();
      });
      bindPillGroup('ob-weakness-pills', prof.weakness, (val) => {
        prof.weakness = val;
        window.AimStorage.saveState();
      });
    }
  }

  function bindGlobalUi() {
    document.getElementById('hero-start-btn').addEventListener('click', () => {
      window.AimAudio.unlock();
      window.AimAudio.click();
      launchSession('warmup');
    });

    document.getElementById('top-back-btn').addEventListener('click', () => {
      window.AimAudio.click();
      openView('home');
    });

    document.getElementById('top-fullscreen-btn').addEventListener('click', () => {
      window.AimAudio.click();
      toggleFullscreen();
    });

    document.getElementById('top-sound-btn').addEventListener('click', () => {
      const prof = window.AimStorage.getState().profile;
      prof.soundEnabled = !prof.soundEnabled;
      window.AimStorage.saveState();
      document.getElementById('top-sound-btn').classList.toggle('active', prof.soundEnabled);
      window.AimUI.showToast(prof.soundEnabled ? 'تم تفعيل الأصوات' : 'تم كتم الأصوات');
    });

    // Onboarding controls
    document.getElementById('ob-prev-btn').addEventListener('click', () => {
      if (onboardingStep > 1) {
        onboardingStep--;
        renderOnboardingStep();
      }
    });
    document.getElementById('ob-next-btn').addEventListener('click', () => {
      window.AimAudio.unlock();
      if (onboardingStep < 3) {
        onboardingStep++;
        renderOnboardingStep();
      } else {
        const prof = window.AimStorage.getState().profile;
        prof.onboardingDone = true;
        window.AimStorage.saveState();
        document.getElementById('onboarding-modal').classList.add('hidden');
        renderHeroProfileSummary();
        window.AimUI.showToast('تم حفظ ملفك التدريبي بنجاح');
      }
    });

    // Arena HUD controls
    const fireBtn = document.getElementById('btn-fire');
    fireBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      fireBtn.classList.add('firing');
      window.AimEngine3D.triggerFireStart();
    });
    const endFire = () => {
      fireBtn.classList.remove('firing');
      window.AimEngine3D.triggerFireEnd();
    };
    fireBtn.addEventListener('pointerup', endFire);
    fireBtn.addEventListener('pointercancel', endFire);
    fireBtn.addEventListener('pointerleave', endFire);

    document.getElementById('btn-ads').addEventListener('click', () => {
      window.AimAudio.click();
      window.AimEngine3D.toggleAds();
    });

    document.getElementById('btn-recenter').addEventListener('click', () => {
      window.AimAudio.click();
      window.AimEngine3D.recenter();
    });

    document.getElementById('btn-pause').addEventListener('click', () => {
      window.AimAudio.click();
      window.AimEngine3D.setPaused(true);
      document.getElementById('pause-modal').classList.remove('hidden');
    });

    document.getElementById('pause-resume-btn').addEventListener('click', () => {
      window.AimAudio.click();
      document.getElementById('pause-modal').classList.add('hidden');
      window.AimEngine3D.setPaused(false);
    });

    document.getElementById('pause-exit-btn').addEventListener('click', () => {
      window.AimAudio.click();
      document.getElementById('pause-modal').classList.add('hidden');
      document.getElementById('arena-overlay').classList.add('hidden');
      window.AimEngine3D.stopSession();
      openView('home');
    });
  }

  function init() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    const prof = window.AimStorage.getState().profile;
    document.getElementById('top-sound-btn').classList.toggle('active', prof.soundEnabled);

    renderMainGrid();
    renderHeroProfileSummary();
    bindGlobalUi();
    renderOnboardingStep();
  }

  window.addEventListener('DOMContentLoaded', init);
})();
