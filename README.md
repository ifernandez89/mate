# Mate Argentino + Jaque Mate

Sitio estático sobre el **Mate Argentino** con un juego web de **Ajedrez** integrado en pestaña aparte (`ajedrez/`), desplegado directamente en GitHub Pages sin pasos de compilación.

## Estructura

- [index.html](index.html) — Portada original de *Acerca del Mate Argentino* con acceso directo a **Jaque Mate** en pestaña nueva.
- [ajedrez/index.html](ajedrez/index.html) — Aplicación web de ajedrez para PC (modos **Contra la IA** y **2 Jugadores**).
- [ajedrez/engine/](ajedrez/engine/) — Motor de reglas completo (`chess-core.mjs`), motor local liviano en Web Worker (`local-ai.mjs`, `ai-worker.mjs`) y adaptador híbrido con carga bajo demanda de Stockfish UCI (`engine-adapter.mjs`).
- [CHANGELOG.md](CHANGELOG.md) — Registro de cambios del proyecto.

## Verificar tests localmente

```bash
node --test ajedrez/tests/chess.test.mjs
```
