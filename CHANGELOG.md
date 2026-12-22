# Changelog

Todos los cambios notables de **Mate Argentino** (`ifernandez89/mate`) se registran en este archivo.

## [2.2.0] - 2026-12-22

### Agregado
- **Enriquecimiento medicinal y cruce con Herbarium ([index.html](index.html)):**
  - Ampliado el bloque de propiedades medicinales de la yerba mate (*Ilex paraguariensis*) con principios activos (metilxantinas, polifenoles, saponinas), reconocimiento en Farmacopea Argentina y EMA (*Mate folium*), precaución térmica IARC/OMS (> 65 °C) y enlace directo a su ficha en *Plantas Medicinales*.
  - Nueva sección **"Yuyos medicinales para el mate"** (*Burro*, *Cedrón*, *Yerba Buena*, *Menta*, *Manzanilla* y *Tomillo Silvestre*) con enlaces a las fichas completas de *Herbarium* y aviso de seguridad sobre *poleo* y *carqueja*.
- **Autoguardado en `localStorage` en Jaque Mate ([ajedrez/app.mjs](ajedrez/app.mjs) y [ajedrez/engine/chess-core.mjs](ajedrez/engine/chess-core.mjs)):**
  - La partida en curso (historial completo de jugadas, modo, color, nivel, orientación, sonido y barra de evaluación) se persiste automáticamente en `localStorage` para que no se pierda al recargar o cerrar la pestaña.
  - Nuevo test unitario en [ajedrez/tests/chess.test.mjs](ajedrez/tests/chess.test.mjs) para `exportSnapshot()` y `restoreSnapshot()`.

## [2.1.0] - 2026-12-22

### Cambiado
- **Portada *Mate Argentino* ([index.html](index.html)):**
  - Actualizada la imagen principal de la sección *Sobre el Mate* por la nueva ilustración ([fotos/ronda-mate.jpg](fotos/ronda-mate.jpg)), quitando el filtro en escala de grises del cuerpo para mostrar sus colores reales.
  - Ampliado el contenido cultural e informativo sobre el mate argentino: nombre botánico (*Ilex paraguariensis*), Ley 26.871 de Infusión Nacional y Día Nacional del Mate (30 de noviembre), guía paso a paso para cebar con montañita (75–80 °C), propiedades nutricionales, nuevos clásicos en el menú (*Medialunas y facturas*, *Alfajores de maicena*, *Mate con yuyos* y *Mate cocido*), códigos de la ronda del mate y tipos de recipientes con curado.

### Eliminado
- Quitada la firma `"Cebador de Mate: Ignacio Fernández"` de la cita en *Sobre el Mate*.
- Quitados el texto `"Reserve: Ask for today's special or just send us a message:"`, el formulario de envío de mensajes y la etiqueta `<img>` vacía en la sección final.

## [2.0.0] - 2026-12-22

### Agregado
- **Acceso directo al juego desde la portada ([index.html](index.html)):**
  - Se conserva intacta la portada original de *Acerca del Mate Argentino* y se incorpora el botón **`♟ AJEDREZ`** en la barra superior más el acceso **`♟ Jugar Jaque Mate ↗`** en el encabezado, abriendo el tablero en una pestaña nueva (`target="_blank" rel="noopener noreferrer"`).
- **Juego de Ajedrez propio (`ajedrez/`) optimizado para PC:**
  - **Motor de reglas completo ([ajedrez/engine/chess-core.mjs](ajedrez/engine/chess-core.mjs)):** tablero 8×8, movimientos legales resaltados, turno activo, historial en notación algebraica (SAN), piezas capturadas y ventaja material, deshacer jugadas y reinicio de partida.
  - **Reglas especiales y finales:** enroque corto y largo, captura al paso (*en passant*, incluyendo control de clavada horizontal), coronación con selector modal (Dama, Torre, Alfil o Caballo), detección de **jaque**, **jaque mate** y **tablas** (ahogado, material insuficiente, triple repetición y regla de los 50 movimientos).
  - **Arquitectura de IA Híbrida ([ajedrez/engine/engine-adapter.mjs](ajedrez/engine/engine-adapter.mjs)):**
    - **Motor Local JS en Web Worker ([ajedrez/engine/local-ai.mjs](ajedrez/engine/local-ai.mjs) + [ajedrez/engine/ai-worker.mjs](ajedrez/engine/ai-worker.mjs)):** carga instantánea (~15 KB, cero dependencias), evaluación posicional PeSTO (medio juego y final), Negamax con poda Alfa-Beta, búsqueda de capturas (*quiescence*) y libro compacto de aperturas en 3 niveles (*Principiante*, *Intermedio* y *Difícil*).
    - **Stockfish UCI bajo demanda:** al elegir el nivel **Maestro (Stockfish)** se descarga Stockfish JS single-thread (~1,2 MB) en un Blob Worker compatible con GitHub Pages (sin requerir cabeceras COOP/COEP), con respaldo automático al motor local si no hay conexión.
  - **Modos y experiencia PC ([ajedrez/index.html](ajedrez/index.html), [ajedrez/app.mjs](ajedrez/app.mjs), [ajedrez/styles.css](ajedrez/styles.css)):**
    - **Contra la IA** (eligiendo Blancas o Negras y nivel) y **2 Jugadores en la misma PC**.
    - Interacción por clic o arrastrar y soltar (*drag & drop*), piezas vectoriales SVG estilo Staunton ([ajedrez/pieces.mjs](ajedrez/pieces.mjs)), barra de evaluación, botón de **Pista**, voltear tablero, sonidos sintetizados con Web Audio API ([ajedrez/sound.mjs](ajedrez/sound.mjs)) y atajos de teclado (`U`, `H`, `F`, `Esc`, `Ctrl+Z`).
- **Tests automatizados ([ajedrez/tests/chess.test.mjs](ajedrez/tests/chess.test.mjs)):**
  - Suite con `node --test` verificando `perft` (profundidades 1–3 desde posición inicial y Kiwipete), todas las reglas especiales, finales, deshacer y motor de IA híbrido.
- **Despliegue automático con GitHub Actions ([.github/workflows/pages.yml](.github/workflows/pages.yml) + `.nojekyll`):**
  - Ejecuta los tests de ajedrez en Node 22 y despliega automáticamente el sitio estático en GitHub Pages en cada `push` a `main`.

## [1.0.0] - Versión inicial

### Agregado
- Sitio estático **Acerca del Mate Argentino** ([index.html](index.html)) con historia de la yerba mate, menú interactivo (*Eat / Drink*), sección de ubicación y publicación en GitHub Pages.
