// SPDX-FileCopyrightText: 2026 Pedro Sordo Martínez <amurlaniakea@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Motor geométrico del Disco de Poincaré: funciones puras, sin DOM, auditables.
//  · Coordenadas z = (x, y), |z| < 1.  Métrica: ds² = 4 L² |dz|² / (1 − |z|²)²,  K = −1/L².
//  · Frontera |z| = 1: infinito conforme (frontera "holográfica" del juguete AdS/CFT).
//  · Corte UV r_c: regulador |z| ≤ r_c. Sin él las longitudes divergen.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PoincareEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TAU = Math.PI * 2;
  const dot = (a, b) => a.x * b.x + a.y * b.y;
  const len = (a) => Math.hypot(a.x, a.y);
  const norm = (a) => { const m = len(a) || 1; return { x: a.x / m, y: a.y / m }; };
  const rot = (a, t) => ({ x: a.x * Math.cos(t) - a.y * Math.sin(t), y: a.x * Math.sin(t) + a.y * Math.cos(t) });
  const wrapPi = (t) => { t = (t + Math.PI) % TAU; if (t < 0) t += TAU; return t - Math.PI; }; // → (−π, π]

  // Distancia hiperbólica:  d(a,b) = L · arcosh( 1 + 2|a−b|² / ((1−|a|²)(1−|b|²)) )
  function hdist(a, b, L = 1) {
    const dx = a.x - b.x, dy = a.y - b.y;
    return L * Math.acosh(1 + (2 * (dx * dx + dy * dy)) / ((1 - dot(a, a)) * (1 - dot(b, b))));
  }

  // Geodésica = 'line' (diámetro, ángulo ang) o 'arc' (circunferencia de centro c, radio r).
  // ORTOGONALIDAD: en el punto de corte A (|A| = 1) el triángulo O–A–C es rectángulo en A,
  // luego |c|² = 1 + r²  →  r = √(|c|² − 1).
  function arcFromCenter(c) {
    const cm = len(c);
    const r = Math.sqrt(cm * cm - 1);
    return { type: 'arc', c, cm, r, th: Math.atan2(c.y, c.x), gam: Math.acos(r / cm) };
  }

  // DISPARO: geodésica por p con tangente u. El centro está en la normal: c = p + s·n, n ⟂ u.
  // Imponiendo |c|² = r² + 1 con r = |s|:  |p|² + 2s(p·n) + s² = s² + 1  →  s = (1 − |p|²) / (2 p·n).
  function geodesicFromPointDir(p, u) {
    const n = { x: -u.y, y: u.x };
    const pn = dot(p, n);
    if (Math.abs(pn) < 1e-6) return { type: 'line', ang: Math.atan2(u.y, u.x) };
    const s = (1 - dot(p, p)) / (2 * pn);
    return arcFromCenter({ x: p.x + s * n.x, y: p.y + s * n.y });
  }

  // Geodésica entre dos puntos ideales (ángulos a, b): cos(Δ/2) = 1/|c|, centro en la bisectriz.
  function geodesicFromIdeal(a, b) {
    const d = wrapPi(b - a);
    if (Math.abs(Math.abs(d) - Math.PI) < 1e-9) return { type: 'line', ang: a };
    const mid = a + d / 2, cm = 1 / Math.cos(d / 2);
    return arcFromCenter({ x: cm * Math.cos(mid), y: cm * Math.sin(mid) });
  }

  // Extremos sobre |z| = rc: z·c = (rc² + 1)/2  →  cos δ = (rc² + 1) / (2 rc |c|).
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

  // Polilínea de la geodésica recortada en |z| ≤ rc (muestreo uniforme en el ángulo visto desde c).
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
    const psi0 = g.th + Math.PI; // dirección del punto de la geodésica más cercano al origen
    const dA = wrapPi(Math.atan2(e.a.y - g.c.y, e.a.x - g.c.x) - psi0);
    const dB = wrapPi(Math.atan2(e.b.y - g.c.y, e.b.x - g.c.x) - psi0);
    for (let i = 0; i <= n; i++) {
      const psi = psi0 + dA + (i / n) * (dB - dA);
      pts.push({ x: g.c.x + g.r * Math.cos(psi), y: g.c.y + g.r * Math.sin(psi) });
    }
    return { pts, ends: e };
  }

  // PUNTO A DISTANCIA PROPIA sHat (curvatura −1) de p siguiendo la geodésica de tangente u.
  // La isometría T_p(w) = (w + p)/(1 + p̄·w) lleva el origen a p y su derivada en 0 es 1−|p|² > 0,
  // así que conserva la dirección. Desde el origen, el punto a distancia sHat en dirección u
  // es w = tanh(sHat/2)·u (porque d(0,w) = 2·artanh|w|).
  function pointAtDistance(p, u, sHat) {
    const t = Math.tanh(sHat / 2);
    const w = { x: t * u.x, y: t * u.y };
    const nx = w.x + p.x, ny = w.y + p.y;                    // numerador  w + p
    const dx = 1 + p.x * w.x + p.y * w.y, dy = p.x * w.y - p.y * w.x; // denominador 1 + p̄·w
    const m = dx * dx + dy * dy;
    return { x: (nx * dx + ny * dy) / m, y: (ny * dx - nx * dy) / m };
  }

  // Puntos equiespaciados en longitud propia FÍSICA ds (s = L·sHat), a ambos lados de p, dentro de |z| ≤ rc.
  function sampleByLength(p, u, L, rc, ds, maxN = 4000) {
    const out = [{ s: 0, x: p.x, y: p.y }];
    for (const dir of [1, -1]) {
      for (let k = 1; k <= maxN; k++) {
        const s = dir * k * ds, z = pointAtDistance(p, u, s / L);
        if (len(z) > rc) break;
        out.push({ s, x: z.x, y: z.y });
      }
    }
    return out.sort((a, b) => a.s - b.s);
  }

  // Separación angular Δθ de los dos puntos ideales (frontera) de la geodésica.
  const idealSeparation = (g) => (g.type === 'line' ? Math.PI : 2 * Math.acos(1 / g.cm));

  // Valor teórico de la longitud renormalizada cuando r_c → 1:  2L·ln(2 sin(Δθ/2)).
  // (Es el análogo de S = (c/3)·ln(2 sin(Δθ/2)/ε) de Ryu–Takayanagi, con S = d/4G.)
  const theoryRenormalized = (g, L) => 2 * L * Math.log(2 * Math.sin(idealSeparation(g) / 2));

  // Longitud renormalizada numérica: d(|z|≤rc) − 2L·ln(1/(1−rc)).
  function renormalized(g, rc, L) {
    const e = cutoffEnds(g, rc);
    return e ? hdist(e.a, e.b, L) - 2 * L * Math.log(1 / (1 - rc)) : null;
  }

  return { dot, len, norm, rot, wrapPi, hdist, arcFromCenter, geodesicFromPointDir, geodesicFromIdeal,
           cutoffEnds, samplePoints, pointAtDistance, sampleByLength, idealSeparation,
           theoryRenormalized, renormalized };
});
