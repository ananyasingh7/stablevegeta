const hex = (byte) => byte.toString(16).padStart(2, "0").toUpperCase();

function crc16(bytes) {
  let crc = 0xffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xa001 : 0);
  }
  return crc;
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function formatOne(body, reply = false) {
  const bytes = new Uint8Array(12 + Math.ceil(body.length / 4) * 4);
  const view = new DataView(bytes.buffer);
  bytes.set([0xaa, 1, 0, 0, reply ? 1 : 0, reply ? 0 : 1]);
  view.setUint16(2, bytes.length - 8, true);
  view.setUint16(6, crc16(bytes.subarray(0, 6)), true);
  bytes.set(body, 8);
  view.setUint32(bytes.length - 4, crc32(bytes.subarray(8, -4)), true);
  return bytes;
}

function makeRecord(layout, length) {
  const body = new Uint8Array(length - 12);
  body.set([43, layout, layout === 20 ? 0x81 : 0x80]);
  if (layout === 21) {
    body.set([4, 100], 21 - 8);
    body.set([100, 0, 3], 24 - 8);
    body.set([100, 0, 100, 0, 5], 628 - 8);
  }
  return formatOne(body, true);
}

const record21 = makeRecord(21, 1244);
const record20 = makeRecord(20, 2140);
const attPayload = 247 - 3;

const envelope = [
  [0, 1, "Start of frame", "0xAA marks a candidate frame boundary. The length and header CRC help distinguish a true start from 0xAA within data."],
  [1, 2, "Format", "0x01 selects the WHOOP 5/MG Format-1 envelope."],
  [2, 4, "Declared length · u16le", "Little-endian count of bytes after the eight-byte header, including the CRC32 trailer."],
  [4, 6, "Header fields", "Requests commonly use 00 01 and responses commonly use 01 00. These fields are not fixed Format-1 magic."],
  [6, 8, "Header CRC16 · u16le", "Modbus CRC16 checks offsets 0–5. The receiver can test it as soon as eight bytes are available."],
];
const command = (name, code) => [
  [8, 9, "Packet type", "0x23 (35) identifies a command request."],
  [9, 10, "Request sequence", "The recipient can correlate a response with this request sequence."],
  [10, 11, "Opcode", `0x${hex(code)} (${code}) identifies ${name}. Command and event numbers are separate namespaces.`],
];
const trailer = (end) => [end - 4, end, "Trailer CRC32 · u32le", `IEEE CRC32 checks the padded body from offset 8 through ${end - 5}, inclusive. The trailer is stored little-endian.`];
const frames = [
  {
    name: "GET_HELLO",
    source: "Captured request · Goose transcription in PROTOCOL_WHOOP5.md.",
    bytes: Uint8Array.of(0xaa, 1, 8, 0, 0, 1, 0xe6, 0x71, 0x23, 1, 0x91, 1, 0x36, 0x3e, 0x5c, 0x8d),
    fields: [...command("GET_HELLO", 145), [11, 12, "Revision", "01 is the semantic Hello revision. This command body already occupies four bytes, so there are no padding bytes."], trailer(16)],
  },
  {
    name: "LINK_VALID",
    source: "Reconstructed request · example sequence 02. The documented response carries a fixed NUL-terminated acknowledgment.",
    bytes: formatOne([35, 2, 1]),
    fields: [...command("LINK_VALID", 1), [11, 12, "Zero padding", "This zero byte aligns the body to a four-byte boundary. It participates in CRC32 without supplying a semantic argument."], trailer(16)],
  },
  {
    name: "DOUBLE_TAP",
    source: "Captured notification · redacted WHOOP 5.0 HCI trace.",
    href: "https://github.com/digitalerdude/noop/releases/tag/whoop5-hci-capture-2026-07-10",
    bytes: Uint8Array.of(0xaa, 1, 0x10, 0, 1, 0, 0x20, 0x81, 0x30, 6, 14, 0, 0xce, 0x6f, 0x50, 0x6a, 0x28, 0x5c, 0, 0, 0x8c, 0x54, 0x7e, 0x54),
    fields: [
      [8, 9, "Packet type", "0x30 (48) identifies an event notification on fd4b0004."],
      [9, 10, "Event header byte", "The event carries 06 here. This byte does not use command-request sequence semantics."],
      [10, 11, "Event ID", "0x0E (14) identifies DOUBLE_TAP."],
      [11, 12, "Event header byte", "This observed byte sits between the event ID and timestamp."],
      [12, 16, "Timestamp · u32le", "The event timestamp in Unix seconds begins at offset 12."],
      [16, 20, "Trailing event bytes", "These captured bytes remain in the CRC32-covered body. This example makes no claim about their field split or padding."],
      trailer(24),
    ],
  },
  {
    name: "R21 IMU header",
    source: "Captured 1,244-byte historical R21 · firmware 50.40.1.0. Header and trailer shown; 1,212 sensor bytes omitted.",
    href: "https://github.com/ryanbr/noop/blob/main/Packages/WhoopProtocol/Tests/WhoopProtocolTests/Whoop5RawImuTests.swift",
    bytes: Uint8Array.of(0xaa, 1, 0xd4, 4, 1, 0, 0x5c, 0x70, 0x2f, 0x15, 0x80, 0xe5, 0x20, 0xaf, 0, 0x2d, 0x3f, 0x56, 0x6a, 0, 0x20, 4, 0x64, 0, 0x64, 0, 3, 0),
    tail: Uint8Array.of(0x7a, 0xe9, 0x6e, 0xb8),
    total: 1244,
    fields: [
      [8, 9, "Packet type", "0x2F (47) identifies a historical record. Live raw records can use type 43."],
      [9, 10, "Layout", "0x15 (21) identifies the six-axis R21 layout. Request-opcode semantics do not apply."],
      [10, 11, "Record marker", "0x80 is commonly observed. The marker alone does not establish measurement quality."],
      [11, 15, "Record sequence", "The little-endian historical record index starts at offset 11."],
      [15, 19, "Base timestamp", "The Unix-seconds base time begins at offset 15."],
      [19, 24, "Header / configuration", "This span includes documented configuration bytes 04 and 64 at offsets 21 and 22."],
      [24, 26, "Accelerometer valid count", "Little-endian count 100 in this capture. The gyroscope count is independent."],
      [26, 28, "Configuration", "Offset 26 carries 03. The next configuration byte is uninterpreted."],
      trailer(1244),
    ],
  },
];

function architecture() {
  const diagram = (title, subtitle, rows) => `
    <svg class="link-diagram" viewBox="0 0 370 ${82 + rows.length * 45}" role="img" aria-label="${title}">
      <rect x="8" y="8" width="354" height="52" rx="5" class="link-service"/>
      <text x="22" y="30" class="link-title">${title}</text>
      <text x="22" y="48" class="link-sub">${subtitle}</text>
      <path class="link-wire" d="M28 60 V${85 + (rows.length - 1) * 45}"/>
      ${rows.map(([id, label], index) => {
        const y = 68 + index * 45;
        return `<path class="link-wire" d="M28 ${y + 17} H49"/>
          <circle cx="28" cy="${y + 17}" r="2.5" class="link-dot"/>
          <rect x="49" y="${y}" width="313" height="34" rx="4" class="link-node"/>
          <text x="60" y="${y + 22}" class="link-id">${id}</text>
          <text x="133" y="${y + 22}" class="link-label">${label}</text>`;
      }).join("")}
    </svg>`;
  return `<div class="link-architecture">
    ${diagram("Standard SIG services", "Standard GATT profiles", [
      ["0x180D", "Heart Rate · observed unbonded"],
      ["0x180F", "Battery Service"],
      ["0x180A", "Device Information"],
    ])}
    ${diagram("Proprietary fd4b0001", "Five characteristics · Format 1 and versioned records", [
      ["…0002", "Command write"],
      ["…0003", "Command responses"],
      ["…0004", "Events"],
      ["…0005", "High-rate sensor and history data"],
      ["…0007", "Diagnostics / Memfault"],
    ])}
  </div>`;
}

function renderFrameExplorer(host) {
  const select = host.querySelector("#frame-select");
  const strip = host.querySelector("#frame-bytes");
  const detail = host.querySelector("#frame-field");
  select.replaceChildren(...frames.map((frame, index) => new Option(frame.name, index)));
  function draw() {
    const frame = frames[Number(select.value)];
    const header = new DataView(frame.bytes.buffer);
    const total = frame.total ?? frame.bytes.length;
    const origin = host.querySelector("#frame-origin");
    origin.textContent = frame.source;
    if (frame.href) {
      const link = document.createElement("a");
      link.href = frame.href;
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = " Capture source";
      origin.append(link);
    }
    const size = header.getUint16(2, true);
    host.querySelector("#frame-size").textContent = `${total.toLocaleString()} B total · ${size.toLocaleString()} B declared`;
    strip.replaceChildren();
    let previous = 0;
    let pinned;
    const fields = [...envelope, ...frame.fields];
    function show(field) {
      const [start, end, label, description] = field;
      strip.querySelectorAll("button").forEach((button) => {
        button.classList.toggle("active", Number(button.dataset.field) === start);
        button.setAttribute("aria-pressed", String(pinned === field && Number(button.dataset.field) === start));
      });
      detail.innerHTML = `<strong>${label}</strong><span class="mono muted"> · byte ${start}${end > start + 1 ? `–${end - 1}` : ""}</span><p>${description}</p>`;
    }
    pinned = fields[0];
    for (const field of fields) {
      const [start, end, label] = field;
      if (start > previous) {
        const gap = document.createElement("span");
        gap.className = "frame-gap";
        gap.textContent = `… ${start - previous} B …`;
        strip.append(gap);
      }
      const group = document.createElement("div");
      group.className = "frame-byte-group";
      for (let offset = start; offset < end; offset++) {
        const byte = hex(frame.bytes[offset] ?? frame.tail[offset - (total - 4)]);
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.field = start;
        button.setAttribute("aria-label", `Byte ${offset}, ${byte}, ${label}`);
        button.innerHTML = `<small>${offset}</small>${byte}`;
        button.addEventListener("pointerenter", () => show(field));
        button.addEventListener("focus", () => show(field));
        button.addEventListener("click", () => { pinned = field; show(field); });
        group.append(button);
      }
      strip.append(group);
      previous = end;
    }
    show(pinned);
    strip.onpointerleave = () => show(pinned);
  }
  select.addEventListener("change", draw);
  draw();
}

function inspectBuffer(bytes) {
  if (bytes.length < 8) return { header: false, complete: false, valid: false };
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const length = view.getUint16(2, true);
  const header = bytes[0] === 0xaa && bytes[1] === 1 && length >= 8 &&
    (length - 4) % 4 === 0 && view.getUint16(6, true) === crc16(bytes.subarray(0, 6));
  const complete = header && bytes.length === length + 8;
  const valid = complete && view.getUint32(bytes.length - 4, true) === crc32(bytes.subarray(8, -4));
  return { header, complete, valid };
}

function renderFragments(host) {
  const select = host.querySelector("#fragment-select");
  const strip = host.querySelector("#fragment-strip");
  const progress = host.querySelector("#fragment-progress");
  const status = host.querySelector("#fragment-status");
  const play = host.querySelector("#fragment-play");
  const step = host.querySelector("#fragment-step");
  let interval;
  let frame;
  let offset;
  let buffer;
  let corrupt;

  function stop() {
    clearInterval(interval);
    interval = undefined;
    play.textContent = offset === frame.length ? "Replay" : "Play";
  }

  function reset() {
    frame = select.value === "20" ? record20 : record21;
    corrupt = host.querySelector("#fragment-corrupt").checked;
    buffer = new Uint8Array(frame.length);
    offset = 0;
    stop();
    progress.value = 0;
    progress.max = frame.length;
    step.disabled = false;
    strip.innerHTML = Array.from({ length: Math.ceil(frame.length / attPayload) }, (_, index) => {
      const start = index * attPayload;
      const count = Math.min(attPayload, frame.length - start);
      return `<div class="fragment-chip" title="Bytes ${start}–${start + count - 1}"><strong>${index + 1}</strong><span>${count} B</span></div>`;
    }).join("");
    status.textContent = `0 / ${frame.length.toLocaleString()} B · waiting for SOF`;
  }

  function advance() {
    const end = Math.min(frame.length, offset + attPayload);
    buffer.set(frame.subarray(offset, end), offset);
    if (corrupt && offset === 0) buffer[30] ^= 1;
    strip.children[Math.floor(offset / attPayload)].classList.add("received");
    offset = end;
    progress.value = offset;
    const result = inspectBuffer(buffer.subarray(0, offset));
    const check = result.complete
      ? (result.valid ? "CRC32 valid · record delivered" : "CRC32 mismatch · record discarded")
      : (result.header ? "SOF and CRC16 valid · awaiting remainder" : "Invalid header");
    status.textContent = `${offset.toLocaleString()} / ${frame.length.toLocaleString()} B · ${check}`;
    if (offset === frame.length) {
      stop();
      step.disabled = true;
    }
  }
  play.addEventListener("click", () => {
    if (interval !== undefined) { stop(); return; }
    if (offset === frame.length) reset();
    advance();
    if (offset < frame.length) {
      play.textContent = "Pause";
      interval = setInterval(advance, 480);
    }
  });
  step.addEventListener("click", () => { stop(); advance(); });
  select.addEventListener("change", reset);
  host.querySelector("#fragment-reset").addEventListener("click", reset);
  host.querySelector("#fragment-corrupt").addEventListener("change", reset);
  reset();
  return stop;
}

export function renderConnectivity(host) {
  host.innerHTML = `
  <section class="connect-card" aria-labelledby="link-heading">
    <h2 id="link-heading">Bluetooth LE 5.0 Architecture</h2>
    <p>One strap radio serves two GATT families. The observed firmware allowed unbonded Heart Rate subscriptions with HR broadcast available; access to the proprietary service required a bond.</p>
    ${architecture()}
    <p class="muted">Strap proprietary UUID suffix <code>-cce1-4033-93ce-002d5875f58a</code>.</p>
  </section>
  <section class="connect-card" aria-labelledby="frame-heading">
    <div class="workbench-heading"><h2 id="frame-heading">Format-1 Frame Explorer</h2><label class="control-label">Frame <select id="frame-select"></select></label></div>
    <p id="frame-origin"></p><p id="frame-size" class="mono gold"></p>
    <div id="frame-bytes" class="frame-bytes" role="group" aria-label="Frame bytes by offset"></div>
    <div id="frame-field" class="frame-detail"></div>
  </section>
  <section class="connect-card" aria-labelledby="fragment-heading">
    <div class="workbench-heading"><h2 id="fragment-heading">MTU 247 · Fragmentation &amp; Reassembly</h2>
      <label class="control-label">Record <select id="fragment-select"><option value="21">R21 IMU · 1,244 B</option><option value="20">R20 Optical · 2,140 B</option></select></label>
    </div>
    <p>At an ATT MTU of 247, a notification on <code>fd4b0005</code> carries up to 244 value bytes after the opcode and handle. This playback fills each notification except the last. Starting with the first fragment shown here, the receiver checks SOF, CRC16 and length, accumulates the bytes, and checks CRC32 before delivery.</p>
    <div id="fragment-strip" class="fragment-strip" aria-label="ATT notification sizes"></div>
    <progress id="fragment-progress" aria-label="Bytes reassembled"></progress>
    <p id="fragment-status" class="mono gold" role="status"></p>
    <div class="workbench-controls">
      <button id="fragment-play" class="pill-btn active">Play</button><button id="fragment-step" class="pill-btn">Next Notification</button><button id="fragment-reset" class="pill-btn">Reset</button>
      <label class="control-label"><input type="checkbox" id="fragment-corrupt"> Flip a payload bit</label>
    </div>
  </section>
  <section class="connect-card" aria-labelledby="guide-heading">
    <h2 id="guide-heading">Pairing, Offline History &amp; the PowerPack</h2>
    <dl class="connection-guide">
      <div><dt>Bonding &amp; host ownership</dt><dd>A pulsing blue strap LED indicates pairing readiness. The observed flow uses OS-managed Just Works bonding without a passkey. Treat the proprietary strap session as single-host and disconnect the phone session before switching to a Mac or Pi. Standard HR broadcast is a separate service.</dd></div>
      <div><dt>Firmware &amp; authorization</dt><dd><code>50.38.1.0</code> was observed on WG50_r52 with the existing bonded workflow. The versioned protocol baseline is <code>50.42.1.0</code> and documents certificate-backed device authorization. Treat the reported <code>50.43+</code> certificate-gating cutoff as unverified across builds and device states. A BLE bond and device authorization are distinct.</dd></div>
      <div><dt>Up to 14 days offline</dt><dd>The strap keeps history in local storage while away from a host. On reconnection a collector can resume an offload, persist each chunk, then acknowledge it. WHOOP advertises up to 14 days of local data; retention of every optional raw stream is unverified.</dd></div>
      <div><dt>PowerPack dual radio</dt><dd>WB50 transmits inductive power at 13.56 MHz. WS50 (MG) has a separate 13.56 MHz NFC filing; WG50 lists BLE. The pack uses its own 2.4 GHz BLE service <code>11500001-6215-11ee-8c99-0242ac120002</code>. The observed <code>11500007</code> notifications carried Memfault MDS CBOR.</dd></div>
      <div><dt>Continuous access via Mac or Pi</dt><dd>Keep a powered collector within BLE range. It maintains the supported device connection and stores data locally. Join the collector and remote client to the same Tailscale network and expose the collector’s authorized read-only endpoint to selected clients. BLE stays local; the remote client reads over the tailnet. Access depends on the collector, device range and connectivity.</dd></div>
    </dl>
  </section>`;
  renderFrameExplorer(host);
  return renderFragments(host);
}
