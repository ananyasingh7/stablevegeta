import {
  COMPONENTS,
  PACK_COMPONENTS,
  PCB_TRACES_MAIN,
  PCB_VIAS_MAIN,
  SUBSYSTEMS,
} from "../data/hardware.js";

/**
 * Interactive 2D Multi-Layer PCB Layout Viewer (EDA style)
 * Shows three illustrative board models:
 *   - "main" : Main Rigid PCB (WG50_r52, 31.2 x 20.6 mm)
 *   - "flex" : Skin-Facing Optical & Thermal Flex PCB (24.0 x 14.5 mm)
 *   - "pack" : Wireless PowerPack PCB (WB50 / puffin_r13)
 */
export class PcbView {
  constructor(container, { onSelectComponent }) {
    this.container = container;
    this.onSelectComponent = onSelectComponent;
    this.board = "main";
    this.selectedId = "U1";
    this.layers = {
      "F.Cu": true,
      "In1.GND": true,
      "B.Cu": true,
      "F.SilkS": true,
      "Vias": true,
      "Keepout": true,
    };
    this.scale = 1;
    this.tx = 0;
    this.ty = 0;
    this._dragging = false;

    this._render();
  }

  _el(tag, attrs = {}) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  setBoard(board) {
    this.board = board;
    this._render();
  }

  toggleLayer(layerName, visible) {
    this.layers[layerName] = visible;
    this._render();
  }

  selectComponent(id) {
    this.selectedId = id;
    // Auto-switch board if component lives on flex or pack
    const inMain = COMPONENTS.find((c) => c.id === id);
    const inPack = PACK_COMPONENTS.find((c) => c.id === id);
    if (inMain && inMain.board !== this.board && (this.board === "main" || this.board === "flex")) {
      this.board = inMain.board;
    } else if (inPack && this.board !== "pack") {
      this.board = "pack";
    }
    this._render();
  }

  _render() {
    this.container.innerHTML = "";
    const svg = this._el("svg", {
      class: "eda-svg",
      viewBox: "0 0 880 560",
      preserveAspectRatio: "xMidYMid meet",
    });
    this.svg = svg;

    // Coordinate conversion: 1 mm = 22 px, offset centered
    const S = 22;
    const ox = 88;
    const oy = 52;
    const mmX = (x) => ox + x * S;
    const mmY = (y) => oy + y * S;

    const defs = this._el("defs");
    // 1mm CAD grid
    const pat = this._el("pattern", { id: "pcb-grid", width: S, height: S, patternUnits: "userSpaceOnUse" });
    pat.appendChild(this._el("path", { d: `M ${S} 0 L 0 0 0 ${S}`, fill: "none", stroke: "rgba(255,255,255,0.04)", "stroke-width": 1 }));
    defs.appendChild(pat);

    // RF Keepout hatch pattern
    const hatch = this._el("pattern", { id: "rf-hatch", width: 8, height: 8, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" });
    hatch.appendChild(this._el("line", { x1: 0, y1: 0, x2: 0, y2: 8, stroke: "rgba(239,68,68,0.45)", "stroke-width": 1.6 }));
    defs.appendChild(hatch);
    svg.appendChild(defs);

    const g = this._el("g");
    g.appendChild(this._el("rect", { x: 0, y: 0, width: 880, height: 560, fill: "url(#pcb-grid)" }));

    // Millimeter ruler along top & left
    for (let m = 0; m <= 32; m += 2) {
      const tx = this._el("text", { x: mmX(m), y: oy - 12, "text-anchor": "middle", fill: "rgba(148,163,184,0.5)", "font-family": "'IBM Plex Mono', monospace", "font-size": "9.5" });
      tx.textContent = `${m}`;
      g.appendChild(tx);
    }
    for (let m = 0; m <= 22; m += 2) {
      const ty = this._el("text", { x: ox - 16, y: mmY(m) + 3, "text-anchor": "end", fill: "rgba(148,163,184,0.5)", "font-family": "'IBM Plex Mono', monospace", "font-size": "9.5" });
      ty.textContent = `${m}`;
      g.appendChild(ty);
    }
    const unitLbl = this._el("text", { x: ox - 14, y: oy - 12, "text-anchor": "end", fill: "#d4a853", "font-family": "'IBM Plex Mono', monospace", "font-size": "9.5" });
    unitLbl.textContent = "mm";
    g.appendChild(unitLbl);

    // Board substrate geometry
    const isFlex = this.board === "flex";
    const isPack = this.board === "pack";
    const bw = isFlex ? 24.0 : isPack ? 30.0 : 31.2;
    const bh = isFlex ? 14.5 : isPack ? 20.0 : 20.6;
    const bx = isFlex ? 4.0 : 0.4;
    const by = isFlex ? 4.75 : 0.7;

    // Substrate fill (FR-4 dark emerald mask for main/pack, amber polyimide for flex)
    const substrateFill = isFlex ? "#3f220d" : isPack ? "#14212b" : "#0e221b";
    g.appendChild(
      this._el("rect", {
        x: mmX(bx), y: mmY(by), width: bw * S, height: bh * S, rx: 28,
        fill: substrateFill,
        stroke: "#d4a853",
        "stroke-width": 1.5,
        "stroke-opacity": 0.7,
      })
    );

    // Layer: In1.GND Ground Copper Pour
    if (this.layers["In1.GND"]) {
      g.appendChild(
        this._el("rect", {
          x: mmX(bx + 0.8), y: mmY(by + 0.8),
          width: (bw - 1.6) * S, height: (bh - 1.6) * S, rx: 22,
          fill: isFlex ? "rgba(217,119,6,0.12)" : "rgba(34,197,94,0.08)",
          stroke: isFlex ? "rgba(245,158,11,0.28)" : "rgba(34,197,94,0.25)",
          "stroke-dasharray": "3 3",
        })
      );
    }

    // Layer: RF Antenna Keepout Zone (Main PCB top-right edge)
    if (this.layers["Keepout"] && this.board === "main") {
      g.appendChild(
        this._el("rect", {
          x: mmX(17.8), y: mmY(1.4), width: 8.6 * S, height: 4.0 * S, rx: 6,
          fill: "url(#rf-hatch)",
          stroke: "rgba(239,68,68,0.65)",
          "stroke-width": 1.2,
        })
      );
      const kl = this._el("text", {
        x: mmX(22.1), y: mmY(2.2), "text-anchor": "middle",
        fill: "rgba(248,113,113,0.9)", "font-family": "'IBM Plex Mono', monospace", "font-size": "9",
      });
      kl.textContent = "ILLUSTRATIVE 2.4 GHz BLE KEEPOUT";
      g.appendChild(kl);
    }

    // Copper Traces (Main PCB)
    if (this.board === "main") {
      for (const tr of PCB_TRACES_MAIN) {
        if (!this.layers[tr.layer]) continue;
        const d = tr.pts.map((p, i) => `${i === 0 ? "M" : "L"}${mmX(p[0])},${mmY(p[1])}`).join(" ");
        const color = tr.layer === "F.Cu" ? "#e07a5f" : "#38bdf8";
        g.appendChild(
          this._el("path", {
            d,
            fill: "none",
            stroke: color,
            "stroke-width": Math.max(2, tr.width * S * 0.45),
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            "stroke-opacity": 0.85,
          })
        );
      }

      // Drilled Vias
      if (this.layers["Vias"]) {
        for (const [vx, vy] of PCB_VIAS_MAIN) {
          g.appendChild(this._el("circle", { cx: mmX(vx), cy: mmY(vy), r: 4.5, fill: "#d4a853" }));
          g.appendChild(this._el("circle", { cx: mmX(vx), cy: mmY(vy), r: 2.0, fill: "#0f1114" }));
        }
      }
    }

    // Optical Flex PCB traces
    if (this.board === "flex" && this.layers["F.Cu"]) {
      const flexTraces = [
        [[12.7, 10.8], [15.5, 10.8]],
        [[12.7, 11.6], [15.5, 11.6]],
        [[12.7, 12.4], [15.5, 12.4]],
        [[12.7, 13.2], [15.5, 13.2]],
        [[19.1, 12.0], [23.9, 12.0]],
        [[17.3, 13.8], [17.3, 17.5]],
      ];
      for (const pts of flexTraces) {
        const d = pts.map((p, i) => `${i === 0 ? "M" : "L"}${mmX(p[0])},${mmY(p[1])}`).join(" ");
        g.appendChild(this._el("path", { d, fill: "none", stroke: "#f59e0b", "stroke-width": 2.4, "stroke-linecap": "round" }));
      }
      // FPC gold finger tail
      g.appendChild(this._el("rect", { x: mmX(14.5), y: mmY(17.2), width: 5.6 * S, height: 1.8 * S, rx: 3, fill: "#92400e", stroke: "#d4a853" }));
      for (let i = 0; i < 10; i++) {
        g.appendChild(this._el("rect", { x: mmX(14.8 + i * 0.5), y: mmY(17.5), width: 5, height: 24, fill: "#d4a853" }));
      }
      const fpcLbl = this._el("text", { x: mmX(17.3), y: mmY(19.8), "text-anchor": "middle", fill: "#f59e0b", "font-family": "'IBM Plex Mono', monospace", "font-size": "10" });
      fpcLbl.textContent = "FPC Board-to-Board Connector (SPI2_PPG + I2C0_THERM + LED_PWR)";
      g.appendChild(fpcLbl);
    }

    // PowerPack WB50 traces
    if (this.board === "pack" && this.layers["F.Cu"]) {
      const pTraces = [
        [[5.8, 11.2], [8.2, 11.2]],
        [[5.8, 12.8], [8.2, 12.8]],
        [[13.8, 12.0], [18.8, 12.0]],
      ];
      for (const pts of pTraces) {
        const d = pts.map((p, i) => `${i === 0 ? "M" : "L"}${mmX(p[0])},${mmY(p[1])}`).join(" ");
        g.appendChild(this._el("path", { d, fill: "none", stroke: "#e07a5f", "stroke-width": 3, "stroke-linecap": "round" }));
      }
    }

    // Render Footprints for the active board
    const list = isPack
      ? PACK_COMPONENTS
      : COMPONENTS.filter((c) => c.board === this.board);

    for (const c of list) {
      const p = c.pcb;
      const isBottom = p.layer === "bottom";
      if (this.board === "main" && isBottom && !this.layers["B.Cu"]) continue;
      if (this.board === "main" && !isBottom && !this.layers["F.Cu"]) continue;

      const x = mmX(p.x - p.w / 2);
      const y = mmY(p.y - p.h / 2);
      const w = p.w * S;
      const h = p.h * S;
      const active = c.id === this.selectedId;
      const sub = SUBSYSTEMS[c.subsystem];

      const cg = this._el("g", { style: "cursor:pointer" });

      // ENIG Gold SMD Pads around footprint
      const nPads = Math.min(8, Math.max(2, Math.floor(p.pins / 2)));
      for (let i = 0; i < nPads; i++) {
        const px = x + 6 + ((w - 12) * i) / Math.max(1, nPads - 1);
        cg.appendChild(this._el("rect", { x: px - 3, y: y - 5, width: 6, height: 6, rx: 1, fill: "#d4a853" }));
        cg.appendChild(this._el("rect", { x: px - 3, y: y + h - 1, width: 6, height: 6, rx: 1, fill: "#d4a853" }));
      }

      // Component Body
      cg.appendChild(
        this._el("rect", {
          x, y, width: w, height: h, rx: 4,
          fill: isBottom ? "rgba(30,41,59,0.72)" : "#161920",
          stroke: active ? "#d4a853" : isBottom ? "#38bdf8" : sub.color,
          "stroke-width": active ? 2.6 : 1.4,
          "stroke-dasharray": isBottom ? "4 2" : "none",
        })
      );

      // Pin-1 fiducial dot
      cg.appendChild(this._el("circle", { cx: x + 8, cy: y + 8, r: 2.5, fill: "#d4a853" }));

      // Special optical LED cluster visualization on flex PCB
      if (c.id === "LED_ARR") {
        const diodes = [
          { dx: 0.28, dy: 0.28, col: "#22c55e" },
          { dx: 0.28, dy: 0.72, col: "#22c55e" },
          { dx: 0.50, dy: 0.50, col: "#ef4444" },
          { dx: 0.72, dy: 0.28, col: "#b91c1c" },
          { dx: 0.72, dy: 0.72, col: "#22c55e" },
        ];
        for (const d of diodes) {
          cg.appendChild(this._el("circle", { cx: x + w * d.dx, cy: y + h * d.dy, r: 7, fill: d.col, "fill-opacity": 0.85 }));
        }
      }

      // Silkscreen Designator + Part Name
      if (this.layers["F.SilkS"]) {
        const rt = this._el("text", {
          x: x + w / 2, y: y + h / 2 - 4, "text-anchor": "middle",
          fill: "#f8fafc", "font-family": "'IBM Plex Mono', monospace", "font-size": "11", "font-weight": "600",
        });
        rt.textContent = c.ref;
        cg.appendChild(rt);

        const nt = this._el("text", {
          x: x + w / 2, y: y + h / 2 + 11, "text-anchor": "middle",
          fill: "rgba(203,213,225,0.8)", "font-family": "'IBM Plex Sans', sans-serif", "font-size": "9.5",
        });
        nt.textContent = c.name.length > 15 ? c.name.slice(0, 14) + "…" : c.name;
        cg.appendChild(nt);
      }

      cg.addEventListener("click", () => {
        this.selectedId = c.id;
        this._render();
        this.onSelectComponent?.(c.id);
      });

      g.appendChild(cg);
    }

    // Board dimension footer callout
    const title = isFlex
      ? "Skin-Facing Optical & Thermal Flex PCB · modeled 24.0 × 14.5 mm"
      : isPack
      ? "Wireless PowerPack PCB (WB50 / puffin_r13) · FCC 2AJ2X-WB50 · 2.4 GHz BLE + 13.56 MHz Tx"
      : "Main Rigid PCB (WG50_r52) · modeled 31.2 × 20.6 mm · FCC 2AJ2X-WG50";
    const ft = this._el("text", {
      x: ox, y: 536, fill: "rgba(203,213,225,0.7)",
      "font-family": "'IBM Plex Mono', monospace", "font-size": "11",
    });
    ft.textContent = title;
    g.appendChild(ft);

    svg.appendChild(g);
    this.container.appendChild(svg);
  }
}
