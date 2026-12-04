// Glide 3D: draws a Model or a Scene with three.js. Glide loads this file only when a screen has one,
// so apps without 3D never download it.
//
// What you get without writing any code: drag to turn, pinch (or scroll) to zoom, soft studio light,
// models set side by side and sized to fit, {spin}, and a pause whenever it's off-screen or still.

import {
  WebGLRenderer, Scene, PerspectiveCamera, Box3, Vector3, Group, Color, DirectionalLight, AmbientLight,
  PMREMGenerator, ACESFilmicToneMapping, SRGBColorSpace, Clock, type Object3D,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/** What to draw. A lone Model is a Scene with one model and an orbit camera. */
export interface Spec {
  models: { src: string; spin: boolean; scale: number }[];
  /** soft: light from every side (the default). sun: one bright light from above, plus a little from every side. */
  light?: { kind: "soft" | "sun"; color?: string };
  /** orbit: drag to turn, pinch to zoom (the default). still: it stays where it is. spin: circles the scene by itself. */
  camera?: { kind: "orbit" | "still"; spin: boolean };
}
export interface ShowOptions {
  /** true when the phone asks for reduced motion: no spinning, no gliding after a drag. */
  calm: boolean;
  /** Called once everything is on screen, or with the reason it couldn't be. */
  done: (problem?: string) => void;
}

const GAP = 0.35; // space between models set side by side, as a share of a model's size

/** Draw `spec` inside `host`. Returns a function that stops it and frees the graphics memory. */
export function show(host: HTMLElement, spec: Spec, o: ShowOptions): () => void {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); // sharper than 2× costs battery and looks the same
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  const canvas = renderer.domElement;
  canvas.className = "g-model-canvas";
  canvas.setAttribute("aria-hidden", "true"); // the box around it carries the about: words
  host.append(canvas);

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; // soft light from every side
  const light = spec.light ?? { kind: "soft" };
  const tint = light.color ? new Color(light.color) : undefined;
  let sun: DirectionalLight | undefined;
  if (light.kind === "sun") {
    scene.environmentIntensity = 0.35;
    sun = new DirectionalLight(tint ?? 0xfff4e0, 2.2);
    scene.add(sun);
  } else if (tint) { // a colored soft light: less plain white from the room, more of the color
    scene.environmentIntensity = 0.45;
    scene.add(new AmbientLight(tint, 1.6));
  }

  const camera = new PerspectiveCamera(35, 1, 0.01, 1000);
  const cam = spec.camera ?? { kind: "orbit", spin: false };
  const controls = new OrbitControls(camera, canvas);
  controls.enabled = cam.kind === "orbit";
  controls.enablePan = false; // turning and zooming only: nothing can be lost off the edge
  controls.enableDamping = !o.calm;
  controls.autoRotate = cam.spin && !o.calm;
  controls.autoRotateSpeed = 1.5;

  const spinners: Object3D[] = [];
  const clock = new Clock();
  let visible = true, frame = 0, stopped = false;
  const draw = () => {
    if (stopped || !visible) { frame = 0; return; }
    frame = -1; // drawing now: the "change" that update() sends must not ask for another frame
    const moving = controls.update(); // true while it still glides after a drag
    const dt = Math.min(clock.getDelta(), 0.1);
    for (const s of spinners) s.rotation.y += dt * 0.6;
    renderer.render(scene, camera);
    frame = controls.autoRotate || moving || spinners.length ? requestAnimationFrame(draw) : 0; // still: no drawing, no battery
  };
  const wake = () => { if (!frame) { clock.getDelta(); frame = requestAnimationFrame(draw); } };
  controls.addEventListener("change", wake);

  const fit = () => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    wake();
  };
  const sizes = new ResizeObserver(fit);
  sizes.observe(host);
  const seen = new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; wake(); });
  seen.observe(host);

  const loader = new GLTFLoader();
  const load = (src: string) => new Promise<Object3D>((ok, fail) => loader.load(src, (g) => ok(g.scene), undefined, () => fail(src)));
  Promise.all(spec.models.map((m) => load(m.src))).then((loaded) => {
    if (stopped) return;
    // Each model becomes the same size (1 across), then its size word scales it, then they stand in a row.
    let x = 0;
    const row = new Group();
    loaded.forEach((model, i) => {
      const m = spec.models[i]!;
      const box = new Box3().setFromObject(model);
      const across = box.getSize(new Vector3()).length() || 1;
      model.position.sub(box.getCenter(new Vector3())); // turn around its own middle
      const holder = new Group();
      holder.add(model);
      holder.scale.setScalar(m.scale / across);
      const half = m.scale / 2;
      x += i ? half : 0;
      holder.position.x = x;
      x += half + GAP;
      row.add(holder);
      if (m.spin && !o.calm) spinners.push(holder);
    });
    const all = new Box3().setFromObject(row);
    row.position.sub(all.getCenter(new Vector3()));
    scene.add(row);

    // Stand back just far enough that the whole row fits, however wide or tall the box is.
    fit();
    const box = all.getSize(new Vector3()), size = box.length() || 1;
    const tanV = Math.tan((camera.fov * Math.PI) / 360), tanH = tanV * camera.aspect;
    const away = Math.max(box.y / 2 / tanV, box.x / 2 / tanH) + box.z / 2;
    camera.position.set(0, away * 0.2, away * 1.12);
    camera.near = size / 100; camera.far = size * 100;
    camera.updateProjectionMatrix();
    controls.minDistance = size * 0.6;
    controls.maxDistance = size * 4;
    controls.update();
    sun?.position.set(size, size * 1.6, size * 0.8);
    wake();
    o.done();
  }, (src: string) => { if (!stopped) o.done(`I couldn't load ${src}`); });

  return () => {
    stopped = true;
    if (frame > 0) cancelAnimationFrame(frame);
    sizes.disconnect(); seen.disconnect(); controls.dispose();
    pmrem.dispose(); renderer.dispose();
    canvas.remove();
  };
}
