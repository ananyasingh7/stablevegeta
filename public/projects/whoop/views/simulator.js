const modes = {
  tap: {
    name: "Double-Tap Strap",
    axis: "Z acceleration · illustrative g",
    time: "Gesture sequence · slowed",
    steps: [
      [0, "Finger approaches", "A fingertip moves toward the top housing. The shell transfers each short impact to the board and its accelerometer.", "Housing", "U3 / ICM-45686"],
      [0.14, "Tap 1", "The first impact sends a brief Z-axis shock above the example APEX threshold.", "Housing", "U3 / ICM-45686", "U3"],
      [0.29, "Quiet window", "The chassis settles. A gap between shocks lets the motion detector distinguish a pair of taps from a single jolt.", "U3 / APEX", "Quiet window", "U3"],
      [0.48, "Tap 2", "A second shock crosses the threshold within the example gesture window. The APEX engine can flag the pair.", "Housing", "U3 / ICM-45686", "U3"],
      [0.57, "Interrupt and readout", "A short interrupt alerts the MCU, which can read the gesture over the IMU bus. SPI3_IMU and INT1_TAP are reconstructed labels.", "U3 / ICM-45686", "U1 / Apollo4 Blue", "U1", "NET_SPI_IMU", true],
      [0.71, "Status lightpipe", "The MCU directs the modeled TI LED driver to flash the top lightpipe for battery feedback.", "U1 / Apollo4 Blue", "U10 / status LED", "U10", "NET_I2C_LED"],
      [0.83, "BLE notification", "The antenna transmits to a subscribed host. The payload is Packet 48, Event 14 (DOUBLE_TAP), on fd4b0004.", "U1 / Apollo4 Blue", "ANT1 / Event 14", "ANT1", "NET_BLE_RF", true, "48 / 14  DOUBLE_TAP"],
    ],
  },
  haptic: {
    name: "Fire Silent Haptic Buzz",
    axis: "Differential AC drive · normalized",
    time: "Illustrative drive · 0–90 ms",
    steps: [
      [0, "Command arrives", "The strap antenna receives BLE Cmd 19 (RUN_HAPTIC_PATTERN_MAVERICK). The packet carries a requested pattern.", "ANT1 / BLE", "U1 / Apollo4 Blue", "U1", "NET_BLE_RF", false, "CMD 19"],
      [0.18, "Driver request", "The MCU asks the DRV2625 to play a pattern. The driver can track the actuator’s mechanical resonance.", "U1 / Apollo4 Blue", "U5 / DRV2625", "U5", "NET_I2C_HAP"],
      [0.33, "Resonant drive", "An alternating drive near the modeled 180 Hz resonance pushes the spring-mounted mass back and forth. Reaction force vibrates the chassis.", "U5 / DRV2625", "M1 / LRA", "M1", "NET_LRA_DRV", false, "EVENT 60  HAPTICS_FIRED"],
      [0.72, "Active braking", "The driver applies an opposing drive to remove energy faster than natural ring-down. The exact drive frequency and event timing are illustrative.", "U5 / braking", "M1 / settling", "M1", "NET_LRA_DRV", false, "EVENT 60  HAPTICS_FIRED"],
      [0.87, "Completion event", "The actuator is at rest in the model. A termination notification identifies the end of haptics at the protocol level.", "U1 / Apollo4 Blue", "ANT1 / Event 100", "ANT1", "NET_BLE_RF", true, "EVENT 100  HAPTICS_TERMINATED"],
    ],
  },
  optical: {
    name: "Optical Heartbeat (PPG)",
    axis: "Photodiode ADC counts · normalized",
    time: "Illustrative pulse windows · slowed",
    steps: [
      [0, "Illuminate tissue", "The underside flashes green, red and infrared in slowed succession. Real optical integrations are on a microsecond scale. IR is shown in false color.", "LED array", "Tissue / photodiodes", "LED_ARR", "NET_OPT_LEDS", true],
      [0.28, "Sample reflected light", "Changing blood volume modulates reflected intensity. The MAX86176 integrates photodiode charge and quantizes it with a 20-bit optical ADC.", "Photodiodes", "U2 / MAX86176", "U2", "NET_OPT_LEDS", true],
      [0.56, "Estimate motion artifact", "A wrist movement perturbs the optical signal. The simulation uses ICM-45686 motion as a reference to subtract a correlated component.", "U3 / ICM-45686", "U1 / motion reference", "U3", "NET_SPI_IMU", true],
      [0.76, "Recover the pulse", "The corrected trace reveals a cleaner pulse shape. The processing here illustrates the principle using synthetic data.", "U2 / sampled PPG", "U1 / corrected wave", "U1", "NET_SPI_PPG", true],
    ],
  },
  charge: {
    name: "Wireless Charge (PowerPack Slide-On)",
    axis: "Energy path · normalized",
    time: "Coupling and charging · slowed",
    steps: [
      [0, "Slide the pack into place", "The PowerPack moves over the housing. Bringing the coils face-to-face improves magnetic coupling.", "WB50 PowerPack", "Strap enclosure"],
      [0.24, "Couple the magnetic field", "The pack drives a 13.56 MHz field. Changing flux through the strap’s planar copper coil induces an alternating voltage.", "WB50 transmitter", "Planar receive coil", "ANT1", "NET_WPT"],
      [0.45, "Rectify the waveform", "The reconstruction shows the rectification and charging path in the MPS PMIC block. Rectification and regulation convert the coil’s alternating signal into a usable DC supply.", "Planar receive coil", "U8 / MPS power path", "U8", "NET_WPT"],
      [0.63, "Charge and gauge the cell", "Charging current flows to the Li-Po cell. The LC709205F monitors battery state so the MCU can report charge level.", "Li-Po cell", "U9 / LC709205F", "U9", "NET_VBAT"],
      [0.82, "Report charging state", "The firmware reports Packet 48, Event 7 (CHARGING_ON). The pack’s own BLE connection is separate from the inductive power link.", "U1 / Apollo4 Blue", "ANT1 / Event 7", "ANT1", "NET_BLE_RF", true, "48 / 7  CHARGING_ON"],
    ],
  },
};

const traces = {
  tap: [[0.69, "Z shock"]],
  haptic: [[0.69, "AC drive"]],
  optical: [[0.38, "Raw optical + motion"], [0.69, "Motion-corrected PPG"]],
  charge: [[0.38, "Coil AC"], [0.69, "Rectified / regulated DC"]],
};
const clamp = (n) => Math.max(0, Math.min(1, n));
const peak = (x, center, width) => Math.exp(-(((x - center) / width) ** 2));
const pulseWave = (t) => {
  const beat = (t * 2.65 + 0.02) % 1;
  return 0.88 * peak(beat, 0.19, 0.115) + 0.24 * peak(beat, 0.46, 0.09);
};
const motionWave = (t) => 0.44 * peak(t, 0.59, 0.25) * Math.sin(t * 48);
const opticalRaw = (t) => clamp(0.25 + pulseWave(t) * 0.49 + motionWave(t));

function signal(mode, line, t) {
  if (mode === "tap") return 0.18 + 0.74 * (peak(t, 0.17, 0.012) + peak(t, 0.508, 0.014)) - 0.14 * (peak(t, 0.19, 0.009) + peak(t, 0.53, 0.011));
  if (mode === "haptic") {
    if (t < 0.33 || t > 0.87) return 0.5;
    const amplitude = t < 0.72 ? 0.36 * clamp((t - 0.33) / 0.055) : -0.29 * (1 - clamp((t - 0.72) / 0.15));
    return 0.5 + amplitude * Math.sin((t - 0.33) * 0.09 * 180 * 2 * Math.PI);
  }
  if (mode === "optical") return line === 0 ? opticalRaw(t) : 0.25 + pulseWave(t) * 0.49;
  if (line === 0) return 0.5 + 0.38 * clamp((t - 0.24) / 0.12) * Math.sin(t * 170);
  return t < 0.45 ? 0.07 : 0.07 + 0.65 * clamp((t - 0.45) / 0.18);
}

function chartMarkup(mode) {
  const plot = modes[mode];
  return `<figure class="physics-plot">
    <figcaption><span>${plot.axis}</span><span>${plot.time}</span></figcaption>
    <svg viewBox="0 0 480 110" role="img" aria-label="${plot.axis}. ${traces[mode].map(([, label]) => label).join(" and ")}.">
      <path class="plot-grid" d="M0 22H480 M0 45H480 M0 68H480 M0 91H480 M80 12V96 M160 12V96 M240 12V96 M320 12V96 M400 12V96"/>
      ${mode === "tap" ? '<path class="plot-threshold" d="M0 47H480"/><text x="270" y="42">Example APEX threshold</text><text x="64" y="108">Tap 1</text><text x="137" y="108">Quiet window</text><text x="225" y="108">Tap 2</text>' : ""}
      ${mode === "haptic" ? '<text x="165" y="108">180 Hz example</text><text x="347" y="108">Active braking</text>' : ""}
      ${traces[mode].map(([, label], i) => `<path data-wave="${i}" class="plot-wave wave-${i}"><title>${label}</title></path>`).join("")}
      <g data-samples></g><path data-cursor class="plot-cursor"/>
    </svg>
    <div class="plot-caption">${traces[mode].map(([, label], i) => `<span class="wave-${i}">${label}</span>`).join("")}<output data-adc></output></div>
  </figure>`;
}

export function createSimulator(drawer, { onUpdate, onClose, onOpen }) {
  let mode = "tap";
  let position = 0;
  let request = 0;
  let previous = 0;
  let lastStep = -1;
  let chart;
  let route;
  let waveform;
  let sampleGroup;
  let adc;
  let stepButtons;
  let events;
  const duration = 7600;
  const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
  let launcher;
  const selector = drawer.querySelector("#physics-mode");
  const play = drawer.querySelector("#physics-play");
  const scrub = drawer.querySelector("#physics-scrub");
  const stage = drawer.querySelector("#physics-stage");
  const heading = drawer.querySelector("#physics-heading");

  selector.replaceChildren(...Object.entries(modes).map(([key, value]) => new Option(value.name, key)));

  function draw() {
    const { steps } = modes[mode];
    const index = steps.findLastIndex(([start]) => position >= start);
    const [start, title, text, from, to, component, net, reverse, event] = steps[index];
    const phase = clamp((position - start) / ((steps[index + 1]?.[0] ?? 1) - start));
    if (lastStep !== index) {
      lastStep = index;
      stage.querySelector("[data-step-title]").textContent = title;
      stage.querySelector("[data-step-text]").textContent = text;
      route.querySelector("[data-from]").textContent = from;
      route.querySelector("[data-to]").textContent = to;
      stepButtons.forEach((button, i) => button.setAttribute("aria-current", i === index ? "step" : "false"));
      events.textContent = event || " ";
    }
    route.querySelector("[data-pulse]").style.left = `${phase * 100}%`;
    const end = Math.round(position * 480);
    waveform.forEach((path, i) => {
      if (mode === "optical" && i === 1 && position < 0.76) { path.removeAttribute("d"); return; }
      let d = "";
      for (let x = 0; x <= end; x += 2) {
        d += `${x === 0 ? "M" : "L"}${x} ${(94 - 80 * signal(mode, i, x / 480)).toFixed(1)}`;
      }
      path.setAttribute("d", d);
    });
    chart.querySelector("[data-cursor]").setAttribute("d", `M${end} 10V95`);
    if (mode === "optical") {
      const samples = Math.floor(position * 48);
      if (sampleGroup.childElementCount !== samples || !adc.value) {
        sampleGroup.innerHTML = Array.from({ length: samples }, (_, i) => {
          const time = (i + 1) / 48;
          const count = Math.round(opticalRaw(time) * 1048575);
          return `<circle cx="${time * 480}" cy="${94 - 80 * count / 1048575}" r="2.1"/>`;
        }).join("");
        adc.value = `20-bit ADC · ${Math.round(opticalRaw(samples / 48) * 1048575).toLocaleString()} counts`;
      }
    }
    scrub.value = Math.round(position * 1000);
    onUpdate({ mode, position, phase, component, net, reverse });
  }

  function configure() {
    lastStep = -1;
    stage.innerHTML = `
      <div class="physics-explanation">
        <div class="physics-route"><span data-from></span><span class="physics-wire" aria-hidden="true"><i data-pulse></i></span><span data-to></span></div>
        <strong data-step-title></strong>
        <p data-step-text></p>
        <output class="physics-event mono gold" data-events></output>
      </div>
      ${chartMarkup(mode)}
      <div class="physics-steps" role="group" aria-label="Simulation steps">
        ${modes[mode].steps.map(([, title], i) => `<button class="pill-btn" data-step="${i}">${title}</button>`).join("")}
      </div>`;
    chart = stage.querySelector(".physics-plot");
    waveform = [...chart.querySelectorAll("[data-wave]")];
    route = stage.querySelector(".physics-route");
    sampleGroup = chart.querySelector("[data-samples]");
    adc = chart.querySelector("[data-adc]");
    events = stage.querySelector("[data-events]");
    stepButtons = [...stage.querySelectorAll("[data-step]")];
    stepButtons.forEach((button, i) => button.addEventListener("click", () => {
      pause();
      position = modes[mode].steps[i][0] + (i === modes[mode].steps.length - 1 ? 0.06 : 0.03);
      draw();
    }));
    draw();
  }

  function pause() {
    cancelAnimationFrame(request);
    request = 0;
    play.textContent = position >= 1 ? "Replay" : "Play";
  }

  function tick(now) {
    if (previous) position = clamp(position + (now - previous) / duration);
    previous = now;
    draw();
    if (position < 1) request = requestAnimationFrame(tick);
    else pause();
  }

  function togglePlay() {
    if (request) { pause(); return; }
    if (motionPreference.matches) {
      const next = modes[mode].steps.find(([start]) => start > position);
      position = next ? next[0] + 0.03 : (position === 1 ? 0 : 1);
      draw();
      play.textContent = position === 1 ? "Replay" : "Next Step";
      return;
    }
    if (position >= 1) position = 0;
    previous = 0;
    play.textContent = "Pause";
    request = requestAnimationFrame(tick);
  }

  function close(restoreFocus = true) {
    if (drawer.hidden) return;
    pause();
    drawer.hidden = true;
    onClose();
    if (restoreFocus) launcher?.focus();
  }

  selector.addEventListener("change", () => {
    pause();
    mode = selector.value;
    position = 0;
    play.textContent = motionPreference.matches ? "Next Step" : "Play";
    onOpen(mode);
    configure();
  });
  drawer.querySelector("#physics-close").addEventListener("click", () => close());
  drawer.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  drawer.querySelector("#physics-reset").addEventListener("click", () => {
    position = 0;
    pause();
    draw();
  });
  play.addEventListener("click", togglePlay);
  scrub.addEventListener("input", () => {
    position = Number(scrub.value) / 1000;
    pause();
    draw();
  });

  return {
    open(button) {
      launcher = button;
      drawer.hidden = false;
      onOpen(mode);
      configure();
      play.textContent = motionPreference.matches ? "Next Step" : "Play";
      heading.focus();
    },
    close,
  };
}
