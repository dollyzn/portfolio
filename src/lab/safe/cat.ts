import { createMood, type Hand, type Opening, type Said, type Tale } from "./mood";
import { POSES, stanceOf, tailOf, through, type Stance } from "./pose";
import type { Throat } from "./throat";

type Point = { x: number; y: number };
/** O mais rápido que um carinho pode ser, em unidades do desenho por segundo: acima disso é brincadeira. */
const GENTLE = 900;
const near = (low: number, value: number, high: number) => Math.min(high, Math.max(low, value));

/** Os números de uma pose em uma fila só, para a mola andar com todos do mesmo jeito. */
const flat = (stance: Stance) => {
  const { body, head, legs, tail, haunch, away } = POSES[stance];
  return [...body, ...head, ...legs, ...tail, ...haunch, away];
};
const PARTS = { body: 20, head: 3, legs: 8, tail: 9, haunch: 8 };

/** O gato inteiro: junta o temperamento, o corpo desenhado e a voz. */
export function createCat({ svg, throat, opening, still, onTale }: { svg: SVGSVGElement; throat: Throat; opening: Opening; still: boolean; onTale(tale: Tale): void }) {
  const mood = createMood(opening);
  const part = (name: string) => svg.querySelector<SVGElement>(`[data-part="${name}"]`)!;
  const [body, tail, haunch, head, face, pawA, pawB, earA, earB, mouth, shout, whiskers, front, innerA, innerB] = ["body", "tail", "haunch", "head", "face", "paw-a", "paw-b", "ear-a", "ear-b", "mouth", "shout", "whiskers", "front", "inner-a", "inner-b"].map(part);
  const eyes = ["a", "b"].map((side) => ({ ball: part(`eye-${side}`), pupil: part(`pupil-${side}`), lid: part(`lid-${side}`) }));
  const root = part("cat");

  let hidden = opening === "peek";
  const now = flat(hidden ? "hidden" : stanceOf(mood.act));
  const pace = now.map(() => 0);
  const look = { x: 0, y: 0, wide: 0.4, open: opening === "asleep" ? 0 : 1, ears: 0, turn: 0, mouth: 0, lash: 0 };
  let clock = 0;
  let phase = 0;
  let hand: (Point & { at: number }) | null = null;
  let speed = 0;
  let travelled = 0;
  let gaze: Point = { x: 0, y: 0 };
  let wander = 1.5;
  let blink = 3;
  let shut = 0;
  let talk = 0;
  let swat = 0;
  let aim: Point = { x: 380, y: 430 };
  let tale: Tale | null = null;
  let purr = -1;
  let told = 0;

  const over = (point: Point) => Math.hypot((point.x - now[PARTS.body]) / 1.15, point.y - now[PARTS.body + 1]) < 120 || (point.x > 350 && point.x < 780 && point.y > now[9] - 20 && point.y < 500);

  const hear = (word: Said) => {
    throat.say(word);
    if (word === "swat") swat = 0.42;
    else if (word === "hiss") talk = 0.7;
    else if (word === "yawn") talk = 1.5;
    else if (word !== "steps") talk = word === "content" ? 0.45 : 0.9;
  };

  return {
    /** Onde está o cursor ou o dedo, em pixels da tela. */
    reach(x: number, y: number) {
      const matrix = svg.getScreenCTM();
      if (!matrix) return;
      const point = new DOMPoint(x, y).matrixTransform(matrix.inverse());
      const at = performance.now();
      if (hand) travelled += Math.hypot(point.x - hand.x, point.y - hand.y);
      hand = { x: point.x, y: point.y, at };
    },
    leave: () => void (hand = null),
    pat: () => mood.pat(),
    step(seconds: number) {
      clock += seconds;
      if (hand && performance.now() - hand.at > 6000) hand = null;
      speed += ((seconds ? travelled / seconds : 0) - speed) * Math.min(1, seconds * 12);
      travelled = 0;
      const touching = !!hand && over(hand);
      const input: Hand = {
        stroking: touching && speed > 30 && speed < GENTLE,
        tease: hand && speed >= GENTLE * 0.7 && Math.hypot(hand.x - now[20], hand.y - now[21]) < 420 ? Math.min(1, speed / 2600) : 0,
      };
      mood.tick(seconds, input);
      for (const word of mood.words()) hear(word);
      if (mood.tale !== tale && mood.tale) onTale((tale = mood.tale));
      told += seconds;
      const { act, feel, purring } = mood;
      const wanted = purring ? 0.45 + feel.fond * 0.5 : act === "asleep" ? 0.26 : 0;
      if (Math.abs(wanted - purr) > 0.06 || told > 1) {
        throat.purr((purr = wanted));
        told = 0;
      }
      root.toggleAttribute("data-purring", purring);
      root.toggleAttribute("data-asleep", act === "asleep" && feel.sleepy > 0.6);

      // Atrás do ouro ele só passa para a frente quando está todo escondido.
      if (hidden && act !== "peek" && act !== "duck") hidden = false;
      front.setAttribute("opacity", hidden ? "1" : "0");

      // O corpo: uma mola por número, mais dura quando ele pula.
      const goal = flat(act === "peek" && clock < 0.7 ? "hidden" : stanceOf(act));
      const stiff = act === "stretch" ? 26 : act === "peek" ? 34 : 60;
      for (let at = 0; at < now.length; at++) {
        if (still) now[at] = goal[at];
        else {
          pace[at] += ((goal[at] - now[at]) * stiff - pace[at] * 2 * Math.sqrt(stiff) * 0.86) * seconds;
          now[at] += pace[at] * seconds;
        }
      }
      let from = 0;
      const [trunk, skull, legs, rear, thigh] = Object.values(PARTS).map((size) => now.slice(from, (from += size)));
      const away = near(0, now[from], 1);
      const breath = still ? 0 : Math.sin(clock * (act === "asleep" ? 1.9 : 2.6)) * (act === "asleep" ? 4.5 : 2.4);
      const shiver = purring && !still ? Math.sin(clock * 82) * 0.7 : 0;
      for (const at of [5, 7, 9, 11, 13]) trunk[at] -= breath - shiver;
      body.setAttribute("d", through(trunk, true));
      haunch.setAttribute("d", through(thigh, false));

      // O rabo conta o humor: manso balança, irritado chicoteia.
      const cross = act === "back" ? Math.max(0.45, feel.cross) : feel.cross;
      look.lash += ((act === "asleep" ? 0.3 : 1 + feel.keen * 2.4 + (cross > 0.45 ? cross * 5 : 0)) - look.lash) * Math.min(1, seconds * 5);
      phase += seconds * (1.2 + look.lash * 1.5);
      tail.setAttribute("d", tailOf(rear, still ? 0 : phase, still ? 0 : 1 + look.lash * 1.25));

      // Olhar: segue a mão; sem ela, passeia.
      wander -= seconds;
      if (wander < 0) {
        wander = 1.2 + Math.random() * 2.8;
        gaze = Math.random() < 0.4 ? { x: 0, y: 0 } : { x: Math.random() * 2 - 1, y: Math.random() - 0.5 };
      }
      const toward = hand ? { x: near(-1, (hand.x - skull[0]) / 260, 1), y: near(-1, (hand.y - skull[1]) / 220, 1) } : still ? { x: 0, y: 0 } : gaze;
      const quick = Math.min(1, seconds * (3 + feel.keen * 9));
      look.x += (toward.x - look.x) * quick;
      look.y += (toward.y - look.y) * quick;

      blink -= seconds;
      if (blink < 0) [blink, shut] = [2.5 + Math.random() * 5, feel.fond > 0.3 ? 0.7 : 0.13];
      shut -= seconds;
      const awake = act === "asleep" ? (feel.sleepy < 0.7 ? 0.35 : 0) : feel.fond > 0.6 && purring ? 0.1 : cross > 0.6 ? 0.55 : act === "stretch" ? 0.12 : 1 - feel.sleepy * 0.45;
      const slow = Math.min(1, seconds * (shut > 0 ? 22 : 9));
      look.open += ((shut > 0 && !still ? 0 : awake) - look.open) * slow;
      look.wide += ((feel.keen > 0.3 ? 0.55 + feel.keen * 0.45 : hidden ? 0.9 : 0.34 + feel.fond * 0.25) - look.wide) * Math.min(1, seconds * 5);
      for (const [side, { ball, pupil, lid }] of eyes.entries()) {
        // Dormindo e cutucado, ele abre um olho só.
        const open = act === "asleep" && side === 0 ? 0 : look.open;
        const seen = open > 0.14;
        ball.setAttribute("ry", (17 * Math.max(0.01, open)).toFixed(1));
        pupil.setAttribute("ry", (15 * Math.max(0.01, open)).toFixed(1));
        pupil.setAttribute("rx", (3.5 + look.wide * 10).toFixed(1));
        pupil.setAttribute("transform", `translate(${(look.x * 7).toFixed(1)} ${(look.y * 5 * open).toFixed(1)})`);
        ball.setAttribute("opacity", seen ? "1" : "0");
        pupil.setAttribute("opacity", seen ? "1" : "0");
        lid.setAttribute("opacity", seen ? "0" : "1");
      }

      // Orelhas: para a frente na curiosidade, para trás na irritação; dormindo, tremem sozinhas.
      const flat01 = cross > 0.5 ? near(0, (cross - 0.4) * 2, 1) : 0;
      const twitch = !still && Math.sin(clock * 0.9) > 0.985 ? Math.sin(clock * 50) * 9 : 0;
      look.ears += (flat01 - look.ears) * Math.min(1, seconds * 8);
      const lift = 1 - look.ears * 0.42 + feel.keen * 0.06;
      earA.setAttribute("transform", `rotate(${(-look.ears * 34 + look.x * 5 + twitch).toFixed(1)} -46 -44) translate(0 ${(-44 * (1 - lift)).toFixed(1)}) scale(1 ${lift.toFixed(3)})`);
      earB.setAttribute("transform", `rotate(${(look.ears * 34 + look.x * 5).toFixed(1)} 46 -44) translate(0 ${(-44 * (1 - lift)).toFixed(1)}) scale(1 ${lift.toFixed(3)})`);

      const free = act === "asleep" ? 0.12 : act === "stretch" ? 0.3 : 1;
      const lean = purring && hand ? near(-1, (hand.x - skull[0]) / 160, 1) * feel.fond : 0;
      const nod = purring && !still ? Math.sin(clock * 1.7) * 3 * feel.fond : 0;
      head.setAttribute("transform", `translate(${(skull[0] + (look.x * 9 + lean * 10) * free).toFixed(1)} ${(skull[1] + look.y * 7 * free - breath * 0.6 + shiver).toFixed(1)}) rotate(${(skull[2] + (look.x * 5 + lean * 9 + nod) * free).toFixed(1)})`);
      face.setAttribute("transform", `translate(${(look.x * 11 * free + away * 170).toFixed(1)} ${(look.y * 6 * free).toFixed(1)})`);

      for (const seen of [whiskers, innerA, innerB, pawB]) seen.setAttribute("opacity", (1 - away).toFixed(2));

      talk -= seconds;
      look.mouth += ((talk > 0 ? 1 : 0) - look.mouth) * Math.min(1, seconds * 14);
      mouth.setAttribute("ry", (look.mouth * 14).toFixed(1));
      shout.setAttribute("opacity", (look.mouth * (away > 0.5 ? 0 : 0.9)).toFixed(2));

      // A patada sai na direção da mão e volta.
      swat -= seconds;
      if (hand && swat > 0.3) aim = { x: near(skull[0] - 190, hand.x, skull[0] + 60), y: near(skull[1] - 40, hand.y, 470) };
      const hit = swat > 0 && !still ? Math.sin((1 - swat / 0.42) * Math.PI) : 0;
      const paw = [legs[2] + (aim.x - legs[2]) * hit, legs[3] + (aim.y - legs[3]) * hit];
      pawA.setAttribute("d", `M${legs[0].toFixed(1)} ${legs[1].toFixed(1)}L${paw[0].toFixed(1)} ${paw[1].toFixed(1)}`);
      pawB.setAttribute("d", `M${legs[4].toFixed(1)} ${legs[5].toFixed(1)}L${legs[6].toFixed(1)} ${legs[7].toFixed(1)}`);
    },
  };
}
export type Cat = ReturnType<typeof createCat>;
