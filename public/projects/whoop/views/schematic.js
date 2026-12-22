import { COMPONENTS, SCHEMATIC_NETS, SUBSYSTEMS } from "../data/hardware.js";

/**
 * Interactive SVG EDA Schematic Viewer for WHOOP 5.0 (WG50_r52)
 * Supports pan/zoom, clicking components or nets, and animated signal-trace highlighting.
 */
export class SchematicView {
  constructor(container, { onSelectComponent, onSelectNet }) {
    this.container = container;
    this.onSelectComponent = onSelectComponent;
    this.onSelectNet = onSelectNet;
    this.selectedCompId = "U1";
    this.selectedNetId = null;
    this.scale = 1;
    this.tx = 20;
    this.ty = 16;
    this._dragging = false;
    this._dragStart = { x: 0, y: 0 };

    this._render();
    this._bindPanZoom();
  }

  _svgEl(tag, attrs = {}) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  _render() {
    this.container.innerHTML = "";
    const svg = this._svgEl("svg", {
      class: "eda-svg",
      viewBox: "0 0 1060 620",
      preserveAspectRatio: "xMidYMid meet",
    });
    this.svg = svg;

    // Defs: subtle dot grid + arrowhead + animated pulse glow
    const defs = this._svgEl("defs");
    const pat = this._svgEl("pattern", { id: "schem-grid", width: 20, height: 20, patternUnits: "userSpaceOnUse" });
    pat.appendChild(this._svgEl("circle", { cx: 1, cy: 1, r: 0.9, fill: "rgba(255,255,255,0.09)" }));
    defs.appendChild(pat);
    svg.appendChild(defs);

    const bg = this._svgEl("rect", { x: -2000, y: -2000, width: 5000, height: 5000, fill: "url(#schem-grid)" });
    this.viewport = this._svgEl("g", { class: "schem-viewport" });
    this.viewport.appendChild(bg);

    // Schematic sheet border & engineering title block
    this.viewport.appendChild(
      this._svgEl("rect", {
        x: 16, y: 8, width: 1028, height: 586, rx: 4,
        fill: "none", stroke: "rgba(255,255,255,0.10)", "stroke-width": 1,
      })
    );

    // Subsystem zone dashed frames (Power / Memory / Compute / Optical Flex)
    const zones = [
      { x: 96, y: 34, w: 244, h: 486, label: "Power, Fuel Gauge & Flash Storage" },
      { x: 408, y: 34, w: 340, h: 536, label: "Main MCU, BLE RF & Haptics (Main PCB)" },
      { x: 742, y: 8,  w: 240, h: 510, label: "Optical PPG, IMU & Thermal Sensors" },
    ];
    for (const z of zones) {
      this.viewport.appendChild(
        this._svgEl("rect", {
          x: z.x, y: z.y, width: z.w, height: z.h, rx: 6,
          fill: "rgba(255,255,255,0.015)",
          stroke: "rgba(255,255,255,0.07)",
          "stroke-dasharray": "4 4",
        })
      );
      const zt = this._svgEl("text", {
        x: z.x + 10, y: z.y + 15,
        fill: "rgba(255,255,255,0.38)",
        "font-family": "'IBM Plex Mono', monospace",
        "font-size": "10",
      });
      zt.textContent = z.label;
      this.viewport.appendChild(zt);
    }

    // Nets layer
    this.netEls = new Map();
    const netsGroup = this._svgEl("g", { class: "schem-nets" });
    for (const net of SCHEMATIC_NETS) {
      const g = this._svgEl("g", { class: "schem-net", "data-net": net.id, style: "cursor:pointer" });
      const d = net.points.map((p, i) => `${i === 0 ? "M" : "L"}${p[0]},${p[1]}`).join(" ");

      // Wide invisible hit area
      g.appendChild(this._svgEl("path", { d, fill: "none", stroke: "transparent", "stroke-width": 14 }));

      // Visible electrical trace
      const wire = this._svgEl("path", {
        d,
        class: "net-wire",
        fill: "none",
        stroke: net.color,
        "stroke-width": 2,
        "stroke-opacity": 0.65,
        "stroke-linejoin": "round",
      });
      g.appendChild(wire);

      // Junction dots at endpoints
      for (const pt of [net.points[0], net.points[net.points.length - 1]]) {
        g.appendChild(this._svgEl("circle", { cx: pt[0], cy: pt[1], r: 3.2, fill: net.color }));
      }

      // Midpoint label
      const mid = net.points[Math.floor(net.points.length / 2)];
      const prev = net.points[Math.max(0, Math.floor(net.points.length / 2) - 1)];
      const lx = (mid[0] + prev[0]) / 2;
      const ly = (mid[1] + prev[1]) / 2 - 6;

      const lbl = this._svgEl("text", {
        x: lx, y: ly,
        "text-anchor": "middle",
        fill: "rgba(226,232,240,0.75)",
        "font-family": "'IBM Plex Mono', monospace",
        "font-size": "9.5",
      });
      lbl.textContent = net.label;
      g.appendChild(lbl);

      g.addEventListener("click", (e) => {
        e.stopPropagation();
        this.selectNet(net.id);
        this.onSelectNet?.(net);
      });

      this.netEls.set(net.id, { group: g, wire, net });
      netsGroup.appendChild(g);
    }
    this.viewport.appendChild(netsGroup);

    // Components layer
    this.compEls = new Map();
    const compsGroup = this._svgEl("g", { class: "schem-comps" });
    for (const c of COMPONENTS) {
      if (!c.schem) continue;
      const { x, y, w, h } = c.schem;
      const sub = SUBSYSTEMS[c.subsystem];
      const g = this._svgEl("g", { class: "schem-comp", "data-comp": c.id, style: "cursor:pointer" });

      const box = this._svgEl("rect", {
        x, y, width: w, height: h, rx: 5,
        class: "comp-box",
        fill: "#17191d",
        stroke: "rgba(255,255,255,0.16)",
        "stroke-width": 1.25,
      });
      g.appendChild(box);

      // Left color accent bar
      g.appendChild(
        this._svgEl("rect", {
          x: x + 1, y: y + 1, width: 3.5, height: h - 2, rx: 2,
          fill: sub.color,
        })
      );

      // Designator + Subsystem tag
      const refTxt = this._svgEl("text", {
        x: x + 12, y: y + 18,
        fill: "#d4a853",
        "font-family": "'IBM Plex Mono', monospace",
        "font-size": "11",
        "font-weight": "600",
      });
      refTxt.textContent = c.ref;
      g.appendChild(refTxt);

      const boardTag = this._svgEl("text", {
        x: x + w - 10, y: y + 17,
        "text-anchor": "end",
        fill: "rgba(255,255,255,0.4)",
        "font-family": "'IBM Plex Mono', monospace",
        "font-size": "9",
      });
      boardTag.textContent = c.board === "flex" ? "Flex PCB" : "Main PCB";
      g.appendChild(boardTag);

      // Component Name
      const nameTxt = this._svgEl("text", {
        x: x + 12, y: y + 35,
        fill: "#f1f5f9",
        "font-family": "'IBM Plex Sans', sans-serif",
        "font-size": "13",
        "font-weight": "500",
      });
      nameTxt.textContent = c.name;
      g.appendChild(nameTxt);

      // Manufacturer & role if height allows
      if (h >= 66) {
        const mfgTxt = this._svgEl("text", {
          x: x + 12, y: y + 51,
          fill: "rgba(203,213,225,0.68)",
          "font-family": "'IBM Plex Sans', sans-serif",
          "font-size": "10.5",
        });
        mfgTxt.textContent = c.manufacturer;
        g.appendChild(mfgTxt);
      }

      if (h >= 88) {
        const ifTxt = this._svgEl("text", {
          x: x + 12, y: y + h - 12,
          fill: "rgba(148,163,184,0.75)",
          "font-family": "'IBM Plex Mono', monospace",
          "font-size": "9",
        });
        ifTxt.textContent = c.interface.slice(0, 30);
        g.appendChild(ifTxt);
      }

      // Subtle pin stubs on left/right edges
      const stubCount = Math.min(5, Math.max(2, Math.floor(h / 26)));
      for (let i = 0; i < stubCount; i++) {
        const py = y + 20 + ((h - 34) * i) / Math.max(1, stubCount - 1);
        g.appendChild(this._svgEl("line", { x1: x - 5, y1: py, x2: x, y2: py, stroke: "rgba(212,168,83,0.45)", "stroke-width": 1.5 }));
        g.appendChild(this._svgEl("line", { x1: x + w, y1: py, x2: x + w + 5, y2: py, stroke: "rgba(212,168,83,0.45)", "stroke-width": 1.5 }));
      }

      g.addEventListener("click", (e) => {
        e.stopPropagation();
        this.selectComponent(c.id);
        this.onSelectComponent?.(c.id);
      });

      this.compEls.set(c.id, { group: g, box, comp: c });
      compsGroup.appendChild(g);
    }
    this.viewport.appendChild(compsGroup);

    // Engineering Title Block (bottom right)
    const tb = this._svgEl("g", { transform: "translate(748, 536)" });
    tb.appendChild(this._svgEl("rect", { width: 288, height: 50, fill: "#131519", stroke: "rgba(255,255,255,0.14)" }));
    const tb1 = this._svgEl("text", { x: 10, y: 18, fill: "#e2e8f0", "font-family": "'IBM Plex Mono', monospace", "font-size": "10.5", "font-weight": "600" });
    tb1.textContent = "WHOOP 5.0 (WG50_r52) · System Schematic";
    const tb2 = this._svgEl("text", { x: 10, y: 34, fill: "rgba(148,163,184,0.8)", "font-family": "'IBM Plex Mono', monospace", "font-size": "9.5" });
    tb2.textContent = "FCC/BOM architectural reconstruction · illustrative nets";
    tb.appendChild(tb1);
    tb.appendChild(tb2);
    this.viewport.appendChild(tb);

    this.physicsDot = this._svgEl("circle", { r: 5.5, fill: "#d4a853", stroke: "#0d0f12", "stroke-width": 1.4, visibility: "hidden", "pointer-events": "none" });
    this.viewport.appendChild(this.physicsDot);
    svg.appendChild(this.viewport);
    this.container.appendChild(svg);
    this._applyTransform();
    this._refreshHighlights();
  }

  _bindPanZoom() {
    this.svg.addEventListener("wheel", (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.91;
      this.scale = Math.max(0.6, Math.min(2.6, this.scale * factor));
      this._applyTransform();
    }, { passive: false });

    this.svg.addEventListener("pointerdown", (e) => {
      this._dragging = true;
      this._dragStart = { x: e.clientX - this.tx, y: e.clientY - this.ty };
    });
    window.addEventListener("pointermove", (e) => {
      if (!this._dragging) return;
      this.tx = e.clientX - this._dragStart.x;
      this.ty = e.clientY - this._dragStart.y;
      this._applyTransform();
    });
    window.addEventListener("pointerup", () => {
      this._dragging = false;
    });
  }

  _applyTransform() {
    this.viewport.setAttribute("transform", `translate(${this.tx}, ${this.ty}) scale(${this.scale})`);
  }

  resetView() {
    this.scale = 1;
    this.tx = 20;
    this.ty = 16;
    this._applyTransform();
  }

  selectComponent(id) {
    this.selectedCompId = id;
    this.selectedNetId = null;
    this._refreshHighlights();
  }

  selectNet(netId) {
    this.selectedNetId = netId;
    this._refreshHighlights();
  }

  highlightTraceStep(compId, netId) {
    this.selectedCompId = compId;
    this.selectedNetId = netId;
    this._refreshHighlights();
  }

  setPhysics(frame) {
    const active = this.netEls.get(frame?.net);
    const box = this.compEls.get(frame?.component)?.box;
    if (this.physicsBox !== box) {
      this.physicsBox?.classList.remove("sim-node");
      box?.classList.add("sim-node");
      this.physicsBox = box;
    }
    if (this.physicsNet !== active) {
      this.physicsNet?.wire.classList.remove("sim-net");
      active?.wire.classList.add("sim-net");
      this.physicsNet = active;
    }
    this.physicsDot.setAttribute("visibility", active ? "visible" : "hidden");
    if (!active) return;
    const phase = frame.reverse ? 1 - frame.phase : frame.phase;
    const point = active.wire.getPointAtLength(active.wire.getTotalLength() * phase);
    this.physicsDot.setAttribute("cx", point.x);
    this.physicsDot.setAttribute("cy", point.y);
  }

  _refreshHighlights() {
    for (const [id, { box }] of this.compEls) {
      const active = id === this.selectedCompId;
      box.setAttribute("stroke", active ? "#d4a853" : "rgba(255,255,255,0.16)");
      box.setAttribute("stroke-width", active ? "2.4" : "1.25");
      box.setAttribute("fill", active ? "#1f232a" : "#17191d");
    }

    for (const [id, { wire, net }] of this.netEls) {
      const isSelectedNet = id === this.selectedNetId;
      const connectedToComp = net.from === this.selectedCompId || net.to === this.selectedCompId;
      const bright = isSelectedNet || (!this.selectedNetId && connectedToComp);
      wire.setAttribute("stroke-width", isSelectedNet ? "3.4" : bright ? "2.6" : "1.6");
      wire.setAttribute("stroke-opacity", bright ? "1" : "0.28");
      if (isSelectedNet) {
        wire.setAttribute("stroke-dasharray", "8 5");
        wire.classList.add("net-animated");
      } else {
        wire.removeAttribute("stroke-dasharray");
        wire.classList.remove("net-animated");
      }
    }
  }
}
