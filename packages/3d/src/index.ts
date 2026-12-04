// Glide 3D: draws a Model with three.js. Glide loads this file only when a screen has a Model,
// so apps without 3D never download it.
//
// What you get without writing any code: drag to turn, pinch (or scroll) to zoom, soft studio light,
// the model centred and sized to fit, {spin} turning it slowly, and a pause whenever it's off-screen.

import { WebGLRenderer, Scene, PerspectiveCamera, Box3, Vector3, PMREMGenerator, ACESFilmicToneMapping, SRGBColorSpace } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export interface ShowOptions {
  spin: boolean;
  /** true when the phone asks for reduced motion: no spinning, no gliding after a drag. */
  calm: boolean;
  /** Called once the model is on screen, or with the reason it couldn't be. */
  done: (problem?: string) => void;
}

/** Draw the model at `src` inside `host`. Returns a function that stops it and frees the graphics memory. */
export function show(host: HTMLElement, src: string, o: ShowOptions): () => void {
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

  const camera = new PerspectiveCamera(35, 1, 0.01, 1000);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false; // turning and zooming only: a model can't be lost off the edge
  controls.enableDamping = !o.calm;
  controls.autoRotate = o.spin && !o.calm;
  controls.autoRotateSpeed = 1.5;

  let visible = true, frame = 0, stopped = false;
  const draw = () => {
    if (stopped || !visible) { frame = 0; return; }
    frame = -1; // drawing now: the "change" that update() sends must not ask for another frame
    const moving = controls.update(); // true while it still glides after a drag
    renderer.render(scene, camera);
    frame = controls.autoRotate || moving ? requestAnimationFrame(draw) : 0; // still: no more drawing, no battery used
  };
  const wake = () => { if (!frame) frame = requestAnimationFrame(draw); };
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

  new GLTFLoader().load(src, (gltf) => {
    if (stopped) return;
    const model = gltf.scene;
    const box = new Box3().setFromObject(model);
    const size = box.getSize(new Vector3()).length() || 1;
    model.position.sub(box.getCenter(new Vector3())); // turn around the model's middle
    scene.add(model);
    camera.position.set(0, size * 0.25, size * 1.35);
    camera.near = size / 100; camera.far = size * 100;
    camera.updateProjectionMatrix();
    controls.minDistance = size * 0.6;
    controls.maxDistance = size * 4;
    controls.update();
    fit();
    o.done();
  }, undefined, () => { if (!stopped) o.done(`I couldn't load ${src}`); });

  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
    sizes.disconnect(); seen.disconnect(); controls.dispose();
    pmrem.dispose(); renderer.dispose();
    canvas.remove();
  };
}
