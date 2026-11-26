(() => {
  'use strict';

  /* ---------- Утилиты ---------- */
  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const pad = n => String(n).padStart(2, '0');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const fmt = sec => {
    sec = ((sec % 86400) + 86400) % 86400;
    return `${pad(Math.floor(sec / 3600))}:${pad(Math.floor(sec % 3600 / 60))}`;
  };

  const root = document.documentElement;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const KEY = 'lessonTimer.settings.v1';
  const WP_KEY = 'lessonTimer.wallpaper.v1';

  /* ---------- Темы и шрифты ---------- */
  const THEMES = [
    { id: 'midnight', name: 'Полночь', c: ['#0b1020', '#7c8cff'] },
    { id: 'light',    name: 'Светлая', c: ['#eef2fb', '#4f6bff'] },
    { id: 'ocean',    name: 'Океан',   c: ['#04202e', '#29b6f6'] },
    { id: 'sunset',   name: 'Закат',   c: ['#2a0f1e', '#ff7a59'] },
    { id: 'forest',   name: 'Лес',     c: ['#0c1f17', '#4ade80'] },
    { id: 'sakura',   name: 'Сакура',  c: ['#fdeef3', '#ec5b8f'] },
    { id: 'neon',     name: 'Неон',    c: ['#0a0014', '#ff2bd6'] },
    { id: 'mono',     name: 'Графит',  c: ['#141414', '#e5e5e5'] },
    { id: 'redblack', name: 'Алый',    c: ['#0a0606', '#ff2e3f'] },
  ];
  const THEME_COLORS = {
    midnight: '#0b1020', light: '#eef2fb', ocean: '#04202e', sunset: '#2a0f1e',
    forest: '#0c1f17', sakura: '#fdeef3', neon: '#0a0014', mono: '#141414', redblack: '#0a0606',
  };

  const FONTS = [
    { id: 'inter',      name: 'Inter',            stack: '"Inter", system-ui, sans-serif' },
    { id: 'montserrat', name: 'Montserrat',       stack: '"Montserrat", system-ui, sans-serif' },
    { id: 'nunito',     name: 'Nunito',           stack: '"Nunito", system-ui, sans-serif' },
    { id: 'rubik',      name: 'Rubik',            stack: '"Rubik", system-ui, sans-serif' },
    { id: 'comfortaa',  name: 'Comfortaa',        stack: '"Comfortaa", system-ui, sans-serif' },
    { id: 'oswald',     name: 'Oswald',           stack: '"Oswald", "Arial Narrow", sans-serif' },
    { id: 'playfair',   name: 'Playfair Display', stack: '"Playfair Display", Georgia, serif' },
    { id: 'mono',       name: 'JetBrains Mono',   stack: '"JetBrains Mono", Consolas, monospace' },
  ];

  const DEFAULTS = {
    theme: 'midnight',
    font: 'inter',
    start: '08:30',
    lessons: 6,
    lessonDur: 45,
    breakDur: 10,
    individual: false,
    breaks: [],
    blur: 0,
    dim: 30,
    intro: true,
    effects: true,
  };

  /* ---------- Состояние ---------- */
  let S = loadSettings();
  let wallpaper = null;
  try { wallpaper = localStorage.getItem(WP_KEY); } catch {}

  function loadSettings() {
    let raw = {};
    try { raw = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
    const s = { ...DEFAULTS, ...raw };
    s.lessons   = clamp(parseInt(s.lessons)   || DEFAULTS.lessons, 1, 12);
    s.lessonDur = clamp(parseInt(s.lessonDur) || DEFAULTS.lessonDur, 5, 180);
    s.breakDur  = clamp(Number.isFinite(+s.breakDur) ? +s.breakDur : 10, 0, 90);
    s.blur = clamp(+s.blur || 0, 0, 24);
    s.dim  = clamp(+s.dim || 0, 0, 85);
    if (!/^\d{2}:\d{2}$/.test(s.start)) s.start = DEFAULTS.start;
    if (!THEMES.some(t => t.id === s.theme)) s.theme = DEFAULTS.theme;
    if (!FONTS.some(f => f.id === s.font)) s.font = DEFAULTS.font;
    if (!Array.isArray(s.breaks)) s.breaks = [];
    s.individual = !!s.individual;
    s.intro = s.intro !== false;
    s.effects = s.effects !== false;
    return s;
  }

  let saveTimer;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {}
    }, 150);
  }

  function syncBreaks() {
    const n = Math.max(S.lessons - 1, 0);
    S.breaks = Array.from({ length: n }, (_, i) =>
      Number.isFinite(+S.breaks[i]) && S.breaks[i] !== null ? clamp(+S.breaks[i], 0, 120) : S.breakDur);
  }
  const breakAfter = i => (S.individual ? S.breaks[i] : S.breakDur);

  /* ---------- Расписание ---------- */
  let rows = [];
  let firstStart = 0;

  function buildSchedule() {
    syncBreaks();
    const [h, m] = S.start.split(':').map(Number);
    let t = h * 3600 + m * 60;
    firstStart = t;
    rows = [];

    for (let i = 0; i < S.lessons; i++) {
      const start = t, end = t + S.lessonDur * 60;
      rows.push({ type: 'lesson', idx: i, start, end });
      t = end;
      if (i < S.lessons - 1) {
        const b = breakAfter(i);
        if (b > 0) { rows.push({ type: 'break', idx: i, start: t, end: t + b * 60 }); t += b * 60; }
      }
    }
  }

  const listEl = $('#list');
  function renderList() {
    const frag = document.createDocumentFragment();
    rows.forEach((r, i) => {
      const li = document.createElement('li');
      li.className = 'row' + (r.type === 'break' ? ' brk' : '');
      li.style.setProperty('--i', i);
      const n = r.type === 'lesson' ? r.idx + 1 : '☕';
      const label = r.type === 'lesson'
        ? `${fmt(r.start)} – ${fmt(r.end)}`
        : `Перемена ${Math.round((r.end - r.start) / 60)} мин`;
      li.innerHTML = `<span class="n">${n}</span><span class="t">${label}</span><span class="tag"></span>${r.type === 'lesson' ? '<i class="bar"></i>' : ''}`;
      r.el = li; r.tag = li.querySelector('.tag'); r.bar = li.querySelector('.bar'); r.cls = '';
      frag.appendChild(li);
    });
    listEl.replaceChildren(frag);
  }

  /* ---------- Цифры таймера ---------- */
  const timerEl = $('#timer');
  let timerStr = '';
  function setTimer(str) {
    if (str === timerStr) return;
    if (str.length !== timerStr.length) {
      timerEl.replaceChildren(...[...str].map(ch => {
        const s = document.createElement('span');
        if (ch === ':') s.className = 'sep';
        s.textContent = ch;
        return s;
      }));
      timerEl.classList.toggle('long', str.length > 5);
    } else {
      const kids = timerEl.children;
      for (let i = 0; i < str.length; i++) {
        if (str[i] !== timerStr[i]) {
          kids[i].textContent = str[i];
          kids[i].animate(
            [{ transform: 'translateY(-35%)', opacity: 0 }, { transform: 'none', opacity: 1 }],
            { duration: 320, easing: 'cubic-bezier(.22,.9,.3,1)' }
          );
        }
      }
    }
    timerStr = str;
  }
  const fmtRemain = s => {
    const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
    return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
  };

  /* ---------- Основной тик ---------- */
  const hero = $('#hero'), statusEl = $('#status'), subEl = $('#sub'), ringLabel = $('#ringLabel');
  const ringFg = $('#ringFg'), clockEl = $('#clock');
  const C = 2 * Math.PI * 124;
  let lastKey = '', timeoutId;
  let prev = null; // предыдущее состояние, нужно для эффектов на смену

  function computeState(sec) {
    if (!rows.length) return { type: 'after', key: 'after' };
    if (sec < firstStart) return { type: 'before', remain: firstStart - sec, key: 'before' };
    for (const r of rows) {
      if (sec >= r.start && sec < r.end) {
        return {
          type: r.type, row: r, remain: r.end - sec, total: r.end - r.start,
          elapsed: sec - r.start, key: r.type + r.idx,
        };
      }
    }
    return { type: 'after', key: 'after', elapsed: sec - rows[rows.length - 1].end };
  }

  function setRing(fraction, instant) {
    if (instant) ringFg.style.transition = 'none';
    ringFg.style.strokeDashoffset = (C * (1 - fraction)).toFixed(2);
    if (instant) { void ringFg.getBoundingClientRect(); ringFg.style.transition = ''; }
  }

  function setStatus(text) {
    if (statusEl.textContent === text) return;
    statusEl.animate(
      [{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }],
      { duration: 400, easing: 'ease-out' }
    );
    statusEl.textContent = text;
  }

  function tick() {
    const now = new Date();
    const sec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    clockEl.textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

    const st = computeState(sec);
    const changed = st.key !== lastKey;

    if (st.type === 'lesson') {
      if (changed) { hero.dataset.state = 'lesson'; setStatus(`Идёт урок ${st.row.idx + 1}`); }
      setTimer(fmtRemain(st.remain));
      ringLabel.textContent = `до конца урока ${st.row.idx + 1}`;
      subEl.textContent = `Закончится в ${fmt(st.row.end)} · урок ${st.row.idx + 1} из ${S.lessons}`;
      setRing(st.remain / st.total, changed);
      document.title = `${fmtRemain(st.remain)} · урок ${st.row.idx + 1}`;
    } else if (st.type === 'break') {
      if (changed) { hero.dataset.state = 'break'; setStatus('Перемена'); }
      setTimer(fmtRemain(st.remain));
      ringLabel.textContent = 'до конца перемены';
      subEl.textContent = `Следующий урок ${st.row.idx + 2} начнётся в ${fmt(st.row.end)}`;
      setRing(st.remain / st.total, changed);
      document.title = `${fmtRemain(st.remain)} · перемена`;
    } else if (st.type === 'before') {
      if (changed) { hero.dataset.state = 'break'; setStatus('Уроки ещё не начались'); }
      setTimer(fmtRemain(st.remain));
      ringLabel.textContent = 'до начала первого урока';
      subEl.textContent = `Первый урок начнётся в ${fmt(firstStart)}`;
      setRing(1, changed);
      document.title = `${fmtRemain(st.remain)} · до уроков`;
    } else {
      if (changed) { hero.dataset.state = 'lesson'; setStatus('Уроки закончились 🎉'); }
      setTimer('00:00');
      ringLabel.textContent = 'на сегодня всё';
      const toTomorrow = 86400 - sec + firstStart;
      subEl.textContent = `До первого урока завтра: ${Math.floor(toTomorrow / 3600)} ч ${pad(Math.floor(toTomorrow % 3600 / 60))} мин`;
      setRing(0, changed);
      document.title = 'Уроки закончились';
    }

    // последние 10 секунд — пульсация таймера
    hero.classList.toggle('ending', (st.type === 'lesson' || st.type === 'break') && st.remain <= 10);

    updateRows(sec, changed);
    lastKey = st.key;
    detectFx(st);

    timeoutId = setTimeout(tick, 1000 - now.getMilliseconds() + 8);
  }

  function updateRows(sec, changed) {
    for (const r of rows) {
      let cls, tag = '';
      if (sec >= r.end) cls = 'done';
      else if (sec >= r.start) { cls = 'active'; tag = r.type === 'lesson' ? 'идёт' : 'сейчас'; }
      else cls = '';
      if (cls !== r.cls || changed) {
        r.el.classList.toggle('done', cls === 'done');
        r.el.classList.toggle('active', cls === 'active');
        r.tag.textContent = tag || (cls === 'done' ? '✓' : '');
        r.cls = cls;
        if (cls === 'active' && changed) r.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
      if (r.bar) {
        const p = cls === 'active' ? (sec - r.start) / (r.end - r.start) : cls === 'done' ? 1 : 0;
        r.bar.style.transform = `scaleX(${p.toFixed(4)})`;
      }
    }
  }

  function restartTick(keepPrev) {
    clearTimeout(timeoutId);
    lastKey = '';
    if (!keepPrev) prev = null; // после смены настроек эффекты не показываем
    tick();
  }

  /* ---------- Эффекты звонка ---------- */
  const FX = {
    lessonEnd:  { emoji: '🔔', color: '--accent2', n: 46 },
    breakEnd:   { emoji: '📚', color: '--accent',  n: 26 },
    firstStart: { emoji: '🚀', color: '--accent',  n: 30 },
    dayEnd:     { emoji: '🎉', color: '--accent',  n: 110 },
  };

  const alertEl = $('#alert'), flashEl = $('#flash'), fxLayer = $('#fx'), ringEl = $('.ring');
  let fxT1, fxT2, burstT;

  // Определяем момент смены состояния
  function detectFx(st) {
    const cur = { key: st.key, type: st.type, idx: st.row ? st.row.idx : -1 };
    const p = prev;
    prev = cur;

    // показываем только если звонок был только что и вкладка видна
    if (!p || p.key === cur.key || document.hidden || !(st.elapsed <= 3)) return;

    if (p.type === 'lesson' && cur.type === 'break') {
      const mins = Math.round((st.row.end - st.row.start) / 60);
      celebrate('lessonEnd', `Урок ${p.idx + 1} окончен!`,
        `Перемена ${mins} мин · урок ${cur.idx + 2} в ${fmt(st.row.end)}`, st.row);
    } else if (p.type === 'lesson' && cur.type === 'lesson') {
      celebrate('lessonEnd', `Урок ${p.idx + 1} окончен!`, `Сразу начинается урок ${cur.idx + 1}`, st.row);
    } else if (p.type === 'lesson' && cur.type === 'after') {
      celebrate('dayEnd', 'Уроки закончились!', 'Хорошего отдыха 🙌');
    } else if (p.type === 'break' && cur.type === 'lesson') {
      celebrate('breakEnd', 'Перемена закончилась', `Начался урок ${cur.idx + 1} · до ${fmt(st.row.end)}`, st.row);
    } else if (p.type === 'before' && cur.type === 'lesson') {
      celebrate('firstStart', 'Уроки начались!', `Урок 1 · до ${fmt(st.row.end)}`, st.row);
    }
  }

  function celebrate(kind, title, sub, row, force) {
    if (!force && !S.effects) return;
    const cfg = FX[kind];
    if (!cfg) return;
    const fxColor = `var(${cfg.color})`;

    // карточка по центру
    clearTimeout(fxT1); clearTimeout(fxT2);
    alertEl.dataset.kind = kind;
    alertEl.style.setProperty('--fx', fxColor);
    $('#alertEmoji').textContent = cfg.emoji;
    $('#alertTitle').textContent = title;
    $('#alertSub').textContent = sub;
    alertEl.classList.remove('show', 'hide');
    void alertEl.offsetWidth;
    alertEl.classList.add('show');
    fxT1 = setTimeout(() => alertEl.classList.add('hide'), 3200);
    fxT2 = setTimeout(() => alertEl.classList.remove('show', 'hide'), 3750);

    if (reduceMotion) return;

    // волны и «толчок» кольца
    ringEl.style.setProperty('--burst', fxColor);
    ringEl.classList.remove('burst');
    void ringEl.offsetWidth;
    ringEl.classList.add('burst');
    clearTimeout(burstT);
    burstT = setTimeout(() => ringEl.classList.remove('burst'), 2200);
    ringEl.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.07)' }, { transform: 'scale(.98)' }, { transform: 'scale(1)' }],
      { duration: 900, easing: 'cubic-bezier(.22,.9,.3,1)' }
    );

    // вспышка цвета
    flashEl.style.setProperty('--fx', fxColor);
    flashEl.animate([{ opacity: 0 }, { opacity: 1, offset: .15 }, { opacity: 0 }], { duration: 1300, easing: 'ease-out' });

    // подсветка новой строки в расписании
    if (row && row.el) {
      row.el.animate(
        [{ boxShadow: '0 0 0 0 var(--accent)' }, { boxShadow: '0 0 0 12px transparent' }],
        { duration: 1000, easing: 'ease-out' }
      );
    }

    // конфетти
    const rc = ringEl.getBoundingClientRect();
    const cx = clamp(rc.left + rc.width / 2, 0, innerWidth);
    const cy = clamp(rc.top + rc.height / 2, 0, innerHeight);
    const cs = getComputedStyle(root);
    const palette = [cs.getPropertyValue('--accent').trim(), cs.getPropertyValue('--accent2').trim(), '#ffd166', '#ff6b9a'];
    confetti(cfg.n, cx, cy, null, 0, palette);
    if (kind === 'dayEnd') {
      confetti(40, 0, innerHeight, -Math.PI / 3, Math.PI / 4, palette);
      confetti(40, innerWidth, innerHeight, -2 * Math.PI / 3, Math.PI / 4, palette);
    }
  }

  // dir = null → во все стороны, иначе «пушка» в заданном направлении
  function confetti(n, x, y, dir, spread, palette) {
    const items = [];
    const frag = document.createDocumentFragment();

    for (let i = 0; i < n; i++) {
      const el = document.createElement('i');
      el.className = 'confetti';
      const w = 6 + Math.random() * 6, h = w * (1 + Math.random() * .9);
      el.style.cssText =
        `left:${(x - w / 2).toFixed(1)}px;top:${(y - h / 2).toFixed(1)}px;width:${w.toFixed(1)}px;height:${h.toFixed(1)}px;` +
        `background:${palette[i % palette.length]};border-radius:${Math.random() < .3 ? '50%' : '2px'}`;

      const a = dir == null ? Math.random() * Math.PI * 2 : dir + (Math.random() - .5) * spread;
      const v = dir == null ? 260 + Math.random() * 420 : 520 + Math.random() * 520;
      const vx = Math.cos(a) * v;
      const vy = Math.sin(a) * v - (dir == null ? 140 : 0);
      const spin = (Math.random() - .5) * 1400;
      const T = 1.5 + Math.random();

      // траектория с гравитацией и затуханием
      const steps = 9, kf = [];
      for (let k = 0; k <= steps; k++) {
        const f = k / steps, t = f * T;
        kf.push({
          transform: `translate(${(vx * t * .8).toFixed(1)}px,${(vy * t + 450 * t * t).toFixed(1)}px) rotate(${(spin * t).toFixed(0)}deg)`,
          opacity: f < .65 ? 1 : 1 - (f - .65) / .35,
        });
      }
      items.push([el, kf, T]);
      frag.appendChild(el);
    }

    fxLayer.appendChild(frag);
    for (const [el, kf, T] of items) {
      el.animate(kf, { duration: T * 1000, easing: 'linear', fill: 'forwards' }).onfinish = () => el.remove();
    }
  }

  /* ---------- Заставка ---------- */
  const markReady = () => root.classList.add('ready');

  function playIntro() {
    const sp = $('#splash');
    let done = false, t;
    root.classList.add('intro');
    sp.classList.remove('leave');

    const leave = () => {
      if (done) return;
      done = true; clearTimeout(t);
      sp.classList.add('leave');
      markReady();
      setTimeout(() => root.classList.remove('intro'), 1000);
    };
    t = setTimeout(leave, 1900);
    sp.addEventListener('pointerdown', leave, { once: true });
  }

  /* ---------- Применение настроек ---------- */
  function applyTheme() {
    root.dataset.theme = S.theme;
    $('meta[name="theme-color"]').content = THEME_COLORS[S.theme];
    $$('.theme-btn').forEach(b => b.classList.toggle('active', b.dataset.id === S.theme));
  }

  function applyFont(animate) {
    const f = FONTS.find(x => x.id === S.font) || FONTS[0];
    root.style.setProperty('--font', f.stack);
    $$('.font-btn').forEach(b => b.classList.toggle('active', b.dataset.id === S.font));
    if (animate) {
      $('.app').animate(
        [{ opacity: .25, transform: 'scale(.99)' }, { opacity: 1, transform: 'none' }],
        { duration: 400, easing: 'cubic-bezier(.22,.9,.3,1)' }
      );
    }
  }

  function applyWallpaper() {
    const img = $('#bgImage'), dim = $('#bgDim');
    if (wallpaper) {
      img.style.backgroundImage = `url("${wallpaper}")`;
      img.classList.add('on');
    } else {
      img.classList.remove('on');
    }
    img.style.filter = S.blur ? `blur(${S.blur}px)` : '';
    dim.style.opacity = wallpaper ? S.dim / 100 : 0;

    const pv = $('#wpPreview');
    pv.style.backgroundImage = wallpaper ? `url("${wallpaper}")` : '';
    pv.classList.toggle('has', !!wallpaper);
    $('#wpRemove').disabled = !wallpaper;
    $('#blurRange').disabled = $('#dimRange').disabled = !wallpaper;
    $('#blurRange').value = S.blur; $('#blurVal').textContent = S.blur;
    $('#dimRange').value = S.dim;   $('#dimVal').textContent = S.dim;
  }

  /* ---------- UI настроек ---------- */
  function buildThemes() {
    const box = $('#themes');
    THEMES.forEach(t => {
      const b = document.createElement('button');
      b.className = 'theme-btn'; b.dataset.id = t.id; b.type = 'button';
      b.innerHTML = `<span class="sw" style="background:linear-gradient(135deg,${t.c[0]} 0%,${t.c[0]} 40%,${t.c[1]} 100%)"></span>${t.name}`;
      b.addEventListener('click', () => { S.theme = t.id; applyTheme(); save(); });
      box.appendChild(b);
    });
  }

  function buildFonts() {
    const box = $('#fonts');
    FONTS.forEach(f => {
      const b = document.createElement('button');
      b.className = 'font-btn'; b.type = 'button'; b.dataset.id = f.id;
      b.style.fontFamily = f.stack;
      b.innerHTML = `<span class="sample">12:45</span><span class="name">${f.name}</span>`;
      b.addEventListener('click', () => {
        if (S.font === f.id) return;
        S.font = f.id; applyFont(true); save();
      });
      box.appendChild(b);
    });
  }

  const toggleBreaksWrap = () =>
    $('#breaksWrap').classList.toggle('open', S.individual && S.lessons > 1);

  function syncInputs() {
    $('#startInput').value = S.start;
    $$('.stepper[data-key]').forEach(st => { $('input', st).value = S[st.dataset.key]; });
    $('#individual').checked = S.individual;
    $('#optIntro').checked = S.intro;
    $('#optFx').checked = S.effects;
    toggleBreaksWrap();
    renderBreakInputs();
  }

  function renderBreakInputs() {
    const box = $('#breaksList');
    box.replaceChildren(...S.breaks.map((v, i) => {
      const f = document.createElement('div');
      f.className = 'field';
      f.innerHTML = `<label>После урока ${i + 1}</label>
        <div class="stepper"><button type="button" data-d="-1">−</button><input type="number" inputmode="numeric" value="${v}"><button type="button" data-d="1">+</button></div>`;
      const inp = $('input', f);
      const commit = val => {
        val = clamp(parseInt(val) || 0, 0, 120);
        inp.value = val; S.breaks[i] = val; rebuild(); save();
      };
      inp.addEventListener('change', () => commit(inp.value));
      $$('button', f).forEach(b => b.addEventListener('click', () => commit((parseInt(inp.value) || 0) + +b.dataset.d)));
      return f;
    }));
  }

  function rebuild() { buildSchedule(); renderList(); restartTick(); }

  function bindSteppers() {
    $$('.drawer-body > .sec .stepper[data-key]').forEach(st => {
      const key = st.dataset.key, min = +st.dataset.min, max = +st.dataset.max, step = +st.dataset.step;
      const inp = $('input', st);
      const commit = val => {
        val = clamp(parseInt(val), min, max);
        if (Number.isNaN(val)) val = S[key];
        inp.value = val;
        if (val === S[key]) return;
        S[key] = val;
        if (key === 'breakDur') S.breaks = S.breaks.map(() => val);
        if (key === 'lessons') syncBreaks();
        if (key === 'lessons' || key === 'breakDur') { renderBreakInputs(); toggleBreaksWrap(); }
        rebuild(); save();
      };
      inp.addEventListener('change', () => commit(inp.value));
      $$('button', st).forEach(b => b.addEventListener('click', () => {
        const d = +b.dataset.d;
        const cur = parseInt(inp.value) || S[key];
        const next = d > 0 ? Math.floor(cur / step) * step + step : Math.ceil(cur / step) * step - step;
        commit(next);
      }));
    });

    $('#startInput').addEventListener('change', e => {
      if (!e.target.value) { e.target.value = S.start; return; }
      S.start = e.target.value; rebuild(); save();
    });

    $('#individual').addEventListener('change', e => {
      S.individual = e.target.checked;
      if (S.individual) S.breaks = S.breaks.map(() => S.breakDur);
      renderBreakInputs();
      toggleBreaksWrap();
      rebuild(); save();
    });
  }

  /* ---------- Обои ---------- */
  const toastEl = $('#toast'); let toastT;
  function toast(msg) {
    toastEl.textContent = msg; toastEl.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  function fileToWallpaper(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const max = 1920, k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(); };
      img.src = url;
    });
  }

  function bindWallpaper() {
    $('#wpInput').addEventListener('change', async e => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        const data = await fileToWallpaper(file);
        let saved = true;
        try { localStorage.setItem(WP_KEY, data); } catch { saved = false; }
        wallpaper = data; applyWallpaper();
        toast(saved ? 'Обои установлены' : 'Обои установлены, но слишком велики для сохранения');
      } catch { toast('Не удалось открыть изображение'); }
    });

    $('#wpRemove').addEventListener('click', () => {
      wallpaper = null;
      try { localStorage.removeItem(WP_KEY); } catch {}
      applyWallpaper(); toast('Обои убраны');
    });

    $('#blurRange').addEventListener('input', e => {
      S.blur = +e.target.value; $('#blurVal').textContent = S.blur;
      $('#bgImage').style.filter = S.blur ? `blur(${S.blur}px)` : ''; save();
    });
    $('#dimRange').addEventListener('input', e => {
      S.dim = +e.target.value; $('#dimVal').textContent = S.dim;
      $('#bgDim').style.opacity = S.dim / 100; save();
    });
  }

  /* ---------- Панель настроек ---------- */
  const drawer = $('#drawer'), backdrop = $('#backdrop');
  function openDrawer() {
    drawer.classList.add('open'); backdrop.classList.add('show');
    drawer.setAttribute('aria-hidden', 'false');
  }
  function closeDrawer() {
    drawer.classList.remove('open'); backdrop.classList.remove('show');
    drawer.setAttribute('aria-hidden', 'true');
  }
  $('#openSettings').addEventListener('click', openDrawer);
  $('#closeSettings').addEventListener('click', closeDrawer);
  backdrop.addEventListener('click', closeDrawer);
  addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });

  $('#fsBtn').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else root.requestFullscreen?.();
  });

  /* Раздел «Анимации» */
  $('#optIntro').addEventListener('change', e => { S.intro = e.target.checked; save(); });
  $('#optFx').addEventListener('change', e => { S.effects = e.target.checked; save(); });

  const DEMO = {
    lessonEnd: ['Урок окончен!', 'Можно отдохнуть — началась перемена'],
    breakEnd:  ['Перемена закончилась', 'Пора на урок!'],
    dayEnd:    ['Уроки закончились!', 'Хорошего отдыха 🙌'],
  };
  $$('[data-fx]').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.fx;
    closeDrawer();
    setTimeout(() => celebrate(k, DEMO[k][0], DEMO[k][1], null, true), 450);
  }));

  $('#replayIntro').addEventListener('click', () => {
    closeDrawer();
    setTimeout(playIntro, 450);
  });

  $('#resetBtn').addEventListener('click', () => {
    if (!confirm('Сбросить все настройки и обои?')) return;
    S = { ...DEFAULTS, breaks: [] }; wallpaper = null;
    try { localStorage.removeItem(KEY); localStorage.removeItem(WP_KEY); } catch {}
    syncBreaks(); applyTheme(); applyFont(true); applyWallpaper(); syncInputs(); rebuild();
    toast('Настройки сброшены');
  });

  document.addEventListener('visibilitychange', () => { if (!document.hidden) restartTick(true); });

  /* ---------- Старт ---------- */
  buildThemes();
  buildFonts();
  bindSteppers();
  bindWallpaper();
  syncBreaks();
  applyTheme();
  applyFont();
  applyWallpaper();
  syncInputs();
  buildSchedule();
  renderList();
  tick();

  if (root.classList.contains('intro')) playIntro();
  else markReady();
})();