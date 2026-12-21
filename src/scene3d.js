/* ==========================================================================
   THREE.JS HD-2D ENGINE (LAZY LOADED)
   - Specimen 3D Pedestal + 3D Pokéball (Pokédex)
   - 3v3 HD-2D Battle Stadium with attacks, Pokéball switches, and faints (Arena)
   ========================================================================== */

const THREE_CDN_URL = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

let threePromise = null;

const loadThree = () => {
  if (!threePromise) {
    threePromise = import(THREE_CDN_URL);
  }
  return threePromise;
};

const TYPE_HEX = {
  normal: 0x9ca3af,
  fire: 0xea580c,
  water: 0x0284c7,
  electric: 0xca8a04,
  grass: 0x16a34a,
  ice: 0x0891b2,
  fighting: 0xdc2626,
  poison: 0x9333ea,
  ground: 0xb45309,
  flying: 0x3b82f6,
  psychic: 0xdb2777,
  bug: 0x65a30d,
  rock: 0x78716c,
  ghost: 0x6d28d9,
  dragon: 0x4f46e5,
  dark: 0x44403c,
  steel: 0x64748b,
  fairy: 0xec4899
};

const isDarkThemeActive = () => {
  const meta = document.querySelector('meta[name="color-scheme"]')?.content || 'light dark';
  if (meta === 'dark') return true;
  if (meta === 'light') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
};

const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const isWebGLAvailable = () => {
  try {
    const c = document.createElement('canvas');
    return Boolean(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
};

// Build a clean tactile 3D Pokéball (crimson top, warm ivory bottom, dark band, button)
const createPokeballGroup = (THREE, scale = 1) => {
  const group = new THREE.Group();

  const redMat = new THREE.MeshStandardMaterial({
    color: 0xc62828,
    roughness: 0.32,
    metalness: 0.08
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf6f3ec,
    roughness: 0.38,
    metalness: 0.05
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1e2024,
    roughness: 0.5,
    metalness: 0.15
  });

  const topGeo = new THREE.SphereGeometry(0.32, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2 - 0.05);
  const topMesh = new THREE.Mesh(topGeo, redMat);
  group.add(topMesh);

  const botGeo = new THREE.SphereGeometry(0.32, 28, 16, 0, Math.PI * 2, Math.PI / 2 + 0.05, Math.PI / 2 - 0.05);
  const botMesh = new THREE.Mesh(botGeo, whiteMat);
  group.add(botMesh);

  const coreGeo = new THREE.SphereGeometry(0.305, 24, 16);
  const coreMesh = new THREE.Mesh(coreGeo, darkMat);
  group.add(coreMesh);

  const ringGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.05, 20);
  const ringMesh = new THREE.Mesh(ringGeo, darkMat);
  ringMesh.rotation.x = Math.PI / 2;
  ringMesh.position.z = 0.295;
  group.add(ringMesh);

  const btnGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.065, 20);
  const btnMesh = new THREE.Mesh(btnGeo, whiteMat);
  btnMesh.rotation.x = Math.PI / 2;
  btnMesh.position.z = 0.302;
  group.add(btnMesh);

  group.scale.setScalar(scale);
  return group;
};

// Create soft radial contact shadow texture procedurally (zero external assets)
const createShadowTexture = (THREE) => {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(18, 19, 22, 0.34)');
  grad.addColorStop(0.55, 'rgba(18, 19, 22, 0.14)');
  grad.addColorStop(1, 'rgba(18, 19, 22, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
};

// Load CORS-safe artwork texture into a crisp HD-2D sprite plane
const applyArtworkToMesh = (THREE, loader, mesh, url) => {
  if (!url || !mesh) return;
  loader.load(
    url,
    (texture) => {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.minFilter = THREE.LinearFilter;
      texture.magFilter = THREE.LinearFilter;
      const oldMap = mesh.material.map;
      mesh.material.map = texture;
      mesh.material.opacity = 1;
      mesh.material.needsUpdate = true;
      if (oldMap && oldMap !== texture) oldMap.dispose();
    },
    undefined,
    () => {
      // Fail gracefully if texture is unreachable offline
    }
  );
};

// ==========================================================================
// 1. POKÉDEX SPECIMEN 3D PEDESTAL CONTROLLER
// ==========================================================================

class SpecimenPedestal3D {
  constructor(container) {
    this.container = container;
    this.THREE = null;
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.rig = null;
    this.spriteMesh = null;
    this.rimRing = null;
    this.pedestalTop = null;
    this.pokeball = null;
    this.loader = null;
    this.rafId = null;
    this.active = false;
    this.dragging = false;
    this.lastX = 0;
    this.lastY = 0;
    this.targetRotY = 0;
    this.targetRotX = 0.08;
    this.currentRotY = 0;
    this.currentRotX = 0.08;
    this.catchSpinTime = 0;
    this.clock = null;
    this.currentUrl = '';
    this.currentType = 'normal';
    this.resizeObserver = null;
  }

  async init() {
    if (this.renderer) return true;
    if (!isWebGLAvailable()) return false;

    const THREE = await loadThree();
    this.THREE = THREE;
    this.clock = new THREE.Clock();
    this.loader = new THREE.TextureLoader();
    this.loader.setCrossOrigin('anonymous');

    this.scene = new THREE.Scene();

    const width = Math.max(240, this.container.clientWidth || 360);
    const height = Math.max(240, this.container.clientHeight || 280);

    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 50);
    this.camera.position.set(0, 1.35, 5.1);
    this.camera.lookAt(0, 0.35, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.className = 'stage-3d-canvas';
    this.renderer.domElement.setAttribute('aria-label', 'Visor 3D interactivo del Pokémon. Arrastra para girar.');
    this.renderer.domElement.setAttribute('role', 'img');

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    // Studio lighting
    const hemi = new THREE.HemisphereLight(0xfffdf9, 0x3b3834, 1.15);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.05);
    keyLight.position.set(3.5, 5.5, 4.5);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe5e0d5, 0.45);
    rimLight.position.set(-4, 3, -3.5);
    this.scene.add(rimLight);

    // Interactive rotating rig
    this.rig = new THREE.Group();
    this.scene.add(this.rig);

    // Tactile sculpted pedestal
    const baseMat = new THREE.MeshStandardMaterial({ color: 0xe6e0d4, roughness: 0.65, metalness: 0.08 });
    const topGeo = new THREE.CylinderGeometry(1.42, 1.56, 0.24, 48);
    this.pedestalTop = new THREE.Mesh(topGeo, baseMat);
    this.pedestalTop.position.y = -0.82;
    this.rig.add(this.pedestalTop);

    // Subtle accent bevel ring colored by primary type
    const ringGeo = new THREE.TorusGeometry(1.44, 0.032, 16, 64);
    const ringMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.38, metalness: 0.2 });
    this.rimRing = new THREE.Mesh(ringGeo, ringMat);
    this.rimRing.rotation.x = Math.PI / 2;
    this.rimRing.position.y = -0.7;
    this.rig.add(this.rimRing);

    // Soft contact shadow directly under the artwork
    const shadowGeo = new THREE.PlaneGeometry(2.1, 2.1);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: createShadowTexture(THREE),
      transparent: true,
      depthWrite: false
    });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = -0.69;
    this.rig.add(shadowMesh);

    // HD-2D Specimen Plane (faces viewer gently while orbiting on the pedestal)
    const spriteGeo = new THREE.PlaneGeometry(2.35, 2.35);
    const spriteMat = new THREE.MeshBasicMaterial({
      transparent: true,
      alphaTest: 0.05,
      side: THREE.DoubleSide
    });
    this.spriteMesh = new THREE.Mesh(spriteGeo, spriteMat);
    this.spriteMesh.position.set(0, 0.52, 0.02);
    this.rig.add(this.spriteMesh);

    // Miniature 3D Pokéball resting on the pedestal rim
    this.pokeball = createPokeballGroup(THREE, 0.68);
    this.pokeball.position.set(1.06, -0.49, 0.56);
    this.pokeball.rotation.y = -0.5;
    this.rig.add(this.pokeball);

    this.bindEvents();
    this.applyThemeColors();
    if (this.currentUrl) this.setSpecimen(this.currentUrl, this.currentType);

    return true;
  }

  bindEvents() {
    const dom = this.renderer.domElement;

    dom.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      dom.setPointerCapture(e.pointerId);
    });

    dom.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.targetRotY += dx * 0.012;
      this.targetRotX = Math.max(-0.22, Math.min(0.42, this.targetRotX + dy * 0.008));
    });

    const stopDrag = () => {
      this.dragging = false;
    };
    dom.addEventListener('pointerup', stopDrag);
    dom.addEventListener('pointercancel', stopDrag);
    dom.addEventListener('dblclick', () => {
      this.targetRotY = 0;
      this.targetRotX = 0.08;
    });

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.pauseLoop();
      else if (this.active) this.startLoop();
    });
  }

  handleResize() {
    if (!this.renderer || !this.camera || !this.active) return;
    const width = Math.max(200, this.container.clientWidth);
    const height = Math.max(240, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  applyThemeColors() {
    if (!this.pedestalTop) return;
    const dark = isDarkThemeActive();
    this.pedestalTop.material.color.setHex(dark ? 0x2a2e38 : 0xe4ded2);
  }

  setSpecimen(url, primaryType) {
    this.currentUrl = url;
    this.currentType = primaryType || 'normal';
    if (!this.THREE || !this.spriteMesh) return;

    const hex = TYPE_HEX[this.currentType] || TYPE_HEX.normal;
    if (this.rimRing) this.rimRing.material.color.setHex(hex);
    applyArtworkToMesh(this.THREE, this.loader, this.spriteMesh, url);
  }

  pulsePokeball() {
    if (!this.active) return;
    this.catchSpinTime = 0.85;
  }

  startLoop() {
    if (this.rafId) return;
    const animate = () => {
      if (!this.active || document.hidden) {
        this.rafId = null;
        return;
      }
      this.rafId = requestAnimationFrame(animate);

      const dt = Math.min(0.05, this.clock.getDelta());
      const elapsed = this.clock.elapsedTime;
      const reduced = prefersReducedMotion();

      if (!this.dragging && !reduced) {
        this.targetRotY += dt * 0.28;
      }

      this.currentRotY += (this.targetRotY - this.currentRotY) * 0.12;
      this.currentRotX += (this.targetRotX - this.currentRotX) * 0.12;

      this.rig.rotation.y = this.currentRotY;
      this.rig.rotation.x = this.currentRotX;

      if (!reduced) {
        this.spriteMesh.position.y = 0.52 + Math.sin(elapsed * 2.1) * 0.045;
      } else {
        this.spriteMesh.position.y = 0.52;
      }

      // Catch animation on the miniature 3D Pokéball
      if (this.catchSpinTime > 0 && !reduced) {
        this.catchSpinTime = Math.max(0, this.catchSpinTime - dt);
        const progress = 1 - this.catchSpinTime / 0.85;
        this.pokeball.position.y = -0.49 + Math.sin(progress * Math.PI) * 0.42;
        this.pokeball.rotation.y = -0.5 + progress * Math.PI * 4;
      } else {
        this.pokeball.position.y = -0.49;
      }

      this.applyThemeColors();
      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(animate);
  }

  pauseLoop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  async show(url, primaryType) {
    this.currentUrl = url;
    this.currentType = primaryType;
    const ok = await this.init();
    if (!ok) return false;
    this.active = true;
    this.handleResize();
    this.setSpecimen(url, primaryType);
    this.startLoop();
    return true;
  }

  hide() {
    this.active = false;
    this.pauseLoop();
  }
}

// ==========================================================================
// 2. ARENA 3V3 HD-2D BATTLE STADIUM CONTROLLER
// ==========================================================================

class ArenaStadium3D {
  constructor(container) {
    this.container = container;
    this.THREE = null;
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.loader = null;
    this.clock = null;
    this.rafId = null;
    this.active = false;

    this.floorMesh = null;
    this.padA = null;
    this.padB = null;
    this.fighterA = null;
    this.fighterB = null;
    this.projectile = null;
    this.switchBall = null;

    this.stateA = { pos: null, shake: 0, lunge: 0, fainted: false };
    this.stateB = { pos: null, shake: 0, lunge: 0, fainted: false };
    this.projAnim = null;
    this.ballAnim = null;
    this.camOffset = { x: 0, y: 0 };
    this.dragging = false;
    this.lastX = 0;
    this.resizeObserver = null;
  }

  async init() {
    if (this.renderer) return true;
    if (!isWebGLAvailable()) return false;

    const THREE = await loadThree();
    this.THREE = THREE;
    this.clock = new THREE.Clock();
    this.loader = new THREE.TextureLoader();
    this.loader.setCrossOrigin('anonymous');

    this.scene = new THREE.Scene();

    const width = Math.max(280, this.container.clientWidth || 720);
    const height = Math.max(220, this.container.clientHeight || 260);

    this.camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 60);
    this.camera.position.set(0.15, 2.35, 7.2);
    this.camera.lookAt(0, 0.45, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.className = 'stage-3d-canvas';
    this.renderer.domElement.setAttribute('aria-label', 'Estadio 3D del combate 3v3');
    this.renderer.domElement.setAttribute('role', 'img');

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    // Clean studio lights
    this.scene.add(new THREE.HemisphereLight(0xfffdf9, 0x3b3834, 1.15));
    const dir = new THREE.DirectionalLight(0xffffff, 1.0);
    dir.position.set(4, 6, 5);
    this.scene.add(dir);

    // Tabletop arena stage floor
    const floorGeo = new THREE.CylinderGeometry(4.6, 4.85, 0.24, 56);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xe6e0d4, roughness: 0.72, metalness: 0.05 });
    this.floorMesh = new THREE.Mesh(floorGeo, floorMat);
    this.floorMesh.position.y = -0.68;
    this.scene.add(this.floorMesh);

    // Center dividing court line
    const lineGeo = new THREE.PlaneGeometry(0.05, 5.2);
    const lineMat = new THREE.MeshBasicMaterial({ color: 0x8f887d, transparent: true, opacity: 0.35 });
    const centerLine = new THREE.Mesh(lineGeo, lineMat);
    centerLine.rotation.x = -Math.PI / 2;
    centerLine.position.y = -0.55;
    this.scene.add(centerLine);

    // Player Pad (front-left) & CPU Pad (back-right)
    const padGeo = new THREE.CylinderGeometry(1.18, 1.26, 0.08, 40);
    const padMatA = new THREE.MeshStandardMaterial({ color: 0xd9d2c5, roughness: 0.6 });
    const padMatB = new THREE.MeshStandardMaterial({ color: 0xd9d2c5, roughness: 0.6 });
    this.padA = new THREE.Mesh(padGeo, padMatA);
    this.padA.position.set(-1.95, -0.53, 0.65);
    this.scene.add(this.padA);

    this.padB = new THREE.Mesh(padGeo, padMatB);
    this.padB.position.set(1.95, -0.53, -0.65);
    this.scene.add(this.padB);

    // Subtle colored side rings on pads
    const ringGeo = new THREE.TorusGeometry(1.2, 0.028, 12, 48);
    const ringA = new THREE.Mesh(ringGeo, new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.4 }));
    ringA.rotation.x = Math.PI / 2;
    ringA.position.set(-1.95, -0.49, 0.65);
    this.scene.add(ringA);

    const ringB = new THREE.Mesh(ringGeo, new THREE.MeshStandardMaterial({ color: 0xc62828, roughness: 0.4 }));
    ringB.rotation.x = Math.PI / 2;
    ringB.position.set(1.95, -0.49, -0.65);
    this.scene.add(ringB);

    // Shadows under both fighters
    const shadowTex = createShadowTexture(THREE);
    const makeShadow = (x, z) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(1.85, 1.85),
        new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, -0.48, z);
      this.scene.add(m);
    };
    makeShadow(-1.95, 0.65);
    makeShadow(1.95, -0.65);

    // HD-2D Fighter planes
    const makeFighter = (x, z) => {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(2.05, 2.05),
        new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.05, side: THREE.DoubleSide })
      );
      mesh.position.set(x, 0.56, z);
      this.scene.add(mesh);
      return mesh;
    };

    this.stateA.pos = new THREE.Vector3(-1.95, 0.56, 0.65);
    this.stateB.pos = new THREE.Vector3(1.95, 0.56, -0.65);
    this.fighterA = makeFighter(-1.95, 0.65);
    this.fighterB = makeFighter(1.95, -0.65);

    // Elemental attack projectile sphere
    const projGeo = new THREE.SphereGeometry(0.24, 20, 16);
    const projMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.25, metalness: 0.1 });
    this.projectile = new THREE.Mesh(projGeo, projMat);
    this.projectile.visible = false;
    this.scene.add(this.projectile);

    // Tactical switch 3D Pokéball
    this.switchBall = createPokeballGroup(THREE, 0.78);
    this.switchBall.visible = false;
    this.scene.add(this.switchBall);

    // Gentle camera pan on pointer drag
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.lastX = e.clientX;
      dom.setPointerCapture(e.pointerId);
    });
    dom.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      this.lastX = e.clientX;
      this.camOffset.x = Math.max(-1.6, Math.min(1.6, this.camOffset.x + dx * 0.01));
    });
    const endDrag = () => { this.dragging = false; };
    dom.addEventListener('pointerup', endDrag);
    dom.addEventListener('pointercancel', endDrag);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.pauseLoop();
      else if (this.active) this.startLoop();
    });

    this.applyThemeColors();
    return true;
  }

  handleResize() {
    if (!this.renderer || !this.camera || !this.active) return;
    const width = Math.max(240, this.container.clientWidth);
    const height = Math.max(220, this.container.clientHeight);
    const aspect = width / height;
    this.camera.aspect = aspect;
    // Pull camera back on narrow viewports so both fighters stay comfortably inside the frame
    const narrowFactor = Math.max(0, 2.05 - aspect);
    this.camera.position.z = 7.2 + narrowFactor * 4.5;
    this.camera.position.y = 2.35 + narrowFactor * 0.85;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  applyThemeColors() {
    if (!this.floorMesh) return;
    const dark = isDarkThemeActive();
    this.floorMesh.material.color.setHex(dark ? 0x1e2128 : 0xe9e3d7);
    this.padA.material.color.setHex(dark ? 0x2a2e38 : 0xdcd5c7);
    this.padB.material.color.setHex(dark ? 0x2a2e38 : 0xdcd5c7);
  }

  setFighters(urlA, urlB) {
    if (!this.THREE) return;
    this.stateA.fainted = false;
    this.stateB.fainted = false;
    this.fighterA.scale.setScalar(1);
    this.fighterB.scale.setScalar(1);
    applyArtworkToMesh(this.THREE, this.loader, this.fighterA, urlA);
    applyArtworkToMesh(this.THREE, this.loader, this.fighterB, urlB);
  }

  triggerAttack(attackerSide, moveType, mult) {
    if (!this.active || !this.THREE || prefersReducedMotion()) return;
    const fromA = attackerSide === 'player';
    const atkState = fromA ? this.stateA : this.stateB;
    const defState = fromA ? this.stateB : this.stateA;

    atkState.lunge = 1.0;
    const start = fromA ? this.stateA.pos.clone() : this.stateB.pos.clone();
    const end = fromA ? this.stateB.pos.clone() : this.stateA.pos.clone();

    this.projectile.material.color.setHex(TYPE_HEX[moveType] || TYPE_HEX.normal);
    this.projectile.visible = true;
    this.projAnim = {
      start,
      end,
      t: 0,
      duration: 0.42,
      onHit: () => {
        if (mult > 0) defState.shake = mult >= 2 ? 0.55 : 0.35;
      }
    };
  }

  triggerSwitch(team, newSpriteUrl) {
    if (!this.active || !this.THREE) return;
    const isA = team === 'A';
    const mesh = isA ? this.fighterA : this.fighterB;
    const state = isA ? this.stateA : this.stateB;
    state.fainted = false;
    mesh.scale.setScalar(1);

    if (prefersReducedMotion()) {
      applyArtworkToMesh(this.THREE, this.loader, mesh, newSpriteUrl);
      return;
    }

    const targetPos = state.pos.clone();
    const startPos = targetPos.clone().add(new this.THREE.Vector3(isA ? -1.4 : 1.4, 1.5, 1.1));
    this.switchBall.visible = true;
    this.ballAnim = {
      start: startPos,
      end: new this.THREE.Vector3(targetPos.x, -0.15, targetPos.z),
      t: 0,
      duration: 0.45,
      onLand: () => {
        applyArtworkToMesh(this.THREE, this.loader, mesh, newSpriteUrl);
      }
    };
  }

  triggerFaint(team) {
    const state = team === 'A' ? this.stateA : this.stateB;
    state.fainted = true;
  }

  startLoop() {
    if (this.rafId) return;
    const animate = () => {
      if (!this.active || document.hidden) {
        this.rafId = null;
        return;
      }
      this.rafId = requestAnimationFrame(animate);

      const dt = Math.min(0.05, this.clock.getDelta());
      const elapsed = this.clock.elapsedTime;
      const reduced = prefersReducedMotion();

      // Smooth camera framing
      const idleSway = reduced ? 0 : Math.sin(elapsed * 0.55) * 0.18;
      this.camera.position.x += (0.15 + this.camOffset.x + idleSway - this.camera.position.x) * 0.08;
      this.camera.lookAt(0, 0.42, 0);

      // Update fighters (idle bob, lunge, hit shake, faint)
      const updateFighter = (mesh, state, dirSign, phase) => {
        let x = state.pos.x;
        let y = state.pos.y + (reduced ? 0 : Math.sin(elapsed * 2.2 + phase) * 0.04);
        let z = state.pos.z;

        if (state.lunge > 0) {
          state.lunge = Math.max(0, state.lunge - dt * 3.4);
          const push = Math.sin(state.lunge * Math.PI) * 0.45;
          x += dirSign * push;
          z -= dirSign * push * 0.35;
        }

        if (state.shake > 0) {
          state.shake = Math.max(0, state.shake - dt);
          x += Math.sin(elapsed * 55) * state.shake * 0.25;
        }

        if (state.fainted) {
          y -= 0.48;
          mesh.scale.lerp(new this.THREE.Vector3(0.01, 0.01, 0.01), 0.16);
        }

        mesh.position.set(x, y, z);
        mesh.lookAt(this.camera.position.x, y, this.camera.position.z);
      };

      updateFighter(this.fighterA, this.stateA, 1, 0);
      updateFighter(this.fighterB, this.stateB, -1, 1.5);

      // Update elemental attack projectile
      if (this.projAnim) {
        this.projAnim.t += dt / this.projAnim.duration;
        const p = Math.min(1, this.projAnim.t);
        this.projectile.position.lerpVectors(this.projAnim.start, this.projAnim.end, p);
        this.projectile.position.y += Math.sin(p * Math.PI) * 0.6;
        if (p >= 1) {
          this.projectile.visible = false;
          const cb = this.projAnim.onHit;
          this.projAnim = null;
          if (cb) cb();
        }
      }

      // Update Pokéball switch arc
      if (this.ballAnim) {
        this.ballAnim.t += dt / this.ballAnim.duration;
        const p = Math.min(1, this.ballAnim.t);
        this.switchBall.position.lerpVectors(this.ballAnim.start, this.ballAnim.end, p);
        this.switchBall.position.y += Math.sin(p * Math.PI) * 0.9;
        this.switchBall.rotation.z = p * Math.PI * 3;
        if (p >= 1) {
          this.switchBall.visible = false;
          const cb = this.ballAnim.onLand;
          this.ballAnim = null;
          if (cb) cb();
        }
      }

      this.applyThemeColors();
      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(animate);
  }

  pauseLoop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  async show(urlA, urlB) {
    const ok = await this.init();
    if (!ok) return false;
    this.active = true;
    this.handleResize();
    this.setFighters(urlA, urlB);
    this.startLoop();
    return true;
  }

  hide() {
    this.active = false;
    this.pauseLoop();
  }
}

// Public bridge for index.js and arena.js
let pedestalInstance = null;
let stadiumInstance = null;

window.Pokedex3D = {
  isWebGLAvailable,
  async showSpecimen(container, url, primaryType) {
    if (!pedestalInstance) pedestalInstance = new SpecimenPedestal3D(container);
    return pedestalInstance.show(url, primaryType);
  },
  updateSpecimen(url, primaryType) {
    if (pedestalInstance && pedestalInstance.active) {
      pedestalInstance.setSpecimen(url, primaryType);
    }
  },
  pulsePokeball() {
    if (pedestalInstance) pedestalInstance.pulsePokeball();
  },
  hideSpecimen() {
    if (pedestalInstance) pedestalInstance.hide();
  },

  async showArena(container, urlA, urlB) {
    if (!stadiumInstance) stadiumInstance = new ArenaStadium3D(container);
    return stadiumInstance.show(urlA, urlB);
  },
  updateArenaFighters(urlA, urlB) {
    if (stadiumInstance && stadiumInstance.active) {
      stadiumInstance.setFighters(urlA, urlB);
    }
  },
  triggerArenaAttack(side, moveType, mult) {
    if (stadiumInstance) stadiumInstance.triggerAttack(side, moveType, mult);
  },
  triggerArenaSwitch(team, newUrl) {
    if (stadiumInstance) stadiumInstance.triggerSwitch(team, newUrl);
  },
  triggerArenaFaint(team) {
    if (stadiumInstance) stadiumInstance.triggerFaint(team);
  },
  hideArena() {
    if (stadiumInstance) stadiumInstance.hide();
  }
};
