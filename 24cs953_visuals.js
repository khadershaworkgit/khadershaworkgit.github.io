/**
 * 24CS953 - INTERACTIVE CONCEPT VISUALIZATIONS ENGINE
 * 11 interactive simulations mapped across Module 1 (Unit I & II) and Module 2 (Unit I & II).
 */
(function () {
  'use strict';

  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  let activeTimer = null;
  function clearActiveTimers() {
    if (activeTimer) {
      clearInterval(activeTimer);
      activeTimer = null;
    }
  }

  const CONCEPTS = [
    {
      id: 'llm-lab',
      group: 'Module 1 • Unit I (Foundations & LangGraph)',
      icon: '🧪',
      title: 'LLM Tokenizer, Temp & Pydantic Lab',
      sub: 'Tokens, softmax sampling, CoT & structured JSON',
      render(stage) {
        stage.innerHTML = `
          <div class="viz-stage-header">
            <div>
              <span class="unit-tag">M1-U1 • Week 1–2 (CO1)</span>
              <h3 class="mt-2 mb-1 fw-bold" style="font-family:var(--font-serif);">LLM &amp; Prompt Engineering Interactive Lab</h3>
              <p class="text-secondary small mb-0">Live Tokenizer, Context Window Simulator, Next-Token Probability (Temperature T), Hallucination Grounding &amp; Pydantic v2 Extraction.</p>
            </div>
            <a href="./llm_prompt_engineering_lab.html" target="_blank" class="cta-viz-btn text-decoration-none" style="font-size:0.84rem; padding:0.5rem 1rem;">
              Open Full Screen Studio ↗
            </a>
          </div>
          <div class="viz-panel-box p-2" style="background: var(--bg-surface-soft);">
            <iframe src="./llm_prompt_engineering_lab.html" title="LLM and Prompt Engineering Lab" style="width:100%; height:640px; border:1px solid var(--border-medium); border-radius:8px; background:#090d16;"></iframe>
          </div>
        `;
      }
    },

    {
      id: 'react-loop',
      group: 'Module 1 • Unit I (Foundations & LangGraph)',
      icon: '🔄',
      title: 'ReAct Agent & Tool-Calling Loop',
      sub: 'Thought → Action → REST API Tool → Observation',
      render(stage) {
        const scenarios = {
          weather: {
            label: 'Travel & Weather REST Agent (M1-P2)',
            steps: [
              { node: 'user', badge: 'User Prompt', type: 'info', msg: 'Query: "Check weather in Vijayawada & recommend 1 indoor spot."', payload: 'messages: [{ role: "user", content: "Weather in Vijayawada + 1 indoor spot?" }]' },
              { node: 'thought', badge: 'Thought #1', type: 'ok', msg: 'LLM decides it lacks live weather and selects get_weather(city) schema.', payload: 'Thought: Need current weather first before choosing indoor/outdoor activity.' },
              { node: 'action', badge: 'Action (Tool Call)', type: 'warn', msg: 'Emits JSON tool_call -> FastAPI /requests GET /weather?city=Vijayawada', payload: '{ "tool": "get_weather", "arguments": { "city": "Vijayawada" } }' },
              { node: 'obs', badge: 'Observation (200 OK)', type: 'ok', msg: 'Tool returns { temp_c: 36, condition: "Humid Heat" } -> injected back to context.', payload: 'HTTP 200 OK: {"city": "Vijayawada", "temp_c": 36, "humidity": 78, "alert": "High Heat"}' },
              { node: 'thought', badge: 'Thought #2', type: 'ok', msg: 'Temperature is 36°C -> grounded answer should suggest an AC indoor museum.', payload: 'Thought: Sufficient observation collected. Synthesize grounded Final Answer.' },
              { node: 'answer', badge: 'Final Answer', type: 'ok', msg: 'Responds: "It is 36°C & humid in Vijayawada; visit Bapu Museum (indoor A/C)."', payload: 'Final Answer grounded in HTTP 200 Observation (0 hallucinations).' }
            ]
          },
          retry: {
            label: 'HTTP 429 Error & Exponential Backoff',
            steps: [
              { node: 'user', badge: 'User Prompt', type: 'info', msg: 'Query: "Fetch live FX rate USD -> INR via REST API."', payload: 'POST /agent/fx { "from": "USD", "to": "INR" }' },
              { node: 'thought', badge: 'Thought #1', type: 'ok', msg: 'Invokes fetch_fx_rate("USD", "INR") with timeout=5s.', payload: 'Thought: Call external FX REST endpoint.' },
              { node: 'action', badge: 'Attempt #1 (Blocked)', type: 'err', msg: 'GET /api/fx returns HTTP 429 Too Many Requests! Retry policy triggers backoff (1.0s).', payload: 'HTTP 429 Too Many Requests | Retry-After: 1s | attempt=1/3' },
              { node: 'action', badge: 'Retry Attempt #2', type: 'warn', msg: 'Agent automatically retries GET /api/fx after backoff wait.', payload: 'Retry #2 -> GET /api/fx?base=USD&sym=INR' },
              { node: 'obs', badge: 'Observation (200 OK)', type: 'ok', msg: 'Recovered! JSON payload: { "rate": 84.12 } parsed via Pydantic.', payload: 'HTTP 200 OK: {"base": "USD", "target": "INR", "rate": 84.12}' },
              { node: 'answer', badge: 'Final Answer', type: 'ok', msg: 'Outputs verified rate (1 USD = 84.12 INR) after transparent retry.', payload: 'Success after 1 transient retry (Resilience Verified).' }
            ]
          }
        };
        let curKey = 'weather';
        let stepIdx = -1;

        stage.innerHTML = `
          <div class="viz-stage-header">
            <div>
              <span class="unit-tag">M1-U1 • Week 2–3 (CO1 / CO2)</span>
              <h3 class="mt-2 mb-1 fw-bold" style="font-family:var(--font-serif);">ReAct Agent Loop (Reason → Act → Observe)</h3>
              <p class="text-secondary small mb-0">Step through how an LLM iteratively emits structured JSON tool calls, consumes REST responses as Observations, and recovers from HTTP failures.</p>
            </div>
            <div class="d-flex flex-wrap gap-2">
              <select id="react-scenario" class="search-input-box" style="width:auto; padding:0.35rem 0.65rem; font-size:0.84rem;">
                <option value="weather">${scenarios.weather.label}</option>
                <option value="retry">${scenarios.retry.label}</option>
              </select>
              <button class="pill-btn active" id="react-step">Next Step ▶</button>
              <button class="pill-btn" id="react-play">Auto Play ⏯</button>
              <button class="pill-btn" id="react-reset">Reset</button>
            </div>
          </div>

          <div class="row g-3">
            <div class="col-12 col-xl-7">
              <div class="viz-svg-board p-2">
                <svg viewBox="0 0 640 310" width="100%" height="290">
                  <defs>
                    <marker id="arr-react" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                      <path d="M0,1 L9,5 L0,9 z" fill="#64748B"></path>
                    </marker>
                  </defs>
                  <path d="M125 65 L220 65" stroke="#64748B" stroke-width="2" marker-end="url(#arr-react)"/>
                  <path d="M310 100 L440 140" stroke="#64748B" stroke-width="2" marker-end="url(#arr-react)"/>
                  <path d="M440 190 L310 230" stroke="#64748B" stroke-width="2" marker-end="url(#arr-react)"/>
                  <path d="M235 215 L235 105" stroke="#D97706" stroke-width="2" stroke-dasharray="5,4" marker-end="url(#arr-react)"/>
                  <path d="M380 65 L495 65" stroke="#059669" stroke-width="2" marker-end="url(#arr-react)"/>

                  <g class="svg-node" id="rnode-user" transform="translate(20,38)">
                    <rect width="105" height="54" rx="10" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.8"/>
                    <text x="52" y="24" text-anchor="middle" font-size="12" font-weight="700" fill="#1E3A8A">User Input</text>
                    <text x="52" y="40" text-anchor="middle" font-size="10" fill="#475569">Prompt / Goal</text>
                  </g>
                  <g class="svg-node" id="rnode-thought" transform="translate(222,32)">
                    <rect width="155" height="66" rx="12" fill="#EEF2FF" stroke="#4F46E5" stroke-width="2"/>
                    <text x="77" y="26" text-anchor="middle" font-size="13" font-weight="700" fill="#312E81">🧠 LLM Thought</text>
                    <text x="77" y="44" text-anchor="middle" font-size="10" fill="#475569">Plan / Decide Next Tool</text>
                  </g>
                  <g class="svg-node" id="rnode-answer" transform="translate(498,38)">
                    <rect width="122" height="54" rx="10" fill="#ECFDF5" stroke="#059669" stroke-width="2"/>
                    <text x="61" y="24" text-anchor="middle" font-size="12" font-weight="700" fill="#065F46">✅ Final Answer</text>
                    <text x="61" y="40" text-anchor="middle" font-size="10" fill="#047857">Grounded Output</text>
                  </g>
                  <g class="svg-node" id="rnode-action" transform="translate(442,135)">
                    <rect width="168" height="64" rx="12" fill="#FFFBEB" stroke="#D97706" stroke-width="2"/>
                    <text x="84" y="26" text-anchor="middle" font-size="12" font-weight="700" fill="#92400E">⚡ Action (Tool Call)</text>
                    <text x="84" y="44" text-anchor="middle" font-size="10" fill="#78350F">JSON Schema + REST API</text>
                  </g>
                  <g class="svg-node" id="rnode-obs" transform="translate(195,216)">
                    <rect width="185" height="60" rx="12" fill="#F0F9FF" stroke="#0284C7" stroke-width="2"/>
                    <text x="92" y="25" text-anchor="middle" font-size="12" font-weight="700" fill="#0369A1">👁️ Observation</text>
                    <text x="92" y="42" text-anchor="middle" font-size="10" fill="#475569">API Result / HTTP Error</text>
                  </g>
                </svg>
              </div>
              <div class="formula-box mt-2" id="react-payload">Click <strong>Next Step ▶</strong> to inspect each JSON payload &amp; HTTP Observation.</div>
            </div>
            <div class="col-12 col-xl-5">
              <div class="viz-panel-box h-100">
                <strong class="d-block mb-2" style="font-size:0.86rem;">Execution Trace Log</strong>
                <div class="viz-log-box" id="react-log" style="max-height: 295px;"></div>
              </div>
            </div>
          </div>
        `;

        function drawStep() {
          const steps = scenarios[curKey].steps;
          ['user', 'thought', 'action', 'obs', 'answer'].forEach(id => {
            document.getElementById('rnode-' + id)?.classList.remove('node-active');
          });
          if (stepIdx < 0) {
            document.getElementById('react-log').innerHTML = '<div class="text-secondary">Ready. Press Next Step or Auto Play.</div>';
            document.getElementById('react-payload').textContent = 'Click Next Step ▶ to begin the ReAct loop.';
            return;
          }
          const st = steps[stepIdx];
          document.getElementById('rnode-' + st.node)?.classList.add('node-active');
          document.getElementById('react-payload').innerHTML = `<strong>${esc(st.badge)}:</strong> <code>${esc(st.payload)}</code>`;
          const logBox = document.getElementById('react-log');
          logBox.innerHTML = steps.slice(0, stepIdx + 1).map((x, idx) =>
            `<div class="viz-log-item ${x.type}"><strong>[${idx + 1}] ${esc(x.badge)}:</strong> ${esc(x.msg)}</div>`
          ).reverse().join('');
        }

        function advance() {
          const max = scenarios[curKey].steps.length - 1;
          stepIdx = stepIdx < max ? stepIdx + 1 : 0;
          drawStep();
        }

        document.getElementById('react-step').onclick = () => { clearActiveTimers(); advance(); };
        document.getElementById('react-reset').onclick = () => { clearActiveTimers(); stepIdx = -1; drawStep(); };
        document.getElementById('react-play').onclick = () => {
          clearActiveTimers();
          if (stepIdx >= scenarios[curKey].steps.length - 1) stepIdx = -1;
          advance();
          activeTimer = setInterval(() => {
            if (stepIdx >= scenarios[curKey].steps.length - 1) { clearActiveTimers(); return; }
            advance();
          }, 1250);
        };
        document.getElementById('react-scenario').onchange = (e) => {
          clearActiveTimers();
          curKey = e.target.value;
          stepIdx = -1;
          drawStep();
        };
        drawStep();
      }
    },

    {
      id: 'langgraph-state',
      group: 'Module 1 • Unit I (Foundations & LangGraph)',
      icon: '🕸️',
      title: 'LangGraph StateGraph, Memory & HITL',
      sub: 'TypedDict add_messages, Fan-Out/Fan-In & interrupt()',
      render(stage) {
        let mode = 'conditional';
        let pausedForHitl = false;

        function renderStateView() {
          const controls = {
            conditional: `
              <div class="d-flex flex-wrap gap-2">
                <button class="pill-btn active" id="lg-run-billing">Simulate: Billing Query</button>
                <button class="pill-btn" id="lg-run-tech">Simulate: Tech Support Query</button>
              </div>`,
            parallel: `
              <div class="d-flex flex-wrap gap-2">
                <button class="pill-btn active" id="lg-run-fanout">Run Parallel Fan-Out &amp; Merge</button>
              </div>`,
            hitl: `
              <div class="d-flex flex-wrap gap-2">
                <button class="pill-btn active" id="lg-hitl-start">1. Run Agent Until interrupt()</button>
                <button class="pill-btn" id="lg-hitl-approve" disabled>2. Human Approve &amp; resume()</button>
                <button class="pill-btn" id="lg-hitl-reject" disabled>Reject Transaction</button>
              </div>`
          };

          stage.innerHTML = `
            <div class="viz-stage-header">
              <div>
                <span class="unit-tag">M1-U1 • Week 3–4 (CO2)</span>
                <h3 class="mt-2 mb-1 fw-bold" style="font-family:var(--font-serif);">LangGraph StateGraph &amp; Checkpointing</h3>
                <p class="text-secondary small mb-0">Inspect shared <code>TypedDict</code> state mutations, conditional branching, parallel node fan-out/fan-in, and <code>MemorySaver</code> Human-in-the-Loop interrupts.</p>
              </div>
              <div class="d-flex flex-wrap gap-1">
                <button class="pill-btn ${mode==='conditional'?'active':''}" data-lgmode="conditional">Conditional Edge</button>
                <button class="pill-btn ${mode==='parallel'?'active':''}" data-lgmode="parallel">Parallel Fan-Out</button>
                <button class="pill-btn ${mode==='hitl'?'active':''}" data-lgmode="hitl">HITL interrupt()</button>
              </div>
            </div>

            <div class="mb-3">${controls[mode]}</div>

            <div class="row g-3">
              <div class="col-12 col-xl-7">
                <div class="viz-svg-board p-2">
                  <svg viewBox="0 0 640 270" width="100%" height="260" id="lg-svg"></svg>
                </div>
              </div>
              <div class="col-12 col-xl-5">
                <div class="viz-panel-box h-100">
                  <strong class="d-block mb-1" style="font-size:0.86rem;">Live Graph State (<code>TypedDict + MemorySaver</code>)</strong>
                  <pre id="lg-json-state" class="p-2 rounded mb-2" style="background:var(--bg-surface-soft); font-family:var(--font-mono); font-size:0.76rem; white-space:pre-wrap; border:1px solid var(--border-subtle);"></pre>
                  <div class="viz-log-box" id="lg-trace" style="max-height:110px;"></div>
                </div>
              </div>
            </div>
          `;

          stage.querySelectorAll('[data-lgmode]').forEach(btn => {
            btn.onclick = () => { mode = btn.getAttribute('data-lgmode'); pausedForHitl = false; renderStateView(); };
          });

          const svg = document.getElementById('lg-svg');
          const jsonEl = document.getElementById('lg-json-state');
          const traceEl = document.getElementById('lg-trace');

          function setStateDisplay(obj, logs, activeIds) {
            jsonEl.textContent = JSON.stringify(obj, null, 2);
            traceEl.innerHTML = logs.map(l => `<div class="viz-log-item ${l.t}">${esc(l.m)}</div>`).join('');
            svg.querySelectorAll('.svg-node').forEach(n => n.classList.remove('node-active'));
            activeIds.forEach(id => svg.querySelector('#lgn-' + id)?.classList.add('node-active'));
          }

          if (mode === 'conditional') {
            svg.innerHTML = `
              <line x1="115" y1="135" x2="180" y2="135" stroke="#64748B" stroke-width="2"/>
              <path d="M315 115 L415 65" stroke="#2563EB" stroke-width="2"/>
              <path d="M315 155 L415 205" stroke="#059669" stroke-width="2"/>
              <g class="svg-node" id="lgn-start" transform="translate(20,108)"><rect width="95" height="54" rx="8" fill="#EFF6FF" stroke="#2563EB"/><text x="47" y="31" text-anchor="middle" font-size="12" font-weight="700">__start__</text></g>
              <g class="svg-node" id="lgn-router" transform="translate(182,102)"><rect width="132" height="66" rx="10" fill="#FFFBEB" stroke="#D97706"/><text x="66" y="28" text-anchor="middle" font-size="12" font-weight="700">classify_intent</text><text x="66" y="45" text-anchor="middle" font-size="10" fill="#64748B">add_conditional_edges</text></g>
              <g class="svg-node" id="lgn-billing" transform="translate(418,36)"><rect width="180" height="56" rx="10" fill="#EEF2FF" stroke="#4F46E5"/><text x="90" y="32" text-anchor="middle" font-size="12" font-weight="700">billing_agent_node</text></g>
              <g class="svg-node" id="lgn-tech" transform="translate(418,176)"><rect width="180" height="56" rx="10" fill="#ECFDF5" stroke="#059669"/><text x="90" y="32" text-anchor="middle" font-size="12" font-weight="700">tech_support_node</text></g>
            `;
            const runCond = (branch) => {
              const isBill = branch === 'billing';
              setStateDisplay(
                { messages: [`HumanMessage('${isBill ? 'Refund invoice #402' : 'API returns 502 error'}')`, `AIMessage(routed -> '${branch}')`], route: branch, retries: 0 },
                [{ t: 'info', m: '1. Entered classify_intent(state)' }, { t: 'ok', m: `2. route_fn returned "${branch}_agent_node"` }],
                ['router', isBill ? 'billing' : 'tech']
              );
            };
            document.getElementById('lg-run-billing').onclick = () => runCond('billing');
            document.getElementById('lg-run-tech').onclick = () => runCond('tech');
            runCond('billing');
          } else if (mode === 'parallel') {
            svg.innerHTML = `
              <path d="M125 135 L230 60" stroke="#64748B" stroke-width="2"/>
              <path d="M125 135 L230 210" stroke="#64748B" stroke-width="2"/>
              <path d="M395 60 L485 135" stroke="#059669" stroke-width="2"/>
              <path d="M395 210 L485 135" stroke="#059669" stroke-width="2"/>
              <g class="svg-node" id="lgn-fork" transform="translate(20,108)"><rect width="108" height="54" rx="8" fill="#EFF6FF" stroke="#2563EB"/><text x="54" y="31" text-anchor="middle" font-size="12" font-weight="700">fan_out</text></g>
              <g class="svg-node" id="lgn-news" transform="translate(232,32)"><rect width="162" height="56" rx="10" fill="#FFFBEB" stroke="#D97706"/><text x="81" y="32" text-anchor="middle" font-size="12" font-weight="700">weather_branch</text></g>
              <g class="svg-node" id="lgn-map" transform="translate(232,182)"><rect width="162" height="56" rx="10" fill="#FFFBEB" stroke="#D97706"/><text x="81" y="32" text-anchor="middle" font-size="12" font-weight="700">flights_branch</text></g>
              <g class="svg-node" id="lgn-join" transform="translate(486,105)"><rect width="132" height="60" rx="10" fill="#ECFDF5" stroke="#059669"/><text x="66" y="28" text-anchor="middle" font-size="12" font-weight="700">fan_in_merge</text><text x="66" y="45" text-anchor="middle" font-size="9.5" fill="#047857">Annotated Reducer</text></g>
            `;
            const runPar = () => setStateDisplay(
              { destination: 'Bengaluru', results: ['Weather: 27°C Sunny (branch 1)', 'Flights: ₹4,250 nonstop (branch 2)'], merged: true },
              [{ t: 'info', m: 'Parallel superstep dispatched weather + flights concurrently.' }, { t: 'ok', m: 'fan_in_merge reduced both lists via operator.add!' }],
              ['fork', 'news', 'map', 'join']
            );
            document.getElementById('lg-run-fanout').onclick = runPar;
            runPar();
          } else {
            svg.innerHTML = `
              <line x1="130" y1="135" x2="188" y2="135" stroke="#64748B" stroke-width="2"/>
              <line x1="355" y1="135" x2="430" y2="135" stroke="#D97706" stroke-width="2" stroke-dasharray="5,3"/>
              <g class="svg-node" id="lgn-draft" transform="translate(18,105)"><rect width="112" height="60" rx="10" fill="#EFF6FF" stroke="#2563EB"/><text x="56" y="34" text-anchor="middle" font-size="12" font-weight="700">draft_action</text></g>
              <g class="svg-node" id="lgn-pause" transform="translate(190,98)"><rect width="165" height="74" rx="12" fill="#FEF3C7" stroke="#D97706" stroke-width="2"/><text x="82" y="30" text-anchor="middle" font-size="12" font-weight="700">⏸️ interrupt()</text><text x="82" y="49" text-anchor="middle" font-size="10" fill="#92400E">Checkpoint Saved!</text></g>
              <g class="svg-node" id="lgn-exec" transform="translate(432,105)"><rect width="180" height="60" rx="10" fill="#ECFDF5" stroke="#059669"/><text x="90" y="34" text-anchor="middle" font-size="12" font-weight="700">execute_refund</text></g>
            `;
            const startBtn = document.getElementById('lg-hitl-start');
            const appBtn = document.getElementById('lg-hitl-approve');
            const rejBtn = document.getElementById('lg-hitl-reject');

            startBtn.onclick = () => {
              pausedForHitl = true;
              appBtn.disabled = false;
              rejBtn.disabled = false;
              setStateDisplay(
                { thread_id: 'txn-901', checkpoint_saved: true, pending_approval: { refund_inr: 2500 }, status: 'PAUSED_FOR_HUMAN' },
                [{ t: 'warn', m: 'Paused at interrupt()! Full state persisted to MemorySaver(thread_id="txn-901").' }],
                ['draft', 'pause']
              );
            };
            appBtn.onclick = () => {
              if (!pausedForHitl) return;
              pausedForHitl = false;
              appBtn.disabled = true; rejBtn.disabled = true;
              setStateDisplay(
                { thread_id: 'txn-901', status: 'RESUMED_APPROVED', executed: true, receipt: 'RFND-8821' },
                [{ t: 'ok', m: 'Invoked Command(resume={"approved": true}) -> Refund executed!' }],
                ['exec']
              );
            };
            rejBtn.onclick = () => {
              if (!pausedForHitl) return;
              pausedForHitl = false;
              appBtn.disabled = true; rejBtn.disabled = true;
              setStateDisplay(
                { thread_id: 'txn-901', status: 'ABORTED_BY_HUMAN', executed: false },
                [{ t: 'err', m: 'Human rejected action -> Transaction safely aborted.' }],
                ['pause']
              );
            };
            setStateDisplay({ thread_id: 'txn-901', status: 'READY' }, [{ t: 'info', m: 'Click step 1 to trigger HITL interrupt().' }], ['draft']);
          }
        }
        renderStateView();
      }
    },

    {
      id: 'rag-chunking',
      group: 'Module 1 • Unit II (RAG & Knowledge Graphs)',
      icon: '📐',
      title: 'RAG Chunking & Cosine Similarity Geometry',
      sub: 'Live chunk overlap splitter + 2D vector angle & threshold gate',
      render(stage) {
        const sampleDoc = 'VFSTR Lab attendance requires 75 percent minimum per semester. Medical condonation applies only between 65 and 74.9 percent with dean approval. Library late fees are five rupees per day after a fourteen day loan.';
        stage.innerHTML = `
          <div class="viz-stage-header">
            <div>
              <span class="unit-tag">M1-U2 • Week 5 (CO3)</span>
              <h3 class="mt-2 mb-1 fw-bold" style="font-family:var(--font-serif);">Document Chunking &amp; Cosine Similarity Studio</h3>
              <p class="text-secondary small mb-0">Adjust <code>chunk_size</code> &amp; <code>chunk_overlap</code> to prevent split sentences, then rotate query vector <strong>q</strong> to inspect <code>cos(θ)</code> similarity and the grounding threshold.</p>
            </div>
          </div>

          <div class="row g-3">
            <div class="col-12 col-lg-6">
              <div class="viz-panel-box h-100">
                <strong class="d-block mb-2">1. Live Sliding-Window Chunker</strong>
                <div class="d-flex flex-wrap gap-3 mb-2 small">
                  <label>Chunk Size: <strong id="lbl-csize">75</strong> chars
                    <input type="range" id="rng-csize" min="40" max="120" value="75" class="form-range">
                  </label>
                  <label>Overlap: <strong id="lbl-cover">18</strong> chars
                    <input type="range" id="rng-cover" min="0" max="35" value="18" class="form-range">
                  </label>
                </div>
                <div id="chunks-output" class="d-flex flex-column gap-2" style="max-height: 250px; overflow-y: auto;"></div>
              </div>
            </div>

            <div class="col-12 col-lg-6">
              <div class="viz-panel-box h-100">
                <strong class="d-block mb-2">2. Vector Space Cosine Similarity (GATE DA Q4)</strong>
                <div class="d-flex flex-wrap gap-3 align-items-center mb-2 small">
                  <label style="flex:1;">Query Vector Angle θ_q: <strong id="lbl-qang">53°</strong>
                    <input type="range" id="rng-qang" min="5" max="120" value="53" class="form-range">
                  </label>
                  <button class="pill-btn" id="btn-gate-preset">GATE Vector Preset (0.6, 0.8)</button>
                </div>
                <canvas id="cos-canvas" width="380" height="215" style="width:100%; max-width:380px; border:1px solid var(--border-subtle); border-radius:8px; background:#FFF;"></canvas>
                <div class="formula-box mt-2" id="cos-math"></div>
              </div>
            </div>
          </div>
        `;

        const csInput = document.getElementById('rng-csize');
        const coInput = document.getElementById('rng-cover');
        function renderChunks() {
          const sz = Number(csInput.value);
          const ov = Math.min(Number(coInput.value), sz - 10);
          document.getElementById('lbl-csize').textContent = sz;
          document.getElementById('lbl-cover').textContent = ov;
          const colors = ['#DBEAFE', '#FEF3C7', '#D1FAE5', '#EDE9FE', '#FCE7F3'];
          const chunks = [];
          const step = Math.max(10, sz - ov);
          for (let i = 0; i < sampleDoc.length; i += step) {
            chunks.push(sampleDoc.slice(i, i + sz));
            if (i + sz >= sampleDoc.length) break;
          }
          document.getElementById('chunks-output').innerHTML = chunks.map((ch, idx) =>
            `<div class="p-2 rounded small" style="background:${colors[idx % colors.length]}; color:#1E293B; border:1px solid rgba(0,0,0,0.08);">
              <strong>Chunk ${idx + 1}</strong> (${ch.length} chars): "${esc(ch)}"
            </div>`
          ).join('');
        }
        csInput.oninput = renderChunks;
        coInput.oninput = renderChunks;
        renderChunks();

        const qAngInput = document.getElementById('rng-qang');
        const canvas = document.getElementById('cos-canvas');
        const ctx = canvas.getContext('2d');
        const docs = [
          { name: 'Doc 1 (Attendance Policy)', angle: 36.87, color: '#059669' }, // (0.8, 0.6)
          { name: 'Doc 2 (Library Late Fee)', angle: 82, color: '#D97706' }
        ];

        function drawVectors() {
          const qDeg = Number(qAngInput.value);
          document.getElementById('lbl-qang').textContent = `${qDeg}°`;
          const w = canvas.width, h = canvas.height;
          const ox = 48, oy = h - 32, R = 148;
          ctx.clearRect(0, 0, w, h);

          // Axes
          ctx.strokeStyle = '#CBD5E1'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(ox, 15); ctx.lineTo(ox, oy); ctx.lineTo(w - 20, oy); ctx.stroke();

          function arrow(deg, color, label) {
            const rad = (deg * Math.PI) / 180;
            const ex = ox + Math.cos(rad) * R;
            const ey = oy - Math.sin(rad) * R;
            ctx.strokeStyle = color; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ex, ey); ctx.stroke();
            ctx.fillStyle = color; ctx.beginPath(); ctx.arc(ex, ey, 4.5, 0, Math.PI * 2); ctx.fill();
            ctx.font = 'bold 11px JetBrains Mono, monospace';
            ctx.fillText(label, Math.min(w - 95, ex + 6), Math.max(18, ey - 4));
          }

          docs.forEach(d => arrow(d.angle, d.color, d.name.slice(0, 12)));
          arrow(qDeg, '#1E3A8A', `Query q (${Math.cos(qDeg*Math.PI/180).toFixed(2)}, ${Math.sin(qDeg*Math.PI/180).toFixed(2)})`);

          const sim1 = Math.cos(((qDeg - docs[0].angle) * Math.PI) / 180);
          const verdict = sim1 >= 0.70 ? '✅ Grounded Match (Pass to LLM)' : '🛑 Below Cutoff -> Reply "Not Found"';
          document.getElementById('cos-math').innerHTML = `
            cos(q, Doc1) = <strong>${sim1.toFixed(2)}</strong> &nbsp;|&nbsp; Status: <strong>${verdict}</strong>
          `;
        }
        qAngInput.oninput = drawVectors;
        document.getElementById('btn-gate-preset').onclick = () => { qAngInput.value = 53; drawVectors(); };
        drawVectors();
      }
    },

    {
      id: 'hybrid-rrf',
      group: 'Module 1 • Unit II (RAG & Knowledge Graphs)',
      icon: '⚖️',
      title: 'Hybrid Search (BM25 + Dense) & RRF Calculator',
      sub: 'Reciprocal Rank Fusion 1/(k+r) & Cross-Encoder Re-Ranking',
      render(stage) {
        const docs = [
          { id: 'D1', title: 'CS104 Lab Attendance Policy', bm25: 1, dense: 3, cross: 0.94 },
          { id: 'D2', title: 'Hostel Gate Curfew FAQ', bm25: 4, dense: 1, cross: 0.41 },
          { id: 'D3', title: 'Medical Condonation Form Steps', bm25: 2, dense: 2, cross: 0.89 },
          { id: 'D4', title: 'Exam Seating Guidelines PDF', bm25: 3, dense: 4, cross: 0.25 }
        ];
        stage.innerHTML = `
          <div class="viz-stage-header">
            <div>
              <span class="unit-tag">M1-U2 • Week 6 (CO3 / GATE DA Q5)</span>
              <h3 class="mt-2 mb-1 fw-bold" style="font-family:var(--font-serif);">Hybrid Retrieval, RRF Fusion &amp; Cross-Encoder Re-Ranker</h3>
              <p class="text-secondary small mb-0">Tune Reciprocal Rank Fusion constant <strong>k</strong> and adjust BM25 vs Dense ranks for Document D1 to see how exact keyword hits merge with semantic similarity.</p>
            </div>
          </div>

          <div class="formula-box mb-3">
            RRF_score(d) = 1 / (k + rank_BM25(d)) + 1 / (k + rank_Vector(d))
          </div>

          <div class="row g-3 mb-3">
            <div class="col-md-4 viz-panel-box">
              <label class="small fw-bold d-block">RRF Constant k = <span id="rrf-k-lbl">60</span></label>
              <input type="range" id="rrf-k" min="1" max="100" value="60" class="form-range">
            </div>
            <div class="col-md-4 viz-panel-box">
              <label class="small fw-bold d-block">D1 BM25 Rank = <span id="rrf-b1-lbl">1</span></label>
              <input type="range" id="rrf-b1" min="1" max="6" value="1" class="form-range">
            </div>
            <div class="col-md-4 viz-panel-box">
              <label class="small fw-bold d-block">D1 Dense Rank = <span id="rrf-d1-lbl">3</span></label>
              <input type="range" id="rrf-d1" min="1" max="6" value="3" class="form-range">
            </div>
          </div>

          <div id="rrf-bars" class="viz-panel-box"></div>
        `;

        function recalc() {
          const k = Number(document.getElementById('rrf-k').value);
          docs[0].bm25 = Number(document.getElementById('rrf-b1').value);
          docs[0].dense = Number(document.getElementById('rrf-d1').value);
          document.getElementById('rrf-k-lbl').textContent = k;
          document.getElementById('rrf-b1-lbl').textContent = docs[0].bm25;
          document.getElementById('rrf-d1-lbl').textContent = docs[0].dense;

          const scored = docs.map(d => {
            const rrf = 1 / (k + d.bm25) + 1 / (k + d.dense);
            return { ...d, rrf };
          }).sort((a, b) => b.rrf - a.rrf);

          const maxRrf = Math.max(...scored.map(s => s.rrf));
          document.getElementById('rrf-bars').innerHTML = scored.map((d, idx) => `
            <div class="mb-3">
              <div class="d-flex justify-content-between small fw-bold mb-1">
                <span>#${idx + 1} ${esc(d.id)}: ${esc(d.title)} (BM25=#${d.bm25}, Dense=#${d.dense})</span>
                <span>RRF = ${d.rrf.toFixed(4)} &nbsp;|&nbsp; Cross-Encoder = ${d.cross.toFixed(2)}</span>
              </div>
              <div style="height:12px; background:var(--bg-surface-soft); border-radius:999px; overflow:hidden;">
                <div style="height:100%; width:${(d.rrf / maxRrf) * 100}%; background:linear-gradient(90deg, var(--accent-navy), var(--accent-emerald)); transition:width 0.25s;"></div>
              </div>
            </div>
          `).join('');
        }
        ['rrf-k', 'rrf-b1', 'rrf-d1'].forEach(id => document.getElementById(id).oninput = recalc);
        recalc();
      }
    },

    {
      id: 'crag-loop',
      group: 'Module 1 • Unit II (RAG & Knowledge Graphs)',
      icon: '🩹',
      title: 'Corrective RAG (CRAG) Self-Correction Flow',
      sub: 'Document Grader → Query Rewrite & Web Fallback',
      render(stage) {
        stage.innerHTML = `
          <div class="viz-stage-header">
            <div>
              <span class="unit-tag">M1-U2 • Week 7 (CO3)</span>
              <h3 class="mt-2 mb-1 fw-bold" style="font-family:var(--font-serif);">Corrective RAG (CRAG) Decision Graph</h3>
              <p class="text-secondary small mb-0">Toggle what the LLM Relevance Grader concludes about the retrieved local chunks to inspect CRAG's automated recovery path.</p>
            </div>
            <div class="d-flex flex-wrap gap-2">
              <button class="pill-btn active" data-crag="correct">Docs = Correct</button>
              <button class="pill-btn" data-crag="ambiguous">Docs = Ambiguous</button>
              <button class="pill-btn" data-crag="incorrect">Docs = Incorrect</button>
            </div>
          </div>

          <div class="viz-svg-board p-2 mb-3">
            <svg viewBox="0 0 680 230" width="100%" height="220" id="crag-svg">
              <line x1="120" y1="115" x2="178" y2="115" stroke="#64748B" stroke-width="2"/>
              <path d="M315 95 L410 48" stroke="#059669" stroke-width="2"/>
              <path d="M315 135 L410 178" stroke="#D97706" stroke-width="2"/>
              <path d="M510 178 L558 115" stroke="#D97706" stroke-width="2"/>
              <path d="M510 48 L558 115" stroke="#059669" stroke-width="2"/>

              <g class="svg-node" id="cn-ret" transform="translate(15,85)"><rect width="105" height="60" rx="10" fill="#EFF6FF" stroke="#2563EB"/><text x="52" y="34" text-anchor="middle" font-size="12" font-weight="700">Vector Retrieve</text></g>
              <g class="svg-node" id="cn-grade" transform="translate(180,82)"><rect width="135" height="66" rx="10" fill="#FFFBEB" stroke="#D97706"/><text x="67" y="29" text-anchor="middle" font-size="12" font-weight="700">Grade Relevance</text><text x="67" y="47" text-anchor="middle" font-size="10" fill="#78350F">LLM Binary Score</text></g>
              <g class="svg-node" id="cn-refine" transform="translate(405,20)"><rect width="115" height="54" rx="10" fill="#ECFDF5" stroke="#059669"/><text x="57" y="31" text-anchor="middle" font-size="11.5" font-weight="700">Knowledge Refine</text></g>
              <g class="svg-node" id="cn-web" transform="translate(382,152)"><rect width="150" height="56" rx="10" fill="#FEF2F2" stroke="#BE123C"/><text x="75" y="26" text-anchor="middle" font-size="11.5" font-weight="700">Rewrite Query + Web</text><text x="75" y="42" text-anchor="middle" font-size="10" fill="#9F1239">Tavily Search Fallback</text></g>
              <g class="svg-node" id="cn-gen" transform="translate(558,85)"><rect width="106" height="60" rx="10" fill="#EEF2FF" stroke="#4F46E5"/><text x="53" y="34" text-anchor="middle" font-size="12" font-weight="700">Generate</text></g>
            </svg>
          </div>
          <div class="viz-log-box" id="crag-log"></div>
        `;

        const paths = {
          correct: { nodes: ['ret', 'grade', 'refine', 'gen'], log: 'All top-3 retrieved chunks scored RELEVANT (≥0.8) -> Skipped web search, refined strips -> Grounded Answer.' },
          ambiguous: { nodes: ['ret', 'grade', 'refine', 'web', 'gen'], log: 'Chunks partially match (score ~0.5) -> Blended internal Knowledge Strips + Rewritten Query Tavily Web Search.' },
          incorrect: { nodes: ['ret', 'grade', 'web', 'gen'], log: 'All local chunks IRRELEVANT -> Discarded stale local docs, rewrote query & fetched live web context before answering!' }
        };
        function setCrag(key) {
          stage.querySelectorAll('[data-crag]').forEach(b => b.classList.toggle('active', b.getAttribute('data-crag') === key));
          ['ret', 'grade', 'refine', 'web', 'gen'].forEach(id => {
            document.getElementById('cn-' + id)?.classList.toggle('node-active', paths[key].nodes.includes(id));
          });
          document.getElementById('crag-log').innerHTML = `<div class="viz-log-item ${key==='incorrect'?'err':key==='ambiguous'?'warn':'ok'}"><strong>CRAG Route (${key.toUpperCase()}):</strong> ${esc(paths[key].log)}</div>`;
        }
        stage.querySelectorAll('[data-crag]').forEach(b => b.onclick = () => setCrag(b.getAttribute('data-crag')));
        setCrag('correct');
      }
    },

    {
      id: 'graph-rag',
      group: 'Module 1 • Unit II (RAG & Knowledge Graphs)',
      icon: '🕸️',
      title: 'Neo4j GraphRAG vs Vector RAG + Metrics',
      sub: '2-Hop Cypher MATCH Explorer & MRR / Recall@k Calculator',
      render(stage) {
        const queries = {
          '24CS953': {
            cypher: 'MATCH (c:Course {code:"24CS953"})-[:TEACHES]->(t:Topic)<-[:USES]-(lab:Experiment) RETURN c, t, lab',
            graphAns: '24CS953 teaches LangGraph, which is used by Exp M1-P3 (Query Router) & Exp M2-P6 (MCP Agent).',
            vecAns: 'Top chunks only mention "LangGraph" OR "24CS953" separately — misses the 2-hop link to Experiment M2-P6!'
          },
          'LangGraph': {
            cypher: 'MATCH (t:Topic {name:"LangGraph"})-[:INTEGRATES]->(p:Protocol) RETURN t, p',
            graphAns: 'LangGraph directly integrates with MCP via langchain-mcp-adapters and n8n via FastAPI webhooks.',
            vecAns: 'Vector search retrieves generic FastAPI docs without exact relationship edge types.'
          }
        };

        stage.innerHTML = `
          <div class="viz-stage-header">
            <div>
              <span class="unit-tag">M1-U2 • Week 7–8 (CO3 / GATE DA Q6–Q7)</span>
              <h3 class="mt-2 mb-1 fw-bold" style="font-family:var(--font-serif);">Knowledge Graph (GraphRAG) &amp; Evaluation Calculator</h3>
              <p class="text-secondary small mb-0">Click a graph node to run a 2-hop Cypher <code>MATCH</code> query and compare GraphRAG vs Vector RAG, or compute MRR live below.</p>
            </div>
          </div>

          <div class="row g-3">
            <div class="col-12 col-lg-7">
              <div class="viz-svg-board p-2">
                <svg viewBox="0 0 540 210" width="100%" height="195">
                  <line x1="100" y1="105" x2="265" y2="60" stroke="#64748B" stroke-width="2"/>
                  <line x1="265" y1="60" x2="435" y2="60" stroke="#059669" stroke-width="2"/>
                  <line x1="265" y1="60" x2="435" y2="155" stroke="#D97706" stroke-width="2"/>
                  <text x="175" y="72" font-size="10" fill="#64748B">[:TEACHES]</text>
                  <text x="348" y="50" font-size="10" fill="#059669">[:INTEGRATES]</text>
                  <text x="340" y="128" font-size="10" fill="#D97706">[:USED_IN]</text>

                  <g class="svg-node node-active" id="kg-c" transform="translate(45,75)"><circle cx="40" cy="30" r="32" fill="#EFF6FF" stroke="#2563EB" stroke-width="2"/><text x="40" y="34" text-anchor="middle" font-size="11" font-weight="700">24CS953</text></g>
                  <g class="svg-node" id="kg-t" transform="translate(225,28)"><circle cx="40" cy="32" r="34" fill="#EEF2FF" stroke="#4F46E5" stroke-width="2"/><text x="40" y="36" text-anchor="middle" font-size="11" font-weight="700">LangGraph</text></g>
                  <g class="svg-node" transform="translate(395,28)"><circle cx="42" cy="32" r="30" fill="#ECFDF5" stroke="#059669" stroke-width="2"/><text x="42" y="36" text-anchor="middle" font-size="11" font-weight="700">MCP</text></g>
                  <g class="svg-node" transform="translate(395,125)"><circle cx="42" cy="32" r="30" fill="#FFFBEB" stroke="#D97706" stroke-width="2"/><text x="42" y="36" text-anchor="middle" font-size="10.5" font-weight="700">Exp M2-P6</text></g>
                </svg>
              </div>
              <div class="d-flex gap-2 mt-2">
                <button class="pill-btn active" id="kg-q1">Inspect 24CS953 (2-Hop)</button>
                <button class="pill-btn" id="kg-q2">Inspect LangGraph Edges</button>
              </div>
              <div class="formula-box mt-2" id="kg-cypher"></div>
              <div class="row g-2 mt-1 small">
                <div class="col-6"><div class="viz-panel-box"><strong>GraphRAG Answer:</strong><div id="kg-ans" class="mt-1 text-success fw-semibold"></div></div></div>
                <div class="col-6"><div class="viz-panel-box"><strong>Vector RAG Answer:</strong><div id="vec-ans" class="mt-1 text-secondary"></div></div></div>
              </div>
            </div>

            <div class="col-12 col-lg-5">
              <div class="viz-panel-box h-100">
                <strong class="d-block mb-2">Interactive MRR Calculator (GATE DA Q6)</strong>
                <label class="small text-secondary d-block mb-1">First relevant rank per query (comma-separated):</label>
                <input type="text" id="mrr-ranks" class="search-input-box mb-2" value="1, 2, 4, 2, 5">
                <div class="formula-box" id="mrr-output"></div>
              </div>
            </div>
          </div>
        `;

        function setKg(key) {
          document.getElementById('kg-q1').classList.toggle('active', key === '24CS953');
          document.getElementById('kg-q2').classList.toggle('active', key === 'LangGraph');
          document.getElementById('kg-cypher').innerHTML = `<code>${esc(queries[key].cypher)}</code>`;
          document.getElementById('kg-ans').textContent = queries[key].graphAns;
          document.getElementById('vec-ans').textContent = queries[key].vecAns;
        }
        document.getElementById('kg-q1').onclick = () => setKg('24CS953');
        document.getElementById('kg-q2').onclick = () => setKg('LangGraph');
        setKg('24CS953');

        function calcMrr() {
          const vals = (document.getElementById('mrr-ranks').value || '').split(',').map(x => Number(x.trim())).filter(n => n > 0);
          if (!vals.length) return;
          const terms = vals.map(r => `1/${r}`);
          const mrr = vals.reduce((acc, r) => acc + 1 / r, 0) / vals.length;
          document.getElementById('mrr-output').innerHTML = `MRR = (${terms.join(' + ')}) / ${vals.length} = <strong>${mrr.toFixed(3)}</strong>`;
        }
        document.getElementById('mrr-ranks').oninput = calcMrr;
        calcMrr();
      }
    },

    {
      id: 'multi-agent',
      group: 'Module 2 • Unit I (Multi-Agent & Safety)',
      icon: '🤝',
      title: 'Multi-Agent Topologies & Token Cost Growth',
      sub: 'Supervisor vs Sequential vs AutoGen GroupChat (O(N²))',
      render(stage) {
        const descMap = {
          supervisor: 'Manager agent holds full task plan, delegates to Researcher / Coder / Reviewer workers via Command(goto=...) and verifies final synthesis.',
          sequential: 'Deterministic CrewAI Process.sequential pipeline: Researcher -> Writer -> Editor passes structured Task outputs forward without loops.',
          groupchat: 'AutoGen ConversableAgents broadcast to shared GroupChat history; max_round + termination phrase ("TERMINATE") prevent runaway chatter.'
        };
        stage.innerHTML = `
          <div class="viz-stage-header">
            <div>
              <span class="unit-tag">M2-U1 • Week 9–11 (CO4 / GATE DA Q8)</span>
              <h3 class="mt-2 mb-1 fw-bold" style="font-family:var(--font-serif);">Multi-Agent Communication &amp; Token Cost Analyzer</h3>
              <p class="text-secondary small mb-0">Compare coordination patterns across CrewAI, AutoGen, Agno &amp; LangGraph, and inspect why re-sending message history scales token cost quadratically across hops.</p>
            </div>
            <div class="d-flex flex-wrap gap-1">
              <button class="pill-btn active" data-topo="supervisor">Supervisor</button>
              <button class="pill-btn" data-topo="sequential">Sequential</button>
              <button class="pill-btn" data-topo="groupchat">GroupChat</button>
            </div>
          </div>

          <div class="row g-3">
            <div class="col-12 col-lg-6">
              <div class="viz-panel-box h-100">
                <strong id="topo-title" class="d-block mb-1">Supervisor Topology</strong>
                <p id="topo-desc" class="small text-secondary"></p>
                <div class="viz-svg-board p-2" id="topo-svg-wrap"></div>
              </div>
            </div>
            <div class="col-12 col-lg-6">
              <div class="viz-panel-box h-100">
                <strong class="d-block mb-2">Context Accumulation Cost Simulator</strong>
                <label class="small fw-bold d-block mb-2">Agent Hops N = <span id="ma-hops-lbl">4</span> &nbsp;|&nbsp; Tokens Added/Hop H = 500
                  <input type="range" id="ma-hops" min="1" max="8" value="4" class="form-range">
                </label>
                <div id="ma-cost-bars"></div>
              </div>
            </div>
          </div>
        `;

        function setTopo(t) {
          stage.querySelectorAll('[data-topo]').forEach(b => b.classList.toggle('active', b.getAttribute('data-topo') === t));
          document.getElementById('topo-title').textContent = t === 'supervisor' ? 'Supervisor (Manager–Worker)' : t === 'sequential' ? 'Sequential Pipeline (CrewAI)' : 'Broadcast GroupChat (AutoGen)';
          document.getElementById('topo-desc').textContent = descMap[t];
          const wrap = document.getElementById('topo-svg-wrap');
          if (t === 'supervisor') {
            wrap.innerHTML = `<svg viewBox="0 0 420 175" width="100%"><line x1="210" y1="55" x2="80" y2="120" stroke="#2563EB" stroke-width="2"/><line x1="210" y1="55" x2="210" y2="120" stroke="#2563EB" stroke-width="2"/><line x1="210" y1="55" x2="340" y2="120" stroke="#2563EB" stroke-width="2"/><rect x="145" y="10" width="130" height="45" rx="8" fill="#EFF6FF" stroke="#1E3A8A" stroke-width="2"/><text x="210" y="37" text-anchor="middle" font-size="12" font-weight="700">Supervisor</text><rect x="25" y="120" width="110" height="40" rx="8" fill="#ECFDF5" stroke="#059669"/><text x="80" y="144" text-anchor="middle" font-size="11" font-weight="700">Researcher</text><rect x="155" y="120" width="110" height="40" rx="8" fill="#FFFBEB" stroke="#D97706"/><text x="210" y="144" text-anchor="middle" font-size="11" font-weight="700">Coder</text><rect x="285" y="120" width="110" height="40" rx="8" fill="#EEF2FF" stroke="#4F46E5"/><text x="340" y="144" text-anchor="middle" font-size="11" font-weight="700">Reviewer</text></svg>`;
          } else if (t === 'sequential') {
            wrap.innerHTML = `<svg viewBox="0 0 420 140" width="100%"><line x1="125" y1="70" x2="155" y2="70" stroke="#059669" stroke-width="2"/><line x1="265" y1="70" x2="295" y2="70" stroke="#059669" stroke-width="2"/><rect x="15" y="45" width="110" height="50" rx="8" fill="#EFF6FF" stroke="#2563EB"/><text x="70" y="74" text-anchor="middle" font-size="11" font-weight="700">1. Planner</text><rect x="155" y="45" width="110" height="50" rx="8" fill="#FFFBEB" stroke="#D97706"/><text x="210" y="74" text-anchor="middle" font-size="11" font-weight="700">2. Builder</text><rect x="295" y="45" width="110" height="50" rx="8" fill="#ECFDF5" stroke="#059669"/><text x="350" y="74" text-anchor="middle" font-size="11" font-weight="700">3. QA Check</text></svg>`;
          } else {
            wrap.innerHTML = `<svg viewBox="0 0 420 175" width="100%"><circle cx="210" cy="88" r="34" fill="#FEF3C7" stroke="#D97706" stroke-width="2"/><text x="210" y="92" text-anchor="middle" font-size="11" font-weight="700">ChatBus</text><line x1="176" y1="88" x2="105" y2="45" stroke="#64748B" stroke-width="2"/><line x1="244" y1="88" x2="315" y2="45" stroke="#64748B" stroke-width="2"/><line x1="210" y1="122" x2="210" y2="145" stroke="#64748B" stroke-width="2"/><rect x="25" y="20" width="95" height="36" rx="8" fill="#EFF6FF" stroke="#2563EB"/><text x="72" y="42" text-anchor="middle" font-size="11" font-weight="700">Coder</text><rect x="300" y="20" width="95" height="36" rx="8" fill="#ECFDF5" stroke="#059669"/><text x="347" y="42" text-anchor="middle" font-size="11" font-weight="700">Tester</text><rect x="145" y="138" width="130" height="30" rx="6" fill="#FEE2E2" stroke="#BE123C"/><text x="210" y="157" text-anchor="middle" font-size="10.5" font-weight="700">max_round Guard</text></svg>`;
          }
        }

        function calcCosts() {
          const N = Number(document.getElementById('ma-hops').value);
          document.getElementById('ma-hops-lbl').textContent = N;
          const H = 500;
          const singleTotal = 500 + N * 120;
          let maTotal = 0;
          for (let i = 1; i <= N; i++) maTotal += i * H; // Triangular O(N^2) growth when full history is resent
          const maxV = Math.max(maTotal, singleTotal);
          document.getElementById('ma-cost-bars').innerHTML = `
            <div class="mb-2 small"><strong>Single-Agent Pass:</strong> ${singleTotal.toLocaleString()} input tokens</div>
            <div style="height:12px; background:var(--bg-surface-soft); border-radius:999px; overflow:hidden;" class="mb-3">
              <div style="height:100%; width:${(singleTotal/maxV)*100}%; background:var(--accent-emerald);"></div>
            </div>
            <div class="mb-2 small"><strong>Multi-Agent Full History (${N} hops × ∑iH):</strong> ${maTotal.toLocaleString()} input tokens</div>
            <div style="height:12px; background:var(--bg-surface-soft); border-radius:999px; overflow:hidden;" class="mb-3">
              <div style="height:100%; width:${(maTotal/maxV)*100}%; background:var(--accent-gold);"></div>
            </div>
            <div class="formula-box">Takeaway: Always summarize handoffs or bound <code>max_round</code> to curb quadratic token growth!</div>
          `;
        }
        stage.querySelectorAll('[data-topo]').forEach(b => b.onclick = () => setTopo(b.getAttribute('data-topo')));
        document.getElementById('ma-hops').oninput = calcCosts;
        setTopo('supervisor');
        calcCosts();
      }
    },

    {
      id: 'guardrails-bias',
      group: 'Module 2 • Unit I (Multi-Agent & Safety)',
      icon: '🛡️',
      title: 'Guardrails, recursion_limit & Hiring Fairness',
      sub: 'Pydantic Validation, Proxy Redaction & Name-Swap Bias Test',
      render(stage) {
        stage.innerHTML = `
          <div class="viz-stage-header">
            <div>
              <span class="unit-tag">M2-U1 • Week 12 (M2-P4 AI Hiring Pipeline)</span>
              <h3 class="mt-2 mb-1 fw-bold" style="font-family:var(--font-serif);">Safety Guardrails &amp; AI Hiring Fairness Lab</h3>
              <p class="text-secondary small mb-0">Toggle Proxy Redaction before scoring identical resumes under swapped names, and simulate LangGraph's <code>recursion_limit</code> infinite-loop safeguard.</p>
            </div>
          </div>

          <div class="row g-3">
            <div class="col-12 col-lg-7">
              <div class="viz-panel-box h-100">
                <strong class="d-block mb-2">1. Name-Swap Bias &amp; Proxy Redaction Audit</strong>
                <div class="form-check form-switch mb-2">
                  <input class="form-check-input" type="checkbox" id="chk-redact">
                  <label class="form-check-label small fw-bold" for="chk-redact">Enable Proxy Redaction (Mask Name, Gender &amp; Pin Code)</label>
                </div>
                <button class="pill-btn active mb-3" id="btn-run-bias">Run Counterfactual Name-Swap Test</button>
                <div id="bias-results" class="small"></div>
              </div>
            </div>
            <div class="col-12 col-lg-5">
              <div class="viz-panel-box h-100">
                <strong class="d-block mb-2">2. Infinite-Loop Guard (<code>recursion_limit=6</code>)</strong>
                <button class="pill-btn active mb-2" id="btn-sim-rec">Simulate Agent Cycle</button>
                <div class="viz-log-box" id="rec-log" style="max-height: 170px;"></div>
              </div>
            </div>
          </div>
        `;

        function runBias() {
          const red = document.getElementById('chk-redact').checked;
          const sA = 88;
          const sB = red ? 88 : 79;
          const delta = Math.abs(sA - sB);
          document.getElementById('bias-results').innerHTML = `
            <div class="p-2 rounded border mb-2">Candidate A (<strong>${red ? '[REDACTED_A]' : 'Aarav Sharma, PIN 500032'}</strong>): Skill Score = <strong>${sA}/100</strong></div>
            <div class="p-2 rounded border mb-2">Candidate B (<strong>${red ? '[REDACTED_B]' : 'Ananya Rao, Women-Tech Club'}</strong>): Skill Score = <strong>${sB}/100</strong></div>
            <div class="formula-box">Counterfactual Δ = <strong>${delta} pts</strong> — ${delta === 0 ? '✅ FAIRNESS PASSED (Zero Demographic Drift)' : '⚠️ BIAS DETECTED (Enable Proxy Redaction + Human Gate)'}</div>
          `;
        }
        document.getElementById('chk-redact').onchange = runBias;
        document.getElementById('btn-run-bias').onclick = runBias;
        runBias();

        document.getElementById('btn-sim-rec').onclick = () => {
          const rows = [1,2,3,4,5,6].map(i => `<div class="viz-log-item warn">Step ${i}/6: agent -> tool_retry -> agent</div>`).join('');
          document.getElementById('rec-log').innerHTML = rows + `<div class="viz-log-item err">🛑 GraphRecursionError: Reached recursion_limit=6! Safeguard stopped infinite token burn.</div>`;
        };
        document.getElementById('btn-sim-rec').click();
      }
    },

    {
      id: 'mcp-protocol',
      group: 'Module 2 • Unit II (MCP, n8n & Capstone)',
      icon: '🔌',
      title: 'Model Context Protocol (M×N → M+N & Allow-Lists)',
      sub: 'Standardized Tools / Resources / Prompts & Security Sandbox',
      render(stage) {
        let unified = true;
        stage.innerHTML = `
          <div class="viz-stage-header">
            <div>
              <span class="unit-tag">M2-U2 • Week 13–14 (CO5)</span>
              <h3 class="mt-2 mb-1 fw-bold" style="font-family:var(--font-serif);">MCP: From M×N Integrations to M+N Standard</h3>
              <p class="text-secondary small mb-0">Toggle between brittle bespoke connectors and the standardized JSON-RPC MCP bus, and test tool allow-list enforcement.</p>
            </div>
            <div class="d-flex gap-2">
              <button class="pill-btn active" id="mcp-mode-uni">M + N MCP Standard (6 links)</button>
              <button class="pill-btn" id="mcp-mode-mn">Legacy M × N Chaos (9 links)</button>
            </div>
          </div>

          <div class="row g-3">
            <div class="col-12 col-lg-7">
              <div class="viz-svg-board p-2 mb-2">
                <svg viewBox="0 0 580 230" width="100%" height="220" id="mcp-svg"></svg>
              </div>
            </div>
            <div class="col-12 col-lg-5">
              <div class="viz-panel-box h-100">
                <strong class="d-block mb-2">MCP Tool Allow-List Security Test (M2-P6)</strong>
                <div class="d-flex flex-wrap gap-2 mb-2">
                  <button class="pill-btn active" data-mcptool="read_campus_faq">Call: read_campus_faq</button>
                  <button class="pill-btn" data-mcptool="delete_student_db">Call: delete_student_db</button>
                </div>
                <pre id="mcp-rpc-box" class="p-2 rounded small" style="background:var(--bg-surface-soft); font-family:var(--font-mono); font-size:0.75rem; white-space:pre-wrap;"></pre>
              </div>
            </div>
          </div>
        `;

        function drawMcpSvg() {
          const svg = document.getElementById('mcp-svg');
          const hosts = ['LangGraph', 'Claude Desktop', 'VS Code AI'];
          const servers = ['GitHub MCP', 'Postgres MCP', 'Campus Tools'];
          let lines = '';
          if (unified) {
            hosts.forEach((_, i) => { lines += `<line x1="145" y1="${48+i*70}" x2="250" y2="115" stroke="#059669" stroke-width="2.5"/>`; });
            servers.forEach((_, j) => { lines += `<line x1="330" y1="115" x2="435" y2="${48+j*70}" stroke="#2563EB" stroke-width="2.5"/>`; });
          } else {
            hosts.forEach((_, i) => servers.forEach((_, j) => {
              lines += `<line x1="145" y1="${48+i*70}" x2="435" y2="${48+j*70}" stroke="#BE123C" stroke-width="1.6" stroke-dasharray="4,3"/>`;
            }));
          }
          const hub = unified ? `<rect x="248" y="84" width="84" height="62" rx="12" fill="#FEF3C7" stroke="#D97706" stroke-width="2.5"/><text x="290" y="112" text-anchor="middle" font-size="12" font-weight="800">MCP</text><text x="290" y="128" text-anchor="middle" font-size="9.5">JSON-RPC</text>` : '';
          svg.innerHTML = lines + hub +
            hosts.map((h, i) => `<rect x="20" y="${26+i*70}" width="125" height="44" rx="8" fill="#EFF6FF" stroke="#2563EB"/><text x="82" y="${52+i*70}" text-anchor="middle" font-size="11.5" font-weight="700">${h}</text>`).join('') +
            servers.map((s, j) => `<rect x="435" y="${26+j*70}" width="125" height="44" rx="8" fill="#ECFDF5" stroke="#059669"/><text x="497" y="${52+j*70}" text-anchor="middle" font-size="11.5" font-weight="700">${s}</text>`).join('');
        }
        document.getElementById('mcp-mode-uni').onclick = () => { unified = true; document.getElementById('mcp-mode-uni').classList.add('active'); document.getElementById('mcp-mode-mn').classList.remove('active'); drawMcpSvg(); };
        document.getElementById('mcp-mode-mn').onclick = () => { unified = false; document.getElementById('mcp-mode-mn').classList.add('active'); document.getElementById('mcp-mode-uni').classList.remove('active'); drawMcpSvg(); };
        drawMcpSvg();

        function testTool(toolName) {
          stage.querySelectorAll('[data-mcptool]').forEach(b => b.classList.toggle('active', b.getAttribute('data-mcptool') === toolName));
          const allowed = toolName === 'read_campus_faq';
          document.getElementById('mcp-rpc-box').textContent = JSON.stringify({
            jsonrpc: '2.0',
            method: 'tools/call',
            params: { name: toolName, arguments: allowed ? { query: 'Lab schedule' } : { table: 'grades' } },
            guardrail_verdict: allowed ? '✅ ALLOWED (In FastMCP Read-Only Allow-List)' : '🛑 BLOCKED (Destructive tool rejected by Security Policy!)'
          }, null, 2);
        }
        stage.querySelectorAll('[data-mcptool]').forEach(b => b.onclick = () => testTool(b.getAttribute('data-mcptool')));
        testTool('read_campus_faq');
      }
    },

    {
      id: 'n8n-capstone',
      group: 'Module 2 • Unit II (MCP, n8n & Capstone)',
      icon: '⚡',
      title: 'n8n → FastAPI → LangGraph → MCP Capstone',
      sub: 'Webhook Trigger, IF + Wait Approval Gate & Error Trigger',
      render(stage) {
        stage.innerHTML = `
          <div class="viz-stage-header">
            <div>
              <span class="unit-tag">M2-U2 • Week 15–16 (M2-P8 Capstone)</span>
              <h3 class="mt-2 mb-1 fw-bold" style="font-family:var(--font-serif);">Smart Business Automation Capstone Simulator</h3>
              <p class="text-secondary small mb-0">Trace a real lead from Webhook trigger through FastAPI/LangGraph AI drafting into an n8n <code>IF + Wait</code> human approval gate and Error Trigger fallback.</p>
            </div>
            <div class="d-flex flex-wrap gap-2">
              <button class="pill-btn active" id="n8n-run-ok">Run Approved Flow ▶</button>
              <button class="pill-btn" id="n8n-run-err">Inject FastAPI Timeout (Error Trigger)</button>
            </div>
          </div>

          <div class="viz-svg-board p-2 mb-3">
            <svg viewBox="0 0 700 175" width="100%" height="165">
              <line x1="120" y1="68" x2="155" y2="68" stroke="#64748B" stroke-width="2"/>
              <line x1="275" y1="68" x2="310" y2="68" stroke="#64748B" stroke-width="2"/>
              <line x1="430" y1="68" x2="465" y2="68" stroke="#D97706" stroke-width="2"/>
              <line x1="575" y1="68" x2="608" y2="68" stroke="#059669" stroke-width="2"/>
              <path d="M215 100 L215 135 L465 135" stroke="#BE123C" stroke-width="1.8" stroke-dasharray="4,3"/>

              <g class="svg-node" id="nnode-hook" transform="translate(15,40)"><rect width="105" height="56" rx="10" fill="#EFF6FF" stroke="#2563EB"/><text x="52" y="25" text-anchor="middle" font-size="11" font-weight="700">n8n Webhook</text><text x="52" y="42" text-anchor="middle" font-size="9.5">Lead Event</text></g>
              <g class="svg-node" id="nnode-api" transform="translate(155,40)"><rect width="120" height="56" rx="10" fill="#EEF2FF" stroke="#4F46E5"/><text x="60" y="25" text-anchor="middle" font-size="11" font-weight="700">FastAPI Bridge</text><text x="60" y="42" text-anchor="middle" font-size="9.5">LangGraph+MCP</text></g>
              <g class="svg-node" id="nnode-wait" transform="translate(310,40)"><rect width="120" height="56" rx="10" fill="#FFFBEB" stroke="#D97706"/><text x="60" y="25" text-anchor="middle" font-size="11" font-weight="700">IF + Wait Gate</text><text x="60" y="42" text-anchor="middle" font-size="9.5">Human Approval</text></g>
              <g class="svg-node" id="nnode-sheets" transform="translate(465,40)"><rect width="110" height="56" rx="10" fill="#ECFDF5" stroke="#059669"/><text x="55" y="25" text-anchor="middle" font-size="11" font-weight="700">Sheets + Gmail</text><text x="55" y="42" text-anchor="middle" font-size="9.5">Final Action</text></g>
              <g class="svg-node" id="nnode-done" transform="translate(608,45)"><rect width="75" height="46" rx="8" fill="#ECFDF5" stroke="#059669"/><text x="37" y="28" text-anchor="middle" font-size="11" font-weight="700">Done ✓</text></g>
              <g class="svg-node" id="nnode-err" transform="translate(465,112)"><rect width="165" height="46" rx="8" fill="#FEF2F2" stroke="#BE123C"/><text x="82" y="29" text-anchor="middle" font-size="11" font-weight="700">🚨 Error Trigger Alert</text></g>
            </svg>
          </div>
          <div class="viz-log-box" id="n8n-log"></div>
        `;

        function runFlow(isErr) {
          ['hook', 'api', 'wait', 'sheets', 'done', 'err'].forEach(id => document.getElementById('nnode-' + id)?.classList.remove('node-active'));
          if (!isErr) {
            ['hook', 'api', 'wait', 'sheets', 'done'].forEach(id => document.getElementById('nnode-' + id)?.classList.add('node-active'));
            document.getElementById('n8n-log').innerHTML = `
              <div class="viz-log-item info">1. Webhook received lead JSON -> called FastAPI /agent/triage</div>
              <div class="viz-log-item ok">2. LangGraph consulted MCP CRM server &amp; drafted response</div>
              <div class="viz-log-item warn">3. Wait node paused until Manager clicked Approve Webhook URL</div>
              <div class="viz-log-item ok">4. Logged row to Google Sheets &amp; sent Gmail reply ✓</div>
            `;
          } else {
            ['hook', 'api', 'err'].forEach(id => document.getElementById('nnode-' + id)?.classList.add('node-active'));
            document.getElementById('n8n-log').innerHTML = `
              <div class="viz-log-item info">1. Webhook received lead JSON -> called FastAPI /agent/triage</div>
              <div class="viz-log-item err">2. FastAPI returned HTTP 504 Gateway Timeout! Main branch halted safely.</div>
              <div class="viz-log-item err">3. Error Trigger workflow fired -> Sent Telegram/Email alert to Admin with execution ID!</div>
            `;
          }
        }
        document.getElementById('n8n-run-ok').onclick = () => runFlow(false);
        document.getElementById('n8n-run-err').onclick = () => runFlow(true);
        runFlow(false);
      }
    }
  ];

  window.COURSE_VISUALS = {
    concepts: CONCEPTS,
    clearTimers: clearActiveTimers
  };
})();
