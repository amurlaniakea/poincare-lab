# poincare-lab

Laboratorio didáctico e interactivo de geodésicas en el Disco de Poincaré (geometría hiperbólica, AdS/CFT de juguete). HTML/CSS/JS planos, cero dependencias.

**Demo:** https://amurlaniakea.github.io/poincare-lab/

## Qué incluye
- Geodésicas por disparo (clic y arrastre), abanico de N geodésicas y cuadrícula hiperbólica.
- Corte UV r_c, longitud renormalizada y comparación con el valor teórico 2L·ln(2 sin(Δθ/2)) (lectura holográfica, Ryu–Takayanagi).
- El radio de curvatura L actúa sobre las longitudes: puntos de longitud propia constante y círculos equidistantes. No cambia la forma de las geodésicas (es una propiedad del modelo, no un fallo).
- Paneles plegables didácticos (qué se ve, para qué sirve el disco, conjetura de Maldacena, cálculo auditable, experimentos) en ES / EN / FR.
- Exportación de imagen (PNG), datos (JSON) y curva parametrizada por longitud propia (CSV).

## Estructura
- `js/engine.js`: motor geométrico analítico (sin DOM), con tests.
- `js/i18n.js`: textos ES/EN/FR. `js/app.js`: interfaz Canvas 2D.
- `tests/engine.test.js`: `node --test tests/*.test.js`

## Uso
Abre `index.html` o sirve la carpeta con `python3 -m http.server 8000`.

## Cómo citar
Ver `CITATION.cff`.

## Licencia
AGPL-3.0-or-later (texto completo en `LICENSE`).

© 2026 Pedro Sordo Martínez
