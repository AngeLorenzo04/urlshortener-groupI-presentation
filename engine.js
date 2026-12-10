(function () {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const flows = window.PRESENTATION_FLOWS || [];

  const appEl = document.getElementById("app");
  const flowPositionEl = document.getElementById("flow-position");
  const flowTitleEl = document.getElementById("flow-title");
  const flowSubtitleEl = document.getElementById("flow-subtitle");
  const flowFeatureEl = document.getElementById("flow-feature");
  const flowOwnerEl = document.getElementById("flow-owner");
  const flowTabsEl = document.getElementById("flow-tabs");
  const scenarioButtonsEl = document.getElementById("scenario-buttons");
  const svgEl = document.getElementById("flow-svg");
  const stepCounterEl = document.getElementById("step-counter");
  const stepCardEl = document.getElementById("step-card");
  const stepProgressFillEl = document.getElementById("step-progress-fill");
  const stepDotsEl = document.getElementById("step-dots");
  const stepTitleEl = document.getElementById("step-title");
  const stepBadgeEl = document.getElementById("step-badge");
  const stepDescEl = document.getElementById("step-desc");
  const btnPrev = document.getElementById("btn-prev");
  const btnNext = document.getElementById("btn-next");
  const btnPlay = document.getElementById("btn-play");
  const btnTheme = document.getElementById("btn-theme");
  const btnGrid = document.getElementById("btn-grid");
  const btnFullscreen = document.getElementById("btn-fullscreen");

  if (!flows.length) {
    flowTitleEl.textContent = "No flows registered";
    flowSubtitleEl.textContent = "Add a flow script in index.html to get started.";
    return;
  }

  let currentFlowIndex = resolveInitialFlowIndex();
  let currentScenarioIndex = 0;
  let currentStepIndex = 0;
  let playTimer = null;
  let showGrid = false;

  function resolveInitialFlowIndex() {
    const hashId = (window.location.hash || "").replace(/^#/, "");
    if (!hashId) return 0;
    const idx = flows.findIndex((f) => f.id === hashId);
    return idx >= 0 ? idx : 0;
  }

  function svgCreate(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const [key, val] of Object.entries(attrs)) {
        el.setAttribute(key, String(val));
      }
    }
    return el;
  }

  function stopPlayback() {
    if (playTimer) {
      clearInterval(playTimer);
      playTimer = null;
    }
    btnPlay.textContent = "\u25B6 Play";
    btnPlay.classList.remove("btn-primary");
  }

  function togglePlay() {
    const flow = flows[currentFlowIndex];
    const scenario = flow.scenarios[currentScenarioIndex];
    if (playTimer) {
      stopPlayback();
      return;
    }
    if (currentStepIndex === scenario.steps.length - 1) {
      currentStepIndex = 0;
      renderStepState();
    }
    btnPlay.textContent = "\u23F8 Pause";
    btnPlay.classList.add("btn-primary");
    playTimer = setInterval(() => {
      if (currentStepIndex < scenario.steps.length - 1) {
        currentStepIndex += 1;
        renderStepState();
      } else {
        stopPlayback();
      }
    }, 2300);
  }

  function computeAutoEdgePath(fromNode, toNode) {
    const x1 = fromNode.x + fromNode.w / 2;
    const y1 = fromNode.y + fromNode.h / 2;
    const x2 = toNode.x + toNode.w / 2;
    const y2 = toNode.y + toNode.h / 2;
    const dx = x2 - x1;
    const dy = y2 - y1;

    if (dx === 0 && dy === 0) {
      return `M ${x1} ${y1} L ${x2} ${y2}`;
    }

    const scale1 = Math.min(
      dx !== 0 ? (fromNode.w / 2) / Math.abs(dx) : Infinity,
      dy !== 0 ? (fromNode.h / 2) / Math.abs(dy) : Infinity
    );
    const scale2 = Math.min(
      dx !== 0 ? (toNode.w / 2) / Math.abs(dx) : Infinity,
      dy !== 0 ? (toNode.h / 2) / Math.abs(dy) : Infinity
    );

    const sx = Math.round(x1 + dx * scale1);
    const sy = Math.round(y1 + dy * scale1);
    const ex = Math.round(x2 - dx * scale2);
    const ey = Math.round(y2 - dy * scale2);
    return `M ${sx} ${sy} L ${ex} ${ey}`;
  }

  function buildGridLayer(viewBox) {
    const [, , vbW, vbH] = viewBox.split(/\s+/).map(Number);
    const group = svgCreate("g", { id: "grid-overlay", class: showGrid ? "" : "hidden" });
    for (let x = 50; x < vbW; x += 50) {
      group.appendChild(
        svgCreate("line", {
          x1: x,
          y1: 0,
          x2: x,
          y2: vbH,
          stroke: "var(--grid)",
          "stroke-width": 1,
          "stroke-dasharray": "2 4"
        })
      );
      const label = svgCreate("text", {
        x: x + 2,
        y: 12,
        "font-size": 10,
        fill: "var(--text-muted)"
      });
      label.textContent = String(x);
      group.appendChild(label);
    }
    for (let y = 50; y < vbH; y += 50) {
      group.appendChild(
        svgCreate("line", {
          x1: 0,
          y1: y,
          x2: vbW,
          y2: y,
          stroke: "var(--grid)",
          "stroke-width": 1,
          "stroke-dasharray": "2 4"
        })
      );
      const label = svgCreate("text", {
        x: 4,
        y: y - 3,
        "font-size": 10,
        fill: "var(--text-muted)"
      });
      label.textContent = String(y);
      group.appendChild(label);
    }
    return group;
  }

  function renderTabs() {
    flowTabsEl.innerHTML = "";
    flows.forEach((flow, index) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `nav-tab ${index === currentFlowIndex ? "active" : ""}`;
      const numSpan = document.createElement("span");
      numSpan.className = "tab-num";
      numSpan.textContent = flow.shortcut || String(index + 1);
      const labelSpan = document.createElement("span");
      labelSpan.textContent = flow.tabLabel;
      btn.appendChild(numSpan);
      btn.appendChild(labelSpan);
      btn.addEventListener("click", () => selectFlow(index));
      flowTabsEl.appendChild(btn);
    });
  }

  function renderScenarioButtons() {
    const flow = flows[currentFlowIndex];
    scenarioButtonsEl.innerHTML = "";
    flow.scenarios.forEach((scenario, index) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = index === currentScenarioIndex ? "btn-primary" : "";
      btn.textContent = scenario.label;
      btn.addEventListener("click", () => {
        stopPlayback();
        currentScenarioIndex = index;
        currentStepIndex = 0;
        renderScenarioButtons();
        renderDiagramStructure();
        renderStepState();
      });
      scenarioButtonsEl.appendChild(btn);
    });
  }

  function renderDiagramStructure() {
    const flow = flows[currentFlowIndex];
    const viewBox = flow.viewBox || "0 0 760 220";
    svgEl.setAttribute("viewBox", viewBox);
    svgEl.innerHTML = "";

    const defs = svgCreate("defs");
    const shadowFilter = svgCreate("filter", {
      id: "node-shadow",
      x: "-8%",
      y: "-8%",
      width: "116%",
      height: "124%"
    });
    shadowFilter.appendChild(
      svgCreate("feDropShadow", {
        dx: 0,
        dy: 2,
        stdDeviation: 2.5,
        "flood-color": "#0f172a",
        "flood-opacity": 0.08
      })
    );
    defs.appendChild(shadowFilter);

    const markers = [
      ["arrow-muted", "var(--border)"],
      ["arrow-primary", "var(--primary)"],
      ["arrow-success", "var(--success)"],
      ["arrow-error", "var(--error)"]
    ];
    for (const [id, fill] of markers) {
      const marker = svgCreate("marker", {
        id,
        viewBox: "0 0 10 10",
        refX: 8,
        refY: 5,
        markerWidth: 6,
        markerHeight: 6,
        orient: "auto-start-reverse"
      });
      marker.appendChild(svgCreate("path", { d: "M 0 1 L 10 5 L 0 9 z", fill }));
      defs.appendChild(marker);
    }
    svgEl.appendChild(defs);
    svgEl.appendChild(buildGridLayer(viewBox));

    const SVG_FONT = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

    if (Array.isArray(flow.frames)) {
      for (const frame of flow.frames) {
        svgEl.appendChild(
          svgCreate("rect", {
            x: frame.x,
            y: frame.y,
            width: frame.w,
            height: frame.h,
            rx: 12,
            class: "module-frame"
          })
        );
        if (frame.label) {
          const text = svgCreate("text", {
            x: frame.x + 12,
            y: frame.y + 17,
            "font-family": SVG_FONT,
            "font-size": 11,
            "font-weight": 700,
            "letter-spacing": "0.02em",
            fill: "var(--text-muted)"
          });
          text.textContent = frame.label;
          svgEl.appendChild(text);
        }
      }
    }

    const nodeOverrides =
      (flow.scenarios[currentScenarioIndex] && flow.scenarios[currentScenarioIndex].nodeOverrides) || {};
    const nodes = flow.nodes.map((node) => ({ ...node, ...(nodeOverrides[node.id] || {}) }));
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));

    for (const edge of flow.edges) {
      let d = edge.d;
      if (!d && edge.from && edge.to) {
        const fromNode = nodeMap.get(edge.from);
        const toNode = nodeMap.get(edge.to);
        if (fromNode && toNode) {
          d = computeAutoEdgePath(fromNode, toNode);
        }
      }
      if (!d) continue;

      svgEl.appendChild(
        svgCreate("path", {
          id: `edge-${edge.id}`,
          class: "edge-base",
          d,
          "marker-end": "url(#arrow-muted)"
        })
      );

      if (edge.label && edge.label.text) {
        const lbl = svgCreate("text", {
          x: edge.label.x,
          y: edge.label.y,
          "text-anchor": "middle",
          "font-size": 11,
          fill: "var(--text-muted)"
        });
        lbl.textContent = edge.label.text;
        svgEl.appendChild(lbl);
      }
    }

    if (flow.blockedIndicator) {
      const bi = flow.blockedIndicator;
      svgEl.appendChild(
        svgCreate("path", {
          id: "edge-ram-blocked",
          class: "edge-base hidden",
          d: bi.d
        })
      );
      const xGroup = svgCreate("g", { id: "ram-block-x", class: "hidden" });
      xGroup.appendChild(
        svgCreate("circle", {
          cx: bi.cx,
          cy: bi.cy,
          r: 10,
          fill: "var(--surface)",
          stroke: "var(--error)",
          "stroke-width": 2
        })
      );
      xGroup.appendChild(
        svgCreate("path", {
          d: `M ${bi.cx - 5} ${bi.cy - 5} L ${bi.cx + 5} ${bi.cy + 5} M ${bi.cx + 5} ${bi.cy - 5} L ${bi.cx - 5} ${bi.cy + 5}`,
          stroke: "var(--error)",
          "stroke-width": 2,
          "stroke-linecap": "round"
        })
      );
      svgEl.appendChild(xGroup);
    }

    if (flow.note && flow.note.text) {
      const noteEl = svgCreate("text", {
        x: flow.note.x,
        y: flow.note.y,
        "text-anchor": "middle",
        "font-family": SVG_FONT,
        "font-size": 12,
        "font-style": "italic",
        fill: "var(--text-muted)"
      });
      noteEl.textContent = flow.note.text;
      svgEl.appendChild(noteEl);
    }

    for (const node of nodes) {
      const group = svgCreate("g", { id: `node-${node.id}` });
      group.appendChild(
        svgCreate("rect", {
          x: node.x,
          y: node.y,
          width: node.w,
          height: node.h,
          rx: 10,
          class: "node-box",
          filter: "url(#node-shadow)"
        })
      );

      const allLines = [{ text: node.title, bold: true }].concat(
        (node.lines || []).map((line) => ({ text: line, bold: false }))
      );
      const maxSpan = Math.max(16, node.h - 20);
      const lineSpacing =
        allLines.length > 1
          ? Math.min(18.5, Math.max(13, maxSpan / (allLines.length - 1)))
          : 18;
      const blockHeight = (allLines.length - 1) * lineSpacing;
      const startY = node.y + node.h / 2 - blockHeight / 2 + 4;
      const centerX = node.x + node.w / 2;
      const maxTextWidth = Math.max(24, node.w - 16);

      const textEls = [];
      allLines.forEach((lineObj, i) => {
        const baseFontSize = lineObj.bold ? 12.5 : 11.5;
        const textEl = svgCreate("text", {
          x: centerX,
          y: Math.round(startY + i * lineSpacing),
          "text-anchor": "middle",
          "font-family": SVG_FONT,
          "font-size": baseFontSize,
          "font-weight": lineObj.bold ? 700 : 400,
          fill: lineObj.bold ? "var(--text)" : "var(--text-muted)"
        });
        textEl.textContent = lineObj.text;
        group.appendChild(textEl);
        textEls.push({ textEl, baseFontSize });
      });

      svgEl.appendChild(group);

      // Guard against cross-platform font metric differences overflowing a box
      for (const { textEl, baseFontSize } of textEls) {
        if (typeof textEl.getComputedTextLength === "function") {
          const len = textEl.getComputedTextLength();
          if (len > maxTextWidth) {
            const scaled = Math.max(9.5, Number(((baseFontSize * maxTextWidth) / len).toFixed(2)));
            textEl.setAttribute("font-size", scaled);
            if (textEl.getComputedTextLength() > maxTextWidth) {
              textEl.setAttribute("textLength", String(maxTextWidth));
              textEl.setAttribute("lengthAdjust", "spacingAndGlyphs");
            }
          }
        }
      }
    }
  }

  function renderStepState() {
    const flow = flows[currentFlowIndex];
    const scenario = flow.scenarios[currentScenarioIndex];
    const step = scenario.steps[currentStepIndex];

    stepCounterEl.textContent = `Step ${currentStepIndex + 1} / ${scenario.steps.length}`;
    btnPrev.disabled = currentStepIndex === 0;
    btnNext.disabled = currentStepIndex === scenario.steps.length - 1;

    if (stepCardEl) {
      stepCardEl.dataset.state = step.badgeType || "primary";
    }
    if (stepProgressFillEl) {
      const pct = ((currentStepIndex + 1) / scenario.steps.length) * 100;
      stepProgressFillEl.style.width = `${pct}%`;
    }
    if (stepDotsEl) {
      stepDotsEl.innerHTML = "";
      scenario.steps.forEach((s, idx) => {
        const dot = document.createElement("button");
        dot.type = "button";
        dot.className = "step-dot";
        if (idx < currentStepIndex) dot.classList.add("completed");
        if (idx === currentStepIndex) dot.classList.add("active");
        dot.setAttribute("aria-label", `Go to step ${idx + 1}: ${s.title}`);
        dot.title = s.title;
        dot.addEventListener("click", () => {
          stopPlayback();
          currentStepIndex = idx;
          renderStepState();
        });
        stepDotsEl.appendChild(dot);
      });
    }

    stepTitleEl.textContent = step.title;
    stepDescEl.textContent = step.desc;
    stepBadgeEl.textContent = step.badge || "";

    if (step.badgeType === "success") {
      stepBadgeEl.style.backgroundColor = "var(--success-soft)";
      stepBadgeEl.style.color = "var(--success)";
    } else if (step.badgeType === "error") {
      stepBadgeEl.style.backgroundColor = "var(--error-soft)";
      stepBadgeEl.style.color = "var(--error)";
    } else {
      stepBadgeEl.style.backgroundColor = "var(--primary-soft)";
      stepBadgeEl.style.color = "var(--primary)";
    }

    const activeNodes = new Set(step.activeNodes || []);
    const successNodes = new Set(step.successNodes || []);
    const errorNodes = new Set(step.errorNodes || []);
    const dimNodes = new Set(step.dimNodes || []);

    for (const node of flow.nodes) {
      const group = document.getElementById(`node-${node.id}`);
      if (!group) continue;
      const rect = group.querySelector("rect");
      rect.setAttribute("class", "node-box");
      group.classList.remove("node-dim");

      if (successNodes.has(node.id)) {
        rect.classList.add("node-success");
      } else if (errorNodes.has(node.id)) {
        rect.classList.add("node-error");
      } else if (activeNodes.has(node.id)) {
        rect.classList.add("node-active");
      } else if (dimNodes.has(node.id)) {
        group.classList.add("node-dim");
      }
    }

    const activeEdges = new Set(step.activeEdges || []);
    const successEdges = new Set(step.successEdges || []);
    const errorEdges = new Set(step.errorEdges || []);
    const dimEdges = new Set(step.dimEdges || []);

    for (const edge of flow.edges) {
      const path = document.getElementById(`edge-${edge.id}`);
      if (!path) continue;
      path.setAttribute("class", "edge-base");
      path.setAttribute("marker-end", "url(#arrow-muted)");

      if (successEdges.has(edge.id)) {
        path.classList.add("edge-success");
        path.setAttribute("marker-end", "url(#arrow-success)");
      } else if (errorEdges.has(edge.id)) {
        path.classList.add("edge-error");
        path.setAttribute("marker-end", "url(#arrow-error)");
      } else if (activeEdges.has(edge.id)) {
        path.classList.add("edge-active");
        path.setAttribute("marker-end", "url(#arrow-primary)");
      } else if (dimEdges.has(edge.id)) {
        path.classList.add("edge-dim");
      }
    }

    const ramBlockedEdge = document.getElementById("edge-ram-blocked");
    const ramBlockX = document.getElementById("ram-block-x");
    if (ramBlockedEdge && ramBlockX) {
      if (step.blocked) {
        ramBlockedEdge.setAttribute("class", "edge-base edge-error");
        ramBlockX.classList.remove("hidden");
      } else {
        ramBlockedEdge.setAttribute("class", "edge-base hidden");
        ramBlockX.classList.add("hidden");
      }
    }
  }

  function selectFlow(index) {
    stopPlayback();
    currentFlowIndex = index;
    currentScenarioIndex = 0;
    currentStepIndex = 0;

    const flow = flows[currentFlowIndex];
    if (flow.id) {
      history.replaceState(null, "", `#${flow.id}`);
    }

    flowTitleEl.textContent = flow.title;
    flowSubtitleEl.textContent = flow.subtitle || "";
    flowFeatureEl.textContent = flow.feature || "Feature Flow";
    flowOwnerEl.textContent = flow.owner ? `Owner: ${flow.owner}` : "Group I";
    if (flowPositionEl) {
      flowPositionEl.textContent = `${currentFlowIndex + 1} / ${flows.length}`;
    }

    renderTabs();
    renderScenarioButtons();
    renderDiagramStructure();
    renderStepState();
  }

  function toggleGrid() {
    showGrid = !showGrid;
    btnGrid.className = showGrid ? "btn-primary" : "";
    const gridEl = document.getElementById("grid-overlay");
    if (gridEl) {
      gridEl.classList.toggle("hidden", !showGrid);
    }
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      (document.documentElement.requestFullscreen || appEl.requestFullscreen).call(document.documentElement);
    } else if (document.exitFullscreen) {
      document.exitFullscreen();
    }
  }

  document.addEventListener("fullscreenchange", () => {
    if (btnFullscreen) {
      btnFullscreen.textContent = document.fullscreenElement ? "Exit Fullscreen" : "Fullscreen";
      btnFullscreen.classList.toggle("btn-primary", Boolean(document.fullscreenElement));
    }
  });

  btnPrev.addEventListener("click", () => {
    stopPlayback();
    if (currentStepIndex > 0) {
      currentStepIndex -= 1;
      renderStepState();
    }
  });

  btnNext.addEventListener("click", () => {
    const scenario = flows[currentFlowIndex].scenarios[currentScenarioIndex];
    stopPlayback();
    if (currentStepIndex < scenario.steps.length - 1) {
      currentStepIndex += 1;
      renderStepState();
    }
  });

  btnPlay.addEventListener("click", togglePlay);
  btnGrid.addEventListener("click", toggleGrid);
  btnFullscreen.addEventListener("click", toggleFullscreen);

  btnTheme.addEventListener("click", () => {
    const isDark = document.documentElement.classList.toggle("dark");
    btnTheme.textContent = isDark ? "Light Mode" : "Dark Mode";
  });

  document.addEventListener("keydown", (event) => {
    const tag = (event.target && event.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA") return;

    const scenario = flows[currentFlowIndex].scenarios[currentScenarioIndex];
    if (event.key === "ArrowLeft") {
      stopPlayback();
      if (currentStepIndex > 0) {
        currentStepIndex -= 1;
        renderStepState();
      }
    } else if (event.key === "ArrowRight") {
      stopPlayback();
      if (currentStepIndex < scenario.steps.length - 1) {
        currentStepIndex += 1;
        renderStepState();
      }
    } else if (event.key === " ") {
      event.preventDefault();
      togglePlay();
    } else if (event.key === "g" || event.key === "G") {
      toggleGrid();
    } else if (event.key === "f" || event.key === "F") {
      toggleFullscreen();
    } else if (/^[1-9]$/.test(event.key)) {
      const shortcutIndex = flows.findIndex((flow) => flow.shortcut === event.key);
      const idx = shortcutIndex >= 0 ? shortcutIndex : Number(event.key) - 1;
      if (idx >= 0 && idx < flows.length) {
        selectFlow(idx);
      }
    }
  });

  selectFlow(currentFlowIndex);
})();
