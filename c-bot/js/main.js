/**
 * C-BOT IDE CONTROLLER (js/main.js)
 * Coordinates CodeMirror C editor, Web Worker (with 2s infinite-loop timeout),
 * record-and-playback animation loop (Run / Pause / Step / Reset / Speed), and Console UI.
 */

(function () {
  'use strict';

  const DIR_NAMES = ['East (→)', 'North (↑)', 'West (←)', 'South (↓)'];
  const WORKER_TIMEOUT_MS = 2000;

  let currentLevel = null;
  let editor = null;
  let textareaFallback = null;
  let renderer = null;

  let activeWorker = null;
  let workerTimeoutId = null;

  // Playback state
  let playbackEvents = [];
  let playbackIndex = 0;
  let playbackMeta = null;
  let isPlaying = false;
  let isPaused = false;
  let playbackTimer = null;
  let stepsTaken = 0;
  let lastCompiledCode = null;
  let lastCompiledLevelId = null;

  function getDelayMs() {
    const slider = document.getElementById('speed-slider');
    const speed = slider ? Number(slider.value) : 6; // 1 (slow) .. 10 (fast)
    // Map 1 -> 480ms, 6 -> 140ms, 10 -> 25ms
    return Math.round(520 - speed * 49);
  }

  function getCode() {
    if (editor) return editor.getValue();
    return textareaFallback ? textareaFallback.value : '';
  }

  function setCode(code) {
    if (editor) editor.setValue(code);
    else if (textareaFallback) textareaFallback.value = code;
  }

  /* ==========================================================================
     CONSOLE & STATUS HUD
     ========================================================================== */
  function clearConsole() {
    const con = document.getElementById('output-console');
    if (con) con.innerHTML = '';
  }

  function appendConsole(text, cls = 'info') {
    const con = document.getElementById('output-console');
    if (!con) return;
    const line = document.createElement('div');
    line.className = `console-line ${cls}`;
    line.textContent = text;
    con.appendChild(line);
    con.scrollTop = con.scrollHeight;
  }

  function updateStatusBar() {
    if (!renderer) return;
    const r = renderer.robot;
    document.getElementById('stat-pos').textContent = `(${r.x}, ${r.y})`;
    document.getElementById('stat-dir').textContent = DIR_NAMES[r.dir] || 'East';
    document.getElementById('stat-steps').textContent = String(stepsTaken);
    document.getElementById('stat-beepers').textContent = String(r.beepersCarried);
  }

  function setBannerState(text, cls) {
    const badge = document.getElementById('run-state-badge');
    if (!badge) return;
    badge.textContent = text;
    badge.className = `run-state-badge ${cls}`;
  }

  /* ==========================================================================
     EDITOR INITIALIZATION (CodeMirror 5 + Graceful Fallback)
     ========================================================================== */
  function initEditor() {
    const host = document.getElementById('editor-textarea');
    if (!host) return;

    if (window.CodeMirror) {
      editor = window.CodeMirror.fromTextArea(host, {
        mode: 'text/x-csrc',
        theme: 'material-darker',
        lineNumbers: true,
        indentUnit: 4,
        tabSize: 4,
        indentWithTabs: false,
        matchBrackets: true,
        autoCloseBrackets: true,
        extraKeys: {
          'Ctrl-Enter': () => handleRun(),
          'Cmd-Enter': () => handleRun()
        }
      });
      editor.on('change', () => {
        if (currentLevel) {
          try {
            localStorage.setItem(`cbot_code_lvl_${currentLevel.id}`, editor.getValue());
          } catch (e) {}
        }
      });
    } else {
      textareaFallback = host;
      textareaFallback.classList.add('fallback-textarea');
      textareaFallback.addEventListener('input', () => {
        if (currentLevel) {
          try {
            localStorage.setItem(`cbot_code_lvl_${currentLevel.id}`, textareaFallback.value);
          } catch (e) {}
        }
      });
    }
  }

  /* ==========================================================================
     LEVEL LOADING & RESET
     ========================================================================== */
  function loadLevel(levelId) {
    stopExecutionAndPlayback();
    const levels = window.CBOT_LEVELS || [];
    currentLevel = levels.find(l => l.id === Number(levelId)) || levels[0];
    if (!currentLevel) return;

    // Populate UI metadata
    document.getElementById('level-objective-text').textContent = currentLevel.objective;
    document.getElementById('level-hint-text').textContent = currentLevel.hint;
    document.getElementById('level-hint-box').style.display = 'none';
    document.getElementById('btn-toggle-hint').textContent = '💡 Show Hint';

    let saved = null;
    try {
      saved = localStorage.getItem(`cbot_code_lvl_${currentLevel.id}`);
    } catch (e) {}
    setCode(saved !== null ? saved : currentLevel.starterCode);

    renderer.setLevel(currentLevel);
    stepsTaken = 0;
    playbackEvents = [];
    playbackIndex = 0;
    playbackMeta = null;
    lastCompiledCode = null;
    updateStatusBar();
    clearConsole();
    appendConsole(`Loaded ${currentLevel.name}. Write C code and click ▶ Run.`, 'system');
    setBannerState('READY', 'state-ready');
    updateButtons();
  }

  function resetWorld() {
    stopExecutionAndPlayback();
    if (currentLevel && renderer) {
      renderer.setLevel(currentLevel);
    }
    stepsTaken = 0;
    playbackEvents = [];
    playbackIndex = 0;
    playbackMeta = null;
    lastCompiledCode = null;
    updateStatusBar();
    setBannerState('READY', 'state-ready');
    updateButtons();
  }

  function stopExecutionAndPlayback() {
    clearTimeout(playbackTimer);
    clearTimeout(workerTimeoutId);
    if (activeWorker) {
      activeWorker.terminate();
      activeWorker = null;
    }
    isPlaying = false;
    isPaused = false;
  }

  function updateButtons() {
    const btnRun = document.getElementById('btn-run');
    const btnPause = document.getElementById('btn-pause');
    const btnStep = document.getElementById('btn-step');

    if (btnRun) btnRun.disabled = isPlaying && !isPaused;
    if (btnPause) {
      btnPause.disabled = !isPlaying && playbackIndex >= playbackEvents.length;
      btnPause.textContent = isPaused ? '▶ Resume' : '⏸ Pause';
    }
    if (btnStep) btnStep.disabled = isPlaying && !isPaused;
  }

  /* ==========================================================================
     WEB WORKER EXECUTION (2-SECOND TIMEOUT PROTECTION)
     ========================================================================== */
  function runInWorker(code, level, callback) {
    stopExecutionAndPlayback();
    clearConsole();
    appendConsole('Compiling & executing C code in sandboxed Web Worker...', 'system');
    setBannerState('RUNNING...', 'state-running');

    let worker;
    try {
      worker = new Worker('./js/worker.js');
    } catch (err) {
      appendConsole(`Worker launch error: ${err.message || err}`, 'error');
      setBannerState('ERROR', 'state-error');
      return;
    }

    activeWorker = worker;
    let settled = false;

    workerTimeoutId = setTimeout(() => {
      if (settled) return;
      settled = true;
      worker.terminate();
      activeWorker = null;
      appendConsole('⏱️ TIMEOUT: Execution exceeded 2.0 seconds (infinite loop detected, e.g., while (1) {}). Worker terminated safely.', 'error');
      setBannerState('TIMED OUT', 'state-error');
      updateButtons();
    }, WORKER_TIMEOUT_MS);

    worker.onmessage = function (e) {
      if (settled) return;
      settled = true;
      clearTimeout(workerTimeoutId);
      worker.terminate();
      activeWorker = null;
      callback(e.data);
    };

    worker.onerror = function (err) {
      if (settled) return;
      settled = true;
      clearTimeout(workerTimeoutId);
      worker.terminate();
      activeWorker = null;
      appendConsole(`Worker Runtime Error: ${err.message || 'Unknown error'}`, 'error');
      setBannerState('ERROR', 'state-error');
      updateButtons();
    };

    worker.postMessage({ code, level });
  }

  /* ==========================================================================
     RECORD & PLAYBACK CONTROLLER
     ========================================================================== */
  function handleRun() {
    const code = getCode();
    if (!code.trim()) {
      appendConsole('Editor is empty. Write a C program with int main() first.', 'error');
      return;
    }

    renderer.setLevel(currentLevel);
    stepsTaken = 0;
    updateStatusBar();

    runInWorker(code, currentLevel, (result) => {
      if (!result.ok) {
        appendConsole(`❌ C Error: ${result.error}`, 'error');
        setBannerState('COMPILE / RUNTIME ERROR', 'state-error');
        updateButtons();
        return;
      }

      playbackEvents = result.events || [];
      playbackIndex = 0;
      playbackMeta = result;
      lastCompiledCode = code;
      lastCompiledLevelId = currentLevel.id;

      if (playbackEvents.length === 0) {
        finishPlayback();
        return;
      }

      isPlaying = true;
      isPaused = false;
      updateButtons();
      scheduleNextFrame();
    });
  }

  function scheduleNextFrame() {
    if (!isPlaying || isPaused) return;
    if (playbackIndex >= playbackEvents.length) {
      finishPlayback();
      return;
    }

    stepSingleEvent();
    if (isPlaying && !isPaused) {
      playbackTimer = setTimeout(scheduleNextFrame, getDelayMs());
    }
  }

  function stepSingleEvent() {
    if (playbackIndex >= playbackEvents.length) {
      finishPlayback();
      return;
    }
    const ev = playbackEvents[playbackIndex++];
    if (ev.type === 'PRINT') {
      const clean = String(ev.text || '').replace(/\n$/, '');
      if (clean.length > 0) appendConsole(`> ${clean}`, 'print');
    } else if (ev.type === 'CRASH') {
      renderer.applyEvent(ev);
      appendConsole(`💥 CRASH: ${ev.message}`, 'crash');
      setBannerState('CRASHED', 'state-error');
      isPlaying = false;
      isPaused = false;
      updateStatusBar();
      updateButtons();
      return;
    } else {
      stepsTaken++;
      renderer.applyEvent(ev);
      updateStatusBar();
    }

    if (playbackIndex >= playbackEvents.length) {
      finishPlayback();
    }
  }

  function finishPlayback() {
    isPlaying = false;
    isPaused = false;
    clearTimeout(playbackTimer);

    if (playbackMeta && playbackMeta.crashed) {
      setBannerState('CRASHED', 'state-error');
    } else if (playbackMeta && playbackMeta.goalMet) {
      appendConsole(`🎉 LEVEL COMPLETE! Reached goal (${currentLevel.goal.x}, ${currentLevel.goal.y}) cleanly in ${stepsTaken} steps.`, 'success');
      setBannerState('LEVEL COMPLETE ✓', 'state-success');
    } else if (playbackMeta && playbackMeta.reachedGoal && currentLevel.requireAllBeepersPicked) {
      appendConsole(`⚠️ Reached goal tile, but ${playbackMeta.remainingBeepers} beeper(s) remain uncollected!`, 'system');
      setBannerState('BEEPERS REMAINING', 'state-ready');
    } else {
      appendConsole(`Execution finished (exit code ${playbackMeta ? playbackMeta.exitCode : 0}). Reach goal (${currentLevel.goal.x}, ${currentLevel.goal.y}) to complete level.`, 'system');
      setBannerState('FINISHED', 'state-ready');
    }
    updateButtons();
  }

  function handlePauseResume() {
    if (playbackIndex >= playbackEvents.length) return;
    isPaused = !isPaused;
    if (!isPaused) {
      isPlaying = true;
      setBannerState('RUNNING...', 'state-running');
      scheduleNextFrame();
    } else {
      clearTimeout(playbackTimer);
      setBannerState('PAUSED', 'state-paused');
    }
    updateButtons();
  }

  function handleStep() {
    const code = getCode();
    // If not compiled yet or code/level changed, compile silently then pause at index 0
    if (!playbackMeta || lastCompiledCode !== code || lastCompiledLevelId !== currentLevel.id || playbackIndex >= playbackEvents.length) {
      renderer.setLevel(currentLevel);
      stepsTaken = 0;
      updateStatusBar();
      runInWorker(code, currentLevel, (result) => {
        if (!result.ok) {
          appendConsole(`❌ C Error: ${result.error}`, 'error');
          setBannerState('COMPILE / RUNTIME ERROR', 'state-error');
          updateButtons();
          return;
        }
        playbackEvents = result.events || [];
        playbackIndex = 0;
        playbackMeta = result;
        lastCompiledCode = code;
        lastCompiledLevelId = currentLevel.id;
        isPlaying = true;
        isPaused = true;
        setBannerState('STEPPING', 'state-paused');
        stepSingleEvent();
        updateButtons();
      });
      return;
    }

    isPlaying = true;
    isPaused = true;
    setBannerState('STEPPING', 'state-paused');
    stepSingleEvent();
    updateButtons();
  }

  /* ==========================================================================
     DOM READY INITIALIZATION
     ========================================================================== */
  document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('world-canvas');
    renderer = new window.CBotRenderer(canvas);

    initEditor();

    // Populate Level Selector
    const select = document.getElementById('level-select');
    const levels = window.CBOT_LEVELS || [];
    if (select) {
      levels.forEach(lvl => {
        const opt = document.createElement('option');
        opt.value = String(lvl.id);
        opt.textContent = lvl.name;
        select.appendChild(opt);
      });
      select.addEventListener('change', () => loadLevel(select.value));
    }

    document.getElementById('btn-run')?.addEventListener('click', handleRun);
    document.getElementById('btn-pause')?.addEventListener('click', handlePauseResume);
    document.getElementById('btn-step')?.addEventListener('click', handleStep);
    document.getElementById('btn-reset')?.addEventListener('click', resetWorld);

    document.getElementById('btn-restore-starter')?.addEventListener('click', () => {
      if (!currentLevel) return;
      setCode(currentLevel.starterCode);
      try { localStorage.removeItem(`cbot_code_lvl_${currentLevel.id}`); } catch (e) {}
      resetWorld();
      appendConsole('Restored level starter code.', 'system');
    });

    const speedSlider = document.getElementById('speed-slider');
    const speedVal = document.getElementById('speed-label');
    speedSlider?.addEventListener('input', () => {
      if (speedVal) speedVal.textContent = `${speedSlider.value}x`;
    });

    document.getElementById('btn-toggle-hint')?.addEventListener('click', function () {
      const box = document.getElementById('level-hint-box');
      if (!box) return;
      const open = box.style.display === 'block';
      box.style.display = open ? 'none' : 'block';
      this.textContent = open ? '💡 Show Hint' : '🙈 Hide Hint';
    });

    // API Reference Modal
    const apiModal = document.getElementById('api-modal');
    document.getElementById('btn-open-api')?.addEventListener('click', () => {
      if (apiModal) apiModal.style.display = 'flex';
    });
    document.getElementById('btn-close-api')?.addEventListener('click', () => {
      if (apiModal) apiModal.style.display = 'none';
    });
    apiModal?.addEventListener('click', (e) => {
      if (e.target === apiModal) apiModal.style.display = 'none';
    });

    window.addEventListener('resize', () => {
      if (renderer) renderer.draw();
    });

    if (levels.length > 0) loadLevel(levels[0].id);
  });
})();
