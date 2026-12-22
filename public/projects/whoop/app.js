import {
  COMPONENTS,
  PACK_COMPONENTS,
  SUBSYSTEMS,
  SIGNAL_TRACES,
} from "./data/hardware.js";
import { createSimulator } from "./views/simulator.js";
import { renderConnectivity } from "./views/connectivity.js";
import { SchematicView } from "./views/schematic.js";
import { PcbView } from "./views/pcb.js";
import { renderBomView } from "./views/bom.js";

const ALL_COMPONENTS = [...COMPONENTS, ...PACK_COMPONENTS];

const state = {
  activeTab: "3d",
  selectedId: "U1",
  activeTrace: null,
  traceStep: 0,
};

// Instantiate views
let view3d;
const assemblyHost = document.getElementById("host-3d");
try {
  const { View3D } = await import("./views/view3d.js");
  view3d = new View3D(assemblyHost, { onSelect: selectComponent });
} catch (error) {
  const fallback = document.createElement("p");
  fallback.className = "view-fallback";
  fallback.textContent = "3D rendering is unavailable in this browser. The simulator timeline and schematic are available.";
  assemblyHost.replaceChildren(fallback);
  document.querySelectorAll(".stage-hud-bottom button, #explode-slider").forEach((control) => { control.disabled = true; });
  console.warn("3D assembly could not start", error);
}

const schematicView = new SchematicView(document.getElementById("host-schematic"), {
  onSelectComponent: (id) => selectComponent(id),
  onSelectNet: (net) => {
    const bar = document.getElementById("net-info");
    bar.innerHTML = `<span class="mono gold">${net.label}</span> <span class="muted">(${net.bus} · ${net.voltage})</span> — ${net.desc}`;
  },
});

const pcbView = new PcbView(document.getElementById("host-pcb"), {
  onSelectComponent: (id) => selectComponent(id),
});

const stopFragments = renderConnectivity(document.getElementById("host-connectivity"));
const simulatorStage = document.querySelector(".stage");
let savedExplode;
const simulator = createSimulator(document.getElementById("physics-drawer"), {
  onOpen(mode) {
    simulatorStage.classList.add("simulator-open");
    reflectSimulatorState(true);
    if (!view3d) return;
    savedExplode ??= view3d.explodeAmount;
    updateExplode(mode === "charge" ? 40 : mode === "haptic" ? 27 : mode === "optical" ? 12 : 12);
    view3d.setCameraPreset(mode === "optical" ? "underside" : "iso");
    requestAnimationFrame(() => view3d.resize());
  },
  onUpdate(frame) {
    view3d?.setPhysics(frame);
    schematicView.setPhysics(frame);
  },
  onClose() {
    simulatorStage.classList.remove("simulator-open");
    reflectSimulatorState(false);
    view3d?.setPhysics(null);
    schematicView.setPhysics(null);
    if (savedExplode !== undefined) updateExplode(Math.round(savedExplode * 100));
    savedExplode = undefined;
    requestAnimationFrame(() => view3d?.resize());
  },
});

function reflectSimulatorState(open) {
  document.querySelectorAll(".physics-launch").forEach((button) => {
    button.setAttribute("aria-expanded", String(open));
    button.classList.toggle("active", open);
  });
}

document.querySelectorAll(".physics-launch").forEach((button) => {
  button.addEventListener("click", () => {
    if (button.getAttribute("aria-expanded") === "true") {
      simulator.close(false);
      button.focus();
      return;
    }
    state.activeTrace = null;
    renderTraceList();
    applyTraceStep();
    simulator.open(button);
  });
});

function getComp(id) {
  return ALL_COMPONENTS.find((c) => c.id === id) || ALL_COMPONENTS[0];
}

// Render left-rail component lists
function renderSidebarLists() {
  const groups = [
    ["list-main", COMPONENTS.filter((c) => c.board === "main")],
    ["list-flex", COMPONENTS.filter((c) => c.board === "flex")],
    ["list-pack", PACK_COMPONENTS],
  ];

  document.getElementById("count-main").textContent = `${groups[0][1].length} blocks`;
  for (const [elId, items] of groups) {
    const host = document.getElementById(elId);
    host.innerHTML = items
      .map((c) => {
        const sub = SUBSYSTEMS[c.subsystem];
        const active = c.id === state.selectedId ? "active" : "";
        return `
          <button class="comp-row ${active}" data-id="${c.id}">
            <span class="dot" style="background:${sub.color}"></span>
            <span class="comp-ref">${c.ref}</span>
            <span class="comp-label">${c.name}</span>
          </button>`;
      })
      .join("");

    host.querySelectorAll(".comp-row").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.id;
        selectComponent(id);
        // If user clicked a PowerPack part while on 3D or Schematic, jump straight to PowerPack PCB
        const c = getComp(id);
        if (c.board === "pack" && (state.activeTab === "3d" || state.activeTab === "schematic")) {
          setTab("pcb");
          setPcbBoard("pack");
        }
      });
    });
  }
}

function renderTraceList() {
  const host = document.getElementById("trace-list");
  host.innerHTML = SIGNAL_TRACES.map((t) => {
    const active = state.activeTrace?.id === t.id ? "active" : "";
    return `
      <button class="trace-btn ${active}" data-trace="${t.id}">
        <strong>${t.title}</strong>
        <span>${t.subtitle}</span>
      </button>`;
  }).join("");

  host.querySelectorAll(".trace-btn").forEach((btn) => {
    btn.addEventListener("click", () => startTrace(btn.dataset.trace));
  });
}

function renderInspector() {
  const c = getComp(state.selectedId);
  const sub = SUBSYSTEMS[c.subsystem];
  const boardName =
    c.board === "flex"
      ? "Optical & Thermal Flex PCB"
      : c.board === "pack"
      ? "Wireless PowerPack (WB50)"
      : "Main Rigid PCB (WG50_r52)";

  const insp = document.getElementById("inspector");
  insp.innerHTML = `
    <div class="insp-head">
      <div class="insp-kicker">
        <span>${c.ref} · ${sub.label}</span>
        <span class="muted">${boardName}</span>
      </div>
      <div class="insp-title">${c.name}</div>
      <div class="insp-sub">${c.manufacturer} — ${c.role}</div>
    </div>

    <div class="cross-probe">
      <button class="pill-btn" data-jump="3d" ${c.board === "pack" ? "disabled" : ""}>View in 3D</button>
      <button class="pill-btn" data-jump="schematic" ${c.board === "pack" ? "disabled" : ""}>Schematic</button>
      <button class="pill-btn" data-jump="pcb">PCB Layout</button>
    </div>

    <div class="spec-grid">
      <div class="spec-item"><span class="spec-k">Part Identification</span><span class="spec-v">${c.partNumber}</span></div>
      <div class="spec-item"><span class="spec-k">Package</span><span class="spec-v">${c.pkg}</span></div>
      <div class="spec-item"><span class="spec-k">Bus / Interface</span><span class="spec-v">${c.interface}</span></div>
      <div class="spec-item"><span class="spec-k">Supply Rail</span><span class="spec-v">${c.voltage}</span></div>
    </div>

    <div class="insp-block">
      <h4>What It Does</h4>
      <p>${c.summary}</p>
    </div>

    <div class="insp-block">
      <h4>Engineering Context</h4>
      <p>${c.whyChosen}</p>
    </div>

    <div class="insp-block">
      <h4>Circuit &amp; Firmware Deep-Dive</h4>
      <ul class="insp-notes">
        ${c.educationalNotes.map((n) => `<li>${n}</li>`).join("")}
      </ul>
    </div>

    <div class="insp-block">
      <h4>Observed BLE Interface</h4>
      <div class="ble-box">${c.bleLink}</div>
    </div>
  `;

  insp.querySelectorAll("[data-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.jump;
      setTab(tab);
      if (tab === "pcb") setPcbBoard(c.board);
    });
  });
}

function selectComponent(id) {
  state.selectedId = id;
  renderSidebarLists();
  renderInspector();
  view3d?.selectComponent(id);
  schematicView.selectComponent(id);
  pcbView.selectComponent(id);
  syncPcbBoardButtons(pcbView.board);
  if (state.activeTab === "bom") {
    renderBomView(document.getElementById("host-bom"), {
      selectedId: state.selectedId,
      onSelect: (cid) => selectComponent(cid),
    });
  }
}

function setTab(tab) {
  if (tab !== "connectivity") stopFragments();
  if (tab !== "3d" && tab !== "schematic") simulator.close(false);
  state.activeTab = tab;
  document.querySelectorAll(".tab-btn").forEach((b) => {
    const current = b.dataset.tab === tab;
    b.classList.toggle("active", current);
    if (current) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  document.querySelectorAll(".view-panel").forEach((p) => {
    p.classList.toggle("active", p.id === `panel-${tab}`);
  });
  if (tab === "3d") {
    requestAnimationFrame(() => view3d?.resize());
  } else if (tab === "bom") {
    renderBomView(document.getElementById("host-bom"), {
      selectedId: state.selectedId,
      onSelect: (cid) => selectComponent(cid),
    });
  }
}

function setPcbBoard(board) {
  pcbView.setBoard(board);
  syncPcbBoardButtons(board);
}

function syncPcbBoardButtons(board) {
  document.querySelectorAll("[data-pcb-board]").forEach((b) => {
    b.classList.toggle("active", b.dataset.pcbBoard === board);
  });
}

// Signal Trace Educational Walkthrough
function startTrace(traceId) {
  simulator.close(false);
  const trace = SIGNAL_TRACES.find((t) => t.id === traceId) || SIGNAL_TRACES[0];
  state.activeTrace = trace;
  state.traceStep = 0;
  setTab("schematic");
  renderTraceList();
  applyTraceStep();
}

function applyTraceStep() {
  const banner = document.getElementById("trace-banner");
  if (!state.activeTrace) {
    banner.classList.remove("open");
    return;
  }
  const step = state.activeTrace.steps[state.traceStep];
  banner.classList.add("open");
  document.getElementById("trace-banner-title").textContent =
    `${state.activeTrace.title} · Step ${state.traceStep + 1} of ${state.activeTrace.steps.length}`;
  document.getElementById("trace-banner-text").textContent = step.text;

  state.selectedId = step.comp;
  renderSidebarLists();
  renderInspector();
  view3d?.selectComponent(step.comp);
  schematicView.highlightTraceStep(step.comp, step.net);
}

// Wire top tabs
document.querySelectorAll(".tab-btn").forEach((b) => {
  b.addEventListener("click", () => setTab(b.dataset.tab));
});

// Wire 3D HUD controls
const explodeSlider = document.getElementById("explode-slider");
const explodeVal = document.getElementById("explode-val");
function updateExplode(value) {
  explodeSlider.value = value;
  explodeVal.textContent = `${value}%`;
  view3d?.setExplode(value / 100);
}
explodeSlider.addEventListener("input", () => updateExplode(Number(explodeSlider.value)));

const btnXray = document.getElementById("btn-xray");
btnXray.addEventListener("click", () => {
  const next = !view3d.xray;
  view3d.setXray(next);
  btnXray.classList.toggle("active", next);
});

const btnOptical = document.getElementById("btn-optical");
btnOptical.addEventListener("click", () => {
  const next = !view3d.opticalSim;
  view3d.setOpticalSim(next);
  btnOptical.classList.toggle("active", next);
});

document.querySelectorAll("[data-cam]").forEach((b) => {
  b.addEventListener("click", () => view3d.setCameraPreset(b.dataset.cam));
});

// Wire Schematic Reset
document.getElementById("btn-schem-reset").addEventListener("click", () => schematicView.resetView());

// Wire PCB Board & Layer Controls
document.querySelectorAll("[data-pcb-board]").forEach((b) => {
  b.addEventListener("click", () => setPcbBoard(b.dataset.pcbBoard));
});

document.querySelectorAll("[data-layer]").forEach((chk) => {
  chk.addEventListener("change", () => pcbView.toggleLayer(chk.dataset.layer, chk.checked));
});

// Wire Signal Trace Controls
document.getElementById("btn-trace-quick").addEventListener("click", () => {
  if (state.activeTrace) {
    state.activeTrace = null;
    renderTraceList();
    applyTraceStep();
  } else {
    startTrace("heartbeat");
  }
});

document.getElementById("trace-prev").addEventListener("click", () => {
  if (!state.activeTrace) return;
  state.traceStep = (state.traceStep - 1 + state.activeTrace.steps.length) % state.activeTrace.steps.length;
  applyTraceStep();
});

document.getElementById("trace-next").addEventListener("click", () => {
  if (!state.activeTrace) return;
  state.traceStep = (state.traceStep + 1) % state.activeTrace.steps.length;
  applyTraceStep();
});

document.getElementById("trace-close").addEventListener("click", () => {
  state.activeTrace = null;
  renderTraceList();
  applyTraceStep();
});

// Modal
const modal = document.getElementById("modal-about");
document.getElementById("btn-about").addEventListener("click", () => modal.classList.add("open"));
document.getElementById("modal-close").addEventListener("click", () => modal.classList.remove("open"));
modal.addEventListener("click", (e) => {
  if (e.target === modal) modal.classList.remove("open");
});

// Keyboard shortcuts
window.addEventListener("keydown", (e) => {
  if (e.target.closest?.("input, select, textarea, [contenteditable]") || e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.key === "1") setTab("3d");
  else if (e.key === "2") setTab("schematic");
  else if (e.key === "3") setTab("pcb");
  else if (e.key === "4") setTab("bom");
  else if (e.key === "5") setTab("connectivity");
  else if (e.key.toLowerCase() === "e") {
    if (view3d) updateExplode(view3d.explodeAmount > 0.2 ? 0 : 72);
  } else if (e.key.toLowerCase() === "x") {
    btnXray.click();
  } else if (e.key.toLowerCase() === "r") {
    view3d?.setCameraPreset("iso");
    schematicView.resetView();
  }
});

// Initial render
renderSidebarLists();
renderTraceList();
renderInspector();
