# C-Bot — Client-Side C Programming Maze Game

An interactive Reeborg's World–style game for learning **C programming** directly in the browser with zero backend and zero build tools.

## Features
- **Client-Side C Interpreter (`lib/JSCPP.es5.min.js`)**: Compiles and executes real C (`main()`, variables, `for`/`while` loops, `if/else`, helper functions, `printf()`) inside a **Web Worker** (`js/worker.js`) with a **2-second timeout** and **1,000-step cap**.
- **Virtual `robot.h` API**:
  - **Actions**: `move()`, `turn_left()`, `pick_beeper()`, `put_beeper()`
  - **Sensors (`1`/`0`)**: `front_is_clear()`, `left_is_clear()`, `right_is_clear()`, `at_goal()`, `on_beeper()`, `has_beepers()`
- **6 Progressive Curriculum Levels (`js/levels.js`)**: First Steps, The Corridor, Hurdles, Beeper Collector, Right-Hand Maze, and 10×10 Sandbox.
- **Record & Playback Canvas (`js/renderer.js`)**: Play, Pause/Resume, Step, Reset, and adjustable animation speed.

## File Structure
- `index.html` — Split-screen IDE layout & C API Reference modal
- `style.css` — Responsive dark IDE theme
- `lib/JSCPP.es5.min.js` — Vendored JSCPP C interpreter
- `js/levels.js` — 6 maze levels & starter C templates
- `js/worker.js` — Isolated Web Worker runtime binding `robot.h` & `<stdio.h>`
- `js/renderer.js` — HTML5 `<canvas>` world renderer
- `js/main.js` — Editor, worker orchestration, playback loop, and console diagnostics

## GitHub Pages Deployment
All paths are relative (`./js/...`, `./style.css`), so simply push `c-bot/` to your GitHub Pages repository and access it at:
`https://<username>.github.io/<repo>/c-bot/` (or `https://khadershaworkgit.github.io/c-bot/`).
