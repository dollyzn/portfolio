import * as T from "three";
import { paint, seeded } from "../skins";
import { within } from "./edge";
import { fairyLights, fireworks, santaHat } from "./festive";
import { createPipo } from "./pipo";
import { orb, type World, type WorldContext } from "./world";

/** Orla à noite, com um sol que não se põe. O carrinho do canto é de verdade. */
export function buildCity({ sound, emit, burst, side, season }: WorldContext): World {
  const group = new T.Group();
  const add = <M extends T.Material | T.Material[]>(geometry: T.BufferGeometry, material: M, x: number, y: number, z: number, parent: T.Object3D = group) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const lit = (color: number) => new T.MeshBasicMaterial({ color, toneMapped: false });
  const plain = (color: number, roughness = 0.8) => new T.MeshStandardMaterial({ color, roughness, envMapIntensity: 0.4 });

  const sky = paint(2048, 1024, (g, w, h) => {
    const night = g.createLinearGradient(0, 0, 0, h);
    night.addColorStop(0, "#090617");
    night.addColorStop(0.7, "#24103f");
    night.addColorStop(0.88, "#7a1f6b");
    night.addColorStop(1, "#ff6a5f");
    g.fillStyle = night;
    g.fillRect(0, 0, w, h);
    const random = seeded(88);
    g.fillStyle = "#fff";
    for (let at = 0; at < 620; at++) {
      g.globalAlpha = random() * 0.8;
      const size = random() > 0.92 ? 3 : 1.5;
      g.fillRect(random() * w, random() ** 1.5 * h * 0.8, size, size);
    }
    g.globalAlpha = 1;
  });
  // Curvo, para não acabar quando a mira vai para o lado.
  const reach = 2.9;
  add(new T.CylinderGeometry(80, 80, 112, 48, 1, true, Math.PI - reach / 2, reach), new T.MeshBasicMaterial({ map: sky, side: T.BackSide, fog: false, toneMapped: false }), 0, 55, 0);
  const sun = paint(512, 512, (g, w, h) => {
    const heat = g.createLinearGradient(0, 0, 0, h);
    heat.addColorStop(0, "#ffe07a");
    heat.addColorStop(0.5, "#ff7a6b");
    heat.addColorStop(1, "#ff2f92");
    g.fillStyle = heat;
    g.beginPath();
    g.arc(w / 2, h / 2, w / 2 - 4, 0, 7);
    g.fill();
    g.globalCompositeOperation = "destination-out";
    for (let at = 0; at < 8; at++) g.fillRect(0, h * 0.5 + at * 32, w, 5 + at * 2.6);
  });
  add(new T.PlaneGeometry(26, 26), new T.MeshBasicMaterial({ map: sun, transparent: true, fog: false, toneMapped: false }), 0, 11, -74);

  // Prédios com janelas acesas, mais altos nas pontas para o sol aparecer no meio.
  const random = seeded(1402);
  const facades = [0, 1, 2].map((seed) => {
    const pick = seeded(seed * 77 + 5);
    return paint(128, 256, (g, w, h) => {
      g.fillStyle = "#130a26";
      g.fillRect(0, 0, w, h);
      for (let y = 8; y < h - 6; y += 14) for (let x = 8; x < w - 8; x += 15) {
        if (pick() < 0.45) continue;
        g.globalAlpha = 0.35 + pick() * 0.65;
        g.fillStyle = ["#ffd37a", "#ff8ac2", "#6fe6ff"][Math.floor(pick() ** 2 * 3)];
        g.fillRect(x, y, 8, 7);
      }
      g.globalAlpha = 1;
    });
  });
  const roof = plain(0x0d071c);
  const walls = facades.map((map) => new T.MeshBasicMaterial({ map }));
  for (const side of [-1, 1]) for (let at = 0; at < 14; at++) {
    const tall = 7 + random() * 7 + Math.min(at, 6) * 1.5;
    const wide = 3.6 + random() * 1.6;
    const wall = walls[Math.floor(random() * 3)];
    add(new T.BoxGeometry(wide, tall, 4), [wall, wall, roof, roof, wall, wall], side * (10 + at * 4.4), tall / 2, -36 - random() * 9 + at * 2.1);
  }

  // Mar com as linhas de luz, calçadão de ondas e a avenida no meio.
  const grid = paint(256, 256, (g, w, h) => {
    g.fillStyle = "#12082a";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#ff3fb4";
    g.lineWidth = 5;
    g.strokeRect(0, 0, w, h);
  });
  grid.repeat.set(76, 22);
  add(new T.PlaneGeometry(190, 55), new T.MeshBasicMaterial({ map: grid }), 0, 0, -46.5).rotation.x = -Math.PI / 2;
  const waves = paint(256, 256, (g, w, h) => {
    g.fillStyle = "#a396c2";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#1b1630";
    for (const y of [0, h / 2]) {
      g.beginPath();
      for (let x = 0; x <= w; x += 4) g.lineTo(x, y + h * 0.13 + Math.sin((x / w) * Math.PI * 2) * h * 0.1);
      for (let x = w; x >= 0; x -= 4) g.lineTo(x, y + h * 0.38 + Math.sin((x / w) * Math.PI * 2) * h * 0.1);
      g.fill();
    }
  });
  waves.repeat.set(36, 6.8);
  add(new T.PlaneGeometry(90, 17), new T.MeshStandardMaterial({ map: waves, roughness: 0.55 }), 0, 0.01, -6.7).rotation.x = -Math.PI / 2;
  add(new T.PlaneGeometry(90, 5.4), plain(0x17142a, 0.5), 0, 0.02, -17.6).rotation.x = -Math.PI / 2;
  for (let x = -40; x <= 40; x += 3.2) add(new T.BoxGeometry(1.5, 0.02, 0.1), lit(0xffd37a), x, 0.03, -17.6);
  for (const z of [-14.9, -20.3]) add(new T.BoxGeometry(90, 0.12, 0.16), lit(z < -16 ? 0x35f0ff : 0xff3fb4), 0, 0.06, z);

  // Palmeiras.
  const bark = plain(0x2a1838);
  const leaf = new T.MeshStandardMaterial({ color: 0x14384a, roughness: 0.8, side: T.DoubleSide, emissive: 0x0f5a66, emissiveIntensity: 0.35 });
  const blade = new T.Shape([new T.Vector2(0, 0), new T.Vector2(0.75, 0.3), new T.Vector2(2.5, 0), new T.Vector2(0.75, -0.3)]);
  const crowns: T.Group[] = [];
  for (const [x, z, tall] of [[-8.4, -12.6, 5.6], [8.6, -12.4, 6.2], [-13, -21.8, 7], [12.5, -22, 6.6], [5.6, -22.2, 5.4], [-5.8, -22.4, 5.8]]) {
    const lean = x > 0 ? -0.7 : 0.7;
    const curve = new T.QuadraticBezierCurve3(new T.Vector3(x, 0, z), new T.Vector3(x + lean * 0.1, tall * 0.55, z), new T.Vector3(x + lean, tall, z));
    group.add(new T.Mesh(new T.TubeGeometry(curve, 12, 0.13, 8), bark));
    const crown = new T.Group();
    crown.position.set(x + lean, tall, z);
    for (let at = 0; at < 9; at++) {
      const way = new T.Group();
      way.rotation.y = (at / 9) * Math.PI * 2;
      const frond = new T.Mesh(new T.ShapeGeometry(blade), leaf);
      frond.rotation.set(-Math.PI / 2, at % 2 ? 0.55 : 0.2, 0);
      way.add(frond);
      crown.add(way);
    }
    group.add(crown);
    crowns.push(crown);
  }

  // Carros que passam: o farol vai na frente, a lanterna fica atrás.
  const cars = [[0xe0358f, 1, 9], [0x2f6bff, -1, 7], [0xf2c14e, 1, 6]].map(([color, way, speed], index) => {
    const car = new T.Group();
    const paintwork = plain(color, 0.3);
    add(new T.BoxGeometry(3.6, 0.5, 1.5), paintwork, 0, 0.55, 0, car);
    add(new T.BoxGeometry(1.7, 0.42, 1.3), plain(0x0c0a18, 0.15), -0.25, 0.98, 0, car);
    for (const x of [-1.15, 1.15]) for (const z of [-0.7, 0.7]) add(new T.CylinderGeometry(0.32, 0.32, 0.2, 16), plain(0x08070f), x, 0.32, z, car).rotation.x = Math.PI / 2;
    for (const z of [-0.5, 0.5]) {
      add(new T.BoxGeometry(0.06, 0.14, 0.34), lit(0xfff2c4), 1.81, 0.6, z, car);
      add(new T.BoxGeometry(0.06, 0.12, 0.4), lit(0xff2a4a), -1.81, 0.62, z, car);
    }
    add(new T.BoxGeometry(3.2, 0.04, 1.6), lit(color), 0, 0.2, 0, car);
    car.position.set(-30 + index * 21, 0, way > 0 ? -16.3 : -18.9);
    car.rotation.y = way > 0 ? 0 : Math.PI;
    group.add(car);
    return { car, way, speed };
  });

  // O carrinho de pastel.
  const cart = new T.Group();
  const cream = plain(0xf4e6c8);
  const red = plain(0xd8322f);
  add(new T.BoxGeometry(2.3, 0.85, 1.1), red, 0, 0.85, 0, cart);
  add(new T.BoxGeometry(2.45, 0.08, 1.25), cream, 0, 1.3, 0, cart);
  for (const x of [-0.75, 0.75]) add(new T.TorusGeometry(0.34, 0.05, 8, 24), plain(0x1a1626), x, 0.36, 0.6, cart);
  for (const x of [-1.1, 1.1]) add(new T.CylinderGeometry(0.03, 0.03, 1.3, 8), cream, x, 1.95, 0.5, cart);
  for (let at = 0; at < 8; at++) {
    const flap = add(new T.BoxGeometry(0.33, 0.05, 1.5), at % 2 ? cream : red, -1.155 + at * 0.33, 2.62, 0.1, cart);
    flap.rotation.x = 0.2;
  }
  const golden = plain(0xd9953a, 0.55);
  const pastries = Array.from({ length: 5 }, (_, at) => {
    const pastry = add(new T.CapsuleGeometry(0.09, 0.24, 4, 10), golden, -0.7 + at * 0.34, 1.42, 0.25, cart);
    pastry.rotation.z = Math.PI / 2 + (at % 2 ? 0.25 : -0.2);
    return pastry;
  });
  // O vão entre o balcão e o toldo também é o carrinho: quem atira ali está pedindo.
  add(new T.BoxGeometry(2.2, 1.3, 0.9), new T.MeshBasicMaterial({ visible: false }), 0, 1.95, 0, cart);
  const sign = paint(1024, 256, (g, w, h) => {
    g.fillStyle = "#170a2c";
    g.fillRect(0, 0, w, h);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = "700 148px system-ui, sans-serif";
    g.shadowColor = "#ff9d2e";
    g.shadowBlur = 34;
    g.strokeStyle = "#ffb347";
    g.lineWidth = 9;
    g.strokeText("JJ PASTÉIS", w / 2, h / 2 + 6, w - 90);
    g.fillStyle = "#fff3d1";
    g.fillText("JJ PASTÉIS", w / 2, h / 2 + 6, w - 90);
    g.shadowBlur = 0;
    g.strokeStyle = "#35f0ff";
    g.lineWidth = 8;
    g.strokeRect(12, 12, w - 24, h - 24);
  });
  const neon = new T.MeshBasicMaterial({ map: sign, toneMapped: false });
  add(new T.BoxGeometry(2.6, 0.65, 0.08), [roof, roof, roof, roof, neon, roof], 0, 3.1, 0.55, cart);
  // Atrás de onde os alvos nascem: na frente, ele esconderia algum.
  const STALL = -6.1;
  cart.position.set(STALL, 0, -13.7);
  cart.rotation.y = 0.38;
  cart.scale.setScalar(1.42);
  group.add(cart);
  const lamp = new T.PointLight(0xffa04a, 14, 8, 1.6);
  const LAMP = -5.3;
  lamp.position.set(LAMP, 3.2, -11.6);

  // Cada pedido leva um pastel do balcão. Quando acaba, o Pipo aparece com a reposição.
  let left = pastries.length;
  let wait = 0;
  const stock = (count: number) => {
    left = count;
    pastries.forEach((pastry, at) => (pastry.visible = at < count));
  };
  const pipo = createPipo(
    { from: new T.Vector3(-5.6, 0, -15), to: new T.Vector3(-2.5, 0, -13.6), festive: season === "natal" },
    {
      chirp: (at, notes) => sound.chirp(side(at), notes),
      onAsk: () => emit("pipo-pergunta"),
      onAnswer(approved, at) {
        if (!approved) return emit("pipo-recusado");
        stock(pastries.length);
        burst(at, 0xffd257);
        emit("pipo");
      },
      onHurt(at) {
        burst(at, 0xffb27a);
        emit("pipo-atingido");
      },
    },
  );
  group.add(...pipo.objects);

  // Uma vez por rodada, alguém passa por cima de tudo isso.
  const ship = new T.Group();
  const hull = new T.Mesh(new T.SphereGeometry(1.7, 28, 14), new T.MeshStandardMaterial({ color: 0x9aa4ba, metalness: 0.7, roughness: 0.3 }));
  hull.scale.y = 0.26;
  ship.add(hull);
  add(new T.SphereGeometry(0.75, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshStandardMaterial({ color: 0x8effc8, emissive: 0x2dff9a, emissiveIntensity: 0.6, transparent: true, opacity: 0.85 }), 0, 0.28, 0, ship);
  const ring = new T.Group();
  for (let at = 0; at < 10; at++) add(new T.SphereGeometry(0.12, 8, 6), lit(at % 2 ? 0x7dff9a : 0xffe27a), Math.cos((at / 10) * Math.PI * 2) * 1.55, -0.12, Math.sin((at / 10) * Math.PI * 2) * 1.55, ring);
  ship.add(ring);
  if (season === "natal") {
    const hat = santaHat();
    hat.scale.setScalar(1.05);
    hat.position.set(0.1, 0.86, 0);
    hat.rotation.z = -0.2;
    ship.add(hat);
  }
  ship.visible = false;
  group.add(ship);

  // Bem longe, por cima do mar: a bala demora, cai e o vento empurra.
  const balloon = new T.Group();
  const stripes = paint(256, 64, (g, w, h) => {
    for (let at = 0; at < 8; at++) {
      g.fillStyle = at % 2 ? "#f4e6c8" : "#ff3fb4";
      g.fillRect((at * w) / 8, 0, w / 8 + 1, h);
    }
  });
  add(new T.SphereGeometry(1.15, 28, 18), new T.MeshStandardMaterial({ map: stripes, roughness: 0.6, emissive: 0x5a1f4a, fog: false }), 0, 0, 0, balloon).scale.y = 1.12;
  add(new T.BoxGeometry(0.42, 0.34, 0.42), new T.MeshStandardMaterial({ color: 0x8a5a34, roughness: 0.9, fog: false }), 0, -2, 0, balloon);
  for (const x of [-0.18, 0.18]) add(new T.CylinderGeometry(0.015, 0.015, 0.8, 4), lit(0xf4e6c8), x, -1.5, 0, balloon);
  // A bandeirola aponta para onde o vento vai, e estica quando ele é forte.
  const flag = add(new T.PlaneGeometry(1, 0.22).translate(0.5, 0, 0), new T.MeshBasicMaterial({ color: 0xffe27a, side: T.DoubleSide, fog: false, toneMapped: false }), 0, -2.4, 0, balloon);
  group.add(balloon);
  const puff = add(new T.SphereGeometry(0.32, 10, 8), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, fog: false, toneMapped: false }), 0, 0, 0);
  puff.visible = false;
  let smoke = 0;
  let wind = 0;
  let popped = false;
  let flying: { left: number; at: T.Vector3; hit: boolean } | null = null;
  const DROP = 1.9;

  const lights = season
    ? fairyLights(Array.from({ length: 60 }, (_, at) => new T.Vector3(-14 + (at / 59) * 28, 4.4 - Math.sin((((at / 59) * 5) % 1) * Math.PI) * 0.7, -13.2)), 0.09)
    : null;
  const show = season === "ano-novo" ? fireworks(6) : null;
  if (lights) group.add(lights.group);
  if (show) group.add(show.group);

  group.add(lamp, new T.HemisphereLight(0xc79bff, 0x3a1c4e, 1.5));
  const glow = new T.DirectionalLight(0xff8a70, 1.1);
  glow.position.set(0, 6, -20);
  group.add(glow);

  const FLIGHT = 6.5;
  let played = 0;
  let arrives = 5;
  let from = -1;
  let shot = false;
  let heard = false;
  let served = false;
  let blink = 0;
  let nextShow = 0;
  const reset = () => {
    stock(pastries.length);
    wait = 0;
    pipo.reset();
    popped = false;
    flying = null;
    wind = (Math.random() < 0.5 ? -1 : 1) * (0.7 + Math.random() * 1.1);
    flag.scale.x = Math.sign(wind) * (0.5 + Math.abs(wind) * 0.7);
    played = 0;
    arrives = 3 + Math.random() * 5;
    from = Math.random() < 0.5 ? -1 : 1;
    shot = heard = served = ship.visible = false;
  };

  return {
    group,
    sky: 0x2a1040,
    fog: [34, 88],
    exposure: 1.1,
    reflections: 0.7,
    target: orb(0x0fd6b0, 0x12ffca, 1.25),
    shard: 0x5affd6,
    door: new T.MeshStandardMaterial({ color: 0x3a2360, roughness: 0.4, metalness: 0.4 }),
    fit(edge) {
      const by = within(STALL, cart.position.z, 1.9, edge) - STALL;
      cart.position.x = STALL + by;
      lamp.position.x = LAMP + by;
      pipo.shift(by);
    },
    props: [
      {
        object: cart,
        hit() {
          // Uma rajada é um pedido só.
          if (wait) return;
          wait = 0.3;
          if (!left) {
            sound.dry(side(cart.position));
            if (!pipo.busy()) pipo.call();
            return;
          }
          sound.order(side(cart.position));
          blink = 0.9;
          stock(left - 1);
          if (!left) pipo.call();
          if (served) return;
          served = true;
          emit("pastel");
        },
      },
      ...pipo.props,
      {
        object: ship,
        hit() {
          shot = true;
          ship.visible = false;
          sound.boom();
          burst(ship.position, 0x7dff9a);
          emit("ovni");
        },
      },
    ],
    reset,
    long(from, way) {
      if (popped || flying) return false;
      const far = (balloon.position.z - from.z) / way.z;
      const at = from.clone().addScaledVector(way, far).add(new T.Vector3(wind, -DROP, 0));
      const off = Math.hypot(at.x - balloon.position.x, at.y - balloon.position.y);
      // Longe demais do balão, foi só um tiro perdido.
      if (off > 7) return false;
      flying = { left: 0.35, at, hit: off < 1.35 };
      return true;
    },
    update(seconds, delta, playing) {
      balloon.visible = !popped;
      balloon.position.set(5.5 + Math.sin(seconds * 0.23) * 1.2, 19 + Math.sin(seconds * 0.5) * 0.4, -64);
      flag.rotation.z = Math.sin(seconds * 6) * 0.08;
      if (flying && (flying.left -= delta) <= 0) {
        puff.position.copy(flying.at);
        puff.visible = true;
        smoke = 1;
        if (flying.hit) {
          popped = true;
          sound.pop(side(balloon.position));
          emit("longe");
        }
        flying = null;
      }
      smoke = Math.max(0, smoke - delta * 0.9);
      puff.visible = smoke > 0;
      puff.scale.setScalar(1 + (1 - smoke) * (popped ? 5 : 1.6));
      puff.material.opacity = smoke;
      for (const { car, way, speed } of cars) {
        car.position.x += way * speed * delta;
        if (Math.abs(car.position.x) > 34) car.position.x = -way * 34;
      }
      crowns.forEach((crown, index) => (crown.rotation.z = Math.sin(seconds * 0.9 + index) * 0.05));
      blink = Math.max(0, blink - delta);
      wait = Math.max(0, wait - delta);
      // Sem pastel, o letreiro apaga.
      neon.color.setScalar(!left ? 0.22 : blink && Math.floor(blink * 12) % 2 ? 0.35 : 1);
      pipo.update(delta);
      lights?.update(seconds);
      if (show) {
        if (seconds > nextShow) {
          nextShow = seconds + 0.7 + Math.random() * 1.1;
          show.launch(new T.Vector3(T.MathUtils.randFloatSpread(44), 0, -48), T.MathUtils.randFloat(13, 22), T.MathUtils.randFloat(4, 7));
        }
        show.update(delta);
      }
      if (!playing || shot) return;
      played += delta;
      const part = (played - arrives) / FLIGHT;
      ship.visible = part >= 0 && part <= 1;
      if (!ship.visible) return;
      if (!heard) {
        heard = true;
        sound.warble(from);
      }
      ship.position.set(from * T.MathUtils.lerp(-17, 17, part), 7.4 + Math.sin(played * 2.2) * 0.7, -24);
      ship.rotation.z = Math.sin(played * 2.2 + 1) * 0.16;
      ring.rotation.y = played * 3;
    },
  };
}
