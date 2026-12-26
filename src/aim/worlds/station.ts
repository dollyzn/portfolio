import * as T from "three";
import { paint, seeded, type Draw } from "../skins";
import { within } from "./edge";
import { createStalker } from "./stalker";
import { orb, type World, type WorldContext } from "./world";

type Point = [number, number, number];
const BACK = -17;
const HATCH = { x: 0.9, z: -13.4 };
const RADAR = 0.62;
/** Quanto dura cada parte da visita, em segundos. */
const NEAR = 2.6;
const DROP = 0.8;
const PROWL = 5.2;
const LEAVE = 0.7;
const HUNT = 0.95;
/** Quem estava com o dedo no gatilho tem este tempo para soltar. */
const GRACE = 1.4;

/** A estação em órbita. Alguém anda pela ventilação, e só ouve: quem segura o tiro até ela ir embora ganha a skin. */
export function buildStation({ sound, emit, burst, shake, side }: WorldContext): World {
  const group = new T.Group();
  const random = seeded(180924609);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const add = <M extends T.Material>(geometry: T.BufferGeometry, material: M, at: Point, turn: Point = [0, 0, 0]) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(...at);
    mesh.rotation.set(...turn);
    group.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number, at: Point, material: T.Material) => add(new T.BoxGeometry(w, h, d), material, at);
  const stained = (draw: Draw, x: number, y: number, options: T.MeshStandardMaterialParameters) => {
    const map = paint(512, 512, draw);
    map.repeat.set(x, y);
    return new T.MeshStandardMaterial({ map, ...options });
  };
  const dirt = (g: CanvasRenderingContext2D, w: number, h: number, many: number, alpha: number) => {
    for (let at = 0; at < many; at++) {
      g.fillStyle = `rgba(${random() < 0.7 ? "20,16,10" : "255,240,210"},${random() * alpha})`;
      const size = 1 + random() * 6;
      g.fillRect(random() * w, random() * h, size, size * (0.5 + random() * 3));
    }
  };

  // Painéis acolchoados nas paredes e grade no chão: o futuro de 1979.
  const panels: Draw = (g, w, h) => {
    g.fillStyle = "#5f5b4d";
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 2; x++) {
      const [left, top, wide, tall] = [x * 256 + 9, y * 128 + 9, 238, 110];
      const soft = g.createLinearGradient(0, top, 0, top + tall);
      soft.addColorStop(0, "#a39d86");
      soft.addColorStop(0.3, "#8b8571");
      soft.addColorStop(1, "#605b4c");
      g.fillStyle = soft;
      g.beginPath();
      g.roundRect(left, top, wide, tall, 20);
      g.fill();
      g.fillStyle = "#36332b";
      for (const [a, b] of [[16, 16], [wide - 16, 16], [16, tall - 16], [wide - 16, tall - 16]]) g.fillRect(left + a - 3, top + b - 3, 6, 6);
    }
    dirt(g, w, h, 900, 0.16);
  };
  const grate: Draw = (g, w, h) => {
    g.fillStyle = "#33373a";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#121416";
    for (let y = 0; y < 16; y++) for (let x = 0; x < 8; x++) g.fillRect(x * 64 + 6 + (y % 2) * 32, y * 32 + 8, 50, 16);
    g.strokeStyle = "#0b0c0e";
    g.lineWidth = 8;
    g.strokeRect(0, 0, w, h);
    dirt(g, w, h, 500, 0.12);
  };
  const wall = (x: number, y: number) => stained(panels, x, y, { roughness: 0.78 });
  const metal = new T.MeshStandardMaterial({ color: 0x24282c, roughness: 0.55, metalness: 0.6 });
  const dark = new T.MeshStandardMaterial({ color: 0x101316, roughness: 0.75, metalness: 0.3 });
  add(new T.PlaneGeometry(14, 24), stained(grate, 7, 12, { roughness: 0.72, metalness: 0.3 }), [0, 0, -6], [-Math.PI / 2, 0, 0]);
  add(new T.PlaneGeometry(14, 24), dark, [0, 4.8, -6], [Math.PI / 2, 0, 0]);
  add(new T.PlaneGeometry(24, 4.8), wall(6, 1.2), [-7, 2.4, -6], [0, Math.PI / 2, 0]);
  add(new T.PlaneGeometry(24, 4.8), wall(6, 1.2), [7, 2.4, -6], [0, -Math.PI / 2, 0]);

  // A parede do fundo é uma janela: contra a luz do planeta, dá para ver o contorno de quem passa.
  const back = new T.Shape([new T.Vector2(-7, 0), new T.Vector2(7, 0), new T.Vector2(7, 4.8), new T.Vector2(-7, 4.8)]);
  const pane = [[-4.9, 1.5], [-4.2, 0.8], [4.2, 0.8], [4.9, 1.5], [4.9, 3.4], [4.2, 4.1], [-4.2, 4.1], [-4.9, 3.4]].map(([x, y]) => new T.Vector2(x, y));
  back.holes.push(new T.Path(pane));
  const frame = wall(0.25, 0.25);
  add(new T.ExtrudeGeometry(back, { depth: 0.35, bevelEnabled: false }), frame, [0, 0, BACK - 0.35]);
  for (const x of [-2.45, 0, 2.45]) box(0.16, 3.4, 0.22, [x, 2.45, BACK - 0.1], metal);
  box(9.9, 0.12, 0.3, [0, 0.8, BACK + 0.05], metal);

  // Lá fora: o gigante de gás, o anel e as estrelas.
  const planet = add(
    new T.SphereGeometry(17, 48, 32),
    new T.MeshBasicMaterial({
      // Mais escuro que a tinta: o alvo passa na frente dele.
      color: 0xa09684,
      fog: false,
      map: paint(256, 512, (g, w, h) => {
        const tones = ["#d7c39a", "#b98f5f", "#e3d6b8", "#8d6a4a", "#c9a877", "#6f5a4b", "#dccaa2"];
        for (let y = 0; y < h; ) {
          const tall = 6 + random() * 34;
          g.fillStyle = tones[Math.floor(random() * tones.length)];
          g.fillRect(0, y, w, tall + 1);
          y += tall;
        }
        for (let at = 0; at < 260; at++) {
          g.fillStyle = `rgba(${random() < 0.5 ? "255,244,220" : "70,45,30"},${random() * 0.18})`;
          g.fillRect(random() * w, random() * h, 30 + random() * 120, 1 + random() * 3);
        }
      }),
    }),
    [-4, -8.5, -52],
    [0.2, 0, 0.42],
  );
  // O lado da noite: uma casca que vai de transparente a escura. O planeta gira por baixo dela.
  const night = new T.SphereGeometry(17.1, 56, 40);
  const facing = night.getAttribute("normal");
  const sun = new T.Vector3(-0.42, 0.88, 0.2).normalize();
  const shade = new Float32Array(facing.count * 4);
  for (let at = 0; at < facing.count; at++) shade[at * 4 + 3] = 0.95 * (1 - T.MathUtils.smoothstep(new T.Vector3().fromBufferAttribute(facing, at).dot(sun), 0.3, 0.92));
  night.setAttribute("color", new T.BufferAttribute(shade, 4));
  add(night, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, fog: false }), [-4, -8.5, -52]);
  const ring = add(new T.RingGeometry(21, 31, 72), new T.MeshBasicMaterial({ color: 0xcdb98f, transparent: true, opacity: 0.22, side: T.DoubleSide, fog: false, depthWrite: false }), [-4, -8.5, -52], [1.35, 0.32, 0]);
  const stars = new Float32Array(420 * 3);
  for (let at = 0; at < stars.length; at += 3) stars.set([(random() - 0.5) * 90, (random() - 0.3) * 50, -75 - random() * 8], at);
  group.add(new T.Points(new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(stars, 3)), new T.PointsMaterial({ color: 0xdfe9ff, size: 0.22, fog: false })));

  // Costelas, canos e a ventilação.
  for (let at = 0; at < 6; at++) {
    const z = 1 - at * 3.4;
    for (const x of [-6.8, 6.8]) box(0.42, 4.8, 0.34, [x, 2.4, z], metal);
    box(14, 0.26, 0.34, [0, 4.66, z], metal);
  }
  for (const [x, y, size] of [[-6.2, 4.3, 0.11], [-5.8, 4.42, 0.07], [5.9, 4.3, 0.13], [5.45, 4.44, 0.06]]) add(new T.CylinderGeometry(size, size, 22, 10), metal, [x, y, -6], [Math.PI / 2, 0, 0]);
  for (const x of [-6.72, 6.72]) box(0.1, 0.16, 22, [x, 1.05, -6], new T.MeshStandardMaterial({ color: 0xb8892a, roughness: 0.6 }));
  add(new T.CylinderGeometry(0.98, 0.98, 0.3, 28, 1, true), metal, [HATCH.x, 4.66, HATCH.z]);
  add(new T.CircleGeometry(0.96, 28), new T.MeshBasicMaterial({ color: 0x010203 }), [HATCH.x, 4.56, HATCH.z], [Math.PI / 2, 0, 0]);
  const rim = add(new T.TorusGeometry(0.98, 0.045, 8, 36), new T.MeshBasicMaterial({ color: 0x5a3a10 }), [HATCH.x, 4.52, HATCH.z], [Math.PI / 2, 0, 0]);

  // Terminais de tubo, todos com o mesmo texto verde.
  const text = paint(256, 192, (g, w, h) => {
    g.fillStyle = "#03110a";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#54e08c";
    g.font = "700 15px ui-monospace, Menlo, Consolas, monospace";
    for (const [at, line] of ["SISTEMA DA ESTACAO", "", "PRESSAO ....... OK", "ENERGIA ...... 41%", "TRIPULACAO ..... ?", "", "NAO HA MOTIVO PARA", "ALARME. _"].entries()) g.fillText(line, 16, 30 + at * 19);
    g.fillStyle = "rgba(0,0,0,.38)";
    for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
  });
  const crt = new T.MeshBasicMaterial({ map: text });
  const cream = new T.MeshStandardMaterial({ color: 0x9a937c, roughness: 0.7 });
  const terminal = (x: number, z: number, turn: number) => {
    const desk = new T.Group();
    const put = (mesh: T.Mesh, ...at: Point) => { mesh.position.set(...at); desk.add(mesh); };
    put(new T.Mesh(new T.BoxGeometry(1.3, 0.9, 0.7), metal), 0, 0.45, 0);
    put(new T.Mesh(new T.BoxGeometry(0.92, 0.72, 0.6), cream), 0, 1.28, -0.02);
    put(new T.Mesh(new T.PlaneGeometry(0.72, 0.54), crt), 0, 1.3, 0.285);
    put(new T.Mesh(new T.BoxGeometry(0.9, 0.06, 0.3), cream), 0, 0.93, 0.3);
    desk.position.set(x, 0, z);
    desk.rotation.y = turn;
    group.add(desk);
  };
  terminal(-6.1, -9, 1.2);
  terminal(6.1, -7.2, -1.2);
  terminal(6.1, -11.6, -1.2);

  // O rastreador de movimento: a varredura gira sempre, e o ponto é ela chegando.
  const tracker = new T.Group();
  const round = paint(256, 256, (g, w) => {
    g.fillStyle = "#04170d";
    g.fillRect(0, 0, w, w);
    g.strokeStyle = "#1f8f55";
    g.lineWidth = 3;
    for (const radius of [36, 72, 108]) { g.beginPath(); g.arc(w / 2, w / 2, radius, 0, 7); g.stroke(); }
    for (let at = 0; at < 6; at++) { g.beginPath(); g.moveTo(w / 2, w / 2); g.lineTo(w / 2 + Math.cos((at * Math.PI) / 3) * 120, w / 2 + Math.sin((at * Math.PI) / 3) * 120); g.stroke(); }
  });
  const lit = (geometry: T.BufferGeometry, material: T.Material, z: number) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.z = z;
    tracker.add(mesh);
    return mesh;
  };
  lit(new T.BoxGeometry(1.62, 1.62, 0.5), cream, -0.27);
  lit(new T.TorusGeometry(RADAR + 0.05, 0.06, 10, 40), metal, 0);
  lit(new T.CircleGeometry(RADAR, 40), new T.MeshBasicMaterial({ map: round }), 0.005);
  const sweep = lit(new T.CircleGeometry(RADAR, 24, 0, 0.75), new T.MeshBasicMaterial({ color: 0x43ff96, transparent: true, opacity: 0.3, depthWrite: false }), 0.012);
  const blip = lit(new T.CircleGeometry(0.06, 18), new T.MeshBasicMaterial({ color: 0xd8ffe6 }), 0.02);
  blip.visible = false;
  tracker.position.set(-4.3, 1.72, -12.6);
  tracker.rotation.y = 0.42;
  group.add(tracker);
  const post = box(0.22, 1, 0.22, [-4.4, 0.5, -12.8], metal);

  // O androide da manutenção. Pede calma, e os olhos dizem outra coisa.
  const android = new T.Group();
  const rubber = new T.MeshStandardMaterial({ color: 0xb9b4a6, roughness: 0.45 });
  const suit = new T.MeshStandardMaterial({ color: 0x3f4a3c, roughness: 0.85 });
  const eyes = new T.MeshBasicMaterial({ color: 0xe9f6ff });
  const part = (geometry: T.BufferGeometry, material: T.Material, ...at: Point) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(...at);
    android.add(mesh);
  };
  part(new T.CapsuleGeometry(0.23, 0.42, 6, 16), suit, 0, 1.24, 0);
  for (const x of [-0.12, 0.12]) part(new T.CapsuleGeometry(0.1, 0.72, 4, 10), suit, x, 0.46, 0);
  for (const x of [-0.31, 0.31]) {
    part(new T.CapsuleGeometry(0.07, 0.58, 4, 10), suit, x, 1.17, 0);
    part(new T.SphereGeometry(0.075, 12, 10), rubber, x, 0.78, 0);
  }
  part(new T.SphereGeometry(0.155, 24, 18).scale(0.92, 1.2, 1), rubber, 0, 1.82, 0);
  for (const x of [-0.055, 0.055]) part(new T.SphereGeometry(0.021, 10, 8), eyes, x, 1.85, 0.137);
  android.position.set(4.35, 0, -14);
  android.rotation.y = -0.3;
  group.add(android);
  let angry = 0;
  let spoke = false;

  const stalker = createStalker();
  stalker.root.visible = false;
  group.add(stalker.root);

  // Pouca luz, e quase toda vem de trás.
  const ambient = new T.HemisphereLight(0x9fc4c8, 0x15160f, 0.4);
  const outside = new T.DirectionalLight(0xffe2b4, 1.1);
  outside.position.set(-6, 4, -20);
  const lamps = [[-5.6, 3.9, -4.5], [5.6, 3.9, -4.5], [-5.6, 3.9, -12], [5.6, 3.9, -12]].map(([x, y, z]) => {
    const light = new T.PointLight(0xffcf94, 8, 9, 1.8);
    light.position.set(x, y, z);
    group.add(light);
    return light;
  });
  const tubes = new T.MeshBasicMaterial({ color: 0xffe6c0 });
  for (const { position } of lamps) box(0.12, 0.1, 1.5, [position.x * 1.13, 4.2, position.z], tubes);
  const alarm = new T.PointLight(0xff7a1c, 0, 15, 1.4);
  alarm.position.set(HATCH.x, 4, HATCH.z + 0.8);
  group.add(ambient, outside, alarm);

  type Part = "longe" | "perto" | "desce" | "ronda" | "sobe" | "caca" | "foi";
  let now: Part = "longe";
  /** Há quanto tempo está nesta parte. */
  let since = 0;
  let arrives = 5;
  let nextBeep = 0;
  let step = 0;
  /** De que lado ela começa a ronda. */
  let way = 1;
  let power = 1;
  let reach = 3.4;
  const from = new T.Vector3();
  const ease = (value: number) => value * value * (3 - 2 * value);
  const go = (next: Part) => {
    now = next;
    since = 0;
  };
  const hunted = () => {
    if (now !== "desce" && now !== "ronda" && !(now === "perto" && since > GRACE)) return;
    // Ainda no cano: ela cai já correndo.
    if (now === "perto") stalker.root.position.set(HATCH.x, 0, HATCH.z);
    from.copy(stalker.root.position).setY(0);
    stalker.root.visible = true;
    go("caca");
    sound.screech(side(from));
    emit("estacao-ouviu");
  };

  /** Anda de um lado ao outro, para no meio de cada volta e fareja. */
  const prowl = (delta: number) => {
    const part = since / PROWL;
    const legs = [[0, 0.3, HATCH.x, way * reach], [0.3, 0.44, way * reach, way * reach], [0.44, 0.84, way * reach, -way * reach * 0.55], [0.84, 1, -way * reach * 0.55, HATCH.x]] as const;
    const [begin, end, left, right] = legs.find(([, end]) => part < end) ?? legs[3];
    const along = ease(Math.min(1, (part - begin) / (end - begin)));
    const x = left + (right - left) * along;
    const { position, rotation } = stalker.root;
    const speed = Math.abs(x - position.x) / Math.max(delta, 0.001);
    position.set(x, 0, HATCH.z - 0.6);
    const facing = left === right ? 0 : Math.sign(right - left) * 1.45;
    rotation.y += (facing - rotation.y) * Math.min(1, delta * 5);
    step += speed * delta * 3.1;
    stalker.pose(since, { step, stride: Math.min(1, speed / 1.2), crouch: 0.22, turn: left === right ? Math.sin(since * 2.4) * 0.8 : -rotation.y * 0.35 });
  };

  return {
    group,
    sky: 0x05070a,
    fog: [9, 40],
    exposure: 1.12,
    reflections: 0.42,
    target: orb(0x37f08c, 0x14d870, 1.4),
    shard: 0x9dffc6,
    door: new T.MeshStandardMaterial({ color: 0x6f6a59, roughness: 0.7, metalness: 0.15 }),
    props: [
      {
        object: android,
        hit() {
          angry = 2.6;
          sound.pop(side(android.position));
          if (!spoke) emit("androide");
          spoke = true;
        },
      },
      { object: stalker.root, hit: () => burst(stalker.face(), 0xb8ff3c) },
    ],
    noise: hunted,
    reset() {
      go("longe");
      arrives = 3.5 + Math.random() * 3;
      way = Math.random() < 0.5 ? -1 : 1;
      stalker.root.visible = blip.visible = spoke = false;
      angry = 0;
    },
    fit(edge) {
      android.position.x = within(4.35, android.position.z, 0.45, edge);
      tracker.position.x = within(-4.3, tracker.position.z, 0.85, edge);
      post.position.x = tracker.position.x - 0.1;
      reach = within(3.4, HATCH.z, 0.6, edge);
    },
    update(seconds, delta, playing) {
      planet.rotation.y = seconds * 0.006;
      ring.rotation.z = seconds * 0.004;
      sweep.rotation.z = -seconds * 2.6;
      angry = Math.max(0, angry - delta);
      eyes.color.set(angry ? 0xff2a1a : 0xe9f6ff);

      const visiting = now !== "longe" && now !== "foi";
      // A energia cai com ela por perto, e some de vez no bote.
      const wanted = now === "caca" ? (since > HUNT * 0.72 ? 0 : 0.18) : visiting ? 0.3 : 1;
      power += (wanted - power) * Math.min(1, delta * (now === "caca" ? 16 : 3.5));
      const flicker = still ? 1 : visiting ? (Math.sin(seconds * 31) * Math.sin(seconds * 17.3) > 0.55 ? 0.35 : 1) : Math.sin(seconds * 23) * Math.sin(seconds * 3.1) > 0.93 ? 0.5 : 1;
      lamps.forEach((light, at) => (light.intensity = 8 * power * (at === 2 ? flicker : 1)));
      tubes.color.set(0xffe6c0).multiplyScalar(0.25 + 0.75 * power * flicker);
      ambient.intensity = 0.12 + 0.38 * power;
      outside.intensity = now === "caca" ? 1.1 * power : 1.1;
      alarm.intensity = visiting && now !== "caca" ? (still ? 9 : 5 + 9 * Math.max(0, Math.sin(seconds * 5))) : 0;
      rim.material.color.set(visiting ? 0xff8a1c : 0x5a3a10);

      if (!playing) return;
      since += delta;
      const { root } = stalker;

      if (visiting) {
        // Quanto mais perto, mais rápido ele apita.
        const far = now === "perto" ? 1 - (since / NEAR) * 0.75 : now === "sobe" ? 0.6 : 0.25;
        blip.visible = now !== "caca";
        const angle = root.visible ? Math.atan2(2, root.position.x) : 1.9 - since * 0.3;
        blip.position.set(Math.cos(angle) * far * RADAR * 0.86, Math.sin(angle) * far * RADAR * 0.86, 0.02);
        blip.scale.setScalar(1 + Math.max(0, nextBeep - seconds) * 1.6);
        if (now !== "caca" && seconds > nextBeep) {
          nextBeep = seconds + 0.2 + far * 0.75;
          sound.blip(side(tracker.position), 1 - far);
        }
      }

      if (now === "longe" && since > arrives) {
        go("perto");
        nextBeep = 0;
        emit("estacao-perto");
      } else if (now === "perto" && since > NEAR) {
        go("desce");
        sound.clang(side(new T.Vector3(HATCH.x, 4, HATCH.z)));
        root.visible = true;
        root.rotation.y = 0;
      } else if (now === "desce") {
        const down = Math.min(1, since / DROP);
        root.position.set(HATCH.x, 3.6 * (1 - down * down), HATCH.z);
        stalker.pose(seconds, { crouch: 1 - Math.abs(down - 0.6) * 0.5 });
        if (down === 1) {
          go("ronda");
          step = 0;
        }
      } else if (now === "ronda") {
        prowl(delta);
        if (since > PROWL) {
          go("sobe");
          sound.clang(side(root.position));
        }
      } else if (now === "sobe") {
        const up = Math.min(1, since / LEAVE);
        root.position.set(HATCH.x, 3.9 * up * up, HATCH.z);
        stalker.pose(seconds, { crouch: 1 - up * 0.8 });
        if (up === 1) {
          go("foi");
          root.visible = blip.visible = false;
          emit("organismo");
        }
      } else if (now === "caca") {
        const run = Math.min(1, since / HUNT);
        // Com movimento reduzido ela não vem para cima: as luzes apagam, e só.
        const near = still ? 0 : run ** 1.7;
        root.position.set(from.x * (1 - near), -0.15 * near, from.z + (-1.35 - from.z) * near);
        root.rotation.y = Math.atan2(-root.position.x, -root.position.z);
        step += delta * 21;
        stalker.pose(seconds, { step, stride: 1, crouch: 0.35 * (1 - near) + 0.12, rage: Math.min(1, run * 2) });
        if (run === 1) {
          go("foi");
          root.visible = blip.visible = false;
          shake();
        }
      }
    },
  };
}
