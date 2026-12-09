/**
 * SECURE PROCTORED QUIZ ASSESSMENT CONTROLLER (V3 - CANVAS ANTI-COPY & MULTI-SET RANDOMIZER)
 * Security & Anti-Cheat Capabilities:
 * - Native High-DPI Watermarked Canvas rendering for all questions & options (defeats Ctrl+A/C & Chrome DOM-reading extensions!)
 * - 1-Question-at-a-Time presentation + randomized Set assignment + shuffled questions & options
 * - Blocks phone separate-tab escapes (submits via silent fetch + hidden iframe sink directly to Google Forms)
 * - True system focus guard (!document.hasFocus()) + 450ms watchdog + instant Privacy Blackout Shield
 * - Laptop Side-Panel / Extension Sidebar & DevTools width-shrink detector + Foreign DOM MutationObserver
 * - Supports automatic submission of Student Name, Roll, Section, Set & Security Strikes alongside responses
 */

(function () {
  'use strict';

  /* ==========================================================================
     STATE MANAGEMENT
     ========================================================================== */
  const state = {
    isExamActive: false,
    studentName: '',
    studentSection: '',
    studentRoll: '',
    assignedSet: null,
    shuffledQuestions: [],
    currentIndex: 0,
    answers: {}, // keyed by entryId -> string or string[]
    startTime: null,
    timerInterval: null,
    focusWatchdogInterval: null,
    domObserver: null,
    violationCount: 0,
    maxViolations: 3,
    lastViolationTime: 0,
    isSoundMuted: false,
    isOverlayOpen: false,
    isGracePeriod: false,
    isFullscreenViolationActive: false,
    isDialogOpen: false,
    incidentLogs: []
  };

  const ALLOWED_BODY_IDS = new Set([
    'copy-toast',
    'gform-hidden-sink',
    'onboarding-screen',
    'proctor-exam-wrapper',
    'violation-overlay',
    'lockout-overlay',
    'receipt-overlay',
    'incident-drawer'
  ]);

  /* ==========================================================================
     AUDIO ALERT SYNTHESIZER (WEB AUDIO API BUZZER)
     ========================================================================== */
  let audioCtx = null;

  function getAudioContext() {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) audioCtx = new AudioContextClass();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return audioCtx;
  }

  function playSecurityBuzzer() {
    if (state.isSoundMuted) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      [0, 0.18].forEach(offset => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(880, now + offset);
        osc.frequency.exponentialRampToValueAtTime(440, now + offset + 0.12);
        gain.gain.setValueAtTime(0.25, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.01, now + offset + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.15);
      });
    } catch (e) {
      console.warn('Audio buzzer note:', e);
    }
  }

  /* ==========================================================================
     TOAST & LOGGING
     ========================================================================== */
  function showCopyBlockToast(message) {
    const toast = document.getElementById('copy-toast');
    if (!toast) return;
    toast.textContent = message;
    toast.style.display = 'block';
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
      toast.style.display = 'none';
    }, 2400);
  }

  function logIncident(type, details, isViolation = false) {
    const now = new Date();
    const timeStr = now.toLocaleTimeString();
    state.incidentLogs.push({ timestamp: timeStr, type, details, isViolation });

    const logContainer = document.getElementById('incident-log-content');
    if (logContainer) {
      const div = document.createElement('div');
      div.className = `log-entry ${isViolation ? 'violation' : ''}`;
      div.textContent = `[${timeStr}] ${type}: ${details}`;
      logContainer.appendChild(div);
      logContainer.scrollTop = logContainer.scrollHeight;
    }
  }

  function setPrivacyShield(active) {
    const wrapper = document.getElementById('proctor-exam-wrapper');
    if (wrapper) {
      wrapper.classList.toggle('is-shielded', !!active);
    }
  }

  /* ==========================================================================
     VIOLATION HANDLING & LOCKOUT
     ========================================================================== */
  function triggerViolation(reason) {
    if (!state.isExamActive || state.isOverlayOpen || state.isGracePeriod || state.isDialogOpen) return;

    const now = Date.now();
    if (now - state.lastViolationTime < 2000) return;
    state.lastViolationTime = now;

    setPrivacyShield(true);
    state.violationCount++;
    state.isOverlayOpen = true;

    logIncident('SECURITY VIOLATION', reason, true);
    playSecurityBuzzer();
    updateStrikeUI();

    if (state.violationCount >= state.maxViolations) {
      lockoutStudent();
      return;
    }

    const overlay = document.getElementById('violation-overlay');
    const reasonText = document.getElementById('violation-reason-text');
    const strikeText = document.getElementById('violation-strike-display');

    if (reasonText) reasonText.textContent = reason;
    if (strikeText) strikeText.textContent = `Strike ${state.violationCount} of ${state.maxViolations}`;
    if (overlay) overlay.style.display = 'flex';
  }

  function updateStrikeUI() {
    const badge = document.getElementById('hud-strikes-badge');
    if (!badge) return;
    badge.textContent = `Strikes: ${state.violationCount} / ${state.maxViolations}`;
    if (state.violationCount === 0) badge.className = 'hud-strike-badge clean';
    else if (state.violationCount === 1) badge.className = 'hud-strike-badge warning';
    else badge.className = 'hud-strike-badge danger';
  }

  function lockoutStudent() {
    state.isExamActive = false;
    clearInterval(state.timerInterval);
    clearInterval(state.focusWatchdogInterval);
    if (state.domObserver) state.domObserver.disconnect();
    setPrivacyShield(true);

    const overlay = document.getElementById('violation-overlay');
    if (overlay) overlay.style.display = 'none';

    const metaBox = document.getElementById('lockout-meta-box');
    if (metaBox) {
      metaBox.textContent = `Candidate: ${state.studentName} (${state.studentRoll} | Sec ${state.studentSection}) — Strikes: ${state.violationCount} / ${state.maxViolations}`;
    }

    const lockout = document.getElementById('lockout-overlay');
    if (lockout) lockout.style.display = 'flex';

    logIncident('EXAM TERMINATED', 'Exceeded 3 strikes. Assessment session locked.', true);
  }

  /* ==========================================================================
     FULLSCREEN MANAGEMENT
     ========================================================================== */
  function requestBrowserFullscreen() {
    const el = document.documentElement;
    if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
    else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
    else if (el.msRequestFullscreen) el.msRequestFullscreen();
  }

  function checkFullscreenState() {
    const isFull = !!(document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement);
    const fsPill = document.getElementById('hud-fullscreen-indicator');

    if (fsPill) {
      if (isFull) {
        fsPill.innerHTML = '<span>🖥️</span> <span>Fullscreen: ON</span>';
        fsPill.style.color = 'var(--accent-emerald)';
        state.isFullscreenViolationActive = false;
        if (!state.isOverlayOpen && document.hasFocus()) setPrivacyShield(false);
      } else {
        fsPill.innerHTML = '<span>⚠️</span> <span>Fullscreen: OFF</span>';
        fsPill.style.color = 'var(--accent-crimson)';
      }
    }

    if (state.isExamActive && !isFull && !state.isFullscreenViolationActive && !state.isGracePeriod && !state.isDialogOpen) {
      state.isFullscreenViolationActive = true;
      triggerViolation('Exited mandatory full-screen mode!');
    }
  }

  /* ==========================================================================
     ANTI-COPY CANVAS RENDERING ENGINE (ZERO QUESTION/OPTION DOM TEXT!)
     ========================================================================== */
  function wrapLines(ctx, text, maxWidth) {
    const words = String(text || '').split(/\s+/);
    const lines = [];
    let currentLine = '';
    for (let i = 0; i < words.length; i++) {
      const testLine = currentLine ? currentLine + ' ' + words[i] : words[i];
      if (ctx.measureText(testLine).width > maxWidth && currentLine) {
        lines.push(currentLine);
        currentLine = words[i];
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) lines.push(currentLine);
    return lines.length ? lines : [''];
  }

  function drawWatermarkedCanvas(canvas, text, options = {}) {
    if (!canvas) return;
    const dpr = Math.max(window.devicePixelRatio || 1, 2);
    const containerWidth = canvas.parentElement ? canvas.parentElement.clientWidth : 680;
    const width = Math.max(240, containerWidth - 4);
    const fontSize = options.fontSize || 17;
    const fontWeight = options.fontWeight || '700';
    const lineHeight = Math.round(fontSize * 1.48);
    const padX = options.padX !== undefined ? options.padX : 12;
    const padY = options.padY !== undefined ? options.padY : 12;
    const fontStr = `${fontWeight} ${fontSize}px "Plus Jakarta Sans", "Inter", system-ui, sans-serif`;

    const tmpCtx = canvas.getContext('2d');
    tmpCtx.font = fontStr;
    const lines = wrapLines(tmpCtx, text, Math.max(120, width - padX * 2));
    const height = Math.max(fontSize + padY * 2, lines.length * lineHeight + padY * 2);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // Repeating faint Roll No watermark behind question text
    if (options.watermark) {
      ctx.save();
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(30, 58, 138, 0.08)';
      ctx.rotate(-0.22);
      const wmText = options.watermark;
      for (let y = -40; y < height + 120; y += 44) {
        for (let x = -80; x < width + 120; x += 170) {
          ctx.fillText(wmText, x, y);
        }
      }
      ctx.restore();
    }

    // Crisp Question / Option Typography
    ctx.font = fontStr;
    ctx.fillStyle = options.color || '#1E293B';
    ctx.textBaseline = 'top';
    lines.forEach((line, idx) => {
      ctx.fillText(line, padX, padY + idx * lineHeight);
    });
  }

  /* ==========================================================================
     SHUFFLE & RANDOMIZATION HELPERS
     ========================================================================== */
  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function pickRandomQuizSet(track) {
    const allSets = window.PROCTORED_QUIZ_SETS || [];
    let pool = allSets;
    if (track === 'coding') {
      pool = allSets.filter(s => s.key.startsWith('coding_'));
    } else if (track === 'tools') {
      pool = allSets.filter(s => s.key.startsWith('tools_'));
    } else if (track === 'spreadsheet') {
      pool = allSets.filter(s => s.key.startsWith('spreadsheet_'));
    }
    if (!pool.length) pool = allSets;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  /* ==========================================================================
     QUIZ QUESTION RENDERER (1 QUESTION AT A TIME)
     ========================================================================== */
  function isQuestionAnswered(q) {
    if (q.type === 7) {
      return q.rows.every(r => Boolean(state.answers[r.entryId]));
    }
    const val = state.answers[q.entryId];
    if (Array.isArray(val)) return val.length > 0;
    return typeof val === 'string' && val.trim().length > 0;
  }

  function renderDotsAndProgress() {
    const total = state.shuffledQuestions.length;
    const answeredCount = state.shuffledQuestions.filter(isQuestionAnswered).length;

    const progLabel = document.getElementById('stage-progress-label');
    const progFill = document.getElementById('stage-progress-fill');
    const qBadge = document.getElementById('q-number-badge');

    if (progLabel) progLabel.textContent = `Question ${state.currentIndex + 1} of ${total} • ${answeredCount} Answered`;
    if (progFill) progFill.style.width = `${Math.round(((state.currentIndex + 1) / total) * 100)}%`;
    if (qBadge) qBadge.textContent = `QUESTION ${state.currentIndex + 1} / ${total}`;

    const dotsBar = document.getElementById('question-dots-bar');
    if (dotsBar) {
      dotsBar.innerHTML = '';
      state.shuffledQuestions.forEach((q, idx) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'q-dot-btn';
        if (idx === state.currentIndex) dot.classList.add('active');
        else if (isQuestionAnswered(q)) dot.classList.add('answered');
        dot.textContent = String(idx + 1);
        dot.addEventListener('click', () => {
          state.currentIndex = idx;
          renderCurrentQuestion();
        });
        dotsBar.appendChild(dot);
      });
    }

    const btnPrev = document.getElementById('btn-prev-q');
    const btnNext = document.getElementById('btn-next-q');
    const btnSubmit = document.getElementById('btn-submit-exam');

    if (btnPrev) btnPrev.disabled = state.currentIndex === 0;
    if (btnNext) btnNext.style.display = state.currentIndex < total - 1 ? 'inline-flex' : 'none';
    if (btnSubmit) btnSubmit.style.display = state.currentIndex === total - 1 ? 'inline-flex' : 'none';
  }

  function renderCurrentQuestion() {
    const q = state.shuffledQuestions[state.currentIndex];
    if (!q) return;

    renderDotsAndProgress();

    const watermarkStr = `${state.studentRoll} • ${state.assignedSet.setName.toUpperCase()}`;
    const qCanvas = document.getElementById('question-canvas');
    const wmChip = document.getElementById('q-watermark-chip');
    if (wmChip) wmChip.textContent = `ANTI-COPY CANVAS • ${state.studentRoll}`;

    // Draw question prompt onto canvas (with slight delay-free resize safety)
    requestAnimationFrame(() => {
      drawWatermarkedCanvas(qCanvas, q.prompt, {
        fontSize: 17,
        fontWeight: '700',
        padX: 12,
        padY: 14,
        watermark: watermarkStr
      });
    });

    const optsArea = document.getElementById('question-options-area');
    optsArea.innerHTML = '';

    // Type 2: Radio Multiple Choice
    if (q.type === 2) {
      const currentVal = state.answers[q.entryId] || '';
      q._renderOptions.forEach(optText => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'canvas-option-btn' + (currentVal === optText ? ' selected' : '');

        const marker = document.createElement('span');
        marker.className = 'option-marker';
        marker.textContent = '✓';

        const wrap = document.createElement('div');
        wrap.className = 'option-canvas-wrap';
        const optCanvas = document.createElement('canvas');
        optCanvas.className = 'anti-copy-canvas';
        wrap.appendChild(optCanvas);

        btn.appendChild(marker);
        btn.appendChild(wrap);
        optsArea.appendChild(btn);

        requestAnimationFrame(() => {
          drawWatermarkedCanvas(optCanvas, optText, {
            fontSize: 15,
            fontWeight: '600',
            padX: 6,
            padY: 6
          });
        });

        btn.addEventListener('click', () => {
          state.answers[q.entryId] = optText;
          renderCurrentQuestion();
        });
      });
      return;
    }

    // Type 4: Checkboxes (Multi-select)
    if (q.type === 4) {
      const selectedArr = Array.isArray(state.answers[q.entryId]) ? state.answers[q.entryId] : [];
      const hint = document.createElement('div');
      hint.style.cssText = 'font-size:0.8rem;color:var(--accent-navy);font-weight:700;margin-bottom:0.25rem;';
      hint.textContent = 'Select all that apply:';
      optsArea.appendChild(hint);

      q._renderOptions.forEach(optText => {
        const isSel = selectedArr.includes(optText);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'canvas-option-btn' + (isSel ? ' selected' : '');

        const marker = document.createElement('span');
        marker.className = 'option-marker checkbox';
        marker.textContent = '✓';

        const wrap = document.createElement('div');
        wrap.className = 'option-canvas-wrap';
        const optCanvas = document.createElement('canvas');
        optCanvas.className = 'anti-copy-canvas';
        wrap.appendChild(optCanvas);

        btn.appendChild(marker);
        btn.appendChild(wrap);
        optsArea.appendChild(btn);

        requestAnimationFrame(() => {
          drawWatermarkedCanvas(optCanvas, optText, {
            fontSize: 15,
            fontWeight: '600',
            padX: 6,
            padY: 6
          });
        });

        btn.addEventListener('click', () => {
          const cur = Array.isArray(state.answers[q.entryId]) ? [...state.answers[q.entryId]] : [];
          const i = cur.indexOf(optText);
          if (i >= 0) cur.splice(i, 1);
          else cur.push(optText);
          state.answers[q.entryId] = cur;
          renderCurrentQuestion();
        });
      });
      return;
    }

    // Type 0: Short Answer Text
    if (q.type === 0) {
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'short-answer-input';
      input.placeholder = 'Type your answer cleanly here...';
      input.value = state.answers[q.entryId] || '';
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.addEventListener('paste', (e) => {
        e.preventDefault();
        showCopyBlockToast('🚫 Pasting into answers is disabled.');
      });
      input.addEventListener('input', () => {
        state.answers[q.entryId] = input.value;
        renderDotsAndProgress();
      });
      optsArea.appendChild(input);
      return;
    }

    // Type 7: Multiple Choice Grid (Matching Matrix)
    if (q.type === 7) {
      const table = document.createElement('table');
      table.className = 'grid-question-table';

      const thead = document.createElement('thead');
      const hr = document.createElement('tr');
      const th0 = document.createElement('th');
      th0.textContent = 'Tool / Item';
      hr.appendChild(th0);
      q.columns.forEach(col => {
        const th = document.createElement('th');
        th.textContent = col;
        hr.appendChild(th);
      });
      thead.appendChild(hr);
      table.appendChild(thead);

      const tbody = document.createElement('tbody');
      q.rows.forEach(rowObj => {
        const tr = document.createElement('tr');
        const tdLabel = document.createElement('td');
        const rowCanvas = document.createElement('canvas');
        rowCanvas.className = 'anti-copy-canvas';
        tdLabel.appendChild(rowCanvas);
        tr.appendChild(tdLabel);

        requestAnimationFrame(() => {
          drawWatermarkedCanvas(rowCanvas, rowObj.label, {
            fontSize: 14,
            fontWeight: '700',
            padX: 4,
            padY: 4
          });
        });

        q.columns.forEach(col => {
          const td = document.createElement('td');
          const radio = document.createElement('input');
          radio.type = 'radio';
          radio.name = `grid_${rowObj.entryId}`;
          radio.value = col;
          radio.checked = state.answers[rowObj.entryId] === col;
          radio.style.cssText = 'width:18px;height:18px;cursor:pointer;accent-color:var(--accent-navy);';
          radio.addEventListener('change', () => {
            state.answers[rowObj.entryId] = col;
            renderDotsAndProgress();
          });
          td.appendChild(radio);
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      optsArea.appendChild(table);
    }
  }

  /* ==========================================================================
     EXTENSION, FLOATING WINDOW, SIDEBAR & ANTI-COPY SECURITY GUARDS
     ========================================================================== */
  function scrubInjectedExtensionNodes() {
    if (!state.isExamActive) return;
    Array.from(document.body.children).forEach(node => {
      if (node.id && ALLOWED_BODY_IDS.has(node.id)) return;
      // Ignore temporary harmless script tags if already evaluated, remove floating UI divs/extension widgets
      if (node.tagName === 'DIV' || node.tagName === 'ASIDE' || node.tagName === 'IFRAME' || node.tagName === 'SECTION' || node.tagName.includes('-')) {
        const tagInfo = `${node.tagName}${node.id ? '#' + node.id : ''}`;
        node.remove();
        logIncident('EXTENSION BLOCKED', `Removed foreign injected element (${tagInfo}).`, true);
        showCopyBlockToast('🚫 Browser extension overlay blocked and removed.');
      }
    });
  }

  function initSecurityGuards() {
    // 1. Block Right-Click, Copy, Cut, Paste, Select, Drag
    document.addEventListener('contextmenu', function (e) {
      if (state.isExamActive) {
        e.preventDefault();
        showCopyBlockToast('🚫 Right-click is prohibited during assessment.');
        logIncident('BLOCKED ACTION', 'Right-click attempt blocked.');
      }
    });

    ['copy', 'cut'].forEach(ev => {
      document.addEventListener(ev, function (e) {
        if (state.isExamActive) {
          e.preventDefault();
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText('PROCTORED EXAM: COPYING DISABLED').catch(() => {});
          }
          showCopyBlockToast('🚫 Text copying is permanently disabled.');
          logIncident('BLOCKED ACTION', `Clipboard ${ev.toUpperCase()} blocked.`);
        }
      });
    });

    document.addEventListener('paste', function (e) {
      if (state.isExamActive) {
        e.preventDefault();
        showCopyBlockToast('🚫 Pasting is disabled in exam environment.');
      }
    });

    document.addEventListener('selectstart', function (e) {
      if (state.isExamActive && e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
        e.preventDefault();
      }
    });

    ['dragstart', 'drop'].forEach(ev => {
      document.addEventListener(ev, (e) => {
        if (state.isExamActive) e.preventDefault();
      });
    });

    // 2. Prohibited Shortcuts & DevTools Keys
    document.addEventListener('keydown', function (e) {
      if (!state.isExamActive) return;
      const key = e.key.toLowerCase();
      const isCtrlOrMeta = e.ctrlKey || e.metaKey;

      if (e.key === 'F12' || (isCtrlOrMeta && e.shiftKey && ['i', 'j', 'c'].includes(key))) {
        e.preventDefault();
        showCopyBlockToast('🚫 Developer Tools are disabled.');
        logIncident('SECURITY ALERT', 'DevTools shortcut blocked.');
        return;
      }
      if (isCtrlOrMeta && ['u', 's', 'p', 'c', 'v', 'x', 'a'].includes(key)) {
        e.preventDefault();
        showCopyBlockToast(`🚫 Ctrl+${key.toUpperCase()} shortcut blocked.`);
        logIncident('BLOCKED ACTION', `Ctrl+${key.toUpperCase()} shortcut prevented.`);
      }
    });

    document.addEventListener('keyup', (e) => {
      if (state.isExamActive && e.key === 'PrintScreen') {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText('SCREENSHOT BLOCKED').catch(() => {});
        }
        showCopyBlockToast('🚫 Screenshots are prohibited during assessment.');
        logIncident('SECURITY ALERT', 'PrintScreen key pressed.', true);
      }
    });

    window.addEventListener('beforeprint', () => {
      if (state.isExamActive) triggerViolation('Print attempt detected!');
    });

    // 3. Visibility Change (Tab Switch / App Minimize)
    document.addEventListener('visibilitychange', function () {
      if (state.isExamActive && document.visibilityState === 'hidden' && !state.isGracePeriod && !state.isDialogOpen) {
        setPrivacyShield(true);
        triggerViolation('Tab Switch Detected: You navigated away from the exam tab!');
      }
    });

    // 4. Focus Guard (!document.hasFocus()) — Catches Floating Windows, Sidebars & Circle to Search
    function checkSystemFocus(reasonLabel) {
      if (!state.isExamActive || state.isOverlayOpen || state.isGracePeriod || state.isDialogOpen) return;
      if (!document.hasFocus()) {
        setPrivacyShield(true);
        triggerViolation(reasonLabel || 'Window Focus Lost: Floating window, extension sidebar, or Circle to Search detected!');
      }
    }

    window.addEventListener('blur', function () {
      if (!state.isExamActive || state.isOverlayOpen || state.isGracePeriod || state.isDialogOpen) return;
      setTimeout(() => {
        checkSystemFocus('Floating Window / Extension Sidebar / App Switch Detected!');
      }, 140);
    });

    window.addEventListener('focus', function () {
      if (state.isExamActive && !state.isOverlayOpen && document.hasFocus()) {
        const isFull = !!(document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement);
        if (isFull) setPrivacyShield(false);
      }
    });

    // 5. Touch/Pointer Cancel (Android Circle to Search SystemUI Overlay Trigger)
    ['touchcancel', 'pointercancel'].forEach(evtName => {
      window.addEventListener(evtName, function () {
        if (!state.isExamActive || state.isOverlayOpen || state.isGracePeriod || state.isDialogOpen) return;
        setTimeout(() => {
          checkSystemFocus('System Overlay / Circle to Search Gesture Detected!');
        }, 160);
      });
    });

    // 6. Viewport Width Guard (Laptop Extension Side Panel, Docked DevTools & Phone Split-Screen)
    function checkViewportWidth() {
      if (!state.isExamActive || state.isOverlayOpen || state.isGracePeriod || state.isDialogOpen) return;
      const sw = window.screen && window.screen.width ? window.screen.width : window.innerWidth;
      const availW = window.screen && window.screen.availWidth ? window.screen.availWidth : window.innerWidth;
      // Desktop/laptop (>= 768px): catch 300px+ Chrome extension sidebars & docked devtools immediately
      if (sw >= 768 && window.innerWidth < sw * 0.88) {
        setPrivacyShield(true);
        triggerViolation('Extension Sidebar, Split-Screen, or Docked DevTools Detected!');
        return;
      }
      // Mobile (< 768px): horizontal width check avoids triggering on vertical soft keyboards
      if (sw < 768 && availW >= 320 && window.innerWidth < availW * 0.78) {
        setPrivacyShield(true);
        triggerViolation('Mobile Split-Screen / Floating Window Detected!');
      }
    }

    let lastCanvasWidth = window.innerWidth;
    window.addEventListener('resize', () => {
      checkViewportWidth();
      // Only re-render canvas when horizontal width genuinely changes (prevents dismissing mobile soft keyboard)
      if (state.isExamActive && !state.isOverlayOpen && Math.abs(window.innerWidth - lastCanvasWidth) > 20) {
        lastCanvasWidth = window.innerWidth;
        renderCurrentQuestion();
      }
    });

    // 7. Fullscreen Change Listeners
    document.addEventListener('fullscreenchange', checkFullscreenState);
    document.addEventListener('webkitfullscreenchange', checkFullscreenState);
    document.addEventListener('msfullscreenchange', checkFullscreenState);

    state._checkSystemFocus = checkSystemFocus;
    state._checkViewportWidth = checkViewportWidth;
  }

  function startWatchdogs() {
    clearInterval(state.focusWatchdogInterval);
    state.focusWatchdogInterval = setInterval(() => {
      if (!state.isExamActive || state.isOverlayOpen || state.isGracePeriod || state.isDialogOpen) return;
      state._checkSystemFocus('Focus Watchdog: Floating window, extension sidebar, or Circle to Search detected!');
      state._checkViewportWidth();
      scrubInjectedExtensionNodes();
    }, 450);

    if (state.domObserver) state.domObserver.disconnect();
    if (window.MutationObserver) {
      state.domObserver = new MutationObserver(() => {
        if (state.isExamActive) scrubInjectedExtensionNodes();
      });
      state.domObserver.observe(document.body, { childList: true });
    }
  }

  /* ==========================================================================
     TIMER ENGINE
     ========================================================================== */
  function startExamTimer() {
    state.startTime = Date.now();
    const timerEl = document.getElementById('hud-timer-display');
    clearInterval(state.timerInterval);
    state.timerInterval = setInterval(() => {
      const totalSec = Math.floor((Date.now() - state.startTime) / 1000);
      const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
      const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
      const s = String(totalSec % 60).padStart(2, '0');
      if (timerEl) timerEl.textContent = `${h}:${m}:${s}`;
    }, 1000);
  }

  /* ==========================================================================
     EXAM LAUNCH, SUBMISSION TO GOOGLE FORMS & EXIT
     ========================================================================== */
  const REQUIRED_PASSWORD = 'agentic_ai_tools';

  function startExam() {
    const nameInput = document.getElementById('student-name');
    const rollInput = document.getElementById('student-roll');
    const secInput = document.getElementById('student-section');
    const trackSelect = document.getElementById('exam-track');
    const pwdInput = document.getElementById('exam-password');
    const feedback = document.getElementById('password-feedback');

    const nameVal = nameInput ? nameInput.value.trim() : '';
    const rollVal = rollInput ? rollInput.value.trim().toUpperCase() : '';
    const secVal = secInput ? secInput.value.trim() : '';
    const pwdVal = pwdInput ? pwdInput.value.trim() : '';

    if (!nameVal || !rollVal || !secVal) {
      if (feedback) {
        feedback.textContent = '❌ Please enter your Full Name, Roll Number, and Section before launching.';
        feedback.style.display = 'block';
      }
      return;
    }

    if (pwdVal !== REQUIRED_PASSWORD) {
      if (feedback) {
        feedback.textContent = '❌ Invalid Access Key! Please enter the key provided by your instructor.';
        feedback.style.display = 'block';
      }
      if (pwdInput) {
        pwdInput.style.borderColor = 'var(--accent-crimson)';
        pwdInput.focus();
      }
      return;
    }

    if (feedback) feedback.style.display = 'none';

    const selectedSet = pickRandomQuizSet(trackSelect ? trackSelect.value : 'all');
    if (!selectedSet || !selectedSet.questions || selectedSet.questions.length === 0) {
      alert('Quiz sets failed to load. Please refresh the page.');
      return;
    }

    state.studentName = nameVal;
    state.studentRoll = rollVal;
    state.studentSection = secVal;
    state.assignedSet = selectedSet;
    state.answers = {};
    state.currentIndex = 0;

    // Randomize question sequence & shuffle options per question
    state.shuffledQuestions = shuffleArray(selectedSet.questions).map(q => ({
      ...q,
      _renderOptions: q.options ? shuffleArray(q.options) : []
    }));

    state.isExamActive = true;
    state.violationCount = 0;
    state.isOverlayOpen = false;
    state.isFullscreenViolationActive = false;
    state.isDialogOpen = false;
    setPrivacyShield(false);

    state.isGracePeriod = true;
    setTimeout(() => { state.isGracePeriod = false; }, 3000);

    updateStrikeUI();

    const candLabel = document.getElementById('hud-candidate-label');
    const setBadge = document.getElementById('hud-set-badge');
    const stageTitle = document.getElementById('stage-set-title');
    if (candLabel) candLabel.textContent = `${nameVal} (${rollVal} • Sec ${secVal})`;
    if (setBadge) setBadge.textContent = `${selectedSet.topic.toUpperCase()} • ${selectedSet.setName.toUpperCase()}`;
    if (stageTitle) stageTitle.textContent = `${selectedSet.title}`;

    const onboarding = document.getElementById('onboarding-screen');
    const proctorWrapper = document.getElementById('proctor-exam-wrapper');
    if (onboarding) onboarding.style.display = 'none';
    if (proctorWrapper) proctorWrapper.style.display = 'flex';

    requestBrowserFullscreen();
    renderCurrentQuestion();
    startExamTimer();
    startWatchdogs();

    if (window.screen && window.screen.isExtended) {
      logIncident('MULTI-MONITOR NOTICE', 'Extended secondary display detected.', true);
    }

    logIncident('EXAM COMMENCED', `Assigned "${selectedSet.title}" (${selectedSet.questions.length} shuffled Canvas questions).`);
  }

  function submitExam() {
    const total = state.shuffledQuestions.length;
    const answeredCount = state.shuffledQuestions.filter(isQuestionAnswered).length;

    state.isDialogOpen = true;
    const msg = answeredCount < total
      ? `You have answered ${answeredCount} of ${total} questions. Submit anyway?`
      : `Submit all ${total} answers now? (Security Strikes: ${state.violationCount} / ${state.maxViolations})`;
    const ok = confirm(msg);
    state.isDialogOpen = false;
    if (!ok) return;

    const btnSubmit = document.getElementById('btn-submit-exam');
    if (btnSubmit) {
      btnSubmit.disabled = true;
      btnSubmit.textContent = 'Submitting to Google Form...';
    }

    const params = new URLSearchParams();
    params.append('fvv', '1');
    params.append('pageHistory', '0');
    if (state.assignedSet.fbzx) params.append('fbzx', state.assignedSet.fbzx);

    // Automatically populate Name, Reg No., Section & Strikes Count into Google Form fields
    const secOpts = state.assignedSet.secValidOptions;
    const secMatchesRadio = !secOpts || secOpts.includes(state.studentSection);

    let submittedName = state.studentName;
    if (!secMatchesRadio) {
      submittedName += ` (Sec ${state.studentSection})`;
    }
    if (!state.assignedSet.strikesEntryId) {
      submittedName += ` [Strikes: ${state.violationCount}/${state.maxViolations}]`;
    }

    if (state.assignedSet.nameEntryId) {
      params.append(`entry.${state.assignedSet.nameEntryId}`, submittedName);
    }
    if (state.assignedSet.regEntryId) {
      params.append(`entry.${state.assignedSet.regEntryId}`, state.studentRoll);
    }
    if (state.assignedSet.secEntryId && secMatchesRadio) {
      params.append(`entry.${state.assignedSet.secEntryId}`, state.studentSection);
    }
    if (state.assignedSet.strikesEntryId) {
      params.append(`entry.${state.assignedSet.strikesEntryId}`, `${state.violationCount} / ${state.maxViolations}`);
    }

    // Append all question answers using their authentic Google Form entry IDs
    state.shuffledQuestions.forEach(q => {
      if (q.type === 7) {
        q.rows.forEach(r => {
          const val = state.answers[r.entryId];
          if (val) params.append(`entry.${r.entryId}`, val);
        });
      } else if (q.type === 4) {
        const vals = state.answers[q.entryId];
        if (Array.isArray(vals)) {
          vals.forEach(v => params.append(`entry.${q.entryId}`, v));
        }
      } else {
        const val = state.answers[q.entryId];
        if (val) params.append(`entry.${q.entryId}`, val);
      }
    });

    // Silent no-cors POST directly to Google Forms (never opens another tab on phones/desktops)
    fetch(state.assignedSet.formResponseUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: params.toString()
    }).catch(() => {
      // Fallback: silent form submit into hidden 0x0 iframe
      const f = document.createElement('form');
      f.method = 'POST';
      f.action = state.assignedSet.formResponseUrl;
      f.target = 'gform-hidden-sink';
      params.forEach((v, k) => {
        const inp = document.createElement('input');
        inp.type = 'hidden';
        inp.name = k;
        inp.value = v;
        f.appendChild(inp);
      });
      document.body.appendChild(f);
      f.submit();
      f.remove();
    }).finally(() => {
      finalizeAndShowReceipt(answeredCount, total);
    });
  }

  function finalizeAndShowReceipt(answeredCount, total) {
    state.isExamActive = false;
    clearInterval(state.timerInterval);
    clearInterval(state.focusWatchdogInterval);
    if (state.domObserver) state.domObserver.disconnect();

    if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }

    const elapsedStr = document.getElementById('hud-timer-display')?.textContent || '00:00:00';
    const strikeColor = state.violationCount === 0 ? '#34D399' : '#F87171';
    const receiptBox = document.getElementById('receipt-details-box');
    if (receiptBox) {
      receiptBox.innerHTML = `
        <div class="receipt-item"><small>Candidate Name</small><strong>${escapeHtml(state.studentName)}</strong></div>
        <div class="receipt-item"><small>Registration / Section</small><strong>${escapeHtml(state.studentRoll)} • Sec ${escapeHtml(state.studentSection)}</strong></div>
        <div class="receipt-item"><small>Assigned Paper Set</small><strong>${escapeHtml(state.assignedSet.title)}</strong></div>
        <div class="receipt-item"><small>Questions Answered</small><strong>${answeredCount} / ${total}</strong></div>
        <div class="receipt-item"><small>Time Elapsed</small><strong>${elapsedStr}</strong></div>
        <div class="receipt-item"><small>Security Strikes Logged</small><strong style="color:${strikeColor};">${state.violationCount} / ${state.maxViolations}</strong></div>
      `;
    }

    const receiptOverlay = document.getElementById('receipt-overlay');
    if (receiptOverlay) receiptOverlay.style.display = 'flex';
  }

  function escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function resumeFromViolation() {
    const overlay = document.getElementById('violation-overlay');
    if (overlay) overlay.style.display = 'none';
    setPrivacyShield(false);
    requestBrowserFullscreen();

    state.isGracePeriod = true;
    state.isOverlayOpen = false;
    setTimeout(() => {
      state.isGracePeriod = false;
      state.isFullscreenViolationActive = false;
    }, 3000);

    logIncident('FULLSCREEN RESUMED', 'Candidate acknowledged security warning and restored full screen.');
  }

  function abortExam() {
    state.isDialogOpen = true;
    const confirmed = confirm('Exit without submitting? Your answers will NOT be submitted.');
    state.isDialogOpen = false;
    if (!confirmed) return;

    state.isExamActive = false;
    clearInterval(state.timerInterval);
    clearInterval(state.focusWatchdogInterval);
    if (state.domObserver) state.domObserver.disconnect();
    if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
    window.location.reload();
  }

  /* ==========================================================================
     DOM READY INITIALIZATION
     ========================================================================== */
  document.addEventListener('DOMContentLoaded', () => {
    initSecurityGuards();

    document.getElementById('btn-launch-exam')?.addEventListener('click', startExam);

    const pwdInput = document.getElementById('exam-password');
    const btnTogglePwd = document.getElementById('btn-toggle-pwd');
    if (btnTogglePwd && pwdInput) {
      btnTogglePwd.addEventListener('click', () => {
        const isPwd = pwdInput.type === 'password';
        pwdInput.type = isPwd ? 'text' : 'password';
        btnTogglePwd.textContent = isPwd ? '🙈' : '👁️';
      });
    }
    pwdInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') startExam();
    });

    document.getElementById('btn-prev-q')?.addEventListener('click', () => {
      if (state.currentIndex > 0) {
        state.currentIndex--;
        renderCurrentQuestion();
      }
    });
    document.getElementById('btn-next-q')?.addEventListener('click', () => {
      if (state.currentIndex < state.shuffledQuestions.length - 1) {
        state.currentIndex++;
        renderCurrentQuestion();
      }
    });
    document.getElementById('btn-submit-exam')?.addEventListener('click', submitExam);
    document.getElementById('btn-resume-fullscreen')?.addEventListener('click', resumeFromViolation);
    document.getElementById('btn-abort-exam')?.addEventListener('click', abortExam);

    const btnMute = document.getElementById('btn-toggle-sound');
    btnMute?.addEventListener('click', () => {
      state.isSoundMuted = !state.isSoundMuted;
      btnMute.innerHTML = state.isSoundMuted ? '<span>🔇</span> <span>Sound: OFF</span>' : '<span>🔊</span> <span>Sound: ON</span>';
    });

    const btnToggleLogs = document.getElementById('btn-toggle-logs');
    const logsDrawer = document.getElementById('incident-drawer');
    const btnCloseLogs = document.getElementById('btn-close-drawer');
    btnToggleLogs?.addEventListener('click', () => logsDrawer?.classList.toggle('open'));
    btnCloseLogs?.addEventListener('click', () => logsDrawer?.classList.remove('open'));
  });
})();
