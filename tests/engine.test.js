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
