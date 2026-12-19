/**
 * 24CS953 - AGENTIC AI COURSE PORTAL CONTROLLER
 * Manages Course Files Showcase (90 files across 17 folders), Diagram Lightbox,
 * Document Preview Modal, Theme Toggle, and Interactive Visualizations Studio.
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

  let activeView = 'course';
  let activeCategory = 'all';
  let searchQuery = '';
  let activeDiagramUnit = 'all';
  let activeConceptId = 'react-loop';
  let previewModalInstance = null;

  /* ==========================================================================
     1. THEME & VIEW SWITCHING
     ========================================================================== */
  function initTheme() {
    const btn = document.getElementById('btn-theme-toggle');
    const saved = localStorage.getItem('athenaeum_theme') || 'daylight';
    function apply(mode) {
      document.documentElement.setAttribute('data-theme', mode === 'midnight' ? 'midnight' : '');
      if (btn) btn.textContent = mode === 'midnight' ? '☀️' : '🌙';
      localStorage.setItem('athenaeum_theme', mode);
    }
    apply(saved);
    btn?.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'midnight' ? 'daylight' : 'midnight';
      apply(next);
    });
  }

  function switchView(viewName, conceptId) {
    activeView = viewName === 'visuals' ? 'visuals' : 'course';
    const courseEl = document.getElementById('view-course-showcase');
    const vizEl = document.getElementById('view-visualizations');
    const tabCourse = document.getElementById('tab-btn-course');
    const tabViz = document.getElementById('tab-btn-visuals');

    if (courseEl) courseEl.style.display = activeView === 'course' ? 'block' : 'none';
    if (vizEl) vizEl.style.display = activeView === 'visuals' ? 'block' : 'none';
    tabCourse?.classList.toggle('active', activeView === 'course');
    tabViz?.classList.toggle('active', activeView === 'visuals');

    if (activeView === 'visuals') {
      selectConcept(conceptId || activeConceptId);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (window.COURSE_VISUALS) {
      window.COURSE_VISUALS.clearTimers();
    }
  }

  /* ==========================================================================
     2. FOUR UNITS BLUEPRINT CARDS
     ========================================================================== */
  const UNIT_CARDS = [
    {
      code: 'M1-U1', hours: '24 Hours (Weeks 1–4)', co: 'CO1 & CO2',
      title: 'Module 1 • Unit I: LLMs, REST APIs & LangGraph',
      summary: 'Tokens, temperature, CoT prompting, Pydantic schemas, FastAPI webhooks, ReAct tool calling, StateGraph, MemorySaver & HITL interrupts.',
      notesPdf: './24CS953_Course_File/08_Lecture_Notes_All_Units/Module_1_Unit_I/Unit_1_Foundations_LLMs_APIs_LangGraph_Notes.pdf',
      deckPdf: './24CS953_Course_File/09_PowerPoint_Presentations/Module_1_Unit_I/Module-1-Unit-I-LLMs-APIs-LangGraph.pdf',
      deckPptx: './24CS953_Course_File/09_PowerPoint_Presentations/Module_1_Unit_I/Module-1-Unit-I-LLMs-APIs-LangGraph.pptx',
      visuals: [
        { id: 'llm-lab', label: '🧪 LLM & Prompt Lab' },
        { id: 'react-loop', label: '🔄 ReAct Loop' },
        { id: 'langgraph-state', label: '🕸️ LangGraph & HITL' }
      ]
    },
    {
      code: 'M1-U2', hours: '24 Hours (Weeks 5–8)', co: 'CO3',
      title: 'Module 1 • Unit II: RAG Pipelines & Knowledge Graphs',
      summary: 'Chunking, embeddings, cosine similarity, grounded citations, BM25 + Vector Hybrid RRF, Cross-Encoder re-ranking, CRAG & Neo4j GraphRAG.',
      notesPdf: './24CS953_Course_File/08_Lecture_Notes_All_Units/Module_1_Unit_II/Unit_2_RAG_Knowledge_Graphs_Evaluation_Notes.pdf',
      deckPdf: './24CS953_Course_File/09_PowerPoint_Presentations/Module_1_Unit_II/Module-1-Unit-II-RAG-KnowledgeGraphs-Eval.pdf',
      deckPptx: './24CS953_Course_File/09_PowerPoint_Presentations/Module_1_Unit_II/Module-1-Unit-II-RAG-KnowledgeGraphs-Eval.pptx',
      visuals: [
        { id: 'rag-chunking', label: '📐 Chunking & Cosine' },
        { id: 'hybrid-rrf', label: '⚖️ Hybrid BM25 + RRF' },
        { id: 'crag-loop', label: '🩹 Corrective RAG' },
        { id: 'graph-rag', label: '🕸️ GraphRAG + MRR' }
      ]
    },
    {
      code: 'M2-U1', hours: '24 Hours (Weeks 9–12)', co: 'CO4',
      title: 'Module 2 • Unit I: Multi-Agent Systems & Guardrails',
      summary: 'Supervisor, Sequential & GroupChat topologies across CrewAI, AutoGen, Agno & LangGraph; guardrails, recursion_limit, bias audits & token cost.',
      notesPdf: './24CS953_Course_File/08_Lecture_Notes_All_Units/Module_2_Unit_I/Unit_3_Multi_Agent_Guardrails_Ethics_Notes.pdf',
      deckPdf: './24CS953_Course_File/09_PowerPoint_Presentations/Module_2_Unit_I/Module-2-Unit-I-MultiAgent-Guardrails-Ethics.pdf',
      deckPptx: './24CS953_Course_File/09_PowerPoint_Presentations/Module_2_Unit_I/Module-2-Unit-I-MultiAgent-Guardrails-Ethics.pptx',
      visuals: [
        { id: 'multi-agent', label: '🤝 Topologies & Cost' },
        { id: 'guardrails-bias', label: '🛡️ Guardrails & Bias' }
      ]
    },
    {
      code: 'M2-U2', hours: '24 Hours (Weeks 13–16)', co: 'CO5',
      title: 'Module 2 • Unit II: MCP Protocol, n8n & Capstone',
      summary: 'Model Context Protocol (M+N tools/resources/prompts), FastMCP stdio & allow-lists, n8n webhooks, IF+Wait approval gates & FastAPI capstone.',
      notesPdf: './24CS953_Course_File/08_Lecture_Notes_All_Units/Module_2_Unit_II/Unit_4_MCP_n8n_Capstone_Notes.pdf',
      deckPdf: './24CS953_Course_File/09_PowerPoint_Presentations/Module_2_Unit_II/Module-2-Unit-II-MCP-n8n-Capstone.pdf',
      deckPptx: './24CS953_Course_File/09_PowerPoint_Presentations/Module_2_Unit_II/Module-2-Unit-II-MCP-n8n-Capstone.pptx',
      visuals: [
        { id: 'mcp-protocol', label: '🔌 MCP M+N & Sandbox' },
        { id: 'n8n-capstone', label: '⚡ n8n Capstone Flow' }
      ]
    }
  ];

  function renderUnits() {
    const grid = document.getElementById('units-grid');
    if (!grid) return;
    grid.innerHTML = UNIT_CARDS.map(u => `
      <div class="col-12 col-lg-6">
        <div class="unit-card">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span class="unit-tag">${esc(u.code)} • ${esc(u.co)}</span>
            <small class="text-secondary fw-semibold">${esc(u.hours)}</small>
          </div>
          <h3 class="h5 fw-bold mb-2" style="font-family:var(--font-serif);">${esc(u.title)}</h3>
          <p class="small text-secondary mb-3">${esc(u.summary)}</p>

          <div class="d-flex flex-wrap gap-2 mb-3">
            <button type="button" class="btn-file-action preview-btn" data-preview-path="${esc(u.notesPdf)}" data-preview-title="${esc(u.code + ' Lecture Notes (PDF)')}" data-preview-ext="pdf">
              📘 Preview Notes PDF
            </button>
            <button type="button" class="btn-file-action preview-btn" data-preview-path="${esc(u.deckPdf)}" data-preview-title="${esc(u.code + ' Slide Deck (PDF)')}" data-preview-ext="pdf">
              📊 Preview Slides PDF
            </button>
            <a href="${esc(u.deckPptx)}" download class="btn-file-action">⬇️ Download PPTX</a>
          </div>

          <div class="mt-auto pt-2 border-top" style="border-color: var(--border-subtle) !important;">
            <div class="small fw-bold text-secondary mb-1">Interactive Concept Visualizers:</div>
            <div class="d-flex flex-wrap gap-1">
              ${u.visuals.map(v => `<button type="button" class="concept-launch-chip" data-launch-concept="${esc(v.id)}">${esc(v.label)} →</button>`).join('')}
            </div>
          </div>
        </div>
      </div>
    `).join('');
  }

  /* ==========================================================================
     3. COURSE BINDER (FOLDERS 01-17)
     ========================================================================== */
  const expandedFolders = new Set(['03_Syllabus', '08_Lecture_Notes_All_Units', '09_PowerPoint_Presentations', '17_Lab_Manual_Experiments_Evaluation']);

  function getExtClass(ext) {
    if (ext === 'pdf') return 'ext-pdf';
    if (ext === 'docx') return 'ext-docx';
    if (ext === 'pptx') return 'ext-pptx';
    if (ext === 'xlsx') return 'ext-xlsx';
    return 'ext-img';
  }

  function renderBinder() {
    const data = window.COURSE_24CS953_DATA;
    const grid = document.getElementById('binder-folders-grid');
    const lbl = document.getElementById('binder-count-label');
    if (!data || !grid) return;

    const q = searchQuery.toLowerCase().trim();
    const filteredFolders = data.folders.map(f => {
      const catMatch = activeCategory === 'all' || f.category === activeCategory;
      if (!catMatch) return null;
      const folderTextMatch = !q || f.title.toLowerCase().includes(q) || f.description.toLowerCase().includes(q) || f.id.toLowerCase().includes(q);
      const matchingFiles = q && !folderTextMatch
        ? f.files.filter(file => file.name.toLowerCase().includes(q) || file.group.toLowerCase().includes(q))
        : f.files;
      if (q && !folderTextMatch && matchingFiles.length === 0) return null;
      return { ...f, visibleFiles: matchingFiles };
    }).filter(Boolean);

    const totalVisibleFiles = filteredFolders.reduce((acc, f) => acc + f.visibleFiles.length, 0);
    if (lbl) lbl.textContent = `Showing ${filteredFolders.length} folder${filteredFolders.length === 1 ? '' : 's'} (${totalVisibleFiles} files)`;

    if (filteredFolders.length === 0) {
      grid.innerHTML = `<div class="col-12 text-center py-4 text-secondary">No course folders or files matched "${esc(searchQuery)}".</div>`;
      return;
    }

    grid.innerHTML = filteredFolders.map(f => {
      const isOpen = q.length > 0 || expandedFolders.has(f.id);
      return `
        <div class="col-12 col-lg-6">
          <div class="folder-card">
            <div class="folder-card-head" data-toggle-folder="${esc(f.id)}">
              <div>
                <div class="d-flex align-items-center gap-2 mb-1">
                  <span class="folder-num-badge">${esc(f.num)}</span>
                  <span class="unit-tag">${esc(f.category)}</span>
                </div>
                <h3 class="h6 fw-bold mb-1">${esc(f.icon)} ${esc(f.title)}</h3>
                <div class="small text-secondary">${esc(f.description)}</div>
              </div>
              <div class="text-end" style="flex-shrink:0;">
                <span class="badge bg-secondary-subtle text-body border">${f.visibleFiles.length} file${f.visibleFiles.length === 1 ? '' : 's'}</span>
                <div class="small text-muted mt-1">${isOpen ? '▲ Hide' : '▼ Open'}</div>
              </div>
            </div>
            ${isOpen ? `
              <div class="folder-files-drawer">
                ${f.visibleFiles.map(file => {
                  const canPreview = ['pdf', 'png', 'jpg', 'jpeg'].includes(file.ext);
                  return `
                    <div class="file-row">
                      <div class="d-flex align-items-center gap-2 flex-wrap" style="min-width:0; flex:1;">
                        <span class="ext-badge ${getExtClass(file.ext)}">${esc(file.ext)}</span>
                        <span class="fw-semibold text-break">${esc(file.name)}</span>
                        ${file.group ? `<small class="text-muted">(${esc(file.group)})</small>` : ''}
                      </div>
                      <div class="d-flex align-items-center gap-1">
                        <small class="text-muted me-1 font-monospace">${esc(file.size)}</small>
                        ${canPreview ? `<button type="button" class="btn-file-action preview-btn" data-preview-path="${esc(file.path)}" data-preview-title="${esc(file.name)}" data-preview-ext="${esc(file.ext)}">👁️ View</button>` : ''}
                        <a href="${esc(file.path)}" download class="btn-file-action">⬇️ Get</a>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  /* ==========================================================================
     4. DIAGRAMS GALLERY (29 FIGURES)
     ========================================================================== */
  function renderDiagrams() {
    const data = window.COURSE_24CS953_DATA;
    const grid = document.getElementById('diagrams-grid');
    if (!data || !grid) return;

    const list = activeDiagramUnit === 'all'
      ? data.diagrams
      : data.diagrams.filter(d => d.unit === activeDiagramUnit);

    grid.innerHTML = list.map(d => `
      <div class="col-6 col-md-4 col-lg-3">
        <div class="diagram-card" data-preview-path="${esc(d.path)}" data-preview-title="${esc(d.title + ' (' + d.unitLabel + ')')}" data-preview-ext="png">
          <div class="diagram-thumb-wrap">
            <img src="${esc(d.path)}" alt="${esc(d.title)}" loading="lazy">
          </div>
          <div class="diagram-meta">
            <span class="unit-tag mb-1" style="font-size:0.68rem;">${esc(d.unit)}</span>
            <div class="fw-bold text-capitalize text-truncate" title="${esc(d.title)}">${esc(d.title)}</div>
          </div>
        </div>
      </div>
    `).join('');
  }

  /* ==========================================================================
     5. WEEKLY PLAN, 16 LABS, COs & GATE BANK
     ========================================================================== */
  function renderCurriculumTables() {
    const data = window.COURSE_24CS953_DATA;
    if (!data) return;

    const tbody = document.querySelector('#weekly-table tbody');
    if (tbody) {
      tbody.innerHTML = data.weeks.map(w => `
        <tr>
          <td class="fw-bold text-nowrap">${esc(w.week)}</td>
          <td><span class="unit-tag">${esc(w.unit)}</span></td>
          <td>${esc(w.lecture)}</td>
          <td>${esc(w.tutorial)}</td>
          <td>${esc(w.practical)}</td>
          <td class="fw-bold font-monospace">${esc(w.co)}</td>
        </tr>
      `).join('');
    }

    const labsGrid = document.getElementById('labs-grid');
    if (labsGrid) {
      labsGrid.innerHTML = data.labs.map(l => `
        <div class="col-12 col-md-6 col-xl-4">
          <div class="viz-panel-box h-100" style="background: var(--bg-surface);">
            <div class="d-flex justify-content-between align-items-center mb-1">
              <span class="unit-tag">${esc(l.exp)} • ${esc(l.unit)}</span>
              <span class="small fw-bold font-monospace text-secondary">${esc(l.co)}</span>
            </div>
            <h4 class="h6 fw-bold mb-1">${esc(l.title)}</h4>
            <p class="small text-secondary mb-0">${esc(l.scope)}</p>
          </div>
        </div>
      `).join('');
    }

    const cosList = document.getElementById('cos-list');
    if (cosList) {
      cosList.innerHTML = data.cos.map(c => `
        <div class="viz-panel-box" style="background: var(--bg-surface);">
          <div class="d-flex justify-content-between align-items-center mb-1">
            <span class="unit-tag">${esc(c.co)} (Module ${esc(c.module)})</span>
            <small class="fw-bold text-secondary">${esc(c.bloom)} | ${esc(c.pos)}</small>
          </div>
          <div class="small">${esc(c.statement)}</div>
        </div>
      `).join('');
    }

    const gateList = document.getElementById('gate-list');
    if (gateList) {
      gateList.innerHTML = data.gates.map(g => `
        <div class="viz-panel-box" style="background: var(--bg-surface);">
          <div class="d-flex justify-content-between align-items-center mb-1">
            <span class="unit-tag">${esc(g.q)}</span>
            <small class="fw-semibold text-secondary">${esc(g.category)}</small>
          </div>
          <div class="small fw-semibold mb-1">${esc(g.stem)}</div>
          <div class="small text-secondary font-monospace">${esc(g.choices)}</div>
        </div>
      `).join('');
    }
  }

  /* ==========================================================================
     6. INTERACTIVE VISUALIZATIONS STUDIO SIDEBAR & STAGE
     ========================================================================== */
  function buildConceptMenu() {
    const menu = document.getElementById('viz-concept-menu');
    const concepts = window.COURSE_VISUALS?.concepts || [];
    if (!menu || !concepts.length) return;

    let lastGroup = '';
    let html = '';
    concepts.forEach(c => {
      if (c.group !== lastGroup) {
        lastGroup = c.group;
        html += `<div class="viz-group-label">${esc(c.group)}</div>`;
      }
      html += `
        <button type="button" class="viz-concept-btn ${c.id === activeConceptId ? 'active' : ''}" data-concept-id="${esc(c.id)}">
          <span>${esc(c.icon)}</span>
          <div>
            <div>${esc(c.title)}</div>
            <span class="viz-concept-sub">${esc(c.sub)}</span>
          </div>
        </button>
      `;
    });
    menu.innerHTML = html;

    menu.querySelectorAll('.viz-concept-btn').forEach(btn => {
      btn.addEventListener('click', () => selectConcept(btn.getAttribute('data-concept-id')));
    });
  }

  function selectConcept(conceptId) {
    const concepts = window.COURSE_VISUALS?.concepts || [];
    const target = concepts.find(c => c.id === conceptId) || concepts[0];
    if (!target) return;

    activeConceptId = target.id;
    window.COURSE_VISUALS.clearTimers();

    document.querySelectorAll('.viz-concept-btn').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-concept-id') === activeConceptId);
    });

    const stage = document.getElementById('viz-stage');
    if (stage) target.render(stage);
  }

  /* ==========================================================================
     7. PREVIEW MODAL (PDF & DIAGRAM LIGHTBOX)
     ========================================================================== */
  function openPreview(path, title, ext) {
    const modalEl = document.getElementById('previewModal');
    if (!modalEl) return;
    if (!previewModalInstance && window.bootstrap) {
      previewModalInstance = new window.bootstrap.Modal(modalEl);
    }

    document.getElementById('previewModalTitle').textContent = title || 'Document Preview';
    document.getElementById('previewModalSubtitle').textContent = path;
    document.getElementById('previewModalDownloadBtn').href = path;
    document.getElementById('previewModalOpenTabBtn').href = path;

    const body = document.getElementById('previewModalBody');
    if (ext === 'pdf') {
      body.innerHTML = `<iframe src="${esc(path)}" title="${esc(title)}" style="width:100%; height:76vh; border:none;"></iframe>`;
    } else {
      body.innerHTML = `<img src="${esc(path)}" alt="${esc(title)}" style="max-width:100%; max-height:76vh; object-fit:contain; padding:1rem; background:#fff; border-radius:8px;">`;
    }
    previewModalInstance?.show();
  }

  /* ==========================================================================
     8. BOOTSTRAP EVENT WIRING
     ========================================================================== */
  document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    renderUnits();
    renderBinder();
    renderDiagrams();
    renderCurriculumTables();
    buildConceptMenu();

    document.getElementById('tab-btn-course')?.addEventListener('click', () => switchView('course'));
    document.getElementById('tab-btn-visuals')?.addEventListener('click', () => switchView('visuals'));
    document.getElementById('hero-open-visuals-btn')?.addEventListener('click', () => switchView('visuals'));
    document.getElementById('btn-back-to-files')?.addEventListener('click', () => switchView('course'));
    document.getElementById('hero-browse-files-btn')?.addEventListener('click', () => switchView('course'));

    document.getElementById('binder-search')?.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      renderBinder();
    });

    document.querySelectorAll('#binder-category-pills .pill-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#binder-category-pills .pill-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        activeCategory = btn.getAttribute('data-cat');
        renderBinder();
      });
    });

    document.getElementById('btn-expand-all-folders')?.addEventListener('click', () => {
      (window.COURSE_24CS953_DATA?.folders || []).forEach(f => expandedFolders.add(f.id));
      renderBinder();
    });
    document.getElementById('btn-collapse-all-folders')?.addEventListener('click', () => {
      expandedFolders.clear();
      renderBinder();
    });

    document.querySelectorAll('#diagram-unit-pills .pill-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#diagram-unit-pills .pill-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        activeDiagramUnit = btn.getAttribute('data-unit');
        renderDiagrams();
      });
    });

    // Delegated clicks for folder toggle, previews, diagram zoom, and unit concept chips
    document.body.addEventListener('click', (e) => {
      const folderHead = e.target.closest('[data-toggle-folder]');
      if (folderHead) {
        const fid = folderHead.getAttribute('data-toggle-folder');
        if (expandedFolders.has(fid)) expandedFolders.delete(fid);
        else expandedFolders.add(fid);
        renderBinder();
        return;
      }

      const prevBtn = e.target.closest('[data-preview-path]');
      if (prevBtn) {
        openPreview(
          prevBtn.getAttribute('data-preview-path'),
          prevBtn.getAttribute('data-preview-title'),
          prevBtn.getAttribute('data-preview-ext')
        );
        return;
      }

      const launchChip = e.target.closest('[data-launch-concept]');
      if (launchChip) {
        switchView('visuals', launchChip.getAttribute('data-launch-concept'));
      }
    });

    // Honor URL hash on load (#visuals or #concept=react-loop)
    const hash = window.location.hash || '';
    if (hash.includes('visuals') || hash.includes('concept=')) {
      const m = hash.match(/concept=([a-z0-9-]+)/i);
      switchView('visuals', m ? m[1] : activeConceptId);
    }
  });
})();
