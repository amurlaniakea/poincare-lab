// SPDX-FileCopyrightText: 2026 Pedro Sordo Martínez <amurlaniakea@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../js/engine.js');

const near = (a, b, tol = 1e-9, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} vs ${b}`);
const cases = [
  [{ x: -0.35, y: 0.15 }, 0.5], [{ x: 0.6, y: -0.2 }, 2.3], [{ x: 0.1, y: 0.8 }, -1.0], [{ x: -0.7, y: -0.1 }, 3.0]
].map(([p, a]) => [p, { x: Math.cos(a), y: Math.sin(a) }]);

test('arco ortogonal: |c|² − r² = 1, p sobre la curva y tangente ⟂ radio', () => {
  for (const [p, u] of cases) {
    const g = E.geodesicFromPointDir(p, u);
    assert.equal(g.type, 'arc');
    near(g.cm * g.cm - g.r * g.r, 1, 1e-9, 'ortogonalidad');
    near(E.len({ x: p.x - g.c.x, y: p.y - g.c.y }), g.r, 1e-9, 'p en la curva');
    near(E.dot({ x: g.c.x - p.x, y: g.c.y - p.y }, u), 0, 1e-9, 'tangente');
  }
});

test('tangente radial → diámetro', () => {
  assert.equal(E.geodesicFromPointDir({ x: 0.2, y: 0 }, { x: 1, y: 0 }).type, 'line');
  assert.equal(E.geodesicFromPointDir({ x: 0, y: 0 }, { x: 0.3, y: 0.95 }).type, 'line');
});

test('geodesicFromIdeal pasa por los dos puntos ideales y es ortogonal', () => {
  const a = 0.3, b = 1.9, g = E.geodesicFromIdeal(a, b);
  for (const th of [a, b]) near(E.len({ x: Math.cos(th) - g.c.x, y: Math.sin(th) - g.c.y }), g.r, 1e-9);
  near(g.cm * g.cm - g.r * g.r, 1, 1e-9);
  assert.equal(E.geodesicFromIdeal(0, Math.PI).type, 'line');
});

test('extremos en el corte: |z| = rc y sobre la circunferencia', () => {
  for (const [p, u] of cases) {
    const g = E.geodesicFromPointDir(p, u), e = E.cutoffEnds(g, 0.97);
    for (const q of [e.a, e.b]) {
      near(E.len(q), 0.97, 1e-9);
      near(E.len({ x: q.x - g.c.x, y: q.y - g.c.y }), g.r, 1e-9);
    }
  }
});

test('pointAtDistance: distancia propia exacta, sobre la geodésica y con la tangente u', () => {
  for (const [p, u] of cases) {
    const g = E.geodesicFromPointDir(p, u);
    for (const s of [0.7, -1.3, 2.1]) {
      const z = E.pointAtDistance(p, u, s);
      near(E.hdist(p, z, 1), Math.abs(s), 1e-9, 'distancia');
      near(E.len({ x: z.x - g.c.x, y: z.y - g.c.y }), g.r, 1e-9, 'sobre la geodésica');
    }
    const z = E.pointAtDistance(p, u, 1e-6), d = E.norm({ x: z.x - p.x, y: z.y - p.y });
    near(d.x, u.x, 1e-5); near(d.y, u.y, 1e-5);
  }
});

test('sampleByLength: pasos de longitud física ds y dependencia de L', () => {
  const [p, u] = cases[0];
  for (const L of [0.5, 1, 2.3]) {
    const pts = E.sampleByLength(p, u, L, 0.97, 0.25);
    for (let i = 1; i < pts.length; i++) {
      near(E.hdist(pts[i - 1], pts[i], L), pts[i].s - pts[i - 1].s, 1e-8, `L=${L}`);
      assert.ok(E.len(pts[i]) <= 0.97 + 1e-12);
    }
  }
  assert.ok(E.sampleByLength(p, u, 0.5, 0.97, 0.25).length < E.sampleByLength(p, u, 2.3, 0.97, 0.25).length);
});

test('longitud renormalizada → 2L·ln(2 sin(Δθ/2)) cuando rc → 1', () => {
  for (const [p, u] of [...cases, [{ x: 0, y: 0 }, { x: 1, y: 0 }]]) {
    for (const L of [1, 2.3]) {
      const g = E.geodesicFromPointDir(p, u);
      near(E.renormalized(g, 1 - 1e-7, L), E.theoryRenormalized(g, L), 1e-4, `L=${L}`);
    }
  }
});

test('la forma de la geodésica no depende de L (solo las longitudes)', () => {
  const [p, u] = cases[1], g = E.geodesicFromPointDir(p, u), e = E.cutoffEnds(g, 0.9);
  near(E.hdist(e.a, e.b, 3) / 3, E.hdist(e.a, e.b, 1), 1e-12);
});

// ---- Triángulo hiperbólico --------------------------------------------------
const tris = [
  [{ x: -0.5, y: -0.3 }, { x: 0.55, y: -0.25 }, { x: 0.05, y: 0.6 }],
  [{ x: 0.1, y: 0.2 }, { x: -0.7, y: 0.4 }, { x: 0.3, y: -0.8 }],
  [{ x: 0.0, y: 0.0 }, { x: 0.5, y: 0.1 }, { x: 0.2, y: 0.6 }]
];

test('segmentPoints: extremos, equidistancia y pertenencia a la geodésica', () => {
  const [A, B] = tris[0], pts = E.segmentPoints(A, B, 40), g = E.geodesicFromPointDir(A, E.directionTo(A, B));
  near(pts[0].x, A.x, 1e-12); near(pts[40].x, B.x, 1e-9); near(pts[40].y, B.y, 1e-9);
  near(E.hdist(A, pts[20], 1), E.hdist(pts[20], B, 1), 1e-9);
  for (const q of pts) near(E.len({ x: q.x - g.c.x, y: q.y - g.c.y }), g.r, 1e-9);
});

test('ángulos por tangentes = ángulos por la ley hiperbólica de cosenos', () => {
  for (const [A, B, C] of tris) for (const L of [1, 2.3]) {
    const T = E.triangle(A, B, C, L);
    assert.ok(T.lawResidual < 1e-9, `residuo ${T.lawResidual}`);
    assert.ok(T.sum < Math.PI && T.defect > 0);
  }
});

test('Gauss–Bonnet: el área = L²·(π − Σ) coincide con la integración numérica de la métrica', () => {
  const [A, B, C] = tris[0], T = E.triangle(A, B, C, 1);
  // Semiplano de cada lado: signo respecto de su geodésica, calculado con el vértice opuesto.
  const side = (P, Q, R) => {
    const g = E.geodesicFromPointDir(P, E.directionTo(P, Q));
    const f = g.type === 'arc' ? (z) => Math.hypot(z.x - g.c.x, z.y - g.c.y) - g.r
                               : (z) => Math.cos(g.ang) * z.y - Math.sin(g.ang) * z.x;
    const s = Math.sign(f(R));
    return (z) => Math.sign(f(z)) === s;
  };
  const inside = [side(A, B, C), side(B, C, A), side(C, A, B)];
  const x0 = -0.6, x1 = 0.65, y0 = -0.35, y1 = 0.65, n = 1600, hx = (x1 - x0) / n, hy = (y1 - y0) / n;
  let area = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const z = { x: x0 + (i + 0.5) * hx, y: y0 + (j + 0.5) * hy };
    if (inside[0](z) && inside[1](z) && inside[2](z)) area += (4 / (1 - (z.x * z.x + z.y * z.y)) ** 2) * hx * hy;
  }
  near(area, T.defect, 4e-3, `integral ${area} vs δ ${T.defect}`);
});

test('triángulo pequeño: δ ≈ 4·(área euclídea) cerca del origen (K = −1)', () => {
  const s = 1e-3, A = { x: 0, y: 0 }, B = { x: s, y: 0 }, C = { x: 0, y: s };
  const T = E.triangle(A, B, C, 1), areaE = (s * s) / 2;
  assert.ok(Math.abs(T.defect / (4 * areaE) - 1) < 1e-3, `razón ${T.defect / (4 * areaE)}`);
});

test('triángulo ideal (vértices en la frontera): Σ → 0, área → π·L²', () => {
  const r = 1 - 1e-6, v = (a) => ({ x: r * Math.cos(a), y: r * Math.sin(a) });
  const T = E.triangle(v(0.3), v(2.4), v(4.4), 1);
  assert.ok(T.sum < 1e-2, `Σ=${T.sum}`);
  near(T.area, Math.PI, 1e-2);
});

test('el área escala con L² pero los ángulos no dependen de L', () => {
  const [A, B, C] = tris[1], T1 = E.triangle(A, B, C, 1), T3 = E.triangle(A, B, C, 3);
  near(T3.sum, T1.sum, 1e-12); near(T3.area, 9 * T1.area, 1e-9);
});

// ---- Distancia entre dos puntos ---------------------------------------------
const rnd = (() => { let s = 12345; return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296; })();
const rpt = (R = 0.95) => { const r = R * Math.sqrt(rnd()), a = rnd() * 2 * Math.PI; return { x: r * Math.cos(a), y: r * Math.sin(a) }; };

test('distancia: simetría, identidad y desigualdad triangular', () => {
  for (let i = 0; i < 300; i++) {
    const a = rpt(), b = rpt(), c = rpt();
    near(E.hdist(a, b, 1), E.hdist(b, a, 1), 1e-12);
    near(E.hdist(a, a, 1), 0, 1e-9);
    assert.ok(E.hdist(a, c, 1) <= E.hdist(a, b, 1) + E.hdist(b, c, 1) + 1e-9);
  }
});

test('distancia: d ≥ 2L·|p−q| (la métrica es ≥ 2·euclídea) y la razón → 2 cerca del origen', () => {
  for (let i = 0; i < 300; i++) {
    const a = rpt(), b = rpt(), L = 0.5 + 2.5 * rnd();
    assert.ok(E.hdist(a, b, L) >= 2 * L * Math.hypot(a.x - b.x, a.y - b.y) - 1e-12);
  }
  const a = { x: 1e-4, y: 0 }, b = { x: 0, y: 2e-4 };
  near(E.hdist(a, b, 1) / Math.hypot(a.x - b.x, a.y - b.y), 2, 1e-6);
});

test('distancia: aditiva a lo largo de la geodésica', () => {
  for (let i = 0; i < 100; i++) {
    const p = rpt(0.8), u = E.norm({ x: rnd() - 0.5, y: rnd() - 0.5 });
    const [s1, s2] = [0.4 + rnd(), 1.5 + 2 * rnd()], z1 = E.pointAtDistance(p, u, s1), z2 = E.pointAtDistance(p, u, s2);
    near(E.hdist(p, z1, 1) + E.hdist(z1, z2, 1), E.hdist(p, z2, 1), 1e-8);
  }
});

test('punto medio: equidista, está en la geodésica, es simétrico y se acerca al punto más cercano al borde', () => {
  let cerca = 0, n = 0;
  for (let i = 0; i < 300; i++) {
    const p = rpt(), q = rpt(), m = E.midpoint(p, q), d = E.hdist(p, q, 1);
    near(E.hdist(p, m, 1), d / 2, 1e-8); near(E.hdist(m, q, 1), d / 2, 1e-8);
    const m2 = E.midpoint(q, p); near(m.x, m2.x, 1e-8); near(m.y, m2.y, 1e-8);
    const g = E.geodesicFromPointDir(p, E.directionTo(p, q));
    if (g.type === 'arc') near(E.len({ x: m.x - g.c.x, y: m.y - g.c.y }), g.r, 1e-8);
    const [lo, hi] = E.len(p) <= E.len(q) ? [p, q] : [q, p];
    n++; if (Math.hypot(m.x - hi.x, m.y - hi.y) < Math.hypot(m.x - lo.x, m.y - lo.y)) cerca++;
  }
  assert.equal(cerca, n, `en ${n - cerca} de ${n} pares M no queda más cerca del punto más próximo al borde`);
});

test('círculo hiperbólico: los puntos están a distancia rho, q está en él y el centro no es p', () => {
  for (let i = 0; i < 100; i++) {
    const p = rpt(0.9), q = rpt(0.9), rho = E.hdist(p, q, 1), h = E.hcircle(p, rho);
    near(E.len({ x: q.x - h.c.x, y: q.y - h.c.y }), h.r, 1e-9, 'q en el círculo');
    for (let k = 0; k < 12; k++) {
      const a = (k * 2 * Math.PI) / 12, z = { x: h.c.x + h.r * Math.cos(a), y: h.c.y + h.r * Math.sin(a) };
      near(E.hdist(p, z, 1), rho, 1e-8, 'distancia al centro hiperbólico');
    }
    assert.ok(E.len(h.c) <= E.len(p) + 1e-12);
    assert.ok(E.len(h.c) + h.r < 1);
  }
});
