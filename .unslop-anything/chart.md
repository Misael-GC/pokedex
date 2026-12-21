# Chart

Stack: Vanilla HTML5, CSS3, JavaScript (ES6+), PokéAPI v2
Platforms: web (desktop and mobile)
Visits: on

## Top tasks
1. Buscar y consultar la ficha de cualquier Pokémon (estadísticas base, efectividad de tipos, cadena evolutiva, movimientos, hábitat y catálogo filtrable) — `index.html`
2. Armar dos equipos de 3 Pokémon y disputar un combate por turnos 3v3 contra la CPU — `arena.html`

## Users and context
Fans y jugadores de Pokémon que consultan tipos, estadísticas y movimientos rápidamente con una mano en móvil o arman equipos 3v3 en escritorio.

## Brand
- Color: Rojo Pokédex carmesí (`#c62828` en claro / `#e05252` en oscuro), reservado para la acción primaria, estado activo y marca del encabezado. Superficies neutras cálidas (`#f6f3ec` / `#fffdf9`) en modo claro y grafito mate (`#121316` / `#191b20`) en modo oscuro mediante `light-dark()`.
- Type: Instrument Sans (400, 500, 600) para interfaz y cuerpo; JetBrains Mono (400, 500) con `tabular-nums` para números de catálogo (`#001`), estadísticas y valores de combate.
- Keep: Colores semánticos de los 18 tipos Pokémon en badges (con símbolo + nombre en español, nunca solo color) y tinte ambiental discreto en el escenario del espécimen.
- Style: none (dirección propia: Guía de campo / Pokédex clásica moderna, 2026-12-20)

## Accepted
- Simulador rápido 1v1 en `index.html`: se conserva por decisión del usuario (2026-12-20), rediseñado sin auto-reproducción de sonido al cargar.
- Control `#hud-toggle`: se conserva como cuadrícula técnica de campo estática sin parpadeo ni scanlines (2026-12-20).
- Código QR externo (`api.qrserver.com`): se conserva en marco blanco de alto contraste para escaneo móvil confiable (2026-12-20).

## Off limits
- `Ejemplo/`, `src/dom.js`, `src/domElements.js`: archivos heredados fuera del flujo activo de `index.html` y `arena.html`.
