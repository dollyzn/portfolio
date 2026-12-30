import * as T from "three";
import { seeded } from "@/aim/skins/paint";
import { isMoonlit, moonPhase, skyAt, sunAt } from "./sky";

const FAR = 1500;
const SMOOTH = /* glsl */ `
  uniform vec3 uTop, uMiddle, uLow, uWarm, uSun;
  uniform float uHalo;
  vec3 skyColor(vec3 look) {
    float up = max(look.y, 0.0);
    // O lado do sol esquenta antes, e só perto da linha do horizonte.
    float side = pow(max(dot(normalize(look.xz), normalize(uSun.xz)), 0.0), 3.0);
    vec3 edge = mix(uLow, uWarm, side);
    vec3 color = mix(edge, uMiddle, smoothstep(0.0, 0.24, up));
    color = mix(color, uTop, smoothstep(0.14, 0.72, up));
    float near = max(dot(look, uSun), 0.0);
    return color + uWarm * (pow(near, 24.0) * 0.28 + pow(near, 220.0) * 0.4) * uHalo;
  }
`;

const color = () => ({ value: new T.Color() });
/** O céu e o mar leem as mesmas cores, para o horizonte não ter emenda. */
export const skyUniforms = () => ({ uTop: color(), uMiddle: color(), uLow: color(), uWarm: color(), uSun: { value: new T.Vector3() }, uHalo: { value: 0 }, uTime: { value: 0 } });
export type SkyUniforms = ReturnType<typeof skyUniforms>;

/** A lua de hoje, em 16 por 16: a parte escura vem da fase de verdade. */
function drawMoon(phase: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 16;
  const g = canvas.getContext("2d")!;
  const random = seeded(97);
  const spots = [[4, 4, 2], [10, 6, 3], [5, 11, 2], [11, 12, 1.5]];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const across = ((x + 0.5) / 8 - 1);
    // Crescendo, a luz entra pela direita; minguando, sai por ela.
    const edge = Math.cos(phase * Math.PI * 2);
    const lit = phase < 0.5 ? across > edge : across < -edge;
    const crater = spots.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r);
    const tone = (crater ? 196 : 232) + random() * 16;
    g.fillStyle = lit ? `rgb(${tone}, ${tone + 3}, ${Math.min(255, tone + 12)})` : "rgba(120, 138, 190, 0.16)";
    g.fillRect(x, y, 1, 1);
  }
  const texture = new T.CanvasTexture(canvas);
  texture.magFilter = T.NearestFilter;
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

/** Tudo que fica lá em cima: o céu, o sol, a lua, as estrelas e as nuvens. */
export function buildHeavens(uniforms: SkyUniforms, today: Date) {
  const group = new T.Group();
  const dome = new T.Mesh(
    new T.SphereGeometry(FAR, 48, 32),
    new T.ShaderMaterial({
      uniforms,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: /* glsl */ `varying vec3 vLook; void main() { vLook = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vLook;
        ${SMOOTH}
        void main() {
          gl_FragColor = vec4(skyColor(normalize(vLook)), 1.0);
          #include <colorspace_fragment>
          // Um chuvisco de meio tom, para o degradê não sair em faixas.
          gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
        }
      `,
    }),
  );
  // Depois dos blocos: onde a ilha já cobre, o céu não precisa ser pintado.
  dome.renderOrder = 10;

  const square = new T.PlaneGeometry(1, 1);
  const glow = (map?: T.Texture) => new T.MeshBasicMaterial({ map: map ?? null, transparent: true, depthWrite: false });
  const sun = new T.Mesh(square, glow());
  const moon = new T.Mesh(square, glow(drawMoon(moonPhase(today))));
  sun.scale.setScalar(118);
  moon.scale.setScalar(108);
  sun.renderOrder = moon.renderOrder = -8;

  const random = seeded(4177);
  const COUNT = 5200;
  const at = new Float32Array(COUNT * 3);
  const kind = new Float32Array(COUNT * 2);
  const tilt = new T.Vector3(0.45, 0.55, 0.7).normalize();
  for (let star = 0; star < COUNT; star++) {
    const spot = new T.Vector3().setFromSphericalCoords(1, Math.acos(random() * 2 - 1), random() * Math.PI * 2);
    // Um terço delas se junta em uma faixa: a Via Láctea.
    if (star % 3 === 0) spot.addScaledVector(tilt, -spot.dot(tilt) * (0.75 + random() * 0.2)).normalize();
    spot.multiplyScalar(FAR * 0.95).toArray(at, star * 3);
    kind.set([star % 3 ? 1.7 + random() ** 7 * 4.6 : 1.1 + random() * 1.1, random()], star * 2);
  }
  const stars = new T.Points(
    new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(at, 3)).setAttribute("kind", new T.BufferAttribute(kind, 2)),
    new T.ShaderMaterial({
      uniforms: { uTime: uniforms.uTime, uLight: { value: 0 }, uRatio: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec2 kind; uniform float uTime, uRatio; varying float vLight; varying float vTone;
        void main() {
          vec4 spot = modelMatrix * vec4(position, 1.0);
          vTone = kind.y;
          vLight = (0.72 + 0.28 * sin(uTime * (0.6 + kind.y * 2.2) + kind.y * 40.0)) * smoothstep(0.0, 260.0, spot.y);
          gl_PointSize = kind.x * uRatio * 1.25;
          gl_Position = projectionMatrix * viewMatrix * spot;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uLight; varying float vLight; varying float vTone;
        void main() { gl_FragColor = vec4(mix(vec3(1.0, 0.86, 0.72), vec3(0.72, 0.84, 1.0), vTone), vLight * uLight); }
      `,
    }),
  );
  stars.renderOrder = -9;
  stars.frustumCulled = false;

  // De vez em quando, uma estrela cadente.
  const TAIL = 16;
  const streak = new T.InstancedMesh(square, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: T.AdditiveBlending }), TAIL);
  streak.frustumCulled = false;
  streak.visible = false;
  streak.renderOrder = -7;
  const meteor = { next: 5, born: 0, from: new T.Vector3(), way: new T.Vector3() };

  // Todas as nuvens em um desenho só. A barriga delas é mais escura: a cor já vem no cubo.
  const cube = new T.BoxGeometry(1, 1, 1);
  const { normal } = cube.attributes;
  cube.setAttribute("color", new T.BufferAttribute(new Float32Array(Array.from({ length: normal.count }, (_, at) => Array(3).fill(normal.getY(at) < 0 ? 0.8 : 1)).flat()), 3));
  const cotton = new T.MeshBasicMaterial({ transparent: true, opacity: 0.88, vertexColors: true });
  const puffs: T.Matrix4[] = [];
  const puff = new T.Object3D();
  for (let index = 0; index < 15; index++) {
    const turn = (index / 15) * Math.PI * 2 + random() * 0.3;
    const away = 190 + random() * 210;
    const middle = new T.Vector3(Math.cos(turn) * away, 44 + random() * 46, Math.sin(turn) * away);
    const parts = 3 + Math.floor(random() * 3);
    const across = random() < 0.5;
    for (let part = 0; part < parts; part++) {
      const [along, aside, long, deep] = [(part - parts / 2) * 8, (random() - 0.5) * 9, 9 + random() * 13, 7 + random() * 9];
      puff.scale.set(across ? deep : long, part % 2 ? 4.4 : 2.6, across ? long : deep);
      puff.position.set(across ? aside : along, part % 2 ? 0.9 : 0, across ? along : aside).add(middle);
      puff.updateMatrix();
      puffs.push(puff.matrix.clone());
    }
  }
  const clouds = new T.InstancedMesh(cube, cotton, puffs.length);
  clouds.frustumCulled = false;
  puffs.forEach((matrix, at) => clouds.setMatrixAt(at, matrix));
  group.add(dome, stars, sun, moon, streak, clouds);

  const spare = new T.Object3D();
  const facing = (mesh: T.Mesh, [x, y, z]: [number, number, number]) => {
    mesh.position.set(x, y, z).multiplyScalar(FAR * 0.9);
    mesh.lookAt(group.position);
    // Some aos poucos ao encostar na água.
    (mesh.material as T.MeshBasicMaterial).opacity = T.MathUtils.smoothstep(y, -0.045, 0.02);
    mesh.visible = y > -0.045;
  };

  return {
    group,
    stars,
    /** Pinta o céu desta hora e devolve de onde vem a luz. */
    paint(hour: number) {
      const sky = skyAt(hour);
      const day = sunAt(hour);
      const night = sunAt((hour + 12) % 24);
      uniforms.uTop.value.set(sky.top);
      uniforms.uMiddle.value.set(sky.middle);
      uniforms.uLow.value.set(sky.low);
      uniforms.uWarm.value.set(sky.warm);
      const moonlit = isMoonlit(hour);
      // No crepúsculo quem colore o céu ainda é o sol, já abaixo da linha.
      const leads = hour > 4.4 && hour < 19.8 ? day : night;
      uniforms.uSun.value.set(...leads).normalize();
      uniforms.uHalo.value = leads === day ? T.MathUtils.smoothstep(day[1], -0.3, 0.05) * (1 - T.MathUtils.smoothstep(day[1], 0.2, 0.6) * 0.45) : T.MathUtils.smoothstep(night[1], 0.1, 0.4) * 0.9;
      facing(sun, day);
      facing(moon, night);
      sun.material.color.set(0xfffbe8).lerp(new T.Color(sky.warm), 0.32 * (1 - T.MathUtils.smoothstep(day[1], 0, 0.35)));
      moon.material.opacity *= 0.35 + sky.stars * 0.65;
      stars.material.uniforms.uLight.value = sky.stars;
      stars.visible = sky.stars > 0.01;
      stars.rotation.set(0.3, (hour / 24) * Math.PI * 2, 0);
      cotton.color.set(sky.cloud);
      return { sky, from: moonlit ? night : day };
    },
    update(seconds: number, delta: number) {
      uniforms.uTime.value = seconds;
      clouds.rotation.y += delta * 0.0045;
      const night = stars.material.uniforms.uLight.value > 0.8;
      if (!streak.visible) {
        if (!night) meteor.next = seconds + 4;
        if (seconds < meteor.next) return;
        const turn = Math.random() * Math.PI * 2;
        meteor.from.setFromSphericalCoords(FAR * 0.8, 1.05 + Math.random() * 0.2, turn);
        meteor.way.set(-Math.cos(turn), -0.42, Math.sin(turn)).normalize();
        meteor.born = seconds;
        streak.visible = true;
      }
      const age = (seconds - meteor.born) / 0.9;
      for (let part = 0; part < TAIL; part++) {
        spare.position.copy(meteor.from).addScaledVector(meteor.way, age * 620 - part * 11);
        spare.lookAt(0, 0, 0);
        spare.scale.setScalar(Math.max(0.001, (1 - part / TAIL) * 9 * Math.sin(Math.min(1, age) * Math.PI)));
        spare.updateMatrix();
        streak.setMatrixAt(part, spare.matrix);
      }
      streak.instanceMatrix.needsUpdate = true;
      if (age < 1) return;
      streak.visible = false;
      meteor.next = seconds + 7 + Math.random() * 12;
    },
  };
}

/** O mar: blocos de cor que cintilam, refletem o horizonte e somem nele. */
export function buildSea(uniforms: SkyUniforms) {
  const group = new T.Group();
  const water = new T.MeshLambertMaterial({ transparent: true, opacity: 0.84, depthWrite: false });
  water.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSpot;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = (modelMatrix * vec4(position, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vSpot;\nuniform float uTime;\n${SMOOTH}\nfloat dice(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
      .replace(
        "#include <map_fragment>",
        /* glsl */ `
          // De longe os quadrados crescem: menores que um ponto da tela, eles piscariam.
          float grain = exp2(floor(log2(max(1.0, distance(vSpot, cameraPosition) / 70.0))));
          vec2 cell = floor(vSpot.xz / grain);
          float own = dice(cell);
          float beat = dice(cell + floor(uTime * 0.7 + own * 9.0));
          diffuseColor.rgb = mix(vec3(0.025, 0.17, 0.44), vec3(0.05, 0.28, 0.6), own * 0.55 + beat * 0.45);
        `,
      )
      .replace(
        "#include <opaque_fragment>",
        /* glsl */ `
          #include <opaque_fragment>
          vec3 look = normalize(vSpot - cameraPosition);
          float graze = pow(1.0 - abs(look.y), 4.0);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, skyColor(vec3(look.x, abs(look.y) * 0.5, look.z)), graze * 0.62);
          vec3 tilt = normalize(vec3((own - 0.5) * 0.34, 1.0, (beat - 0.5) * 0.34));
          gl_FragColor.rgb += uWarm * pow(max(dot(reflect(look, tilt), uSun), 0.0), 130.0) * uHalo * 1.5;
          gl_FragColor.a *= 1.0 - smoothstep(170.0, 760.0, length(vSpot.xz));
        `,
      );
  };
  const surface = new T.Mesh(new T.CircleGeometry(800, 48), water);
  surface.rotation.x = -Math.PI / 2;
  surface.position.y = 0.62;
  surface.receiveShadow = true;
  const bed = new T.Mesh(
    new T.CircleGeometry(170, 48),
    new T.ShaderMaterial({
      uniforms: { uColor: { value: new T.Color() } },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `varying float vAway; void main() { vAway = length(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; varying float vAway;
        void main() { gl_FragColor = vec4(uColor, 1.0 - smoothstep(60.0, 165.0, vAway)); 
          #include <colorspace_fragment>
        }`,
    }),
  );
  bed.rotation.x = -Math.PI / 2;
  bed.position.y = -2.4;
  bed.renderOrder = -2;
  surface.renderOrder = -1;
  group.add(bed, surface);
  return { group, surface, water, bed: bed.material.uniforms.uColor.value };
}
