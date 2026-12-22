import {
  COMPONENTS,
  PACK_COMPONENTS,
  SUBSYSTEMS,
  LIVE_AFE_SETTINGS,
  LIVE_AFE_GLOBAL,
  HARDWARE_QA,
} from "../data/hardware.js";

/**
 * Educational Bill of Materials, Captured MAX86176 Configuration Readback,
 * Hardware Myth-Busting Q&A, and Official FCC Regulatory Reference View.
 */
export function renderBomView(container, { selectedId, onSelect }) {
  const all = [...COMPONENTS, ...PACK_COMPONENTS];

  container.innerHTML = `
    <div class="bom-scroll">
      <section class="bom-section">
        <div class="bom-header">
          <div>
            <h2>Semiconductor Bill of Materials (BOM)</h2>
            <p class="muted">Click any component to cross-probe it in the 3D Assembly, Schematic, and 2D PCB Layout.</p>
          </div>
          <input id="bom-search" class="bom-search" type="search" placeholder="Filter by IC, vendor, bus, or role" />
        </div>
        <div class="table-wrap">
          <table class="eda-table">
            <thead>
              <tr>
                <th>Ref</th>
                <th>Component</th>
                <th>Manufacturer</th>
                <th>Board</th>
                <th>Part identification</th>
                <th>Interface</th>
                <th>Subsystem</th>
              </tr>
            </thead>
            <tbody id="bom-tbody"></tbody>
          </table>
        </div>
      </section>

      <section class="bom-section">
        <div class="bom-header">
          <div>
            <h2>MAX86176 AFE Readback · Cmd 62</h2>
            <p class="muted">Captured cached configuration from WG50_r52 firmware 50.38.1.0. Numeric selector values are recorded as returned. Emitter routing, wavelengths, units and most selector functions remain unresolved.</p>
          </div>
        </div>
        <div class="table-wrap">
          <table class="eda-table mono-nums">
            <thead>
              <tr>
                <th scope="col">Selector</th>
                ${Array.from({ length: 6 }, (_, i) => `<th scope="col">Ch ${i + 1}</th>`).join("")}
                <th scope="col">Documented interpretation</th>
              </tr>
            </thead>
            <tbody>
              ${LIVE_AFE_SETTINGS.map(({ selector, values }) => `<tr>
                <th scope="row" class="mono gold">${selector}</th>
                ${values.map((value) => `<td class="mono">${value.toLocaleString()}</td>`).join("")}
                <td>${selector === 13 ? "Channel boolean; physical role unresolved" : selector === 20 ? "Channel byte; physical role unresolved" : "Physical label and units unresolved"}</td>
              </tr>`).join("")}
            </tbody>
          </table>
        </div>
        <p class="muted afe-global">Global booleans <code>21 = ${LIVE_AFE_GLOBAL[21]}</code>, <code>23 = ${LIVE_AFE_GLOBAL[23]}</code>; global selector <code>24 = ${LIVE_AFE_GLOBAL[24]}</code>. Their physical meanings are unresolved.</p>
      </section>

      <section class="bom-section">
        <div class="bom-header">
          <div>
            <h2>Hardware Fact-Check & Frequently Asked Questions</h2>
            <p class="muted">Teardown, component documentation, FCC exhibits and the local BLE observation.</p>
          </div>
        </div>
        <div class="qa-grid">
          ${HARDWARE_QA.map(
            (item) => `
            <article class="qa-card">
              <h3>${item.q}</h3>
              <p>${item.a}</p>
            </article>`
          ).join("")}
        </div>
      </section>

      <section class="bom-section">
        <div class="bom-header">
          <div>
            <h2>Official FCC Filings & Open Technical Sources</h2>
            <p class="muted">Public exhibit availability varies by filing. The explorer uses the public evidence for architectural context.</p>
          </div>
        </div>
        <div class="sources-grid">
          <a class="source-card" href="https://fccid.io/2AJ2X-WG50" target="_blank" rel="noopener">
            <span class="mono gold">FCC ID: 2AJ2X-WG50</span>
            <strong>WHOOP 5.0 Sensor Strap (Goose)</strong>
            <span class="muted">2.4 GHz BLE filing and associated exhibits</span>
          </a>
          <a class="source-card" href="https://fccid.io/2AJ2X-WS50" target="_blank" rel="noopener">
            <span class="mono gold">FCC ID: 2AJ2X-WS50</span>
            <strong>WHOOP MG sensor variant</strong>
            <span class="muted">13.56 MHz NFC and 2.4 GHz BLE filings</span>
          </a>
          <a class="source-card" href="https://fccid.io/2AJ2X-WB50" target="_blank" rel="noopener">
            <span class="mono gold">FCC ID: 2AJ2X-WB50</span>
            <strong>Wireless PowerPack Charger (Puffin)</strong>
            <span class="muted">Battery pack BLE 2.4 GHz + 13.56 MHz wireless power transmitter filings</span>
          </a>
          <a class="source-card" href="https://github.com/ryanbr/noop" target="_blank" rel="noopener">
            <span class="mono gold">Open-Source Reference</span>
            <strong>ryanbr/noop BLE Protocol Docs</strong>
            <span class="muted">Generation-specific framing, command matrix and sensor layouts</span>
          </a>
        </div>
      </section>
    </div>
  `;

  const tbody = container.querySelector("#bom-tbody");
  const search = container.querySelector("#bom-search");

  function drawRows(query = "") {
    const q = query.trim().toLowerCase();
    const filtered = all.filter(
      (c) =>
        !q ||
        c.ref.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.partNumber.toLowerCase().includes(q) ||
        c.manufacturer.toLowerCase().includes(q) ||
        c.interface.toLowerCase().includes(q) ||
        c.role.toLowerCase().includes(q)
    );

    tbody.innerHTML = filtered
      .map((c) => {
        const sub = SUBSYSTEMS[c.subsystem];
        const boardLabel = c.board === "flex" ? "Optical Flex" : c.board === "pack" ? "PowerPack WB50" : "Main WG50";
        const active = c.id === selectedId ? "active-row" : "";
        return `
          <tr data-id="${c.id}" class="${active}">
            <td class="mono gold">${c.ref}</td>
            <td><strong>${c.name}</strong><div class="sub-line">${c.role}</div></td>
            <td>${c.manufacturer}</td>
            <td class="mono muted">${boardLabel}</td>
            <td class="mono muted">${c.partNumber}</td>
            <td class="mono">${c.interface}</td>
            <td><span class="dot" style="background:${sub.color}"></span>${sub.label}</td>
          </tr>`;
      })
      .join("");

    tbody.querySelectorAll("tr").forEach((tr) => {
      tr.addEventListener("click", () => onSelect?.(tr.dataset.id));
    });
  }

  search.addEventListener("input", () => drawRows(search.value));
  drawRows();
}
