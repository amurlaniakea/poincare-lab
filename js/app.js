// SPDX-FileCopyrightText: 2026 Pedro Sordo Martínez <amurlaniakea@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Geodésicas en el Disco de Poincaré — 0 dependencias, JS vanilla + Canvas 2D.
//
// Convenciones
//  · Coordenadas de disco z = (x, y) con |z| < 1 (disco unidad, "matemáticas": y hacia arriba).
//  · Métrica: ds² = 4 L² (dx² + dy²) / (1 − |z|²)²,  curvatura K = −1/L².
//  · Frontera |z| = 1: infinito conforme (la "frontera holográfica" del juguete AdS/CFT).
//  · Corte UV r_c: regulador |z| ≤ r_c (análogo a z_AdS ≥ ε). Sin él las longitudes divergen.
(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const $ = (id) => document.getElementById(id);
  const cv = $('cv');
  const ctx = cv.getContext('2d');

  // ---------------------------------------------------------------------------
  // 1. ÁLGEBRA VECTORIAL MÍNIMA
  // ---------------------------------------------------------------------------
  const dot = (a, b) => a.x * b.x + a.y * b.y;
  const len = (a) => Math.hypot(a.x, a.y);
  const norm = (a) => { const m = len(a) || 1; return { x: a.x / m, y: a.y / m }; };
  const rot = (a, t) => ({ x: a.x * Math.cos(t) - a.y * Math.sin(t), y: a.x * Math.sin(t) + a.y * Math.cos(t) });
  const wrapPi = (t) => { t = (t + Math.PI) % TAU; if (t < 0) t += TAU; return t - Math.PI; }; // → (−π, π]

  // ---------------------------------------------------------------------------
  // 2. MOTOR GEOMÉTRICO (todo analítico)
  // ---------------------------------------------------------------------------

  // Distancia hiperbólica entre dos puntos del disco:
  //   d(a,b) = L · arcosh( 1 + 2|a−b|² / ((1−|a|²)(1−|b|²)) )
  function hdist(a, b, L) {
    const dx = a.x - b.x, dy = a.y - b.y;
    const arg = 1 + (2 * (dx * dx + dy * dy)) / ((1 - dot(a, a)) * (1 - dot(b, b)));
    return L * Math.acosh(arg);
  }

  // Una geodésica es una de dos cosas:
  //   · 'line': diámetro (recta por el origen) con ángulo `ang`.
  //   · 'arc' : arco de circunferencia de centro c, radio r, ortogonal a la frontera.
  //
  // ORTOGONALIDAD. Dos circunferencias son ortogonales cuando en cada punto de corte
  // los radios son perpendiculares. En el punto de corte A (|A| = 1) el triángulo
  // O–A–C tiene ángulo recto en A, luego Pitágoras:  |c|² = 1 + r²   →  r = √(|c|² − 1).
  function arcFromCenter(c) {
    const cm = len(c);
    const r = Math.sqrt(cm * cm - 1);
    return {
      type: 'arc', c, cm, r,
      th: Math.atan2(c.y, c.x),        // dirección del centro
      gam: Math.acos(r / cm)           // semiapertura vista desde c (ángulo en C del triángulo O–A–C)
    };
  }

  // GEODÉSICA POR UN PUNTO p CON TANGENTE u (problema del "disparo").
  // El centro c está en la normal a u por p:  c = p + s·n,  n ⟂ u, |n| = 1.
  // Imponemos |c|² = r² + 1 con r = |s| (la circunferencia pasa por p, luego r = |c − p| = |s|):
  //   |p|² + 2 s (p·n) + s² = s² + 1   →   s = (1 − |p|²) / (2 p·n)
  // Si p·n = 0 la tangente es radial y la geodésica es un diámetro.
  function geodesicFromPointDir(p, u) {
    const n = { x: -u.y, y: u.x };
    const pn = dot(p, n);
    if (Math.abs(pn) < 1e-6) return { type: 'line', ang: Math.atan2(u.y, u.x) };
    const s = (1 - dot(p, p)) / (2 * pn);
    return arcFromCenter({ x: p.x + s * n.x, y: p.y + s * n.y });
  }

  // GEODÉSICA ENTRE DOS PUNTOS IDEALES (frontera) de ángulos a y b.
  // Por el mismo triángulo rectángulo O–A–C: cos(Δ/2) = 1/|c|, con Δ la separación angular
  // (la menor). El centro cae sobre la bisectriz.
  function geodesicFromIdeal(a, b) {
    const d = wrapPi(b - a);                      // separación con signo
    if (Math.abs(Math.abs(d) - Math.PI) < 1e-9) return { type: 'line', ang: a };
    const mid = a + d / 2;
    const cm = 1 / Math.cos(d / 2);               // d/2 ∈ (−π/2, π/2) → cos > 0
    return arcFromCenter({ x: cm * Math.cos(mid), y: cm * Math.sin(mid) });
  }

  // Extremos de la geodésica sobre la circunferencia |z| = rc (corte UV).
  // Un punto z del arco cumple |z − c|² = r² y |z| = rc, luego z·c = (rc² + |c|² − r²)/2 = (rc² + 1)/2.
  // El ángulo δ entre z y c satisface  cos δ = (rc² + 1) / (2 rc |c|).
  // Devuelve null si el arco no llega a la zona |z| ≤ rc.
  function cutoffEnds(g, rc) {
    if (g.type === 'line') {
      const d = { x: Math.cos(g.ang), y: Math.sin(g.ang) };
      return { a: { x: -rc * d.x, y: -rc * d.y }, b: { x: rc * d.x, y: rc * d.y } };
    }
    const arg = (rc * rc + 1) / (2 * rc * g.cm);
    if (arg > 1) return null;
    const dl = Math.acos(arg);
    return {
      a: { x: rc * Math.cos(g.th - dl), y: rc * Math.sin(g.th - dl) },
      b: { x: rc * Math.cos(g.th + dl), y: rc * Math.sin(g.th + dl) }
    };
  }

  // Muestrea la geodésica recortada al corte rc (lista de puntos del disco).
  function samplePoints(g, rc, n = 240) {
    const e = cutoffEnds(g, rc);
    if (!e) return null;
    const pts = [];
    if (g.type === 'line') {
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        pts.push({ x: e.a.x + t * (e.b.x - e.a.x), y: e.a.y + t * (e.b.y - e.a.y) });
      }
      return { pts, ends: e };
    }
    // Parametrizamos por el ángulo ψ visto desde c. El punto más cercano al origen está
    // en ψ0 = th + π; los extremos quedan a offsets dA < 0 < dB respecto de ψ0.
    const psi0 = g.th + Math.PI;
    const dA = wrapPi(Math.atan2(e.a.y - g.c.y, e.a.x - g.c.x) - psi0);
    const dB = wrapPi(Math.atan2(e.b.y - g.c.y, e.b.x - g.c.x) - psi0);
    for (let i = 0; i <= n; i++) {
      const psi = psi0 + dA + (i / n) * (dB - dA);
      pts.push({ x: g.c.x + g.r * Math.cos(psi), y: g.c.y + g.r * Math.sin(psi) });
    }
    return { pts, ends: e };
  }

  // ---------------------------------------------------------------------------
  // 3. ESTADO
  // ---------------------------------------------------------------------------
  const DEFAULTS = { p: { x: -0.35, y: 0.15 }, u: norm({ x: 1, y: 0.5 }), L: 1, rc: 0.97, fan: 1, grid: 'ideal' };
  const state = { ...DEFAULTS, drag: false };
  let size = 0, cx = 0, cy = 0, R = 0, dpr = 1;

  const toCanvas = (z) => [cx + R * z.x, cy - R * z.y];                 // y invertida
  const toDisk = (px, py) => ({ x: (px - cx) / R, y: -(py - cy) / R });

  // ---------------------------------------------------------------------------
  // 4. RENDER
  // ---------------------------------------------------------------------------
  const GLOW = 15;

  // Neón: SOLO se activa dentro de neon(); todo lo demás se dibuja con shadowBlur = 0.
  function neon(alpha) {
    ctx.shadowBlur = GLOW * dpr;       // shadowBlur no se escala con setTransform: compensamos el dpr
    ctx.shadowColor = '#00f3ff';
    ctx.strokeStyle = '#00f3ff';
    ctx.lineWidth = 2.5;
    ctx.globalAlpha = alpha;
  }
  function flat() {                    // línea nítida, sin brillo (ejes, rejilla, texto)
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    ctx.globalAlpha = 1;
  }

  function strokeSampled(s) {
    ctx.beginPath();
    s.pts.forEach((q, i) => { const [X, Y] = toCanvas(q); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
    ctx.stroke();
  }

  function drawCircle(r, color, dash) {
    flat();
    ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.setLineDash(dash || []);
    ctx.beginPath(); ctx.arc(cx, cy, R * r, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawGrid() {
    if (state.grid === 'none') return;
    flat();
    ctx.strokeStyle = '#1d2630'; ctx.lineWidth = 1;
    const N = 12;                                          // puntos ideales equiespaciados
    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        const g = geodesicFromIdeal((i * TAU) / N, (j * TAU) / N);
        const s = samplePoints(g, 0.9995, 200);
        if (s) strokeSampled(s);
      }
    }
    if (state.grid === 'both') {
      // Círculos a distancia hiperbólica ρ = k·L del origen: r_euclídeo = tanh(ρ / 2L) = tanh(k/2)
      for (let k = 1; k <= 5; k++) drawCircle(Math.tanh(k / 2), '#27303b');
    }
  }

  function currentGeodesic(k) {
    const u = rot(state.u, (k * TAU) / state.fan);
    return geodesicFromPointDir(state.p, u);
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    flat();
    ctx.fillStyle = '#050505'; ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#0a0a0c'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();

    // Ejes cartesianos (nítidos)
    ctx.strokeStyle = '#15151a'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();

    drawGrid();
    drawCircle(1, '#5a5a66');                              // frontera conforme
    drawCircle(state.rc, '#ff2bd6', [4, 4]);               // corte UV

    // Geodésicas con brillo neón
    for (let k = 0; k < state.fan; k++) {
      const s = samplePoints(currentGeodesic(k), state.rc);
      if (!s) continue;
      neon(k === 0 ? 1 : 0.55);
      strokeSampled(s);
    }
    flat();

    // Origen y vector de disparo (sin brillo)
    const [px, py] = toCanvas(state.p);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(px, py, 3.5, 0, TAU); ctx.fill();
    const [qx, qy] = toCanvas({ x: state.p.x + 0.12 * state.u.x, y: state.p.y + 0.12 * state.u.y });
    ctx.strokeStyle = '#ffb000'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(qx, qy); ctx.stroke();

    // Texto (nítido)
    ctx.fillStyle = '#7b8591';
    ctx.font = "12px 'JetBrains Mono','Fira Code','Courier New',monospace";
    ctx.fillText('∂ frontera (|z| = 1)  ·  línea discontinua: corte UV r_c', 10, size - 12);

    readout();
  }

  function fmt(v, d = 4) { return (v >= 0 ? ' ' : '') + v.toFixed(d); }

  function readout() {
    const { p, u, L, rc } = state;
    const g = geodesicFromPointDir(p, u);
    const lines = [];
    lines.push(`p      = (${fmt(p.x)}, ${fmt(p.y)})`);
    lines.push(`u      = (${fmt(u.x)}, ${fmt(u.y)})`);
    lines.push(`d(0,p) = ${(2 * L * Math.atanh(len(p))).toFixed(4)}   [2L·artanh|p|]`);
    if (g.type === 'line') {
      lines.push('tipo   : diámetro (tangente radial)');
    } else {
      lines.push('tipo   : arco ortogonal a la frontera');
      lines.push(`c      = (${fmt(g.c.x)}, ${fmt(g.c.y)})`);
      lines.push(`r      = ${g.r.toFixed(4)}   [√(|c|²−1)]`);
      // Comprobaciones independientes de la construcción: p en la curva y tangente ⟂ radio.
      lines.push(`| |p−c|−r | = ${Math.abs(len({ x: p.x - g.c.x, y: p.y - g.c.y }) - g.r).toExponential(1)}`);
      lines.push(`(c−p)·u   = ${dot({ x: g.c.x - p.x, y: g.c.y - p.y }, u).toExponential(1)}`);
      const b = Math.acos(1 / g.cm) * 180 / Math.PI;
      const t0 = g.th * 180 / Math.PI;
      lines.push(`ideales: ${(t0 - b).toFixed(1)}° y ${(t0 + b).toFixed(1)}°`);
    }
    const e = cutoffEnds(g, rc);
    if (e) {
      lines.push(`longitud |z|≤r_c : ${hdist(e.a, e.b, L).toFixed(4)}`);
      lines.push(`ref. divergencia 2L·ln(1/(1−r_c)) = ${(2 * L * Math.log(1 / (1 - rc))).toFixed(4)}`);
    } else {
      lines.push('la geodésica no entra en |z| ≤ r_c');
    }
    $('out').textContent = lines.join('\n');
  }

  // ---------------------------------------------------------------------------
  // 5. INTERACCIÓN
  // ---------------------------------------------------------------------------
  function resize() {
    dpr = window.devicePixelRatio || 1;
    size = cv.clientWidth;
    cv.width = cv.height = Math.round(size * dpr);
    cx = cy = size / 2;
    R = size / 2 - 14;
    draw();
  }

  function pointerPos(ev) {
    const r = cv.getBoundingClientRect();
    return toDisk(ev.clientX - r.left, ev.clientY - r.top);
  }

  cv.addEventListener('pointerdown', (ev) => {
    const z = pointerPos(ev);
    if (len(z) >= 0.999) return;                           // solo dentro del disco
    state.p = z; state.drag = true;
    cv.setPointerCapture(ev.pointerId);
    draw();
  });
  cv.addEventListener('pointermove', (ev) => {
    if (!state.drag) return;
    const z = pointerPos(ev);
    const v = { x: z.x - state.p.x, y: z.y - state.p.y };
    if (len(v) > 0.01) { state.u = norm(v); draw(); }       // vector de disparo = destino − origen
  });
  const endDrag = () => { state.drag = false; };
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', endDrag);

  function bindRange(id, key, show) {
    const el = $(id), out = $(id + '-out');
    const apply = () => { state[key] = parseFloat(el.value); out.textContent = show(state[key]); draw(); };
    el.addEventListener('input', apply);
    out.textContent = show(parseFloat(el.value));
    return el;
  }
  const sL = bindRange('L', 'L', (v) => v.toFixed(1));
  const sRc = bindRange('rc', 'rc', (v) => v.toFixed(3));
  const sFan = bindRange('fan', 'fan', (v) => String(v));
  const sGrid = $('grid');
  sGrid.addEventListener('change', () => { state.grid = sGrid.value; draw(); });

  $('reset').addEventListener('click', () => {
    Object.assign(state, { p: { ...DEFAULTS.p }, u: { ...DEFAULTS.u }, L: DEFAULTS.L, rc: DEFAULTS.rc, fan: DEFAULTS.fan, grid: DEFAULTS.grid });
    sL.value = DEFAULTS.L; sRc.value = DEFAULTS.rc; sFan.value = DEFAULTS.fan; sGrid.value = DEFAULTS.grid;
    $('L-out').textContent = DEFAULTS.L.toFixed(1);
    $('rc-out').textContent = DEFAULTS.rc.toFixed(3);
    $('fan-out').textContent = String(DEFAULTS.fan);
    draw();
  });

  window.addEventListener('resize', resize);
  resize();
})();
