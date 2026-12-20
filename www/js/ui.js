(function () {
  const ICONS = {
    flame: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2c1 4-3 6-3 10a4 4 0 0 0 8 0c0-2-1-3.5-2-4.5 3 1.5 5 4.5 5 7.5a8 8 0 1 1-16 0c0-5 4-8.5 8-13z"/></svg>',
    crosshair: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="7"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>',
    track: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12c2.5-4.5 6-6 9-6s6.5 1.5 9 6c-2.5 4.5-6 6-9 6s-6.5-1.5-9-6z"/><circle cx="12" cy="12" r="2.4"/></svg>',
    bolt: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    recoil: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 19V5M6 11l6-6 6 6"/><path d="M5 19h14"/></svg>',
    sliders: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="4" y1="6" x2="20" y2="6"/><circle cx="9" cy="6" r="2"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="10" cy="18" r="2"/></svg>',
    chart: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-7"/></svg>',
    gear: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    flick: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
  };

  function showToast(msg) {
    const el = document.getElementById('toast-bar');
    if (!el) return;
    el.textContent = msg; el.classList.add('show');
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 2300);
  }

  function createCustomSelect(host, opts, val, onChange) {
    if (!host) return;
    host.innerHTML = '';
    const w = document.createElement('div'); w.className = 'c-select';
    const cur = opts.find((o) => String(o.value) === String(val)) || opts[0];
    const trg = document.createElement('button'); trg.type = 'button'; trg.className = 'c-trigger';
    trg.innerHTML = '<span>' + (cur ? cur.label : '') + '</span><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M6 9l6 6 6-6"/></svg>';

    const menu = document.createElement('div'); menu.className = 'c-menu';
    opts.forEach((o) => {
      const b = document.createElement('button'); b.type = 'button';
      const sel = String(o.value) === String(val);
      b.className = 'c-opt' + (sel ? ' selected' : '');
      b.innerHTML = '<span>' + o.label + '</span>' + (sel ? '<span>✓</span>' : '');
      b.addEventListener('click', (e) => {
        e.stopPropagation(); window.AimAudio.click(); w.classList.remove('open');
        createCustomSelect(host, opts, o.value, onChange);
        if (onChange) onChange(o.value);
      });
      menu.appendChild(b);
    });

    trg.addEventListener('click', (e) => {
      e.stopPropagation(); window.AimAudio.click();
      document.querySelectorAll('.c-select.open').forEach((x) => { if (x !== w) x.classList.remove('open'); });
      w.classList.toggle('open');
    });
    w.appendChild(trg); w.appendChild(menu); host.appendChild(w);
  }

  document.addEventListener('click', () => document.querySelectorAll('.c-select.open').forEach((x) => x.classList.remove('open')));

  function renderSensitivityGroup(host, sensTable, maxVal, onUpdate) {
    if (!host) return;
    host.innerHTML = '';
    window.AimStorage.SCOPES.forEach((sc) => {
      const val = Number(sensTable[sc.id] || 60);
      const item = document.createElement('div'); item.className = 'sens-item';
      item.innerHTML = '<div class="sens-item-head"><span>' + sc.label + '</span><span class="sens-val-badge">' + val + '</span></div>';
      const inp = document.createElement('input');
      inp.type = 'range'; inp.min = '1'; inp.max = String(maxVal); inp.value = String(val);
      const badge = item.querySelector('.sens-val-badge');
      inp.addEventListener('input', () => {
        const n = Number(inp.value);
        badge.textContent = String(n);
        sensTable[sc.id] = n;
        if (onUpdate) onUpdate();
      });
      item.appendChild(inp); host.appendChild(item);
    });
  }

  function renderTrendChart(host, history) {
    if (!host) return;
    if (!history || history.length < 2) {
      host.innerHTML = '<div class="sub-note" style="text-align:center;padding:1.4rem;">أكمل جلستين على الأقل لعرض مخطط تطور الأداء.</div>';
      return;
    }
    const items = history.slice(0, 12).reverse();
    const w = 620, h = 165, px = 34, py = 22, iw = w - px * 2, ih = h - py * 2;
    const pts = items.map((s, i) => {
      const acc = Math.max(0, Math.min(100, Number(s.accuracyPct) || 0));
      return { x: px + (i / (items.length - 1)) * iw, y: py + ih - (acc / 100) * ih, acc };
    });
    const path = pts.map((p, i) => (i === 0 ? 'M' : 'L') + p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ');
    const area = path + ' L' + pts[pts.length - 1].x.toFixed(1) + ',' + (py + ih) + ' L' + pts[0].x.toFixed(1) + ',' + (py + ih) + ' Z';
    const dots = pts.map((p) => '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="4.2" fill="#00D9FF" stroke="#080A10" stroke-width="2"/><text x="' + p.x.toFixed(1) + '" y="' + (p.y - 8).toFixed(1) + '" fill="#F4F7FF" font-size="11" text-anchor="middle">' + p.acc + '%</text>').join('');
    host.innerHTML = '<svg viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none"><defs><linearGradient id="tg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#00D9FF" stop-opacity="0.32"/><stop offset="100%" stop-color="#00D9FF" stop-opacity="0"/></linearGradient></defs><line x1="' + px + '" y1="' + (py + ih) + '" x2="' + (w - px) + '" y2="' + (py + ih) + '" stroke="#293244" stroke-width="1"/><path d="' + area + '" fill="url(#tg)"/><path d="' + path + '" fill="none" stroke="#00D9FF" stroke-width="2.8" stroke-linecap="round"/>' + dots + '</svg>';
  }

  function showConfirm(title, msg, onConfirm) {
    const m = document.getElementById('confirm-modal');
    if (!m) return;
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-msg').textContent = msg;
    m.classList.remove('hidden');
    document.getElementById('confirm-ok-btn').onclick = () => { window.AimAudio.click(); m.classList.add('hidden'); onConfirm(); };
    document.getElementById('confirm-cancel-btn').onclick = () => { window.AimAudio.click(); m.classList.add('hidden'); };
  }

  window.AimUI = { ICONS, showToast, createCustomSelect, renderSensitivityGroup, renderTrendChart, showConfirm };
})();
