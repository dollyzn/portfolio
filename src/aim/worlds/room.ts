import * as T from "three";
import { paint, seeded, type Draw } from "../skins";
import { createBomb } from "./bomb";
import { createChicken } from "./chicken";
import { within } from "./edge";
import { christmasTree, fairyLights, fireworks, giftBox } from "./festive";
import { createPhone } from "./phone";
import { cracks, dirt, grassSide, grassTop } from "./pixels";
import { orb, type World, type WorldContext } from "./world";

type Triple = [number, number, number];

const HARDNESS = 5;

/** Sala de treino. Os alvos nascem entre o balcão e a parede do fundo. */
export function buildRoom({ sound, emit, burst, shake, side, season }: WorldContext): World {
  const scene = new T.Group();
  const concrete = (base: string, amp: number, seed: number): Draw => (g, w, h) => {
    const r = seeded(seed); g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${r() * amp})`; const s = 1 + r() * 5; g.fillRect(r() * w, r() * h, s, s); }
    g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 5; g.strokeRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 2; g.strokeRect(5, 5, w - 10, h - 10);
  };
  const mat = (tex: T.Texture, rx: number, ry: number, o: T.MeshStandardMaterialParameters) => { tex.repeat.set(rx, ry); return new T.MeshStandardMaterial({ map: tex, ...o }); };
  const plane = (w: number, h: number, m: T.Material, p: Triple, r: Triple) => { const x = new T.Mesh(new T.PlaneGeometry(w, h), m); x.position.set(...p); x.rotation.set(...r); scene.add(x); };
  const wall = concrete('#2b2e35', 0.04, 3), floor = concrete('#25282e', 0.045, 11);
  plane(16, 26, mat(paint(512, 512, floor), 8, 13, { roughness: 0.6, metalness: 0.05 }), [0, 0, -9], [-Math.PI / 2, 0, 0]);
  plane(16, 26, new T.MeshStandardMaterial({ color: 0x15181e, roughness: 1 }), [0, 5.2, -9], [Math.PI / 2, 0, 0]);
  plane(16, 5.2, mat(paint(512, 512, wall), 8, 2.6, { roughness: 0.85 }), [0, 2.6, -16], [0, 0, 0]);
  plane(26, 5.2, mat(paint(512, 512, wall), 13, 2.6, { roughness: 0.85 }), [-8, 2.6, -9], [0, Math.PI / 2, 0]);
  plane(26, 5.2, mat(paint(512, 512, wall), 13, 2.6, { roughness: 0.85 }), [8, 2.6, -9], [0, -Math.PI / 2, 0]);
  const strip = new T.MeshBasicMaterial({ color: 0xe6efff }), blue = new T.MeshBasicMaterial({ color: 0x3f8cff });
  const bar = (w: number, h: number, d: number, x: number, y: number, z: number, m: T.Material) => { const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(x, y, z); scene.add(b); };
  const dark = new T.MeshStandardMaterial({ color: 0x1b1f27, roughness: 0.6, metalness: 0.4 });
  for (const x of [-4, 4]) bar(0.16, 0.05, 20, x, 5.12, -8, strip);
  for (const x of [-7.96, 7.96]) bar(0.05, 0.05, 25, x, 0.32, -9, blue);
  bar(15.9, 0.05, 0.05, 0, 0.32, -15.95, blue);
  for (let i = 0; i < 5; i++) for (const x of [-7.75, 7.75]) bar(0.5, 5.2, 0.5, x, 2.6, -1 - i * 3.7, dark);
  for (let i = 0; i < 6; i++) bar(16, 0.22, 0.3, 0, 5.0, -0.5 - i * 3, dark);
  bar(16, 0.95, 0.35, 0, 0.475, -2.6, dark); bar(16, 0.05, 0.5, 0, 0.97, -2.6, new T.MeshStandardMaterial({ color: 0x2b3039, roughness: 0.75, metalness: 0.2 }));
  scene.add(new T.HemisphereLight(0xcfe0ff, 0x1a1d24, 0.75));
  for (const [x, z] of [[-4, -4], [4, -4], [-4, -12], [4, -12]]) { const l = new T.PointLight(0xe8efff, 20, 16, 1.7); l.position.set(x, 4.6, z); scene.add(l); }
  for (const x of [-5.5, 0, 5.5]) { const l = new T.PointLight(0x3f8cff, 3.2, 7, 1.6); l.position.set(x, 0.5, -14.4); scene.add(l); }

  // Um bloco fora do lugar, no canto escuro. Quem insistir descobre de onde ele veio.
  const grass = grassSide();
  const face = () => new T.MeshStandardMaterial({ map: grass, roughness: 1 });
  const top = new T.MeshStandardMaterial({ map: grassTop(), roughness: 1 });
  const block = new T.Mesh(new T.BoxGeometry(0.62, 0.62, 0.62), [face(), face(), top, new T.MeshStandardMaterial({ map: dirt(), roughness: 1 }), face(), face()]);
  block.position.set(-6.1, 0.32, -13.4);
  block.rotation.y = 0.5;
  const crack = new T.Mesh(new T.BoxGeometry(0.63, 0.63, 0.63), new T.MeshBasicMaterial({ transparent: true, depthWrite: false }));
  crack.visible = false;
  block.add(crack);
  scene.add(block);
  let hits = 0;

  // Um telefone que ninguém instalou. Quem completar a ligação descobre de onde ele é.
  const phone = createPhone();
  phone.root.position.set(2.7, 1.75, -15.9);
  scene.add(phone.root);
  let called = false;

  // Três galinhas soltas no fundo. Melhor deixar em paz.
  const flock = [0, 1, 2].map(() => createChicken(season === "natal"));
  for (const { root } of flock) scene.add(root);
  let stars = 0;

  // De vez em quando alguém planta uma bomba no meio da rodada.
  const bomb = createBomb({
    beep: (at, sharp) => sound.beep(side(at), sharp),
    onKey: () => sound.tick(),
    onDefuse(at) {
      sound.defused();
      burst(at, 0x6dff8a);
      emit("bomba");
    },
    onBlow(at) {
      sound.boom(side(at));
      shake();
      burst(at, 0xffa04a);
      for (const chicken of flock) chicken.fly(at);
      emit("bomba-explodiu");
    },
  });
  bomb.root.position.set(-2.9, 0, -14.3);
  bomb.root.rotation.y = 0.18;
  bomb.root.scale.setScalar(1.25);
  scene.add(bomb.root, bomb.glow);
  let rounds = 0;
  let plantAt = Infinity;

  // Nas festas, o canto direito ganha enfeite e uma caixa para abrir a tiros.
  const party = new T.Group();
  party.position.set(5.5, 0, -12.2);
  const tree = season === "natal" ? christmasTree() : null;
  const lights = season ? fairyLights(Array.from({ length: 70 }, (_, at) => new T.Vector3(-7.4 + (at / 69) * 14.8, 4.55 - Math.sin((((at / 69) * 5) % 1) * Math.PI) * 0.5, -15.3)), 0.06) : null;
  const show = season === "ano-novo" ? fireworks(7) : null;
  const box = season === "ano-novo" ? giftBox(0x14161c, 0xf0c14b, 0.72) : giftBox(0xf2f4f8, 0xd3202f);
  box.visible = season !== null;
  box.position.set(-1.35, 0, 0.7);
  box.rotation.y = 0.35;
  party.add(box);
  if (tree) party.add(tree.group);
  if (season) {
    const warm = new T.PointLight(0xffd9a0, 9, 7, 1.6);
    warm.position.set(-0.6, 2.4, 2);
    party.add(warm);
  }
  if (lights) scene.add(lights.group);
  if (show) scene.add(show.group);
  scene.add(party);
  let rockets = 0;
  let nextRocket = 0;

  return {
    group: scene,
    sky: 0x0d0f13,
    fog: [12, 34],
    exposure: 1.15,
    reflections: 0.45,
    target: orb(0x1467ff, 0x0a55ff),
    shard: 0x8dc0ff,
    door: new T.MeshStandardMaterial({ color: 0x3a414d, roughness: 0.55, metalness: 0.35 }),
    props: [
      {
        object: block,
        hit() {
          if (++hits < HARDNESS) {
            sound.dig();
            crack.material.map?.dispose();
            crack.material.map = cracks(hits);
            crack.material.needsUpdate = true;
            crack.visible = true;
            return;
          }
          block.visible = false;
          sound.crumble();
          burst(block.position, 0x8a6340);
          emit("bloco");
        },
      },
      { object: bomb.root, hit: () => bomb.nudge() },
      {
        object: box,
        hit() {
          box.visible = false;
          const at = box.getWorldPosition(new T.Vector3()).setY(0.5);
          burst(at, season === "natal" ? 0xff5a5a : 0xffd24a);
          if (show) {
            rockets = 9;
            nextRocket = 0;
          } else sound.crumble();
          emit(season === "natal" ? "presente" : "fogos");
        },
      },
      ...flock.map(({ root }) => ({
        object: root,
        hit() {
          root.visible = false;
          sound.cluck(side(root.position));
          burst(root.position.clone().setY(0.5), 0xf4f1ea);
          stars++;
          if (stars === flock.length) {
            sound.siren();
            emit("fuga");
          }
        },
      })),
      {
        object: phone.root,
        hit() {
          const lamp = phone.ring();
          sound.dial(side(phone.root.position), lamp);
          if (lamp < 3 || called) return;
          called = true;
          emit("telefone");
        },
      },
    ],
    stars: () => stars,
    noise() {
      for (const chicken of flock) chicken.scare();
    },
    reset() {
      stars = 0;
      bomb.hide();
      // Na segunda rodada, e depois mais ou menos uma em cada três.
      plantAt = ++rounds === 2 || (rounds > 2 && Math.random() < 0.34) ? 2.5 + Math.random() * 3 : Infinity;
      box.visible = season !== null;
      for (const chicken of flock) chicken.back();
    },
    press: (key) => bomb.press(key),
    fit(edge) {
      block.position.x = within(-6.1, block.position.z, 0.45, edge);
      phone.root.position.x = within(2.7, phone.root.position.z, 0.3, edge);
      party.position.x = within(5.5, party.position.z, 1.2, edge);
      for (const chicken of flock) chicken.fit(edge);
    },
    update(seconds, delta, playing) {
      if (playing && (plantAt -= delta) <= 0) {
        plantAt = Infinity;
        bomb.plant();
        emit("bomba-plantada");
      }
      if (playing) bomb.update(delta);
      for (const chicken of flock) chicken.update(delta);
      // Procurado: o azul da sala vira giroflex.
      blue.color.set(stars === flock.length && Math.floor(seconds * 5) % 2 ? 0xff2d3f : 0x3f8cff);
      tree?.update(seconds);
      lights?.update(seconds);
      show?.update(delta);
      if (show && rockets && seconds > nextRocket) {
        rockets--;
        nextRocket = seconds + 0.45;
        sound.rocket();
        show.launch(new T.Vector3(T.MathUtils.randFloatSpread(9), 0.4, T.MathUtils.randFloat(-13, -9)), T.MathUtils.randFloat(2.6, 3.9), T.MathUtils.randFloat(1, 1.6));
      }
    },
  };
}
