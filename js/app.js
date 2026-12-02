// SPDX-FileCopyrightText: 2026 Pedro Sordo Martínez <amurlaniakea@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Interfaz del laboratorio (Canvas 2D + DOM nativo). La matemática vive en js/engine.js
// y los textos en js/i18n.js. Cero dependencias.
(() => {
  'use strict';
  const E = window.PoincareEngine, I18N = window.I18N;
  const VERSION = '0.3.0', TAU = Math.PI * 2, GLOW = 15;
  const { len, norm, rot } = E;
  const $ = (id) => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');

  const DEFAULTS = { p: { x: -0.35, y: 0.15 }, u: norm({ x: 1, y: 0.5 }), L: 1, rc: 0.97, fan: 1, grid: 'ideal', mode: 'shot',
                     tri: [{ x: -0.5, y: -0.3 }, { x: 0.55, y: -0.25 }, { x: 0.05, y: 0.6 }],
                     dist: [{ x: -0.55, y: 0.25 }, { x: 0.35, y: -0.2 }] };
  const cloneTri = (v) => v.map((q) => ({ ...q }));
  const state = { ...DEFAULTS, tri: cloneTri(DEFAULTS.tri), dist: cloneTri(DEFAULTS.dist), drag: false, dragTri: -1 };
  const activePts = () => (state.mode === 'dist' ? state.dist : state.tri);   // puntos arrastrables del modo activo
  let size = 0, cx = 0, cy = 0, R = 0, dpr = 1;

  // ---- Idioma --------------------------------------------------------------
  function pickLang() {
    let s = null;
    try { s = localStorage.getItem('poincare-lang'); } catch (e) { /* sin almacenamiento */ }
    if (s && I18N[s]) return s;
    const n = String(navigator.language || 'es').slice(0, 2).toLowerCase();
    return I18N[n] ? n : 'es';
  }
  let lang = pickLang();
  const t = (k) => (I18N[lang] && I18N[lang][k]) || I18N.es[k] || k;

  function applyLang() {
    document.documentElement.lang = lang;
    document.title = t('docTitle');
    $('lang').value = lang;
    document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll('[data-i18n-block]').forEach((el) => {
      el.replaceChildren();
      t(el.dataset.i18nBlock).split('\n\n').forEach((par) => {
        const p = document.createElement('p'); p.textContent = par; el.appendChild(p);
      });
    });
    draw();
  }

  // ---- Modelo (todo viene del motor) --------------------------------------
  function model() {
    const { p, u, L, rc } = state;
    const g = E.geodesicFromPointDir(p, u);
    const ends = E.cutoffEnds(g, rc);
    const length = ends ? E.hdist(ends.a, ends.b, L) : null;
    const div = 2 * L * Math.log(1 / (1 - rc));
    return { g, ends, length, div, ren: length == null ? null : length - div,
             theory: E.theoryRenormalized(g, L), dth: E.idealSeparation(g) };
  }

  // ---- Render --------------------------------------------------------------
  // Neón: solo dentro de neon(); todo lo demás se dibuja con flat() (shadowBlur = 0).
  function neon(alpha) {
    ctx.shadowBlur = GLOW * dpr;   // shadowBlur no escala con setTransform: compensamos el dpr
    ctx.shadowColor = '#00f3ff'; ctx.strokeStyle = '#00f3ff'; ctx.lineWidth = 2.5; ctx.globalAlpha = alpha;
  }
  function flat() { ctx.shadowBlur = 0; ctx.shadowColor = 'transparent'; ctx.globalAlpha = 1; }

  const toCanvas = (z) => [cx + R * z.x, cy - R * z.y];
  const toDisk = (px, py) => ({ x: (px - cx) / R, y: -(py - cy) / R });

  function strokePts(pts) {
    ctx.beginPath();
    pts.forEach((q, i) => { const [X, Y] = toCanvas(q); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
    ctx.stroke();
  }
  function ring(r, color, dash) {
    flat(); ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.setLineDash(dash || []);
    ctx.beginPath(); ctx.arc(cx, cy, R * r, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  }

  function drawGrid() {
    if (state.grid === 'none') return;
    flat(); ctx.strokeStyle = '#1d2630'; ctx.lineWidth = 1;
    const N = 12;   // la forma de estas geodésicas NO depende de L
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      const s = E.samplePoints(E.geodesicFromIdeal((i * TAU) / N, (j * TAU) / N), 0.9995, 200);
      if (s) strokePts(s.pts);
    }
    if (state.grid === 'both') {
      // Círculos a distancia física k (unidades de longitud): r_euclídeo = tanh(k / 2L). Aquí L SÍ se ve.
      for (let k = 1; k <= 12; k++) { const r = Math.tanh(k / (2 * state.L)); if (r > 0.9995) break; ring(r, '#2d3844'); }
    }
  }

  // Modo triángulo: lados = segmentos geodésicos; ángulos = ángulos entre tangentes (modelo conforme).
  function drawTriangle() {
    const V = state.tri, T = E.triangle(V[0], V[1], V[2], state.L);
    flat(); ctx.strokeStyle = '#3a3a46'; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);   // triángulo euclídeo de referencia
    ctx.beginPath(); V.forEach((q, i) => { const [X, Y] = toCanvas(q); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
    ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
    for (let i = 0; i < 3; i++) { neon(1); strokePts(E.segmentPoints(V[i], V[(i + 1) % 3], 120)); }
    flat();
    ctx.font = "13px 'JetBrains Mono','Fira Code','Courier New',monospace"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ['A', 'B', 'C'].forEach((name, i) => {
      const P = V[i], u = E.directionTo(P, V[(i + 1) % 3]), v = E.directionTo(P, V[(i + 2) % 3]);
      const [X, Y] = toCanvas(P);
      const a1 = -Math.atan2(u.y, u.x), d = E.wrapPi(-Math.atan2(v.y, v.x) - a1), mid = a1 + d / 2;   // y de canvas invertida
      ctx.strokeStyle = '#ffb000'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(X, Y, 16, a1, a1 + d, d < 0); ctx.stroke();
      ctx.fillStyle = '#ffb000'; ctx.fillText((T.angles[i] * 180 / Math.PI).toFixed(1) + '°', X + 36 * Math.cos(mid), Y + 36 * Math.sin(mid));
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(X, Y, 4, 0, TAU); ctx.fill();
      ctx.fillText(name, X - 16 * Math.cos(mid), Y - 16 * Math.sin(mid));
    });
    ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#7b8591'; ctx.font = "12px 'JetBrains Mono','Fira Code','Courier New',monospace";
    ctx.fillText(`Σ = ${(T.sum * 180 / Math.PI).toFixed(2)}° < 180° · δ = ${T.defect.toFixed(4)} rad · ${t('canvasTri2')}`, 10, size - 28);
    ctx.fillText(t('canvasTri1'), 10, size - 12);
  }

  // Modo distancia: d(P,Q) analítica, círculos hiperbólicos (descentrados), punto medio y pasos de longitud propia.
  function drawDistance() {
    const [P, Q] = state.dist, L = state.L, dHat = E.hdist(P, Q, 1), M = E.midpoint(P, Q);
    const Me = { x: (P.x + Q.x) / 2, y: (P.y + Q.y) / 2 };
    const circ = (C, col) => {
      const h = E.hcircle(C, dHat), [X, Y] = toCanvas(h.c);
      flat(); ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.arc(X, Y, R * h.r, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    };
    circ(P, '#2f6b75'); circ(Q, '#7a3a72');
    flat(); ctx.strokeStyle = '#3a3a46'; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);   // segmento euclídeo de referencia
    const [a, b] = toCanvas(P), [c, d] = toCanvas(Q);
    ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); ctx.setLineDash([]);
    neon(1); strokePts(E.segmentPoints(P, Q, 120)); flat();
    const u = E.directionTo(P, Q);
    ctx.fillStyle = '#ffb000';
    for (let k = 0; k <= Math.floor(dHat * L); k++) {   // pasos iguales de longitud propia física Δs = 1
      const [X, Y] = toCanvas(E.pointAtDistance(P, u, k / L)); ctx.beginPath(); ctx.arc(X, Y, 2.4, 0, TAU); ctx.fill();
    }
    const [mx, my] = toCanvas(M), [ex, ey] = toCanvas(Me);
    ctx.strokeStyle = '#7b8591'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(ex, ey, 4, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#00f3ff'; ctx.beginPath(); ctx.arc(mx, my, 4, 0, TAU); ctx.fill();
    ctx.font = "13px 'JetBrains Mono','Fira Code','Courier New',monospace";
    ctx.fillStyle = '#ffffff';
    [['P', P], ['Q', Q]].forEach(([n, z]) => { const [X, Y] = toCanvas(z); ctx.beginPath(); ctx.arc(X, Y, 4, 0, TAU); ctx.fill(); ctx.fillText(n, X + 8, Y - 8); });
    ctx.fillStyle = '#00f3ff'; ctx.fillText('M', mx + 8, my + 16);
    const dE = Math.hypot(P.x - Q.x, P.y - Q.y);
    ctx.fillStyle = '#7b8591'; ctx.font = "12px 'JetBrains Mono','Fira Code','Courier New',monospace";
    ctx.fillText(`d = ${(dHat * L).toFixed(3)} · |P−Q| = ${dE.toFixed(3)} · d / |P−Q| = ${dE > 0 ? (dHat * L / dE).toFixed(2) : '—'}`, 10, size - 28);
    ctx.fillText(t('canvasDist1'), 10, size - 12);
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); flat();
    ctx.fillStyle = '#050505'; ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#0a0a0c'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#15151a'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();

    drawGrid();
    ring(1, '#5a5a66');
    if (state.mode === 'tri') { drawTriangle(); renderData(); return; }
    if (state.mode === 'dist') { drawDistance(); renderData(); return; }
    ring(state.rc, '#ff2bd6', [4, 4]);

    for (let k = 0; k < state.fan; k++) {
      const u = rot(state.u, (k * TAU) / state.fan);
      const s = E.samplePoints(E.geodesicFromPointDir(state.p, u), state.rc);
      if (!s) continue;
      neon(k === 0 ? 1 : 0.55); strokePts(s.pts);
    }
    flat();

    // Puntos ámbar: pasos iguales de longitud propia física (Δs = 1) → L cambia su densidad.
    ctx.fillStyle = '#ffb000';
    for (const q of E.sampleByLength(state.p, state.u, state.L, state.rc, 1)) {
      const [X, Y] = toCanvas(q); ctx.beginPath(); ctx.arc(X, Y, 2.4, 0, TAU); ctx.fill();
    }
    const [px, py] = toCanvas(state.p);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(px, py, 3.5, 0, TAU); ctx.fill();
    const [qx, qy] = toCanvas({ x: state.p.x + 0.12 * state.u.x, y: state.p.y + 0.12 * state.u.y });
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(qx, qy); ctx.stroke();

    ctx.fillStyle = '#7b8591'; ctx.font = "12px 'JetBrains Mono','Fira Code','Courier New',monospace";
    ctx.fillText(t('canvas1'), 10, size - 28); ctx.fillText(t('canvas2'), 10, size - 12);
    renderData();
  }

  // ---- Panel de datos ------------------------------------------------------
  // Datos del modo distancia (también los usa la exportación JSON).
  function distInfo() {
    const [P, Q] = state.dist, L = state.L, dHat = E.hdist(P, Q, 1), M = E.midpoint(P, Q);
    const Me = { x: (P.x + Q.x) / 2, y: (P.y + Q.y) / 2 }, dE = Math.hypot(P.x - Q.x, P.y - Q.y);
    return { P, Q, M, Me, d: dHat * L, dHat, dE, ratio: dE > 0 ? (dHat * L) / dE : null,
             d0P: 2 * L * Math.atanh(len(P)), d0Q: 2 * L * Math.atanh(len(Q)),
             moff: Math.hypot(M.x - Me.x, M.y - Me.y), steps: Math.floor(dHat * L),
             chk1: Math.abs(E.hdist(P, M, L) - E.hdist(M, Q, L)), chk2: Math.abs(E.hdist(P, M, L) + E.hdist(M, Q, L) - dHat * L) };
  }

  function distGroups() {
    const D = distInfo(), f = (v, n = 4) => v.toFixed(n), Pt = (q) => `(${f(q.x, 3)}, ${f(q.y, 3)})`;
    return [
      { title: t('grp_pts'), rows: [['P', Pt(D.P)], ['Q', Pt(D.Q)], [t('k_d0P'), f(D.d0P)], [t('k_d0Q'), f(D.d0Q)]] },
      { title: t('grp_dist'), rows: [[t('k_dh'), f(D.d), 'hi'], [t('k_dhat'), f(D.dHat)], [t('k_de'), f(D.dE)],
        [t('k_ratio'), D.ratio == null ? '—' : f(D.ratio, 3), 'hi'], [t('k_steps'), String(D.steps)]] },
      { title: t('grp_mid'), rows: [[t('k_M'), Pt(D.M), 'hi'], [t('k_Me'), Pt(D.Me)], [t('k_Moff'), f(D.moff)]] },
      { title: t('grp_chk'), rows: [[t('k_chk1'), D.chk1.toExponential(1), 'ok'], [t('k_chk2'), D.chk2.toExponential(1), 'ok']] }];
  }

  function triGroups() {
    const { tri, L } = state, T = E.triangle(tri[0], tri[1], tri[2], L);
    const f = (v, d = 4) => v.toFixed(d), deg = (a) => (a * 180) / Math.PI, P = (q) => `(${f(q.x, 3)}, ${f(q.y, 3)})`;
    const res = Number.isFinite(T.lawResidual) ? deg(T.lawResidual).toExponential(1) : '—';
    return [
      { title: t('grp_vert'), rows: [['A', P(tri[0])], ['B', P(tri[1])], ['C', P(tri[2])]] },
      { title: t('grp_ang'), rows: [[t('k_alpha'), f(deg(T.angles[0]), 3)], [t('k_beta'), f(deg(T.angles[1]), 3)],
        [t('k_gamma'), f(deg(T.angles[2]), 3)], [t('k_sum'), f(deg(T.sum), 3), 'hi'], [t('k_sumE'), '180.000']] },
      { title: t('grp_area'), rows: [[t('k_defect'), f(T.defect), 'hi'], [t('k_K'), f(-1 / (L * L))],
        [t('k_area'), f(T.area), 'hi'], [t('k_areamax'), f(Math.PI * L * L)]] },
      { title: t('grp_side'), rows: [['a = BC', f(T.sides.a)], ['b = CA', f(T.sides.b)], ['c = AB', f(T.sides.c)]] },
      { title: t('grp_chk'), rows: [[t('k_lawres'), res, 'ok']] }];
  }

  function dataGroups(m) {
    if (state.mode === 'tri') return triGroups();
    if (state.mode === 'dist') return distGroups();
    const { p, u, L } = state, g = m.g;
    const f = (v, d = 4) => v.toFixed(d), deg = (a) => (a * 180) / Math.PI;
    const geo = [[t('k_type'), g.type === 'arc' ? t('v_arc') : t('v_diam'), 'hi']];
    const chk = [];
    if (g.type === 'arc') {
      const b = Math.acos(1 / g.cm), t0 = deg(g.th);
      geo.push([t('k_c'), `(${f(g.c.x)}, ${f(g.c.y)})`], [t('k_r'), f(g.r)],
               [t('k_ideal'), `${f(t0 - deg(b), 1)} · ${f(t0 + deg(b), 1)}`]);
      const res1 = Math.abs(len({ x: p.x - g.c.x, y: p.y - g.c.y }) - g.r);
      const res2 = Math.abs((g.c.x - p.x) * u.x + (g.c.y - p.y) * u.y);
      chk.push([t('k_res1'), res1.toExponential(1), 'ok'], [t('k_res2'), res2.toExponential(1), 'ok']);
    }
    geo.push([t('k_dth'), f(deg(m.dth), 2)]);
    const lengths = m.length == null ? [[t('k_len'), t('v_none')]] : [
      [t('k_len'), f(m.length), 'hi'], [t('k_div'), f(m.div)], [t('k_ren'), f(m.ren), 'hi'],
      [t('k_theory'), f(m.theory)], [t('k_diff'), f(m.ren - m.theory)]];
    lengths.push([t('k_K'), f(-1 / (L * L))]);
    const groups = [
      { title: t('grp_shot'), rows: [[t('k_p'), `(${f(p.x)}, ${f(p.y)})`], [t('k_absp'), f(len(p))],
        [t('k_d0'), f(2 * L * Math.atanh(len(p)))], [t('k_ang'), f(deg(Math.atan2(u.y, u.x)), 1)]] },
      { title: t('grp_geo'), rows: geo },
      { title: t('grp_len'), rows: lengths }];
    if (chk.length) groups.push({ title: t('grp_chk'), rows: chk });
    return groups;
  }

  function renderData() {
    const root = $('datos'); root.replaceChildren();
    for (const grp of dataGroups(model())) {
      const sec = document.createElement('section'); sec.className = 'card';
      const h = document.createElement('h3'); h.textContent = grp.title; sec.appendChild(h);
      const dl = document.createElement('dl');
      for (const [k, v, cls] of grp.rows) {
        const dt = document.createElement('dt'); dt.textContent = k;
        const dd = document.createElement('dd'); dd.textContent = v; if (cls) dd.className = cls;
        dl.appendChild(dt); dl.appendChild(dd);
      }
      sec.appendChild(dl); root.appendChild(sec);
    }
  }

  // ---- Exportación ---------------------------------------------------------
  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const curve = () => E.sampleByLength(state.p, state.u, state.L, state.rc, 0.05);

  function exportPng() { draw(); cv.toBlob((b) => { if (b) download(b, 'poincare-lab.png'); }, 'image/png'); }

  function exportJson() {
    const m = model(), g = m.g;
    const out = {
      app: 'poincare-lab', version: VERSION, created: new Date().toISOString(),
      mode: state.mode, params: { L: state.L, r_c: state.rc, fan: state.fan, grid: state.grid },
      distance: distInfo(),
      triangle: (() => { const T = E.triangle(state.tri[0], state.tri[1], state.tri[2], state.L);
        return { vertices: state.tri, angles_rad: T.angles, sum_rad: T.sum, defect_rad: T.defect, area: T.area, sides: T.sides }; })(),
      shot: { p: state.p, u: state.u },
      geodesic: g.type === 'arc'
        ? { type: 'arc', center: g.c, radius: g.r, ideal_angle_deg: [(g.th - Math.acos(1 / g.cm)) * 180 / Math.PI, (g.th + Math.acos(1 / g.cm)) * 180 / Math.PI] }
        : { type: 'diameter', angle_deg: g.ang * 180 / Math.PI },
      delta_theta_rad: m.dth, curvature_K: -1 / (state.L * state.L),
      lengths: { in_cutoff: m.length, divergent_part: m.div, renormalized: m.ren, theory_renormalized: m.theory },
      curve_columns: ['s_physical', 'x', 'y'],
      curve: curve().map((q) => [q.s, q.x, q.y])
    };
    download(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }), 'poincare-lab.json');
  }

  function exportCsv() {
    if (state.mode === 'dist') {   // geodésica P→Q parametrizada por longitud propia física
      const [P, Q] = state.dist, u = E.directionTo(P, Q), dPhys = E.hdist(P, Q, state.L), N = 100;
      const rows = [`# poincare-lab ${VERSION}; distancia; L=${state.L}; d=${dPhys}`, 's,x,y'];
      for (let k = 0; k <= N; k++) { const s = (k / N) * dPhys, z = E.pointAtDistance(P, u, s / state.L); rows.push([+s.toFixed(9), +z.x.toFixed(9), +z.y.toFixed(9)].join(',')); }
      download(new Blob([rows.join('\n') + '\n'], { type: 'text/csv' }), 'poincare-lab-distancia.csv');
      return;
    }
    if (state.mode === 'tri') {
      const rows = [`# poincare-lab ${VERSION}; triangulo hiperbolico; L=${state.L}`, 'side,i,x,y'];
      [['AB', 0, 1], ['BC', 1, 2], ['CA', 2, 0]].forEach(([n, i, j]) =>
        E.segmentPoints(state.tri[i], state.tri[j], 100).forEach((q, k) => rows.push([n, k, +q.x.toFixed(9), +q.y.toFixed(9)].join(','))));
      download(new Blob([rows.join('\n') + '\n'], { type: 'text/csv' }), 'poincare-lab-triangulo.csv');
      return;
    }
    const lines = [`# poincare-lab ${VERSION}; L=${state.L}; r_c=${state.rc}`,
                   `# p=(${state.p.x},${state.p.y}); u=(${state.u.x},${state.u.y}); s = longitud propia fisica desde p`,
                   's,x,y,abs_z'];
    for (const q of curve()) lines.push([q.s, q.x, q.y, Math.hypot(q.x, q.y)].map((v) => +v.toFixed(9)).join(','));
    download(new Blob([lines.join('\n') + '\n'], { type: 'text/csv' }), 'poincare-lab.csv');
  }

  // ---- Interacción ---------------------------------------------------------
  function resize() {
    dpr = window.devicePixelRatio || 1; size = cv.clientWidth;
    cv.width = cv.height = Math.round(size * dpr); cx = cy = size / 2; R = size / 2 - 14; draw();
  }
  function pointerPos(ev) { const r = cv.getBoundingClientRect(); return toDisk(ev.clientX - r.left, ev.clientY - r.top); }

  cv.addEventListener('pointerdown', (ev) => {
    const z = pointerPos(ev); if (len(z) >= 0.999) return;
    if (state.mode !== 'shot') {   // mover el punto más cercano al clic
      const pts = activePts();
      let k = 0, best = Infinity;
      pts.forEach((q, i) => { const d = Math.hypot(q.x - z.x, q.y - z.y); if (d < best) { best = d; k = i; } });
      state.dragTri = k; pts[k] = z; cv.setPointerCapture(ev.pointerId); draw(); return;
    }
    state.p = z; state.drag = true; cv.setPointerCapture(ev.pointerId); draw();
  });
  cv.addEventListener('pointermove', (ev) => {
    if (state.mode !== 'shot') {
      if (state.dragTri < 0) return;
      const z = pointerPos(ev), m = len(z);
      activePts()[state.dragTri] = m > 0.995 ? { x: (z.x * 0.995) / m, y: (z.y * 0.995) / m } : z; draw(); return;
    }
    if (!state.drag) return;
    const z = pointerPos(ev), v = { x: z.x - state.p.x, y: z.y - state.p.y };
    if (len(v) > 0.01) { state.u = norm(v); draw(); }
  });
  const endDrag = () => { state.drag = false; state.dragTri = -1; };
  cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);

  function bindRange(id, key, show) {
    const el = $(id), out = $(id + '-out');
    el.addEventListener('input', () => { state[key] = parseFloat(el.value); out.textContent = show(state[key]); draw(); });
    out.textContent = show(parseFloat(el.value));
    return el;
  }
  const sL = bindRange('L', 'L', (v) => v.toFixed(1));
  const sRc = bindRange('rc', 'rc', (v) => v.toFixed(3));
  const sFan = bindRange('fan', 'fan', (v) => String(v));
  const sGrid = $('grid');
  sGrid.addEventListener('change', () => { state.grid = sGrid.value; draw(); });

  const sMode = $('mode');
  function setMode(m) {
    state.mode = m; sMode.value = m;
    $('help').dataset.i18n = m === 'tri' ? 'helpTri' : m === 'dist' ? 'helpDist' : 'help';
    $('rc').disabled = $('fan').disabled = m !== 'shot';   // sin efecto fuera del modo disparo
    applyLang();
  }
  sMode.addEventListener('change', () => setMode(sMode.value));

  $('reset').addEventListener('click', () => {
    Object.assign(state, { tri: cloneTri(DEFAULTS.tri), dist: cloneTri(DEFAULTS.dist), p: { ...DEFAULTS.p }, u: { ...DEFAULTS.u }, L: DEFAULTS.L, rc: DEFAULTS.rc, fan: DEFAULTS.fan, grid: DEFAULTS.grid });
    sL.value = DEFAULTS.L; sRc.value = DEFAULTS.rc; sFan.value = DEFAULTS.fan; sGrid.value = DEFAULTS.grid;
    $('L-out').textContent = DEFAULTS.L.toFixed(1); $('rc-out').textContent = DEFAULTS.rc.toFixed(3); $('fan-out').textContent = String(DEFAULTS.fan);
    setMode('shot');
  });
  $('png').addEventListener('click', exportPng);
  $('json').addEventListener('click', exportJson);
  $('csv').addEventListener('click', exportCsv);
  $('lang').addEventListener('change', (ev) => {
    lang = ev.target.value;
    try { localStorage.setItem('poincare-lang', lang); } catch (e) { /* ignorar */ }
    applyLang();
  });

  window.addEventListener('resize', resize);
  resize();
  applyLang();
})();
