/**
 * INTERNAL LAB EXAM PROCTORED CONTROLLER (V1)
 * - Verifies student Section (9, 17, 53) & Registration Number against official rosters
 * - Shows deterministically assigned Set (SET - 1 to SET - 4) so refreshes cannot re-roll sets
 * - Renders all 5 exam questions onto High-DPI Watermarked Canvas graphics (Zero selectable DOM text!)
 * - Full proctoring defense: Fullscreen lock, visibilitychange, !document.hasFocus() watchdog,
 *   Instant Privacy Blackout Shield, side-panel/split-screen width check, extension scrubber, and 3-strike lockout.
 */

(function () {
  'use strict';

  const FACULTY_KEY = 'agentic_ai_tools';

  const state = {
    isExamActive: false,
    isFacultyMode: false,
    studentName: '',
    studentReg: '',
    studentSec: '',
    assignedSetObj: null,
    remainingSeconds: 120 * 60, // 2 Hours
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
    isDialogOpen: false
  };

  const ALLOWED_BODY_IDS = new Set([
    'copy-toast',
    'onboarding-screen',
    'proctor-exam-wrapper',
    'violation-overlay',
    'lockout-overlay',
    'incident-drawer'
  ]);

  /* ==========================================================================
     AUDIO BUZZER & TOASTS
     ========================================================================== */
  let audioCtx = null;

  function getAudioContext() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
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
    } catch (e) {}
  }

  function showCopyBlockToast(msg) {
    const toast = document.getElementById('copy-toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.style.display = 'block';
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => { toast.style.display = 'none'; }, 2400);
  }

  function logIncident(type, details, isViolation = false) {
    const timeStr = new Date().toLocaleTimeString();
    const logBox = document.getElementById('incident-log-content');
    if (logBox) {
      const div = document.createElement('div');
      div.className = `log-entry ${isViolation ? 'violation' : ''}`;
      div.textContent = `[${timeStr}] ${type}: ${details}`;
      logBox.appendChild(div);
      logBox.scrollTop = logBox.scrollHeight;
    }
  }

  function setPrivacyShield(active) {
    const wrapper = document.getElementById('proctor-exam-wrapper');
    if (wrapper) wrapper.classList.toggle('is-shielded', !!active);
  }

  /* ==========================================================================
     ROSTER LOOKUP BY ROLL NUMBER (AUTO-DETECTS SECTION + DETERMINISTIC FALLBACK)
     ========================================================================== */
  function computeDeterministicSet(regStr) {
    let hash = 2166136261;
    for (let i = 0; i < regStr.length; i++) {
      hash ^= regStr.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return ((hash >>> 0) % 4) + 1;
  }

  function findStudentByRegNo(queryRaw) {
    const q = (queryRaw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!q) return { status: 'incomplete' };

    const data = window.LAB_EXAM_DATA;
    const rosters = data && data.rosters ? data.rosters : {};

    // 1. Exact Registration Number match across all sections
    for (const sec of Object.keys(rosters)) {
      const hit = (rosters[sec] || []).find(s => String(s.reg || '').toUpperCase() === q);
      if (hit) return { status: 'found', student: hit, sec };
    }

    // 2. Suffix match across all sections (handles short roll entry like 4449 or 4E35)
    if (q.length >= 4) {
      const suffixHits = [];
      for (const sec of Object.keys(rosters)) {
        for (const s of (rosters[sec] || [])) {
          if (String(s.reg || '').toUpperCase().endsWith(q)) {
            suffixHits.push({ student: s, sec });
          }
        }
      }
      if (suffixHits.length === 1) {
        return { status: 'found', student: suffixHits[0].student, sec: suffixHits[0].sec };
      }
      if (suffixHits.length > 1) {
        return { status: 'ambiguous', reg: q, count: suffixHits.length };
      }
    }

    // 3. Deterministic Set fallback for any valid roll number not in preloaded Excel rosters
    if (q.length < 4) {
      return { status: 'too_short', reg: q };
    }
    if (!/\d/.test(q)) {
      return { status: 'invalid_format', reg: q };
    }

    return {
      status: 'fallback',
      student: { reg: q, name: 'Candidate', set: computeDeterministicSet(q) },
      sec: 'Roll Verified'
    };
  }

  function formatSectionShort(sec) {
    return /^(?:\d+|[A-Z])$/.test(String(sec || '')) ? `Sec ${sec}` : (sec || 'Roll Verified');
  }

  function formatSectionFull(sec) {
    return /^(?:\d+|[A-Z])$/.test(String(sec || '')) ? `Section ${sec}` : (sec || 'Roll Verified');
  }

  function updateLookupBanner() {
    const reg = document.getElementById('lab-regno')?.value || '';
    const box = document.getElementById('lookup-status-box');
    if (!box) return;

    const clean = reg.trim().replace(/[^A-Za-z0-9]/g, '');
    if (clean.length < 4) {
      box.style.display = 'none';
      return;
    }

    const res = findStudentByRegNo(reg);
    box.style.display = 'block';

    if (res.status === 'found') {
      const st = res.student;
      box.className = 'lookup-status-box status-ok';
      box.innerHTML = `
        <div>✅ <strong>Verified:</strong> ${escapeHtml(st.name)} (<code>${escapeHtml(st.reg)}</code> • Section ${escapeHtml(res.sec)})</div>
        <div style="margin-top:0.25rem;">📘 <strong>Assigned Question Paper:</strong> <span class="assigned-set-tag">SET - ${st.set}</span></div>
      `;
    } else if (res.status === 'fallback') {
      const st = res.student;
      box.className = 'lookup-status-box status-ok';
      box.innerHTML = `
        <div>✅ <strong>Roll Number Accepted:</strong> <code>${escapeHtml(st.reg)}</code> <span style="font-size:0.82rem;color:var(--ink-secondary);">(Assigned deterministically to this Roll No)</span></div>
        <div style="margin-top:0.25rem;">📘 <strong>Assigned Question Paper:</strong> <span class="assigned-set-tag">SET - ${st.set}</span></div>
      `;
    } else if (res.status === 'ambiguous') {
      box.className = 'lookup-status-box status-warn';
      box.innerHTML = `⚠️ Multiple students end with <code>${escapeHtml(res.reg)}</code>. Please enter your <strong>full Registration Number</strong> (e.g., <code>261FA04449</code>).`;
    } else {
      box.className = 'lookup-status-box status-err';
      box.innerHTML = `❌ Please enter a valid Roll / Registration Number containing digits (e.g., <code>261FA04449</code>).`;
    }
  }

  function escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* ==========================================================================
     WATERMARKED HIGH-DPI CANVAS QUESTION RENDERING (ANTI-COPY & ANTI-EXTENSION)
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

  function drawQuestionCanvas(canvas, text, watermarkStr) {
    if (!canvas) return;
    const dpr = Math.max(window.devicePixelRatio || 1, 2);
    const parentW = canvas.parentElement ? canvas.parentElement.clientWidth : 780;
    const width = Math.max(250, parentW - 4);
    const fontSize = width < 480 ? 15 : 17;
    const lineHeight = Math.round(fontSize * 1.52);
    const padX = 14;
    const padY = 14;
    const fontStr = `600 ${fontSize}px "Plus Jakarta Sans", "Inter", system-ui, sans-serif`;

    const tmpCtx = canvas.getContext('2d');
    tmpCtx.font = fontStr;
    const lines = wrapLines(tmpCtx, text, Math.max(140, width - padX * 2));
    const height = Math.max(fontSize + padY * 2, lines.length * lineHeight + padY * 2);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // Repeating diagonal Reg No + Section + Set watermark
    ctx.save();
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(30, 58, 138, 0.08)';
    ctx.rotate(-0.2);
    for (let y = -40; y < height + 140; y += 46) {
      for (let x = -80; x < width + 140; x += 210) {
        ctx.fillText(watermarkStr, x, y);
      }
    }
    ctx.restore();

    ctx.font = fontStr;
    ctx.fillStyle = '#1E293B';
    ctx.textBaseline = 'top';
    lines.forEach((line, i) => {
      ctx.fillText(line, padX, padY + i * lineHeight);
    });
  }

  function renderLabQuestions() {
    const listBox = document.getElementById('lab-questions-list');
    const setObj = state.assignedSetObj;
    if (!listBox || !setObj) return;

    listBox.innerHTML = '';
    const watermarkSec = /^(?:\d+|[A-Z])$/.test(String(state.studentSec || '')) ? `SEC ${state.studentSec}` : (state.studentSec || 'LAB');
    const watermarkStr = `${state.studentReg} • ${watermarkSec} • SET ${setObj.setNumber}`;

    setObj.questions.forEach(q => {
      const card = document.createElement('div');
      card.className = 'lab-q-card';

      const isExec = String(q.mode || '').toLowerCase().includes('execute');
      const modeClass = isExec ? 'mode-execute' : 'mode-write';
      const modeIcon = isExec ? '💻' : '✍️';

      card.innerHTML = `
        <div class="lab-q-top">
          <div style="display:flex;align-items:center;gap:0.55rem;flex-wrap:wrap;">
            <span class="q-badge">Q.${escapeHtml(q.qNo)}</span>
            <span class="lab-mode-pill ${modeClass}">${modeIcon} ${escapeHtml(q.mode)}</span>
          </div>
          <span class="lab-marks-badge">${escapeHtml(q.marks)} Marks</span>
        </div>
        <div class="canvas-question-box" style="margin-bottom:0;">
          <canvas class="anti-copy-canvas lab-q-canvas"></canvas>
        </div>
      `;
      listBox.appendChild(card);

      const canvas = card.querySelector('.lab-q-canvas');
      requestAnimationFrame(() => {
        drawQuestionCanvas(canvas, q.text, watermarkStr);
      });
    });
  }

  /* ==========================================================================
     VIOLATIONS & LOCKOUT
     ========================================================================== */
  function triggerViolation(reason) {
    if (!state.isExamActive || state.isOverlayOpen || state.isGracePeriod || state.isDialogOpen) return;
    if (state.isFacultyMode) return; // Faculty preview doesn't lock instructor out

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
      metaBox.textContent = `Student: ${state.studentName} (${state.studentReg} | ${formatSectionShort(state.studentSec)} | SET - ${state.assignedSetObj?.setNumber}) — Strikes: ${state.violationCount} / ${state.maxViolations}`;
    }
    const lockout = document.getElementById('lockout-overlay');
    if (lockout) lockout.style.display = 'flex';

    logIncident('EXAM PAPER LOCKED', 'Exceeded 3 security violations.', true);
  }

  /* ==========================================================================
     FULLSCREEN & PROCTORING GUARDS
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

    if (state.isExamActive && !state.isFacultyMode && !isFull && !state.isFullscreenViolationActive && !state.isGracePeriod && !state.isDialogOpen) {
      state.isFullscreenViolationActive = true;
      triggerViolation('Exited mandatory full-screen mode!');
    }
  }

  function scrubInjectedExtensionNodes() {
    if (!state.isExamActive) return;
    Array.from(document.body.children).forEach(node => {
      if (node.id && ALLOWED_BODY_IDS.has(node.id)) return;
      if (node.tagName === 'DIV' || node.tagName === 'ASIDE' || node.tagName === 'IFRAME' || node.tagName === 'SECTION' || node.tagName.includes('-')) {
        const tagInfo = `${node.tagName}${node.id ? '#' + node.id : ''}`;
        node.remove();
        logIncident('EXTENSION BLOCKED', `Removed foreign extension overlay (${tagInfo}).`, true);
        showCopyBlockToast('🚫 Browser extension overlay blocked.');
      }
    });
  }

  function initSecurityGuards() {
    document.addEventListener('contextmenu', (e) => {
      if (state.isExamActive) {
        e.preventDefault();
        showCopyBlockToast('🚫 Right-click is prohibited during examination.');
        logIncident('BLOCKED ACTION', 'Right-click attempt blocked.');
      }
    });

    ['copy', 'cut', 'paste'].forEach(ev => {
      document.addEventListener(ev, (e) => {
        if (state.isExamActive) {
          e.preventDefault();
          if (ev !== 'paste' && navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText('PROCTORED LAB EXAM: COPYING DISABLED').catch(() => {});
          }
          showCopyBlockToast(`🚫 ${ev.toUpperCase()} is disabled in lab exam mode.`);
          logIncident('BLOCKED ACTION', `${ev.toUpperCase()} attempt blocked.`);
        }
      });
    });

    document.addEventListener('selectstart', (e) => {
      if (state.isExamActive && e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
        e.preventDefault();
      }
    });

    ['dragstart', 'drop'].forEach(ev => {
      document.addEventListener(ev, (e) => { if (state.isExamActive) e.preventDefault(); });
    });

    document.addEventListener('keydown', (e) => {
      if (!state.isExamActive) return;
      const key = e.key.toLowerCase();
      const isCtrlOrMeta = e.ctrlKey || e.metaKey;
      if (e.key === 'F12' || (isCtrlOrMeta && e.shiftKey && ['i', 'j', 'c'].includes(key))) {
        e.preventDefault();
        showCopyBlockToast('🚫 Developer Tools are disabled.');
        return;
      }
      if (isCtrlOrMeta && ['u', 's', 'p', 'c', 'v', 'x', 'a'].includes(key)) {
        e.preventDefault();
        showCopyBlockToast(`🚫 Ctrl+${key.toUpperCase()} shortcut blocked.`);
      }
    });

    document.addEventListener('keyup', (e) => {
      if (state.isExamActive && e.key === 'PrintScreen') {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText('SCREENSHOT BLOCKED').catch(() => {});
        }
        showCopyBlockToast('🚫 Screenshots are prohibited.');
        logIncident('SECURITY ALERT', 'PrintScreen key pressed.', true);
      }
    });

    window.addEventListener('beforeprint', () => {
      if (state.isExamActive) triggerViolation('Print attempt detected!');
    });

    document.addEventListener('visibilitychange', () => {
      if (state.isExamActive && document.visibilityState === 'hidden' && !state.isGracePeriod && !state.isDialogOpen) {
        setPrivacyShield(true);
        triggerViolation('Tab Switch Detected: Navigated away from exam paper!');
      }
    });

    function checkSystemFocus(label) {
      if (!state.isExamActive || state.isFacultyMode || state.isOverlayOpen || state.isGracePeriod || state.isDialogOpen) return;
      if (!document.hasFocus()) {
        setPrivacyShield(true);
        triggerViolation(label || 'Window Focus Lost: Floating window, extension sidebar, or external app detected!');
      }
    }

    window.addEventListener('blur', () => {
      if (!state.isExamActive || state.isFacultyMode || state.isOverlayOpen || state.isGracePeriod || state.isDialogOpen) return;
      setTimeout(() => { checkSystemFocus('Floating Window / Tab Switch / App Switch Detected!'); }, 140);
    });

    window.addEventListener('focus', () => {
      if (state.isExamActive && !state.isOverlayOpen && document.hasFocus()) {
        const isFull = !!(document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement);
        if (isFull || state.isFacultyMode) setPrivacyShield(false);
      }
    });

    ['touchcancel', 'pointercancel'].forEach(evtName => {
      window.addEventListener(evtName, () => {
        if (!state.isExamActive || state.isFacultyMode || state.isOverlayOpen || state.isGracePeriod || state.isDialogOpen) return;
        setTimeout(() => { checkSystemFocus('System Overlay / Circle to Search Gesture Detected!'); }, 160);
      });
    });

    function checkViewportWidth() {
      if (!state.isExamActive || state.isFacultyMode || state.isOverlayOpen || state.isGracePeriod || state.isDialogOpen) return;
      const sw = window.screen && window.screen.width ? window.screen.width : window.innerWidth;
      const availW = window.screen && window.screen.availWidth ? window.screen.availWidth : window.innerWidth;
      if (sw >= 768 && window.innerWidth < sw * 0.88) {
        setPrivacyShield(true);
        triggerViolation('Extension Sidebar, Split-Screen, or Docked DevTools Detected!');
      } else if (sw < 768 && availW >= 320 && window.innerWidth < availW * 0.78) {
        setPrivacyShield(true);
        triggerViolation('Mobile Split-Screen / Floating Window Detected!');
      }
    }

    let lastW = window.innerWidth;
    window.addEventListener('resize', () => {
      checkViewportWidth();
      if (state.isExamActive && !state.isOverlayOpen && Math.abs(window.innerWidth - lastW) > 20) {
        lastW = window.innerWidth;
        renderLabQuestions();
      }
    });

    document.addEventListener('fullscreenchange', checkFullscreenState);
    document.addEventListener('webkitfullscreenchange', checkFullscreenState);
    document.addEventListener('msfullscreenchange', checkFullscreenState);

    state._checkSystemFocus = checkSystemFocus;
    state._checkViewportWidth = checkViewportWidth;
  }

  function startWatchdogs() {
    clearInterval(state.focusWatchdogInterval);
    state.focusWatchdogInterval = setInterval(() => {
      if (!state.isExamActive || state.isFacultyMode || state.isOverlayOpen || state.isGracePeriod || state.isDialogOpen) return;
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
     COUNTDOWN TIMER (2 HOURS)
     ========================================================================== */
  function startCountdownTimer(minutes) {
    state.remainingSeconds = (minutes || 120) * 60;
    const timerEl = document.getElementById('hud-timer-display');
    clearInterval(state.timerInterval);

    function drawClock() {
      const rem = Math.max(0, state.remainingSeconds);
      const h = String(Math.floor(rem / 3600)).padStart(2, '0');
      const m = String(Math.floor((rem % 3600) / 60)).padStart(2, '0');
      const s = String(rem % 60).padStart(2, '0');
      if (timerEl) timerEl.textContent = `${h}:${m}:${s}`;
    }

    drawClock();
    state.timerInterval = setInterval(() => {
      if (state.remainingSeconds > 0) {
        state.remainingSeconds--;
        drawClock();
      } else {
        clearInterval(state.timerInterval);
      }
    }, 1000);
  }

  /* ==========================================================================
     LAUNCH & FACULTY CONTROLS
     ========================================================================== */
  function getSetsForSection(sec) {
    const data = window.LAB_EXAM_DATA;
    const s = String(sec || '').trim().toUpperCase();
    if ((s === '17' || s === '53') && Array.isArray(data?.sets_sec_17_53) && data.sets_sec_17_53.length) {
      return data.sets_sec_17_53;
    }
    return data?.sets || [];
  }

  function formatDurationMarks(setObj) {
    const mins = Number(setObj?.durationMinutes || 120);
    const maxM = setObj?.maxMarks || 40;
    const durLabel = mins === 120 ? '2 Hours' : (mins === 90 ? '90 Min' : `${mins} Min`);
    return `${durLabel} | ${maxM} Marks`;
  }

  function launchLabPaper(studentName, studentReg, studentSec, setNum, isFacultyPreview) {
    const setsList = getSetsForSection(studentSec);
    const setObj = setsList.find(s => s.setNumber === Number(setNum));
    if (!setObj) {
      alert('Exam set data not found. Please refresh.');
      return;
    }

    state.studentName = studentName;
    state.studentReg = studentReg;
    state.studentSec = studentSec;
    state.assignedSetObj = setObj;
    state.isFacultyMode = !!isFacultyPreview;
    state.isExamActive = true;
    state.violationCount = 0;
    state.isOverlayOpen = false;
    state.isFullscreenViolationActive = false;
    state.isDialogOpen = false;
    setPrivacyShield(false);

    state.isGracePeriod = true;
    setTimeout(() => { state.isGracePeriod = false; }, 3000);

    updateStrikeUI();

    const secShort = formatSectionShort(studentSec);
    const secFull = formatSectionFull(studentSec);

    document.getElementById('hud-candidate-label').textContent = `${studentName} (${studentReg} • ${secShort})`;
    document.getElementById('hud-set-badge').textContent = isFacultyPreview ? `FACULTY VIEW • SET - ${setObj.setNumber}` : `SET - ${setObj.setNumber}`;
    document.getElementById('paper-set-pill').textContent = `INTERNAL LAB | SET - ${setObj.setNumber}`;
    document.getElementById('paper-student-name').textContent = studentName;
    document.getElementById('paper-student-reg').textContent = studentReg;
    document.getElementById('paper-student-sec').textContent = secFull;

    const durMarksEl = document.getElementById('paper-duration-marks');
    if (durMarksEl) durMarksEl.textContent = formatDurationMarks(setObj);

    const instrBox = document.getElementById('lab-instructions-box');
    if (instrBox && Array.isArray(setObj.instructions) && setObj.instructions.length) {
      const line1 = escapeHtml(setObj.instructions[0]);
      const line2 = setObj.instructions[1] ? `<div style="font-size: 0.82rem; color: var(--ink-secondary); margin-top: 0.2rem;">${escapeHtml(setObj.instructions[1])}</div>` : '';
      instrBox.innerHTML = `<div><strong>Instructions:</strong> ${line1}</div>${line2}`;
    }

    document.getElementById('onboarding-screen').style.display = 'none';
    document.getElementById('proctor-exam-wrapper').style.display = 'flex';

    renderLabQuestions();
    startCountdownTimer(setObj.durationMinutes);

    if (!isFacultyPreview) {
      requestBrowserFullscreen();
      startWatchdogs();
      logIncident('LAB PAPER OPENED', `${studentName} (${studentReg}, ${secShort}) assigned SET - ${setObj.setNumber}.`);
    } else {
      logIncident('FACULTY PREVIEW', `Opened ${secShort} | SET - ${setObj.setNumber} in Faculty Preview mode.`);
    }
  }

  function handleStudentStart() {
    const reg = document.getElementById('lab-regno')?.value || '';
    updateLookupBanner();

    const res = findStudentByRegNo(reg);
    if (res.status !== 'found' && res.status !== 'fallback') {
      const box = document.getElementById('lookup-status-box');
      if (box) {
        box.style.display = 'block';
        box.className = 'lookup-status-box status-err';
        if (res.status === 'incomplete' || res.status === 'too_short') {
          box.textContent = '❌ Please enter your full Roll / Registration Number (at least 4 characters, e.g., 261FA04449).';
        } else if (res.status === 'ambiguous') {
          box.className = 'lookup-status-box status-warn';
          box.innerHTML = `⚠️ Multiple students end with <code>${escapeHtml(res.reg)}</code>. Please enter your full Registration Number.`;
        } else {
          box.textContent = '❌ Please enter a valid Roll / Registration Number containing digits (e.g., 261FA04449).';
        }
      }
      return;
    }

    const st = res.student;
    launchLabPaper(st.name, st.reg, res.sec, st.set, false);
  }

  function renderFacultyRosterTable() {
    const wrap = document.getElementById('fac-roster-wrap');
    const sec = document.getElementById('fac-sec')?.value || '9';
    const list = window.LAB_EXAM_DATA?.rosters?.[sec] || [];
    if (!wrap) return;

    let rowsHtml = list.map((s, idx) => `
      <tr>
        <td style="padding:0.4rem 0.6rem;border-bottom:1px solid #e2e8f0;">${idx + 1}</td>
        <td style="padding:0.4rem 0.6rem;border-bottom:1px solid #e2e8f0;font-family:var(--font-mono);font-weight:700;">${escapeHtml(s.reg)}</td>
        <td style="padding:0.4rem 0.6rem;border-bottom:1px solid #e2e8f0;">${escapeHtml(s.name)}</td>
        <td style="padding:0.4rem 0.6rem;border-bottom:1px solid #e2e8f0;font-weight:700;color:var(--accent-navy);">SET - ${s.set}</td>
      </tr>
    `).join('');

    wrap.innerHTML = `
      <table style="width:100%;border-collapse:collapse;font-size:0.8rem;text-align:left;">
        <thead style="background:var(--bg-surface-soft);position:sticky;top:0;">
          <tr>
            <th style="padding:0.45rem 0.6rem;">#</th>
            <th style="padding:0.45rem 0.6rem;">Reg No</th>
            <th style="padding:0.45rem 0.6rem;">Student Name</th>
            <th style="padding:0.45rem 0.6rem;">Assigned Set</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
  }

  function resumeFromViolation() {
    document.getElementById('violation-overlay').style.display = 'none';
    setPrivacyShield(false);
    requestBrowserFullscreen();
    state.isGracePeriod = true;
    state.isOverlayOpen = false;
    setTimeout(() => {
      state.isGracePeriod = false;
      state.isFullscreenViolationActive = false;
    }, 3000);
    logIncident('FULLSCREEN RESUMED', 'Candidate acknowledged warning and restored full screen.');
  }

  function exitExamPaper() {
    state.isDialogOpen = true;
    const ok = confirm('Return to the Lab Exam entry screen? Your timer and current session will reset.');
    state.isDialogOpen = false;
    if (!ok) return;

    state.isExamActive = false;
    clearInterval(state.timerInterval);
    clearInterval(state.focusWatchdogInterval);
    if (state.domObserver) state.domObserver.disconnect();
    if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
    window.location.reload();
  }

  document.addEventListener('DOMContentLoaded', () => {
    initSecurityGuards();

    document.getElementById('lab-regno')?.addEventListener('input', updateLookupBanner);
    document.getElementById('lab-regno')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleStudentStart();
    });
    document.getElementById('btn-launch-lab')?.addEventListener('click', handleStudentStart);

    // Faculty Mode unlock & controls
    const facPwd = document.getElementById('faculty-pwd');
    const facErr = document.getElementById('faculty-pwd-err');
    function unlockFaculty() {
      if ((facPwd?.value || '').trim() === FACULTY_KEY) {
        if (facErr) facErr.style.display = 'none';
        document.getElementById('faculty-auth-box').style.display = 'none';
        document.getElementById('faculty-controls-unlocked').style.display = 'block';
        renderFacultyRosterTable();
      } else if (facErr) {
        facErr.style.display = 'block';
      }
    }
    document.getElementById('btn-unlock-faculty')?.addEventListener('click', unlockFaculty);
    facPwd?.addEventListener('keydown', (e) => { if (e.key === 'Enter') unlockFaculty(); });

    document.getElementById('fac-sec')?.addEventListener('change', renderFacultyRosterTable);
    document.getElementById('btn-fac-toggle-roster')?.addEventListener('click', () => {
      const wrap = document.getElementById('fac-roster-wrap');
      if (wrap) {
        const show = wrap.style.display === 'none';
        wrap.style.display = show ? 'block' : 'none';
        if (show) renderFacultyRosterTable();
      }
    });
    document.getElementById('btn-fac-open-paper')?.addEventListener('click', () => {
      const sec = document.getElementById('fac-sec')?.value || '9';
      const setNum = document.getElementById('fac-set')?.value || '1';
      launchLabPaper('Faculty Invigilator', 'FACULTY-VIEW', sec, setNum, true);
    });

    document.getElementById('btn-resume-fullscreen')?.addEventListener('click', resumeFromViolation);
    document.getElementById('btn-exit-lab')?.addEventListener('click', exitExamPaper);

    const btnMute = document.getElementById('btn-toggle-sound');
    btnMute?.addEventListener('click', () => {
      state.isSoundMuted = !state.isSoundMuted;
      btnMute.innerHTML = state.isSoundMuted ? '<span>🔇</span> <span>Sound: OFF</span>' : '<span>🔊</span> <span>Sound: ON</span>';
    });

    const logsDrawer = document.getElementById('incident-drawer');
    document.getElementById('btn-toggle-logs')?.addEventListener('click', () => logsDrawer?.classList.toggle('open'));
    document.getElementById('btn-close-drawer')?.addEventListener('click', () => logsDrawer?.classList.remove('open'));
  });
})();
