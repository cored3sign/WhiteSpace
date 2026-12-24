// The white space itself: floor, scenery, ink and camera. Shared by the home page
// and the watching page.
import * as THREE from "/vendor/three/build/three.module.js";
import { InkBatches, INDICES_PER_RING, SIDES, ringIndices } from "./ink-batches.js";
import { FlatRenderer } from "./flat.js";
import { sceneryLoader } from "./scenery.js";
import { TINTS, inksIn, rgb } from "./tints.js";

// Uses 3D graphics if the browser has them. If not, draws the same thing more simply.
export function createStage(canvas) {
  try {
    return createSolidStage(canvas);
  } catch (err) {
    console.warn("No 3D graphics here, so drawing without them.", err);
    return createFlatStage(canvas);
  }
}

function createFlatStage(canvas) {
  const renderer = new FlatRenderer(canvas);
  return {
    renderer, scene: null, camera: new THREE.PerspectiveCamera(75, 1, 0.05, 90), ink: new InkBatches(renderer),
    setScenery: sceneryLoader((model) => renderer.setFaces(model)),
    setTint: (name) => renderer.setTint(TINTS[name] ?? TINTS.white),
    figure: { show(on, head, hands) { renderer.figure = on ? { head, hands } : null; } },
  };
}

function createSolidStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  // One set of colors, shared by every material here.
  const tint = Object.fromEntries(Object.keys(TINTS.white).filter((k) => k !== "title").map((k) => [k, { value: new THREE.Vector3() }]));
  const inks = { value: inksIn(TINTS.white).map(() => new THREE.Vector3()) }, lights = { value: inks.value.map(() => new THREE.Vector3()) };
  const setTint = (name) => {
    const t = TINTS[name] ?? TINTS.white;
    for (const k in tint) tint[k].value.fromArray(rgb(t[k]));
    inksIn(t).forEach((i, n) => { inks.value[n].fromArray(rgb(i.ink)); lights.value[n].fromArray(rgb(i.light)); });
    renderer.setClearColor(new THREE.Color(t.space));
  };
  setTint("white");
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 90);

  // Ink: near-black, with just enough shading to read as a solid line in space.
  // Each corner carries the number of its color, see tints.js.
  const inkMaterial = new THREE.ShaderMaterial({
    uniforms: { inks, lights },
    vertexShader: `
      uniform vec3 inks[${inks.value.length}], lights[${inks.value.length}];
      attribute float col;
      varying vec3 tone;
      void main() {
        float shade = max(dot(normal, vec3(0.36, 0.86, 0.36)), 0.0);
        int n = int(col + 0.5);
        tone = mix(inks[n], lights[n], shade * shade);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 tone;
      void main() { gl_FragColor = vec4(tone, 1.0); }`,
  });

  // A floor of faint dots that fades into the white, for a sense of up and down.
  scene.add(new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: tint,
      vertexShader: `
        varying vec2 at;
        void main() { at = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 space, ink;
        varying vec2 at;
        void main() {
          vec2 cell = (fract(at * 2.0) - 0.5) * 0.5;
          float edge = fwidth(length(at)) + 0.001;
          float spot = 1.0 - smoothstep(0.011, 0.011 + edge, length(cell));
          gl_FragColor = vec4(mix(space, ink, 0.23 * spot * (1.0 - smoothstep(2.0, 9.0, length(at)))), 1.0);
        }`,
    }),
  ));

  const ink = new InkBatches({
    create(rings) {
      const geometry = new THREE.BufferGeometry();
      const attribute = (n = 3) => new THREE.BufferAttribute(new Float32Array(rings * SIDES * n), n).setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute("position", attribute());
      geometry.setAttribute("normal", attribute());
      geometry.setAttribute("col", attribute(1));
      geometry.setIndex(new THREE.BufferAttribute(ringIndices(rings), 1));
      const object = new THREE.Mesh(geometry, inkMaterial);
      object.frustumCulled = false; // the drawing is nearly always in view
      scene.add(object);
      return { rings, object, geometry, pos: geometry.attributes.position.array, nor: geometry.attributes.normal.array, col: geometry.attributes.col.array };
    },
    update({ geometry }, from, to, drawn) {
      const { position, normal, col } = geometry.attributes;
      for (const a of [position, normal, col]) {
        a.addUpdateRange(from * SIDES * a.itemSize, (to - from) * SIDES * a.itemSize);
        a.needsUpdate = true;
      }
      geometry.setDrawRange(0, Math.max(drawn - 1, 0) * INDICES_PER_RING);
    },
    remove({ object, geometry }) {
      scene.remove(object);
      geometry.dispose();
    },
  });

  // Matte scenery in the color of the space. The headset uses the same numbers in shaders/scenery.gdshader.
  const sceneryMaterial = new THREE.ShaderMaterial({
    uniforms: tint,
    vertexShader: `
      uniform vec3 space, shade, lit;
      attribute vec4 look; // direction and tone; marks on the floor have no direction
      varying vec3 tone;
      void main() {
        bool mark = dot(look.xyz, look.xyz) < 0.01;
        float k = mark ? 0.0 : dot(normalize(look.xyz), normalize(vec3(0.45, 0.8, 0.4))) * 0.5 + 0.5;
        float away = smoothstep(10.0, 46.0, length(position.xz));
        tone = mix((mark ? space : mix(shade, lit, k)) * look.w, space, away * 0.85);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 tone;
      void main() { gl_FragColor = vec4(tone, 1.0); }`,
  });
  // Its shadows darken whatever is under them. See shaders/scenery_shadow.gdshader.
  const shadowMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.MultiplyBlending, premultipliedAlpha: true,
    vertexShader: `
      attribute vec4 look;
      varying float tone;
      void main() {
        tone = mix(look.w, 1.0, smoothstep(10.0, 46.0, length(position.xz)) * 0.85);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying float tone;
      void main() { gl_FragColor = vec4(vec3(tone), 1.0); }`,
  });
  let scenery = null;
  const setScenery = sceneryLoader((model) => {
    if (scenery) { scene.remove(scenery); scenery.geometry.dispose(); }
    scenery = null;
    if (!model) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(model.pos, 3));
    geometry.setAttribute("look", new THREE.BufferAttribute(model.look, 4, true));
    geometry.setIndex(new THREE.BufferAttribute(model.index, 1));
    geometry.addGroup(0, model.solid, 0);
    geometry.addGroup(model.solid, model.index.length - model.solid, 1);
    scene.add(scenery = new THREE.Mesh(geometry, [sceneryMaterial, shadowMaterial]));
  });

  const figure = createFigure(scene, tint);
  return { renderer, scene, camera, ink, setScenery, setTint, figure };
}

// The artist, as others see them: a head with a headset, a body, two controllers and
// a pen tip on each.
function createFigure(scene, tint) {
  const shaded = (dark, light) => new THREE.ShaderMaterial({
    uniforms: { dark: tint[dark], light: tint[light] },
    vertexShader: `
      varying float k;
      void main() {
        k = dot(normalize(mat3(modelMatrix) * normal), vec3(0.42, 0.75, 0.37)) * 0.5 + 0.5;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 dark, light;
      varying float k;
      void main() { gl_FragColor = vec4(mix(dark, light, k), 1.0); }`,
  });
  const skin = shaded("shade", "lit"), gear = shaded("ink", "light");
  const part = (parent, geometry, material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const root = new THREE.Group(), head = new THREE.Group();
  root.visible = false;
  root.add(head);
  part(head, new THREE.SphereGeometry(0.115, 24, 18).scale(0.85, 1.1, 1), skin, 0, -0.01, 0.07);
  part(head, new THREE.CapsuleGeometry(0.048, 0.085, 6, 16).rotateZ(Math.PI / 2).scale(1, 1, 0.75), gear, 0, 0, -0.035);
  part(head, new THREE.TorusGeometry(0.108, 0.011, 8, 28).rotateX(Math.PI / 2).scale(0.9, 1, 1), gear, 0, 0.005, 0.07);
  const body = part(root, new THREE.CapsuleGeometry(0.15, 0.36, 8, 20).scale(1.15, 1, 0.75), skin);
  const hands = [0, 1].map(() => {
    const hand = new THREE.Group();
    part(hand, new THREE.CapsuleGeometry(0.021, 0.075, 6, 12).rotateX(Math.PI / 2), gear, 0, 0, 0.055);
    part(hand, new THREE.SphereGeometry(0.03, 14, 10), gear, 0, 0, 0.005);
    part(hand, new THREE.ConeGeometry(0.009, 0.03, 10).rotateX(-Math.PI / 2), gear, 0, 0, -0.03);
    root.add(hand);
    return hand;
  });
  scene.add(root);
  const ahead = new THREE.Vector3();
  return {
    show(on, eyes, places) {
      root.visible = on;
      if (!on) return;
      head.position.copy(eyes.p);
      head.quaternion.copy(eyes.q);
      ahead.set(0, 0, -1).applyQuaternion(eyes.q);
      if (Math.hypot(ahead.x, ahead.z) > 0.2) body.rotation.y = Math.atan2(-ahead.x, -ahead.z);
      body.position.copy(eyes.p).add(ahead.set(-ahead.x * 0.08, -0.47, -ahead.z * 0.08));
      places.forEach((v, i) => {
        hands[i].visible = !!v;
        if (v) { hands[i].position.copy(v.p); hands[i].quaternion.copy(v.q); }
      });
    },
  };
}
