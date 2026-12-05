# poincare-lab

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24732886.svg)](https://doi.org/10.5281/zenodo.24732886)

Laboratorio didáctico e interactivo de geodésicas en el Disco de Poincaré (geometría hiperbólica, AdS/CFT de juguete). HTML/CSS/JS planos, cero dependencias.

**Demo:** https://amurlaniakea.github.io/poincare-lab/

![Captura de poincare-lab: disco de Poincaré con geodésicas y panel de datos](docs/screenshot.png)

## Qué incluye
- Geodésicas por disparo (clic y arrastre), abanico de N geodésicas y cuadrícula hiperbólica.
- Corte UV r_c, longitud renormalizada y comparación con el valor teórico 2L·ln(2 sin(Δθ/2)) (lectura holográfica, Ryu–Takayanagi).
- El radio de curvatura L actúa sobre las longitudes: puntos de longitud propia constante y círculos equidistantes. No cambia la forma de las geodésicas (es una propiedad del modelo, no un fallo).
- Paneles plegables didácticos (qué se ve, para qué sirve el disco, conjetura de Maldacena, cálculo auditable, experimentos) en ES / EN / FR.
- Exportación de imagen (PNG), datos (JSON) y curva parametrizada por longitud propia (CSV).
- Modo «triángulo hiperbólico»: vértices arrastrables, ángulos, déficit δ = π − Σ y área = L²·δ (Gauss–Bonnet), verificado con la ley de cosenos y con integración numérica de la métrica.
- Modo «distancia entre dos puntos»: d = L·arcosh(…) frente a la distancia euclídea en pantalla, punto medio hiperbólico, círculos hiperbólicos (descentrados) y pasos de longitud propia constante.

## Estructura
- `js/engine.js`: motor geométrico analítico (sin DOM), con tests.
- `js/i18n.js`: textos ES/EN/FR. `js/app.js`: interfaz Canvas 2D.
- `tests/engine.test.js`: `node --test tests/*.test.js`

## Uso
Abre `index.html` o sirve la carpeta con `python3 -m http.server 8000`.

## Cómo citar
- Versión actual (v0.3.0): [10.5281/zenodo.24745919](https://doi.org/10.5281/zenodo.24745919)
- Todas las versiones (resuelve siempre a la última): [10.5281/zenodo.24732886](https://doi.org/10.5281/zenodo.24732886)
- Versiones anteriores: v0.2.0 [10.5281/zenodo.24737347](https://doi.org/10.5281/zenodo.24737347) · v0.1.0 [10.5281/zenodo.24732887](https://doi.org/10.5281/zenodo.24732887)

Ver también `CITATION.cff`.

```bibtex
@software{sordo_martinez_poincare_lab_2026,
  author  = {Sordo Martínez, Pedro},
  title   = {poincare-lab: geodésicas en el Disco de Poincaré},
  year    = {2026},
  version = {v0.3.0},
  doi     = {10.5281/zenodo.24745919},
  url     = {https://doi.org/10.5281/zenodo.24745919}
}
```

## Licencia
AGPL-3.0-or-later (texto completo en `LICENSE`).

© 2026 Pedro Sordo Martínez

## 📧 Contacto
- **Autor**: Pedro Sordo Martínez
- **e-mail**: amurlaniakea@gmail.com
- **Hugging Face**: [MagoPredator](https://huggingface.co/MagoPredator)
