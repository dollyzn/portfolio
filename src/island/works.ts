import * as T from "three";
import { rotate, type Kind, type Plan, type Site } from "./plan";

export type Materials = Record<Kind, T.Material | T.Material[]>;
/** Uma parte que se mexe. `up` vai de 0 a 1 enquanto a construção sobe; `lamps` é a noite chegando. */
export type Living = { day: number; group: T.Object3D; update(seconds: number, delta: number, up: number, lamps: number, wind: number): void };

const CUBE = new T.BoxGeometry(1, 1, 1);
const FADE = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/** Um facho de luz: forte na lâmpada, some na outra ponta. */
const ray = (color: number) =>
  new T.ShaderMaterial({
    uniforms: { uColor: { value: new T.Color(color) }, uPower: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader: FADE,
    fragmentShader: /* glsl */ `uniform vec3 uColor; uniform float uPower; varying vec2 vUv; void main() { gl_FragColor = vec4(uColor, pow(1.0 - vUv.y, 1.8) * uPower); }`,
  });

function box(group: T.Object3D, material: T.Material | T.Material[], [w, h, d]: number[], [x, y, z]: number[]) {
  const mesh = new T.Mesh(CUBE, material);
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

/** O que cada construção tem de vivo: pás, facho, portal, fumaça. */
function enliven({ work }: Site, kinds: Materials, group: T.Group): Living["update"] {
  if (work === "windmill") {
    const hub = new T.Group();
    hub.position.set(0, 6, 1.95);
    box(hub, kinds.bark, [0.7, 0.7, 0.9], [0, 0, 0]);
    for (let blade = 0; blade < 4; blade++) {
      const arm = new T.Group();
      arm.rotation.z = (blade * Math.PI) / 2;
      box(arm, kinds.bark, [0.24, 5, 0.2], [0, 2.6, 0.1]);
      box(arm, kinds.white, [1.25, 3.7, 0.12], [0.62, 3.2, 0.08]);
      hub.add(arm);
    }
    group.add(hub);
    // Gira com o vento de verdade.
    return (_seconds, delta, _up, _lamps, wind) => void (hub.rotation.z -= delta * (0.2 + wind * 3.4));
  }
  if (work === "lighthouse") {
    const lamp = new T.Group();
    lamp.position.y = 9.4;
    const light = ray(0xffe9b0);
    const beam = new T.CylinderGeometry(4.6, 0.5, 52, 20, 1, true).translate(0, 26, 0).rotateX(Math.PI / 2);
    for (const side of [0, Math.PI]) {
      const mesh = new T.Mesh(beam, light);
      mesh.rotation.y = side;
      lamp.add(mesh);
    }
    group.add(lamp);
    return (_seconds, delta, up, lamps) => {
      lamp.rotation.y += delta * 0.55;
      light.uniforms.uPower.value = up * lamps * 0.34;
      lamp.visible = lamps > 0.02;
    };
  }
  if (work === "portal") {
    const swirl = new T.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPower: { value: 0 } },
      transparent: true,
      side: T.DoubleSide,
      vertexShader: FADE,
      fragmentShader: /* glsl */ `
        uniform float uTime, uPower; varying vec2 vUv;
        void main() {
          vec2 p = floor(vUv * vec2(24.0, 32.0)) / vec2(24.0, 32.0) - 0.5;
          float turn = atan(p.y, p.x) * 2.0 + length(p) * 13.0 - uTime * 1.6;
          float wave = 0.5 + 0.5 * sin(turn + sin(p.y * 9.0 + uTime) * 1.4);
          wave = floor(wave * 5.0) / 5.0;
          gl_FragColor = vec4(mix(vec3(0.26, 0.05, 0.62), vec3(0.78, 0.45, 1.0), wave), 0.9 * uPower);
        }
      `,
    });
    const door = new T.Mesh(new T.PlaneGeometry(3, 4), swirl);
    door.position.y = 4.5;
    group.add(door);
    return (seconds, _delta, up) => {
      swirl.uniforms.uTime.value = seconds;
      swirl.uniforms.uPower.value = up;
    };
  }
  if (work === "house") {
    const smoke = new T.InstancedMesh(CUBE, new T.MeshLambertMaterial({ color: 0xe4e6ea, transparent: true, opacity: 0.55, depthWrite: false }), 7);
    smoke.frustumCulled = false;
    const at = new T.Matrix4();
    group.add(smoke);
    return (seconds, _delta, up, _lamps, wind) => {
      for (let puff = 0; puff < smoke.count; puff++) {
        const age = (seconds * 0.16 + puff / smoke.count) % 1;
        const size = up < 1 ? 0 : Math.sin(age * Math.PI) * 0.95;
        smoke.setMatrixAt(puff, at.makeScale(size, size, size).setPosition(1 + age * (0.6 + wind * 6) + Math.sin(seconds + puff * 2) * 0.12, 8 + age * 6, -1));
      }
      smoke.instanceMatrix.needsUpdate = true;
    };
  }
  if (work === "beacon") {
    const light = ray(0x7fc4ff);
    const core = ray(0xffffff);
    const tower = new T.CylinderGeometry(0.5, 0.5, 46, 4, 1, true).translate(0, 23, 0);
    const wide = new T.Mesh(tower, light);
    const thin = new T.Mesh(tower, core);
    wide.scale.set(1.3, 1, 1.3);
    thin.scale.set(0.55, 1, 0.55);
    for (const mesh of [wide, thin]) {
      mesh.position.y = 3;
      group.add(mesh);
    }
    return (_seconds, delta, up, lamps) => {
      wide.rotation.y += delta * 0.5;
      thin.rotation.y -= delta * 0.8;
      light.uniforms.uPower.value = up * (0.2 + lamps * 0.4);
      core.uniforms.uPower.value = up * (0.28 + lamps * 0.5);
    };
  }
  const cloth = box(group, kinds.red, [1.9, 1.15, 0.12], [1, 4.35, 0]);
  return (seconds) => void (cloth.rotation.y = Math.sin(seconds * 2) * 0.2);
}

/** Um saveiro dando a volta na ilha. */
function sail(kinds: Materials): Living {
  const group = new T.Group();
  const hull = new T.Group();
  box(hull, kinds.planks, [2, 0.8, 5], [0, 0.9, 0]);
  box(hull, kinds.bark, [2.3, 0.35, 5.4], [0, 1.4, 0]);
  box(hull, kinds.bark, [1.3, 0.9, 1], [0, 1.1, 3]);
  box(hull, kinds.bark, [0.25, 6, 0.25], [0, 4.2, 0.4]);
  box(hull, kinds.white, [3.6, 3, 0.16], [0, 4.7, 0.7]);
  box(hull, kinds.red, [3.6, 0.5, 0.18], [0, 4.1, 0.71]);
  box(hull, kinds.lamp, [0.45, 0.5, 0.45], [0, 1.9, -2.2]);
  hull.position.x = 50;
  group.add(hull);
  return {
    day: 0,
    group,
    update(seconds, delta, _up, _lamps, wind) {
      group.rotation.y -= delta * (0.03 + wind * 0.08);
      hull.position.y = Math.sin(seconds * 1.1) * (0.1 + wind * 0.4);
      hull.rotation.z = Math.sin(seconds * 0.9) * (0.03 + wind * 0.13);
    },
  };
}

function graze(kinds: Materials, { day, x, y, z }: Plan["sheep"][number]): Living {
  const skin = new T.MeshLambertMaterial({ color: 0xd9b79b });
  const eye = new T.MeshLambertMaterial({ color: 0x17181c });
  const group = new T.Group();
  const body = new T.Group();
  box(body, kinds.white, [0.95, 0.85, 1.4], [0, 0.95, 0]);
  const head = new T.Group();
  head.position.set(0, 1.35, 0.8);
  box(head, skin, [0.6, 0.6, 0.6], [0, 0, 0.1]);
  box(head, kinds.white, [0.68, 0.4, 0.5], [0, 0.25, -0.02]);
  for (const side of [-1, 1]) box(head, eye, [0.12, 0.12, 0.04], [side * 0.18, 0.04, 0.41]);
  body.add(head);
  for (const a of [-1, 1]) for (const b of [-1, 1]) box(body, skin, [0.24, 0.55, 0.24], [a * 0.3, 0.27, b * 0.45]);
  group.add(body);
  group.position.set(x, y, z);
  const own = day * 1.7;
  return {
    day,
    group,
    update(seconds) {
      const beat = (seconds * 0.35 + own) % 6;
      // Ora pasta, ora dá um pulinho e vira para outro lado.
      head.rotation.x = beat < 3 ? Math.min(1, Math.min(beat, 3 - beat) * 3) * 0.7 : 0;
      body.position.y = beat > 5 ? Math.abs(Math.sin((beat - 5) * Math.PI * 2)) * 0.5 : 0;
      group.rotation.y = own + Math.sin(seconds * 0.12 + own) * 1.4;
    },
  };
}

export function buildWorks({ sites, sheep }: Plan, kinds: Materials): Living[] {
  const built = sites.map((site) => {
    const group = new T.Group();
    group.position.set(site.x, site.y, site.z);
    group.rotation.y = (site.turn * Math.PI) / 2;
    return { day: site.day, group, update: enliven(site, kinds, group) };
  });
  return [...built, ...sheep.map((spot) => graze(kinds, spot)), sail(kinds)];
}

/** Onde há luz acesa de noite, e de que cor. Só as `bulb` iluminam de verdade o que está em volta: cada uma pesa em todos os blocos. */
export function lampsOf({ sites, lanterns }: Plan) {
  const WARM = 0xffb45c;
  const SPOTS: Record<Site["work"], [x: number, y: number, z: number, size: number, color: number, bulb?: true][]> = {
    lighthouse: [[0, 9.4, 0, 9, 0xffe2a0], [0, 6, 1.6, 2, WARM]],
    portal: [[0, 4.5, 0.6, 8, 0xa060ff, true], [0, 4.5, -0.6, 8, 0xa060ff], [2, 2.75, 1, 3, WARM], [-2, 2.75, -1, 3, WARM]],
    house: [[2.7, 2, 0, 4, WARM], [-2.7, 2, 0, 4, WARM], [0, 2, -2.7, 4, WARM], [0, 3.3, 3, 5, WARM, true]],
    windmill: [[0, 4, 1.7, 3, WARM], [1.7, 4, 0, 3, WARM], [-1.7, 4, 0, 3, WARM]],
    beacon: [[0, 2.7, 0, 9, 0x8fd0ff]],
    flag: [],
  };
  return [
    ...sites.flatMap((site) =>
      SPOTS[site.work].map(([x, y, z, size, color, bulb = false]) => {
        const [rx, rz] = rotate(x, z, site.turn);
        return { day: site.day, x: site.x + rx, y: site.y + y, z: site.z + rz, size, color, bulb };
      }),
    ),
    ...lanterns.map((spot) => ({ ...spot, size: 4.5, color: WARM, bulb: false })),
  ];
}
