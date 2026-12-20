(function () {
  const ICONS = {
    target: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/></svg>',
    flame: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 2c1 4-3 6-3 10a4 4 0 0 0 8 0c0-2-1-3.5-2-4.5 3 1.5 5 4.5 5 7.5a8 8 0 1 1-16 0c0-5 4-8.5 8-13z"/></svg>',
    crosshair: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="7"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>',
    track: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 12c2.5-4.5 6-6 9-6s6.5 1.5 9 6c-2.5 4.5-6 6-9 6s-6.5-1.5-9-6z"/><circle cx="12" cy="12" r="2.5"/></svg>',
    bolt: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    recoil: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 19V5M6 11l6-6 6 6"/><path d="M5 19h14"/></svg>',
    sliders: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><line x1="4" y1="6" x2="20" y2="6"/><circle cx="9" cy="6" r="2"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="10" cy="18" r="2"/></svg>',
    chart: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-7"/></svg>',
    gear: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>'
  };

  function showToast(msg) {
    const el = document.getElementById('toast-bar');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 2400);
  }

  function createCustomSelect(containerEl, options, selectedVal, onChange) {
    if (!containerEl) return;
    containerEl.innerHTML = '';
    const wrapper = document.createElement('div');
    wrapper.className = 'custom-select';

    const curOpt = options.find((o) => String(o.value) === String(selectedVal)) || options[0];

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'custom-select-trigger';
    trigger.innerHTML = '<span>' + (curOpt ? curOpt.label : '') + '</span><span>▾</span>';

    const menu = document.createElement('div');
    menu.className = 'custom-select-menu';

    options.forEach((opt) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'custom-select-option' + (String(opt.value) === String(selectedVal) ? ' selected' : '');
      item.innerHTML = '<span>' + opt.label + '</span>' + (String(opt.value) === String(selectedVal) ? '<span>✓</span>' : '');
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        window.AimAudio.click();
        wrapper.classList.remove('open');
        createCustomSelect(containerEl, options, opt.value, onChange);
        if (typeof onChange === 'function') onChange(opt.value);
      });
      menu.appendChild(item);
    });

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      window.AimAudio.click();
      document.querySelectorAll('.custom-select.open').forEach((el) => {
        if (el !== wrapper) el.classList.remove('open');
      });
      wrapper.classList.toggle('open');
    });

    wrapper.appendChild(trigger);
    wrapper.appendChild(menu);
    containerEl.appendChild(wrapper);
  }

  document.addEventListener('click', () => {
    document.querySelectorAll('.custom-select.open').forEach((el) => el.classList.remove('open'));
  });

  function renderSensitivityRows(containerEl, sensObj, onUpdate) {
    if (!containerEl) return;
    containerEl.innerHTML = '';
    const scopes = window.AimStorage.SCOPES;

    scopes.forEach((sc) => {
      const row = document.createElement('div');
      row.className = 'sens-row';
      row.innerHTML = '<div class="sens-row-title">' + sc.label + '</div>';

      const sliders = document.createElement('div');
      sliders.className = 'sens-sliders';

      const specs = [
        { group: 'camera', label: 'الكاميرا', max: 300 },
        { group: 'ads', label: 'ADS (التصويب)', max: 300 },
        { group: 'gyro', label: 'الجايروسكوب', max: 400 }
      ];

      specs.forEach((sp) => {
        const val = Number(sensObj[sp.group][sc.id] || 50);
        const box = document.createElement('div');
        box.className = 'slider-box';

        const head = document.createElement('div');
        head.className = 'slider-head';
        const lbl = document.createElement('span');
        lbl.textContent = sp.label;
        const num = document.createElement('strong');
        num.textContent = String(val);
        head.appendChild(lbl);
        head.appendChild(num);

        const input = document.createElement('input');
        input.type = 'range';
        input.min = '1';
        input.max = String(sp.max);
        input.value = String(val);
        input.addEventListener('input', () => {
          const n = Number(input.value);
          num.textContent = String(n);
          sensObj[sp.group][sc.id] = n;
          if (typeof onUpdate === 'function') onUpdate();
        });

        box.appendChild(head);
        box.appendChild(input);
        sliders.appendChild(box);
      });

      row.appendChild(sliders);
      containerEl.appendChild(row);
    });
  }

  function renderHistoryChart(containerEl, history) {
    if (!containerEl) return;
    if (!history || history.length < 2) {
      containerEl.innerHTML = '<div class="field-hint" style="text-align:center;padding:1.2rem;">أكمل جلستين على الأقل لعرض منحنى التطوّر.</div>';
      return;
    }

    const items = history.slice(0, 10).reverse();
    const w = 640;
    const h = 170;
    const padX = 36;
    const padY = 22;
    const innerW = w - padX * 2;
    const innerH = h - padY * 2;

    const pts = items.map((s, idx) => {
      const x = padX + (items.length === 1 ? innerW / 2 : (idx / (items.length - 1)) * innerW);
      const acc = Math.max(0, Math.min(100, Number(s.accuracyPct) || 0));
      const y = padY + innerH - (acc / 100) * innerH;
      return { x, y, acc };
    });

    const linePath = pts.map((p, i) => (i === 0 ? 'M' : 'L') + p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ');
    const areaPath = linePath + ' L' + pts[pts.length - 1].x.toFixed(1) + ',' + (padY + innerH) + ' L' + pts[0].x.toFixed(1) + ',' + (padY + innerH) + ' Z';

    const circles = pts.map((p) =>
      '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="4.5" fill="#00E5FF" stroke="#070B16" stroke-width="2"/>' +
      '<text x="' + p.x.toFixed(1) + '" y="' + (p.y - 9).toFixed(1) + '" fill="#E2E8F0" font-size="11" text-anchor="middle">' + p.acc + '%</text>'
    ).join('');

    containerEl.innerHTML =
      '<svg viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none">' +
        '<defs><linearGradient id="accGrad" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="#00E5FF" stop-opacity="0.34"/>' +
          '<stop offset="100%" stop-color="#00E5FF" stop-opacity="0.0"/>' +
        '</linearGradient></defs>' +
        '<line x1="' + padX + '" y1="' + (padY + innerH) + '" x2="' + (w - padX) + '" y2="' + (padY + innerH) + '" stroke="rgba(148,163,184,0.22)" stroke-width="1"/>' +
        '<path d="' + areaPath + '" fill="url(#accGrad)"/>' +
        '<path d="' + linePath + '" fill="none" stroke="#00E5FF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
        circles +
      '</svg>';
  }

  window.AimUI = {
    ICONS,
    showToast,
    createCustomSelect,
    renderSensitivityRows,
    renderHistoryChart
  };
})();
