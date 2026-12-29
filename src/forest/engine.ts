import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { Tree } from "../data/trees";
import { forestRadius, SHAPES, spotFor, TONES, type Spot } from "./layout";
import { blobTexture, crownGeometries, grainTexture, ringsTexture, trunkGeometry } from "./models";

/** Arayüzün kapladığı kenarlar (px); kamera kalan boşluğu ortalar. */
export interface Insets {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface ForestEvents {
  onSelect(id: string | null): void;
  onHover(id: string | null): void;
  /** Etiketin ekrandaki yeri; ağaç yoksa null */
  onLabel(pos: { x: number; y: number } | null): void;
}

interface Item extends Spot {
  id: string;
  grow: number;
  goal: number;
  lift: number;
  delay: number;
  slot: number;
}

const BG = "#f3f0ea";
const DIM = 0.16;
const TAU = Math.PI * 2;
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export class Forest {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.5, 400);
  private controls: OrbitControls;
  private sun = new THREE.DirectionalLight("#fff1dc", 3.1);
  private slab = new THREE.Group();
  private crowns: THREE.InstancedMesh[] = [];
  private trunks!: THREE.InstancedMesh;
  private blobs!: THREE.InstancedMesh;
  private crownGeo = crownGeometries();
  private trunkGeo = trunkGeometry();
  private blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private wood: THREE.MeshStandardMaterial;
  private blobMat: THREE.MeshBasicMaterial;

  private items: Item[] = [];
  private byId = new Map<string, Item>();
  private slots: Item[][] = [];
  private selected: string | null = null;
  private hovered: string | null = null;
  private matches: Set<string> | null = null;

  private flight: { target: THREE.Vector3; pos: THREE.Vector3 } | null = null;
  private insets: Insets = { left: 0, right: 0, top: 0, bottom: 0 };
  private shift = new THREE.Vector2();
  private shiftGoal = new THREE.Vector2();
  private radius = 10;
  private slabScale = 0;

  private frame = 0;
  private last = 0;
  private dirty = true;
  private drifting: boolean;
  /** Açılıştaki yavaş dönüş sonsuza dek kare çizdirmesin. */
  private driftLeft = 40;
  private paused = false;
  private down: { x: number; y: number } | null = null;
  private observer: ResizeObserver;
  private abort = new AbortController();
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);

  constructor(private host: HTMLElement, private events: ForestEvents, private still: boolean) {
    this.drifting = !still;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    host.append(this.renderer.domElement);

    this.scene.background = new THREE.Color(BG);
    this.scene.add(new THREE.HemisphereLight("#ffffff", "#d8bf9c", 1.7));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(matchMedia("(pointer: coarse)").matches ? 2048 : 4096);
    this.sun.shadow.radius = 4;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target);

    this.wood = new THREE.MeshStandardMaterial({ map: grainTexture(), roughness: 0.72 });
    this.blobMat = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false });
    this.buildSlab();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    Object.assign(this.controls, {
      enableDamping: true, dampingFactor: 0.07, rotateSpeed: 0.6, zoomSpeed: 0.7, panSpeed: 0.7,
      minPolarAngle: 0.35, maxPolarAngle: 1.42, minDistance: 5, screenSpacePanning: false,
    });
    this.controls.addEventListener("change", this.wake);
    this.controls.addEventListener("start", () => {
      this.flight = null;
      this.drifting = false;
    });

    const el = this.renderer.domElement;
    const opt = { signal: this.abort.signal };
    el.addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse" && e.buttons === 0) this.setHover(this.pick(e));
    }, opt);
    el.addEventListener("pointerleave", () => this.setHover(null), opt);
    el.addEventListener("pointerdown", (e) => (this.down = e.isPrimary ? { x: e.clientX, y: e.clientY } : null), opt);
    el.addEventListener("pointerup", (e) => {
      if (this.down && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) < 7) events.onSelect(this.pick(e));
      this.down = null;
    }, opt);
    document.addEventListener("visibilitychange", this.wake, opt);

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
  }

  private buildSlab() {
    const rings = ringsTexture();
    const top = new THREE.Mesh(
      new THREE.CircleGeometry(1, 128).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: rings, roughness: 0.85 }),
    );
    const side = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 0.985, 1, 128, 1, true).translate(0, -0.5, 0),
      new THREE.MeshStandardMaterial({ color: "#8a6547", map: this.wood.map, roughness: 0.95 }),
    );
    side.name = "side";
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(6, 64).rotateX(-Math.PI / 2),
      new THREE.ShadowMaterial({ color: "#5b4128", opacity: 0.2 }),
    );
    floor.name = "floor";
    for (const mesh of [top, side, floor]) mesh.receiveShadow = true;
    side.castShadow = top.castShadow = true;
    this.slab.add(top, side, floor);
    this.scene.add(this.slab);
  }

  setTrees(trees: Tree[]) {
    const first = this.items.length === 0;
    const old = this.byId;
    let fresh = 0;
    this.items = trees.map((t, i) => {
      const prev = old.get(t.id);
      const delay = prev || this.still ? 0 : first ? 0.35 + i * 0.013 : fresh++ * 0.05;
      return { ...spotFor(t.id, i), id: t.id, grow: prev?.grow ?? (this.still ? 1 : 0), goal: 1, lift: 0, delay, slot: 0 };
    });
    this.byId = new Map(this.items.map((i) => [i.id, i]));
    this.slots = Array.from({ length: SHAPES }, () => []);
    for (const it of this.items) it.slot = this.slots[it.shape].push(it) - 1;

    for (const mesh of [...this.crowns, this.trunks, this.blobs]) {
      if (!mesh) continue;
      this.scene.remove(mesh);
      mesh.dispose();
    }
    const n = this.items.length;
    const color = new THREE.Color();
    this.crowns = this.slots.map((list, i) => {
      const mesh = new THREE.InstancedMesh(this.crownGeo[i], this.wood, Math.max(list.length, 1));
      mesh.count = list.length;
      list.forEach((it, k) => mesh.setColorAt(k, color.set(TONES[it.tone])));
      return mesh;
    });
    this.trunks = new THREE.InstancedMesh(this.trunkGeo, this.wood, n);
    this.items.forEach((_, i) => this.trunks.setColorAt(i, color.set("#b98d5f")));
    this.blobs = new THREE.InstancedMesh(this.blobGeo, this.blobMat, n);
    this.blobs.renderOrder = 1;
    for (const mesh of [...this.crowns, this.trunks]) mesh.castShadow = mesh.receiveShadow = true;
    // Ağaçlar büyürken eski sınır küresi yanlış kırpma yapar.
    for (const mesh of [...this.crowns, this.trunks, this.blobs]) mesh.frustumCulled = false;
    this.scene.add(...this.crowns, this.trunks, this.blobs);

    this.radius = forestRadius(n);
    if (first) this.slabScale = this.still ? this.radius : this.radius * 0.82;
    this.fitSun();
    this.controls.maxDistance = this.homeDistance() * 1.35;
    if (first) {
      const home = this.homeView();
      this.camera.position.copy(home.pos);
      this.controls.target.copy(home.target);
      if (!this.still) {
        this.camera.position.multiplyScalar(1.25).applyAxisAngle(this.up, -0.5);
        this.flight = home;
      }
    }
    this.applyMatches();
    this.dirty = true;
    this.wake();
  }

  private fitSun() {
    const r = this.radius;
    this.sun.position.set(-r * 1.5, r * 1.35, r * 0.55);
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -r * 1.25;
    cam.right = cam.top = r * 1.25;
    cam.near = 0.1;
    cam.far = r * 5;
    cam.updateProjectionMatrix();
  }

  /** Bütün kütüğü boş kalan alana sığdıran uzaklık. */
  private homeDistance() {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    const freeW = Math.max(w - this.homeInsets.left - this.homeInsets.right, 200);
    const freeH = Math.max(h - this.homeInsets.top - this.homeInsets.bottom, 200);
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const byWidth = (this.radius * 1.06 * h) / (tan * freeW);
    const byHeight = (this.radius * 0.72 * h) / (tan * freeH);
    return Math.max(byWidth, byHeight) + this.radius * 0.3;
  }

  private homeInsets: Insets = { left: 0, right: 0, top: 0, bottom: 0 };

  private homeView() {
    const d = this.homeDistance();
    const pos = new THREE.Vector3().setFromSphericalCoords(d, 1.02, 0.35);
    const target = new THREE.Vector3(0, 0.6, 0);
    return { pos: pos.add(target), target };
  }

  setInsets(insets: Insets, isHome: boolean) {
    this.insets = insets;
    if (isHome) this.homeInsets = insets;
    this.shiftGoal.set((insets.right - insets.left) / 2, (insets.bottom - insets.top) / 2);
    if (this.items.length) this.controls.maxDistance = this.homeDistance() * 1.35;
    if (this.still || !this.items.length) this.shift.copy(this.shiftGoal);
    this.wake();
  }

  select(id: string | null) {
    if (id === this.selected) return;
    this.selected = id;
    const it = id ? this.byId.get(id) : undefined;
    if (it) {
      this.drifting = false;
      const dir = this.camera.position.clone().sub(this.controls.target).setY(0).normalize();
      const target = new THREE.Vector3(it.x, it.height * 0.52, it.z);
      const free = Math.max(this.host.clientHeight - this.insets.top - this.insets.bottom, 220) / this.host.clientHeight;
      const dist = Math.min(11 / free, 22);
      this.flight = { target, pos: target.clone().addScaledVector(dir, dist * 0.86).setY(target.y + dist * 0.5) };
    }
    this.setHover(null);
    this.wake();
  }

  goHome() {
    this.flight = this.homeView();
    this.wake();
  }

  setMatches(ids: Set<string> | null) {
    this.matches = ids;
    this.applyMatches();
    this.wake();
  }

  /** Liste görünümü açıkken çizim durur. */
  setPaused(paused: boolean) {
    this.paused = paused;
    this.last = 0;
    this.wake();
  }

  private applyMatches() {
    for (const it of this.items) it.goal = !this.matches || this.matches.has(it.id) ? 1 : DIM;
  }

  private setHover(id: string | null) {
    if (id === this.hovered) return;
    this.hovered = id;
    this.renderer.domElement.style.cursor = id ? "pointer" : "";
    this.events.onHover(id);
    this.wake();
  }

  private ray = new THREE.Raycaster();
  private pick(e: PointerEvent): string | null {
    if (this.items.length === 0) return null;
    const box = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2);
    this.ray.setFromCamera(ndc, this.camera);
    const hit = this.ray.intersectObjects([...this.crowns, this.trunks], false)[0];
    if (!hit || hit.instanceId === undefined) return null;
    const it = hit.object === this.trunks
      ? this.items[hit.instanceId]
      : this.slots[this.crowns.indexOf(hit.object as THREE.InstancedMesh)][hit.instanceId];
    return it && it.goal === 1 ? it.id : null;
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.wake();
  }

  private wake = () => {
    if (!this.frame && this.items.length > 0 && !this.paused && !document.hidden && !this.abort.signal.aborted) this.frame = requestAnimationFrame(this.tick);
  };

  private tick = (now: number) => {
    this.frame = 0;
    const elapsed = now - (this.last || now - 16);
    const dt = Math.min(elapsed / 1000, 0.05);
    this.adapt(elapsed);
    this.last = now;
    let busy = this.updateTrees(dt);

    if (Math.abs(this.radius - this.slabScale) > 0.005) {
      this.slabScale += (this.radius - this.slabScale) * (this.still ? 1 : ease(2.5, dt));
      busy = this.dirty = true;
    }
    this.slab.scale.set(this.slabScale, 1, this.slabScale);
    this.slab.getObjectByName("side")!.scale.y = 0.9;
    this.slab.getObjectByName("floor")!.position.y = -0.9;

    if (this.flight) {
      const k = this.still ? 1 : ease(3.4, dt);
      this.camera.position.lerp(this.flight.pos, k);
      this.controls.target.lerp(this.flight.target, k);
      if (this.camera.position.distanceTo(this.flight.pos) < 0.02) this.flight = null;
      busy = true;
    } else if (this.drifting && (this.driftLeft -= dt) > 0) {
      const off = this.camera.position.sub(this.controls.target).applyAxisAngle(this.up, dt * 0.035);
      off.add(this.controls.target);
      busy = true;
    }
    if (this.controls.update()) busy = true;
    const t = this.controls.target;
    const reach = Math.hypot(t.x, t.z);
    if (reach > this.radius) {
      t.x *= this.radius / reach;
      t.z *= this.radius / reach;
    }

    if (this.shift.distanceTo(this.shiftGoal) > 0.3) {
      this.shift.lerp(this.shiftGoal, this.still ? 1 : ease(5, dt));
      busy = true;
    }
    const { clientWidth: w, clientHeight: h } = this.host;
    if (w && h) this.camera.setViewOffset(w, h, this.shift.x, this.shift.y, w, h);

    if (this.dirty) {
      this.renderer.shadowMap.needsUpdate = true;
      this.dirty = false;
    }
    this.renderer.render(this.scene, this.camera);
    this.placeLabel(w, h);
    if (busy) this.wake();
    else this.last = 0;
  };

  private slow = 0;
  /** Kareler sürekli gecikirse çözünürlüğü kademeli düşürür; sekme arkadayken gelen seyrek kareler sayılmaz. */
  private adapt(ms: number) {
    if (ms > 200) return;
    this.slow = Math.max(0, this.slow + (ms > 26 ? 1 : -1));
    const ratio = this.renderer.getPixelRatio();
    if (this.slow < 30 || ratio <= 1) return;
    this.slow = 0;
    this.renderer.setPixelRatio(Math.max(1, ratio - 0.35));
  }

  private updateTrees(dt: number) {
    let moving = this.dirty;
    for (const it of this.items) {
      if (it.delay > 0) {
        it.delay -= dt;
        moving = true;
        continue;
      }
      const lift = it.id === this.hovered || it.id === this.selected ? 1 : 0;
      if (Math.abs(it.goal - it.grow) < 0.001 && Math.abs(lift - it.lift) < 0.001) {
        it.grow = it.goal;
        it.lift = lift;
        continue;
      }
      it.grow += (it.goal - it.grow) * (this.still ? 1 : ease(5.5, dt));
      it.lift += (lift - it.lift) * (this.still ? 1 : ease(10, dt));
      moving = true;
    }
    if (!moving) return false;

    this.items.forEach((it, i) => {
      const g = Math.max(it.grow, 0.0001);
      const girth = Math.min(1, 0.25 + g * 0.75) * (g < 0.01 ? g : 1) * (1 + it.lift * 0.07);
      const height = it.height * g * (1 + it.lift * 0.07);
      const wide = Math.sqrt(it.height / 2.3) * 2.35 * girth;
      this.q.setFromAxisAngle(this.up, it.turn + it.lift * TAU * 0.12);
      this.m.compose(this.p.set(it.x, 0, it.z), this.q, this.s.set(wide, height, wide));
      this.crowns[it.shape].setMatrixAt(it.slot, this.m);
      this.trunks.setMatrixAt(i, this.m);
      this.m.compose(this.p.set(it.x, 0.012, it.z), this.q, this.s.setScalar(wide * 0.75));
      this.blobs.setMatrixAt(i, this.m);
    });
    for (const mesh of [...this.crowns, this.trunks, this.blobs]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.boundingSphere = null; // ışın testi güncel konumları görsün
    }
    this.dirty = true;
    return true;
  }

  private placeLabel(w: number, h: number) {
    const it = this.hovered ? this.byId.get(this.hovered) : undefined;
    if (!it) return this.events.onLabel(null);
    this.p.set(it.x, it.height * 1.1, it.z).project(this.camera);
    this.events.onLabel({ x: ((this.p.x + 1) / 2) * w, y: ((1 - this.p.y) / 2) * h });
  }

  dispose() {
    this.abort.abort();
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    this.controls.dispose();
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose();
      for (const mat of [mesh.material].flat()) {
        (mat as THREE.MeshStandardMaterial | undefined)?.map?.dispose();
        mat?.dispose();
      }
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
