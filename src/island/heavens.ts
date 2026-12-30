import * as T from "three";
import { seeded } from "@/aim/skins/paint";
import { gloomOf, isMoonlit, moonPhase, skyAt, sunAt, under } from "./sky";
import type { Air } from "./weather";

const FAR = 1500;
const CLOUDS = 170;
/** As primeiras nuvens ficam por perto. As outras fecham o céu até o horizonte. */
const CLOSE = 44;
const OVER = 22;
const SMOOTH = /* glsl */ `
  uniform vec3 uTop, uMiddle, uLow, uWarm, uSun;
  uniform float uHalo, uFlash;
  vec3 skyColor(vec3 look) {
    float up = max(look.y, 0.0);
    // O lado do sol esquenta antes, e só perto da linha do horizonte.
    float side = pow(max(dot(normalize(look.xz), normalize(uSun.xz)), 0.0), 3.0);
    vec3 edge = mix(uLow, uWarm, side);
    vec3 color = mix(edge, uMiddle, smoothstep(0.0, 0.24, up));
    color = mix(color, uTop, smoothstep(0.14, 0.72, up));
    float near = max(dot(look, uSun), 0.0);
    return color + uWarm * (pow(near, 24.0) * 0.28 + pow(near, 220.0) * 0.4) * uHalo + vec3(0.5, 0.56, 0.72) * uFlash;
  }
`;

const color = () => ({ value: new T.Color() });
/** O céu e o mar leem as mesmas cores, para o horizonte não ter emenda. */
export const skyUniforms = () => ({ uTop: color(), uMiddle: color(), uLow: color(), uWarm: color(), uSun: { value: new T.Vector3() }, uHalo: { value: 0 }, uTime: { value: 0 }, uFlash: { value: 0 }, uRain: { value: 0 }, uSnow: { value: 0 }, uGloom: { value: 0 } });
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
  const glow = (map?: T.Texture) => new T.MeshBasicMaterial({ map: map ?? null, transparent: true, depthWrite: false, fog: false });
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
  const streak = new T.InstancedMesh(square, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending }), TAIL);
  streak.frustumCulled = false;
  streak.visible = false;
  streak.renderOrder = -7;
  const meteor = { next: 5, born: 0, from: new T.Vector3(), way: new T.Vector3() };

  // Todas as nuvens em um desenho só. A barriga delas é mais escura: a cor já vem no cubo.
  const cube = new T.BoxGeometry(1, 1, 1);
  const { normal } = cube.attributes;
  cube.setAttribute("color", new T.BufferAttribute(new Float32Array(Array.from({ length: normal.count }, (_, at) => Array(3).fill(normal.getY(at) < 0 ? 0.8 : 1)).flat()), 3));
  const puff = new T.Object3D();
  const drift = new T.Group();
  const bank = (length: number, spot: (index: number) => { away: number; high: number; size: number; tone: number }) => {
    /** Da primeira à última a aparecer, conforme o céu fecha. */
    const flock = Array.from({ length }, (_, index) => {
      // As primeiras se espalham por igual; as outras preenchem os vãos.
      const turn = ((index * 0.618) % 1) * Math.PI * 2 + random() * 0.2;
      const { away, high, size, tone } = spot(index);
      const parts = 3 + Math.floor(random() * 3);
      return {
        middle: new T.Vector3(Math.cos(turn) * away, high, Math.sin(turn) * away),
        across: random() < 0.5,
        size,
        tone,
        puffs: Array.from({ length: parts }, (_, part) => ({ along: (part - parts / 2) * 8, aside: (random() - 0.5) * 9, long: 9 + random() * 13, deep: 7 + random() * 9, tall: part % 2 === 1 })),
      };
    });
    const cotton = new T.MeshBasicMaterial({ transparent: true, vertexColors: true, fog: false });
    const mesh = new T.InstancedMesh(cube, cotton, flock.reduce((sum, { puffs }) => sum + puffs.length, 0));
    mesh.frustumCulled = false;
    // Antes do feixe do sinalizador e da fumaça: assim eles aparecem na frente do que está atrás deles.
    mesh.renderOrder = -5;
    flock.flatMap(({ tone, puffs }) => puffs.map(() => tone)).forEach((tone, index) => mesh.setColorAt(index, new T.Color(tone, tone, tone)));
    drift.add(mesh);
    return {
      mesh,
      cotton,
      gather(many: number, swell: number) {
        let at = 0;
        flock.forEach(({ middle, across, size, puffs }, index) => {
          const grown = Math.min(1, Math.max(0, many - index)) * swell * size;
          for (const { along, aside, long, deep, tall } of puffs) {
            puff.scale.set((across ? deep : long) * grown, (tall ? 4.4 : 2.6) * grown, (across ? long : deep) * grown).addScalar(0.0001);
            puff.position.set(across ? aside : along, tall ? 0.9 : 0, across ? along : aside).multiplyScalar(grown).add(middle);
            puff.updateMatrix();
            mesh.setMatrixAt(at++, puff.matrix);
          }
        });
        mesh.instanceMatrix.needsUpdate = true;
      },
    };
  };
  const around = bank(CLOUDS, (index) => {
    if (index < CLOSE) {
      const away = 175 + random() * 235;
      return { away, high: 54 + away * 0.13 + random() * 26, size: 1, tone: 1 };
    }
    const away = 200 + Math.sqrt(random()) * 440;
    // Umas mais escuras que as outras: juntas, elas não viram uma mancha só.
    return { away, high: 72 + away * 0.07 + random() * 44, size: 1.25 + random() * 0.5, tone: 0.84 + random() * 0.16 };
  });
  /** As que passam por cima da ilha. Somem quando a câmera sobe, para não tapar a vista. */
  const over = bank(OVER, (index) => ({ away: 16 + ((index * 0.38) % 1) * 125, high: 48 + random() * 16, size: 0.62 + random() * 0.3, tone: 0.9 + random() * 0.1 }));
  let covered = -1;
  let thick = 0.88;
  /** Quanto mais fechado, mais nuvens, e maiores. */
  const gather = (cover: number) => {
    if (Math.abs(cover - covered) < 0.004) return;
    covered = cover;
    const swell = 0.85 + cover * 1.35;
    around.gather(6 + cover ** 2 * (CLOUDS - 6), swell);
    over.gather(1 + cover ** 1.3 * (OVER - 1), swell);
  };
  group.add(dome, stars, sun, moon, streak);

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
    /** As nuvens ficam no mundo, e não presas à câmera como o resto do céu. */
    drift,
    /** Quem olha de cima das nuvens vê a ilha, e não o topo delas. */
    clear(height: number) {
      over.cotton.opacity = thick * (1 - T.MathUtils.smoothstep(height, 24, 40));
      over.mesh.visible = over.cotton.opacity > 0.01;
    },
    /** Pinta o céu desta hora e devolve de onde vem a luz. */
    paint(hour: number, air: Air) {
      const sky = under(skyAt(hour), air);
      const gloom = gloomOf(air);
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
      uniforms.uHalo.value *= 1 - gloom * 0.92;
      uniforms.uGloom.value = gloom;
      uniforms.uRain.value = air.rain;
      uniforms.uSnow.value = air.snow;
      sun.material.opacity *= 1 - T.MathUtils.smoothstep(gloom, 0.15, 0.7);
      sun.material.color.set(0xfffbe8).lerp(new T.Color(sky.warm), 0.32 * (1 - T.MathUtils.smoothstep(day[1], 0, 0.35)));
      moon.material.opacity *= (0.35 + sky.stars * 0.65) * (1 - T.MathUtils.smoothstep(gloom, 0.2, 0.75) * 0.95);
      stars.material.uniforms.uLight.value = sky.stars;
      stars.visible = sky.stars > 0.01;
      stars.rotation.set(0.3, (hour / 24) * Math.PI * 2, 0);
      thick = 0.88 - air.fog * 0.6;
      for (const { cotton } of [around, over]) cotton.color.set(sky.cloud);
      around.cotton.opacity = thick;
      gather(air.cover);
      return { sky, from: moonlit ? night : day };
    },
    update(seconds: number, delta: number, air: Air) {
      uniforms.uTime.value = seconds;
      drift.rotation.y += delta * (0.002 + air.wind * 0.014);
      const night = stars.material.uniforms.uLight.value > 0.7;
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
      .replace("#include <common>", `#include <common>\nvarying vec3 vSpot;\nuniform float uTime, uRain, uGloom;\n${SMOOTH}\nfloat dice(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
      .replace(
        "#include <map_fragment>",
        /* glsl */ `
          // De longe os quadrados crescem: menores que um ponto da tela, eles piscariam.
          float grain = exp2(floor(log2(max(1.0, distance(vSpot, cameraPosition) / 70.0))));
          vec2 cell = floor(vSpot.xz / grain);
          float own = dice(cell);
          float beat = dice(cell + floor(uTime * 0.7 + own * 9.0));
          diffuseColor.rgb = mix(vec3(0.025, 0.17, 0.44), vec3(0.05, 0.28, 0.6), own * 0.55 + beat * 0.45);
          diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)) * vec3(0.72, 0.95, 1.1), uGloom * 0.6);
          // Pingos: quadradinhos que acendem e somem.
          float drop = step(1.0 - uRain * 0.035, dice(floor(vSpot.xz * 1.6) + floor(uTime * 7.0) * 1.37));
          diffuseColor.rgb += drop * 0.34 * (1.0 - smoothstep(60.0, 150.0, distance(vSpot, cameraPosition)));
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

/**
 * Chuva e neve: um cubo de gotas que anda com a câmera. A conta toda é feita na
 * placa de vídeo, então cair não custa nada para a página.
 */
export function buildFall(uniforms: SkyUniforms, snow: boolean) {
  const COUNT = snow ? 2600 : 3000;
  const random = seeded(snow ? 611 : 607);
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute("seed", new T.InstancedBufferAttribute(new Float32Array(Array.from({ length: COUNT * 4 }, random)), 4));
  geometry.instanceCount = 0;
  const own = { uDrift: { value: new T.Vector3() }, uWay: { value: new T.Vector3(0, -1, 0) }, uTint: { value: new T.Color() }, uAlpha: { value: 0 } };
  const material = new T.ShaderMaterial({
    uniforms: { uTime: uniforms.uTime, ...own },
    defines: snow ? { SNOW: "" } : {},
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 seed; uniform vec3 uDrift, uWay; uniform float uTime; varying float vFade;
      const vec3 ROOM = vec3(130.0, 84.0, 130.0);
      void main() {
        vec3 spot = seed.xyz * ROOM + uDrift * (0.8 + seed.w * 0.4);
        #ifdef SNOW
          spot.xz += vec2(sin(uTime * 0.9 + seed.w * 40.0), cos(uTime * 0.7 + seed.x * 40.0)) * 1.6;
        #endif
        spot = mod(spot - cameraPosition, ROOM) - ROOM * 0.5 + cameraPosition;
        vec4 view = viewMatrix * vec4(spot, 1.0);
        // Longe da lente e fora da água.
        vFade = smoothstep(6.0, 16.0, -view.z) * (1.0 - smoothstep(48.0, 65.0, -view.z)) * step(0.7, spot.y);
        #ifdef SNOW
          view.xy += position.xy * (0.26 + seed.w * 0.26);
        #else
          vec3 along = normalize((viewMatrix * vec4(uWay, 0.0)).xyz);
          vec3 aside = normalize(cross(along, view.xyz));
          view.xyz += along * position.y * (2.0 + seed.w * 1.6) + aside * position.x * 0.085;
        #endif
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTint; uniform float uAlpha; varying float vFade;
      void main() {
        gl_FragColor = vec4(uTint, uAlpha * vFade);
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  mesh.visible = false;
  return {
    mesh,
    paint(amount: number, low: number, night: number) {
      geometry.instanceCount = Math.round(COUNT * Math.min(1, amount));
      mesh.visible = geometry.instanceCount > 0;
      own.uTint.value.set(low).lerp(new T.Color(0xffffff), snow ? 0.85 - night * 0.35 : 0.5);
      own.uAlpha.value = snow ? 0.92 : 0.42 + amount * 0.14;
    },
    update(delta: number, wind: number) {
      own.uWay.value.set(0.12 + wind * 0.42, -1, 0.05 + wind * 0.16).normalize();
      own.uDrift.value.addScaledVector(own.uWay.value, delta * (snow ? 5.5 + wind * 9 : 66));
    },
  };
}

/** De tempos em tempos, um raio lá longe. Dois clarões no máximo, e sempre com um bom intervalo. */
export function buildLightning(uniforms: SkyUniforms) {
  const STEPS = 30;
  const bolt = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: 0xeef3ff, transparent: true, depthWrite: false, fog: false }), STEPS);
  bolt.frustumCulled = false;
  bolt.visible = false;
  const piece = new T.Object3D();
  let next = 0;
  let born = -1;
  const strike = (yaw: number) => {
    // Sempre à frente de quem olha, mas nunca no mesmo lugar.
    const turn = yaw + (Math.random() - 0.5) * 0.9;
    const away = 250 + Math.random() * 90;
    let [x, y] = [0, 92];
    const [ex, ez] = [Math.cos(turn), -Math.sin(turn)];
    for (let at = 0; at < STEPS; at++) {
      const branch = at > 21;
      if (at === 22) [x, y] = [x * 0.4, 52];
      const tall = branch ? 3 : 4.4;
      x += (Math.random() - 0.5) * 7 + (branch ? 3 : 0);
      y -= tall;
      piece.position.set(-Math.sin(turn) * away + ex * x, y, -Math.cos(turn) * away + ez * x);
      piece.rotation.y = turn;
      piece.scale.set(branch ? 0.9 : 1.7, tall + 0.6, 1);
      piece.updateMatrix();
      bolt.setMatrixAt(at, piece.matrix);
    }
    bolt.instanceMatrix.needsUpdate = true;
  };
  return {
    bolt,
    /** Devolve a força do clarão. */
    update(seconds: number, storm: number, yaw: number) {
      if (storm < 0.6) {
        next = seconds + 1.5;
        born = -1;
      } else if (seconds > next) {
        born = seconds;
        next = seconds + 6 + Math.random() * 8;
        strike(yaw);
      }
      const age = seconds - born;
      const flash = born < 0 || age > 0.9 ? 0 : Math.max(Math.exp(-age * 9), age > 0.42 ? Math.exp(-(age - 0.42) * 7) * 0.6 : 0);
      bolt.visible = flash > 0.12;
      bolt.material.opacity = Math.min(1, flash * 1.6);
      uniforms.uFlash.value = flash * 0.5;
      return flash;
    },
  };
}

/** Neve que assenta: clareia só a face de cima dos blocos. */
export function dust(material: T.MeshLambertMaterial, uniforms: SkyUniforms) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSnow = uniforms.uSnow;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying float vTop;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvTop = step(0.5, normal.y);");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vTop;\nuniform float uSnow;")
      .replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.91, 0.98) + diffuseColor.g * 0.12, vTop * smoothstep(0.0, 0.5, uSnow) * 0.92);");
  };
}
