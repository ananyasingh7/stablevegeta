import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { COMPONENTS, SUBSYSTEMS } from "../data/hardware.js";

/**
 * Interactive 3D Exploded Hardware Assembly of the WHOOP 5.0 (WG50_r52)
 * Architectural reconstruction with illustrative geometry, placement and materials
 */
export class View3D {
  constructor(container, { onSelect }) {
    this.container = container;
    this.onSelect = onSelect;
    this.explodeAmount = 0.62;
    this.xray = true;
    this.opticalSim = true;
    this.selectedId = "U1";
    this.pickables = [];
    this.componentMeshes = new Map();
    this.layerGroups = [];
    this.ledMeshes = [];
    this.cameraTargetGoal = null;
    this.cameraPosGoal = null;

    this._initScene();
    this._buildAssembly();
    this._bindEvents();
    this.setExplode(this.explodeAmount);
    this.setXray(this.xray);
    this.selectComponent(this.selectedId);
    this._animate();
  }

  _initScene() {
    const w = this.container.clientWidth || 800;
    const h = this.container.clientHeight || 600;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f1114);

    this.camera = new THREE.PerspectiveCamera(36, w / h, 0.5, 400);
    this.camera.position.set(42, 34, 46);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 24;
    this.controls.maxDistance = 120;
    this.controls.target.set(0, 0, 0);

    // Studio hardware-bench lighting (cool key, warm gold rim, soft fill)
    const amb = new THREE.AmbientLight(0xdbe4f0, 0.72);
    this.scene.add(amb);

    const key = new THREE.DirectionalLight(0xffffff, 1.85);
    key.position.set(28, 52, 36);
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0x94a3b8, 0.75);
    fill.position.set(-34, 18, -28);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0xf6d28b, 0.55);
    rim.position.set(0, -30, 26);
    this.scene.add(rim);

    // Subtle engineering reference grid beneath stack
    const grid = new THREE.GridHelper(96, 24, 0x2a2f38, 0x1a1d23);
    grid.position.y = -18;
    this.scene.add(grid);

    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this._downPos = { x: 0, y: 0 };
  }

  _roundedRectShape(w, d, r) {
    const s = new THREE.Shape();
    const hw = w / 2;
    const hd = d / 2;
    s.moveTo(-hw + r, -hd);
    s.lineTo(hw - r, -hd);
    s.quadraticCurveTo(hw, -hd, hw, -hd + r);
    s.lineTo(hw, hd - r);
    s.quadraticCurveTo(hw, hd, hw - r, hd);
    s.lineTo(-hw + r, hd);
    s.quadraticCurveTo(-hw, hd, -hw, hd - r);
    s.lineTo(-hw, -hd + r);
    s.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
    return s;
  }

  _extrudeRounded(w, d, h, r, mat) {
    const shape = this._roundedRectShape(w, d, r);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: h,
      bevelEnabled: true,
      bevelThickness: Math.min(0.25, h * 0.2),
      bevelSize: Math.min(0.25, r * 0.25),
      bevelSegments: 3,
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, -h / 2, 0);
    return new THREE.Mesh(geo, mat);
  }

  _addLayer(name, baseY, explodeOffsetY) {
    const g = new THREE.Group();
    g.userData = { name, baseY, explodeOffsetY };
    this.root.add(g);
    this.layerGroups.push(g);
    return g;
  }

  _registerPickable(mesh, compId) {
    mesh.userData.compId = compId;
    this.pickables.push(mesh);
    if (!this.componentMeshes.has(compId)) this.componentMeshes.set(compId, []);
    this.componentMeshes.get(compId).push(mesh);
  }

  _makeSilkscreenTexture(text, bgHex = "#14171c", fgHex = "#e2e8f0") {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = "rgba(212,168,83,0.45)";
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 240, 112);
    ctx.fillStyle = fgHex;
    ctx.font = "600 32px 'IBM Plex Mono', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 128, 66);
    // Pin-1 dot
    ctx.fillStyle = "#d4a853";
    ctx.beginPath();
    ctx.arc(28, 28, 7, 0, Math.PI * 2);
    ctx.fill();
    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    return tex;
  }

  _buildAssembly() {
    // 1. Top Housing Shell (34.7 x 24.0 mm anodized matte chassis)
    const topShellLayer = this._addLayer("Top Housing & Lightpipe", 4.6, 13.0);
    this.shellMat = new THREE.MeshPhysicalMaterial({
      color: 0x242830,
      metalness: 0.42,
      roughness: 0.34,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const topShell = this._extrudeRounded(34.7, 24.0, 2.2, 4.2, this.shellMat);
    topShellLayer.add(topShell);
    this.topShellLayer = topShellLayer;

    // Subtle metallic clasp rails along left/right edges
    const railMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, metalness: 0.82, roughness: 0.25 });
    for (const sx of [-16.6, 16.6]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.0, 19.5), railMat);
      rail.position.set(sx, -0.2, 0);
      topShellLayer.add(rail);
    }

    // Status LED lightpipe on top edge
    const pipeMat = new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      emissive: 0x3b82f6,
      emissiveIntensity: 0.55,
      roughness: 0.2,
    });
    const lightPipe = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.5, 1.0), pipeMat);
    lightPipe.position.set(-2.5, 1.15, -9.8);
    topShellLayer.add(lightPipe);
    this.lightPipe = lightPipe;

    // 2. Modeled 13.56 MHz wireless power receive coil
    const coilLayer = this._addLayer("13.56 MHz WPT Receive Coil", 3.1, 8.8);
    this.coilLayer = coilLayer;
    const coilBacking = this._extrudeRounded(28.0, 18.0, 0.22, 2.8, new THREE.MeshStandardMaterial({
      color: 0x1b1e24,
      roughness: 0.85,
      metalness: 0.1,
    }));
    coilLayer.add(coilBacking);

    const copperMat = new THREE.MeshStandardMaterial({
      color: 0xd4844a,
      metalness: 0.88,
      roughness: 0.26,
    });
    for (let i = 0; i < 6; i++) {
      const rw = 24.5 - i * 1.5;
      const rd = 15.2 - i * 1.4;
      const outer = this._roundedRectShape(rw, rd, Math.max(0.8, 2.4 - i * 0.22));
      const hole = this._roundedRectShape(rw - 0.55, rd - 0.55, Math.max(0.5, 2.1 - i * 0.22));
      outer.holes.push(hole);
      const geo = new THREE.ExtrudeGeometry(outer, { depth: 0.14, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);
      const ring = new THREE.Mesh(geo, copperMat);
      ring.position.y = 0.13;
      this._registerPickable(ring, "ANT1");
      coilLayer.add(ring);
    }

    // 3. Li-Po Battery Cell (Silver aluminum-laminate pouch + Kapton insulation tab)
    const battLayer = this._addLayer("Li-Po Battery Cell", 1.6, 4.6);
    const pouchMat = new THREE.MeshStandardMaterial({
      color: 0xbec6d2,
      metalness: 0.68,
      roughness: 0.32,
    });
    const battCell = this._extrudeRounded(24.5, 16.5, 2.1, 1.4, pouchMat);
    battCell.position.x = -1.8;
    this.battCell = battCell;
    this.battCell.material.emissive.setHex(0xd4a853);
    battLayer.add(battCell);

    // Amber Kapton tape protection board collar
    const kaptonMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      metalness: 0.15,
      roughness: 0.35,
      transparent: true,
      opacity: 0.82,
    });
    const kapton = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.25, 16.2), kaptonMat);
    kapton.position.set(10.8, 0, 0);
    battLayer.add(kapton);

    // 4. Main Rigid PCB (WG50_r52) — Matte Dark Solder Mask + ENIG Gold Pads + 3D ICs
    const mainPcbLayer = this._addLayer("Main Rigid PCB (WG50_r52)", -0.3, 0.0);
    const pcbMat = new THREE.MeshStandardMaterial({
      color: 0x122620, // deep hardware solder mask green-graphite
      metalness: 0.18,
      roughness: 0.55,
    });
    const mainBoard = this._extrudeRounded(31.2, 20.6, 0.85, 2.6, pcbMat);
    mainPcbLayer.add(mainBoard);

    // Subtle ENIG gold ground border ring on main PCB
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4a853, metalness: 0.9, roughness: 0.22 });
    for (const [px, pz] of [[-13.8, -8.4], [13.8, -8.4], [-13.8, 8.4], [13.8, 8.4]]) {
      const via = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.92, 16), goldMat);
      via.position.set(px, 0, pz);
      mainPcbLayer.add(via);
    }

    // Place all Main PCB 3D Components
    for (const comp of COMPONENTS.filter((c) => c.board === "main")) {
      const p = comp.pos3d;
      const isBottom = comp.pcb.layer === "bottom";
      const yPos = isBottom ? -(0.45 + p.h / 2) : (0.45 + p.h / 2);

      let mesh;
      if (comp.id === "M1") {
        // Capsule and moving mass are modeled separately.
        const motorMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.86, roughness: 0.24 });
        motorMat.transparent = true;
        motorMat.opacity = 0.7;
        mesh = this._extrudeRounded(p.w, p.d, p.h, 1.2, motorMat);
        this.lraMass = this._extrudeRounded(p.w * 0.63, p.d * 0.50, p.h * 0.42, 0.6, goldMat);
        this.lraMass.position.y = p.h * 0.46;
        mesh.add(this.lraMass);
        this.motorMesh = mesh;
        this.motorX = p.x;
        // Copper solder tabs
        const tab = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.5, 0.3, 1.4), goldMat);
        tab.position.y = -p.h / 2 + 0.15;
        mesh.add(tab);
      } else if (comp.id === "ANT1") {
        // Ceramic 2.4 GHz BLE Chip Antenna on copper keepout
        const antMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, metalness: 0.2, roughness: 0.4 });
        mesh = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, p.d), antMat);
        const feed = new THREE.Mesh(new THREE.BoxGeometry(1.1, p.h + 0.05, p.d + 0.1), goldMat);
        feed.position.x = -p.w / 2 + 0.55;
        mesh.add(feed);
      } else {
        const tex = this._makeSilkscreenTexture(comp.ref);
        const sideMat = new THREE.MeshStandardMaterial({ color: 0x16181d, metalness: 0.25, roughness: 0.5 });
        const topMat = new THREE.MeshStandardMaterial({ map: tex, metalness: 0.2, roughness: 0.45 });
        mesh = new THREE.Mesh(
          new THREE.BoxGeometry(p.w, p.h, p.d),
          [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]
        );
        // ENIG perimeter solder pads underneath chip
        const padBase = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.35, 0.08, p.d + 0.35), goldMat);
        padBase.position.y = isBottom ? p.h / 2 : -p.h / 2;
        mesh.add(padBase);
      }

      mesh.position.set(p.x, yPos, p.z);
      if (comp.id === "ANT1") this.bleAntenna = mesh;
      this._registerPickable(mesh, comp.id);
      mainPcbLayer.add(mesh);
    }

    // 5. Polyimide FPC Flex Interconnect Ribbon
    const fpcLayer = this._addLayer("Rigid-to-Flex FPC Interconnect", -1.4, -3.8);
    const fpcMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.32, roughness: 0.42 });
    const fpcRibbon = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.16, 4.2), fpcMat);
    fpcRibbon.position.set(2.5, 0, 2.2);
    fpcLayer.add(fpcRibbon);
    // Gold FPC connector headers
    const connMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.5 });
    for (const cx of [-2.4, 7.4]) {
      const conn = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.55, 4.0), connMat);
      conn.position.set(cx, 0.2, 2.2);
      fpcLayer.add(conn);
    }

    // 6. Skin-Facing Optical & Thermal Flex PCB (MAX86176 + Multi-Wavelength LEDs + AS6221)
    const flexPcbLayer = this._addLayer("Optical & Thermal Flex PCB", -2.5, -7.8);
    const flexBoardMat = new THREE.MeshStandardMaterial({ color: 0x92400e, metalness: 0.25, roughness: 0.48 });
    const flexBoard = this._extrudeRounded(24.0, 14.5, 0.35, 2.2, flexBoardMat);
    flexPcbLayer.add(flexBoard);

    for (const comp of COMPONENTS.filter((c) => c.board === "flex")) {
      const p = comp.pos3d;
      if (comp.id === "LED_ARR") {
        // Optical Emitter + 4 Photodiode Cluster facing downward toward skin
        const cluster = new THREE.Group();
        cluster.position.set(p.x, -0.35, p.z);

        const leds = [
          { x: -1.3, z: -1.4, color: 0x22c55e, band: 0 },
          { x: -1.3, z:  1.4, color: 0x22c55e, band: 0 },
          { x:  0.0, z:  0.0, color: 0xef4444, band: 1 },
          { x:  1.3, z: -1.4, color: 0x991b1b, band: 2 },
          { x:  1.3, z:  1.4, color: 0x22c55e, band: 0 },
        ];
        for (const l of leds) {
          const mat = new THREE.MeshStandardMaterial({
            color: l.color,
            emissive: l.color,
            emissiveIntensity: 1.4,
            roughness: 0.2,
          });
          const die = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.38, 1.0), mat);
          die.position.set(l.x, 0, l.z);
          die.userData.band = l.band;
          this.ledMeshes.push(die);
          this._registerPickable(die, comp.id);
          cluster.add(die);
        }
        // 4 Silicon Photodiodes flanking the emitters
        const pdMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.15 });
        for (const [dx, dz] of [[-2.6, 0], [2.6, 0], [0, -2.5], [0, 2.5]]) {
          const pd = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.32, 1.2), pdMat);
          pd.position.set(dx, 0, dz);
          this._registerPickable(pd, comp.id);
          cluster.add(pd);
        }
        flexPcbLayer.add(cluster);
      } else {
        const tex = this._makeSilkscreenTexture(comp.ref, "#1a1e25", "#f8fafc");
        const sideMat = new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.3, roughness: 0.4 });
        const topMat = new THREE.MeshStandardMaterial({ map: tex, metalness: 0.25, roughness: 0.4 });
        const chip = new THREE.Mesh(
          new THREE.BoxGeometry(p.w, p.h, p.d),
          [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]
        );
        chip.position.set(p.x, 0.18 + p.h / 2, p.z);
        this._registerPickable(chip, comp.id);
        flexPcbLayer.add(chip);
      }
    }

    // 7. Bottom Optical Window & Baseplate
    const bottomLayer = this._addLayer("Optical Baseplate", -3.9, -12.2);
    const baseMat = new THREE.MeshPhysicalMaterial({
      color: 0x1b1f26,
      metalness: 0.3,
      roughness: 0.38,
      transparent: true,
      opacity: 0.72,
    });
    const basePlate = this._extrudeRounded(33.6, 22.8, 1.3, 4.0, baseMat);
    bottomLayer.add(basePlate);

    // Illustrative translucent optical window
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xd1fae5,
      transmission: 0.78,
      transparent: true,
      opacity: 0.52,
      roughness: 0.08,
      metalness: 0.05,
    });
    const optWindow = this._extrudeRounded(16.0, 11.0, 0.65, 2.6, glassMat);
    optWindow.position.set(-2.5, -0.5, 0);
    bottomLayer.add(optWindow);

    this._buildPhysicsEffects();

    // Selection wireframe halo (repositioned onto selected component)
    this.selectionBox = new THREE.BoxHelper(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)), 0xd4a853);
    this.selectionBox.visible = false;
    this.scene.add(this.selectionBox);
  }

  _bindEvents() {
    const dom = this.renderer.domElement;
    dom.addEventListener("pointerdown", (e) => {
      this._downPos = { x: e.clientX, y: e.clientY };
    });
    dom.addEventListener("pointerup", (e) => {
      const dist = Math.hypot(e.clientX - this._downPos.x, e.clientY - this._downPos.y);
      if (dist > 6) return; // drag orbit, not click
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.pickables, false);
      if (hits.length > 0 && hits[0].object.userData.compId) {
        const id = hits[0].object.userData.compId;
        this.selectComponent(id);
        this.onSelect?.(id);
      }
    });

    this._resizeObserver = new ResizeObserver(() => this.resize());
    this._resizeObserver.observe(this.container);
  }

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  setExplode(t) {
    this.explodeAmount = Math.max(0, Math.min(1, t));
    for (const g of this.layerGroups) {
      g.position.y = g.userData.baseY + g.userData.explodeOffsetY * this.explodeAmount;
    }
    this._updateSelectionBox();
  }

  setXray(enabled) {
    this.xray = enabled;
    this.shellMat.opacity = enabled ? 0.24 : 0.96;
    this.shellMat.depthWrite = !enabled;
  }

  setOpticalSim(enabled) {
    this.opticalSim = enabled;
  }

  setCameraPreset(preset) {
    const presets = {
      iso:       { pos: [42, 32, 46], target: [0, 0, 0] },
      top:       { pos: [0, 62, 0.1], target: [0, 0, 0] },
      underside: { pos: [16, -48, 34], target: [0, -4, 0] },
      side:      { pos: [0, 4, 58], target: [0, 0, 0] },
    };
    const p = presets[preset] || presets.iso;
    this.cameraPosGoal = new THREE.Vector3(...p.pos);
    this.cameraTargetGoal = new THREE.Vector3(...p.target);
  }

  selectComponent(id) {
    this.selectedId = id;
    this._updateSelectionBox();
  }

  _updateSelectionBox() {
    const list = this.componentMeshes.get(this.selectedId);
    if (!list || list.length === 0) {
      this.selectionBox.visible = false;
      return;
    }
    this.root.updateMatrixWorld(true);
    this.selectionBox.setFromObject(list[0]);
    this.selectionBox.visible = true;
  }

  _buildPhysicsEffects() {
    const gold = 0xd4a853;
    const ringGeometry = new THREE.RingGeometry(0.94, 1, 56);
    const ring = (parent, color) => {
      const mesh = new THREE.Mesh(ringGeometry, new THREE.MeshBasicMaterial({
        color, side: THREE.DoubleSide, transparent: true, depthWrite: false,
      }));
      mesh.visible = false;
      parent.add(mesh);
      return mesh;
    };
    this.impact = ring(this.topShellLayer, gold);
    this.impact.rotation.x = -Math.PI / 2;
    this.impact.position.set(3, 1.45, 2);

    const finger = new THREE.Group();
    const fingerMaterial = new THREE.MeshStandardMaterial({ color: 0xc39573, roughness: 0.82 });
    const fingerTip = new THREE.Mesh(new THREE.CapsuleGeometry(1.5, 6, 7, 14), fingerMaterial);
    finger.add(fingerTip);
    finger.rotation.z = -0.36;
    finger.visible = false;
    this.topShellLayer.add(finger);
    this.finger = finger;

    this.radioWaves = [ring(this.bleAntenna, gold), ring(this.bleAntenna, gold), ring(this.bleAntenna, gold)];
    this.fieldWaves = Array.from({ length: 4 }, () => {
      const wave = ring(this.coilLayer, gold);
      wave.rotation.x = -Math.PI / 2;
      return wave;
    });

    this.powerPack = new THREE.Group();
    const packMaterial = new THREE.MeshStandardMaterial({ color: 0x333941, metalness: 0.35, roughness: 0.45 });
    this.powerPack.add(this._extrudeRounded(30, 20, 3, 3, packMaterial));
    const txCoil = ring(this.powerPack, 0xc87d4b);
    txCoil.rotation.x = -Math.PI / 2;
    txCoil.position.y = -1.6;
    txCoil.scale.set(9, 6.5, 1);
    txCoil.visible = true;
    this.powerPack.visible = false;
    this.topShellLayer.add(this.powerPack);

    this.signalPulse = new THREE.Mesh(new THREE.SphereGeometry(0.6, 14, 10), new THREE.MeshBasicMaterial({ color: gold }));
    this.signalPulse.visible = false;
    this.root.add(this.signalPulse);
    this.pulseFrom = new THREE.Vector3();
    this.pulseTo = new THREE.Vector3();
  }

  setPhysics(frame) {
    this.physics = frame;
    const mode = frame?.mode;
    const p = frame?.position ?? 0;
    const clamp = (value) => Math.max(0, Math.min(1, value));
    const shock = p < 0.43 ? 0.17 : 0.508;
    const impactAge = (p - shock) / 0.105;
    this.finger.visible = mode === "tap" && p < 0.57;
    this.finger.position.set(1.3, 6.1 + 8 * clamp(Math.abs(p - shock) / 0.13), 2);
    this.impact.visible = mode === "tap" && impactAge >= 0 && impactAge < 1;
    this.impact.scale.setScalar(0.55 + clamp(impactAge) * 8);
    this.impact.material.opacity = (1 - clamp(impactAge)) * 0.95;
    this.lightPipe.material.emissiveIntensity = mode === "tap" && p >= 0.71
      ? 0.55 + 4.8 * (1 - clamp((p - 0.71) / 0.24)) : 0.55;
    this.lightPipe.material.emissive.setHex(mode === "tap" ? 0xd4a853 : 0x3b82f6);

    const buzz = mode === "haptic" && p >= 0.33 && p < 0.87;
    const envelope = buzz ? clamp((p - 0.33) / 0.035) * (1 - clamp((p - 0.72) / 0.15)) : 0;
    const swing = envelope * Math.sin(p * 194);
    this.lraMass.position.z = swing * 1.05;
    this.motorMesh.position.x = this.motorX + swing * 0.18;
    this.root.position.x = swing * 0.11;
    this.root.rotation.z = swing * 0.007;

    const opticalSlot = Math.floor(p * 21) % 3;
    const opticalFlash = (p * 21) % 1 < 0.36;
    if (mode) {
      for (const led of this.ledMeshes) {
        led.material.emissiveIntensity = mode === "optical" && p < 1 && opticalFlash && led.userData.band === opticalSlot ? 5.2 : 0.1;
      }
    }

    const radio = frame?.net === "NET_BLE_RF";
    this.radioWaves.forEach((wave, index) => {
      const flow = frame?.reverse ? (frame?.phase ?? 0) : 1 - (frame?.phase ?? 0);
      const cycle = (flow + index / 3) % 1;
      wave.visible = radio && p < 1;
      wave.position.set(0.6, 0.7 + cycle * 1.5, -0.6 - cycle * 5);
      wave.scale.setScalar(1 + cycle * 5.5);
      wave.material.opacity = (1 - cycle) * 0.84;
    });

    this.battCell.material.emissiveIntensity = mode === "charge" && p >= 0.63 ? 0.46 : 0;
    this.powerPack.visible = mode === "charge";
    this.powerPack.position.set(19 * (1 - clamp(p / 0.24)), 4.3, 0);
    this.fieldWaves.forEach((wave, index) => {
      const cycle = (p * 13 + index / this.fieldWaves.length) % 1;
      wave.visible = mode === "charge" && p >= 0.24 && p < 1;
      const gap = this.topShellLayer.position.y + this.powerPack.position.y - this.coilLayer.position.y;
      wave.position.y = (1 - cycle) * gap;
      wave.scale.set(6 + cycle * 6, 3.8 + cycle * 4.2, 1);
      wave.material.opacity = 0.78 * Math.sin(cycle * Math.PI);
    });

    const links = {
      NET_SPI_IMU: ["U1", "U3"],
      NET_I2C_LED: ["U1", "U10"],
      NET_BLE_RF: [this.bleAntenna, "U1"],
      NET_I2C_HAP: ["U1", "U5"],
      NET_LRA_DRV: ["U5", "M1"],
      NET_OPT_LEDS: ["U2", "LED_ARR"],
      NET_SPI_PPG: ["U1", "U2"],
      NET_WPT: [this.coilLayer, "U8"],
      NET_VBAT: ["U9", "U1"],
    };
    let link = links[frame?.net];
    if (mode === "charge" && p >= 0.63 && p < 0.82) link = ["U8", this.battCell];
    this.signalPulse.visible = Boolean(link && p < 1);
    if (link && p < 1) {
      const object = (endpoint) => typeof endpoint === "string" ? this.componentMeshes.get(endpoint)[0] : endpoint;
      const [from, to] = frame.reverse ? [link[1], link[0]] : link;
      this.root.updateMatrixWorld(true);
      this.root.worldToLocal(object(from).getWorldPosition(this.pulseFrom));
      this.root.worldToLocal(object(to).getWorldPosition(this.pulseTo));
      this.signalPulse.position.lerpVectors(this.pulseFrom, this.pulseTo, frame.phase);
      this.signalPulse.position.y += 0.8;
    }
  }

  _animate() {
    requestAnimationFrame(() => this._animate());

    if (!this.container.offsetWidth || !this.container.offsetHeight) return;

    // Smooth camera preset interpolation
    if (this.cameraPosGoal && this.cameraTargetGoal) {
      this.camera.position.lerp(this.cameraPosGoal, 0.1);
      this.controls.target.lerp(this.cameraTargetGoal, 0.1);
      if (this.camera.position.distanceTo(this.cameraPosGoal) < 0.25) {
        this.cameraPosGoal = null;
        this.cameraTargetGoal = null;
      }
    }

    // Illustrative pulsed optical glow at the assembly’s idle state.
    if (this.ledMeshes.length && !this.physics) {
      const t = performance.now() * 0.001;
      const beat = this.opticalSim
        ? 0.55 + 1.15 * Math.pow(Math.max(0, Math.sin(t * 3.4)), 6)
        : 0.08;
      for (const m of this.ledMeshes) {
        m.material.emissiveIntensity = beat;
      }
    }

    if (this.selectionBox.visible) {
      const list = this.componentMeshes.get(this.selectedId);
      if (list && list.length) this.selectionBox.setFromObject(list[0]);
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
