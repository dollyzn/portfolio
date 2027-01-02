"use client";

import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react";
import { ArrowLeftRight, Check, Flag, Flashlight, Lightbulb, Map as MapIcon, Mic, MicOff, Moon, Sailboat, X } from "lucide-react";
import { Grenze } from "next/font/google";
import { useFormatter, useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { Pairing } from "@/components/lab/pairing";
import { SenseCard } from "@/components/lab/stage";
import { useAwakeScreen } from "@/components/lab/use-awake-screen";
import { useEngine } from "@/components/lab/use-engine";
import { useLink } from "@/components/lab/use-link";
import { useSense } from "@/components/lab/use-sense";
import { useStill, useTone } from "@/components/lab/use-tone";
import { createDesk, type Desk as SoundDesk } from "@/lab/audio/desk";
import { soundFlag } from "@/lab/audio/speaker";
import { NIGHT, windOf, type Beast, type Chart, type Spot } from "@/lab/beacon/chart";
import { packPath, readMail, SIGNS, unpackPath, type Mail, type Role, type Sign } from "@/lab/beacon/mail";
import { createKeeper, createSkipper, type Word } from "@/lab/beacon/mate";
import { drawRoute, mountPaper, type PaperView, type Press, type Seen } from "@/lab/beacon/paper";
import { mountSea, type Paint } from "@/lab/beacon/sea";
import { createDeck, type Deck } from "@/lab/beacon/sound";
import { createTrip, LAMPS, litBy, steer, TRACE, type Lamp, type Light, type Trip, type TripEvent } from "@/lab/beacon/trip";
import { createSieve, pack, PIECE } from "@/lab/cans/voice";
import { CALL_FILTERS, openEar } from "@/lab/senses/media";
import { cn } from "@/lib/utils";

const wood = Grenze({ subsets: ["latin", "latin-ext"], weight: ["500", "600"], preload: false });
const LIGHTS: Record<Lamp, string> = { white: "#ffe7ae", green: "#8dfab4", red: "#ff7a5c" };
const PAINTS: Record<"light" | "dark", { sea: Paint; press: Press }> = {
  light: {
    sea: { ink: "#16283f", paper: "#f4e8cf", dusk: "#ffb38a", accent: "#ff9d5c", lamps: LIGHTS },
    press: { paper: "#f2e5c9", shade: "#cdb88e", ink: "#1d2b40", sea: "#3a5a74", accent: "#c2411c", lamps: { white: "#fff3cf", green: "#5fe394", red: "#ff6a4a" } },
  },
  dark: {
    sea: { ink: "#07090d", paper: "#e9dec6", dusk: "#f2936a", accent: "#ff9a55", lamps: LIGHTS },
    press: { paper: "#d9c9a5", shade: "#8d7a55", ink: "#141b26", sea: "#1c2c3c", accent: "#b93a17", lamps: { white: "#fff3cf", green: "#5fe394", red: "#ff6a4a" } },
  },
};
/** Recados por segundo: o outro aparelho preenche o caminho entre um e outro. */
const PACE = 12;
/** Quanto tempo o piscar do lampião mostra o barco no mapa. */
const SHOWN = 2.6;
/** Um respiro na chegada, antes de a rota cobrir a tela. */
const REST = 2600;
type Result = { how: "home" | "dawn"; time: number; route: Spot[]; bumps: { x: number; y: number; beast: Beast | null }[]; chart: Chart };
type Game = {
  id: number;
  /** A viagem de mentira que se vê antes de começar. */
  idle: boolean;
  role: Role;
  person: boolean;
  trip: Trip;
  light: Light;
  aim: Spot;
  trail: Spot[];
  traced: number;
  turn: number;
  sail: boolean;
  seen: Seen | null;
  sign: { text: string; at: number } | null;
  flashed: number;
  keeper: ReturnType<typeof createKeeper>;
  skipper: ReturnType<typeof createSkipper>;
  over: "home" | "dawn" | null;
  overAt: number;
  sent: number;
  /** O que o barco do outro contou por último, e quando chegou. */
  far: { at: number; x: number; y: number; h: number; v: number; sail: boolean; got: number } | null;
  farBumps: Result["bumps"];
  look: string;
};
const clock = () => performance.now() / 1000;
const roll = () => Math.floor(Math.random() * 1e9) + 1;
const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const other = (role: Role): Role => (role === "keeper" ? "skipper" : "keeper");

const footOf = (node: HTMLElement) => {
  const box = node.getBoundingClientRect();
  const top = document.querySelector(innerWidth >= 768 ? ".lab-controls" : ".lab-dock")?.getBoundingClientRect().top ?? box.bottom - 90;
  return clamp(box.bottom - top, 60, box.height * 0.45);
};

export default function BeaconLab() {
  const t = useTranslations("lab.items.beacon");
  const format = useFormatter();
  const tone = useTone();
  const still = useStill();
  const game = useRef<Game | null>(null);
  const desk = useRef<SoundDesk | null>(null);
  const deck = useRef<Deck | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const keys = useRef(new Set<string>());
  const tape = useRef<{ sieve: ((block: Float32Array) => number[]) | null; rest: number[]; quiet: number }>({ sieve: null, rest: [], quiet: 9 });
  const [phase, setPhase] = useState<"idle" | "go" | "over">("idle");
  const [role, setRole] = useState<Role>("skipper");
  const [round, setRound] = useState(0);
  const [sail, setSail] = useState(false);
  const [lamp, setLamp] = useState<Lamp>("white");
  const [word, setWord] = useState<{ text: string; lamp?: Lamp; id: number } | null>(null);
  const [told, setTold] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [trail, setTrail] = useState<Spot[]>([]);
  const [met, setMet] = useState(false);
  const [muted, setMuted] = useState(false);
  const [theirMic, setTheirMic] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const mark = (name: string, value: string | number) => void (host.current && (host.current.dataset[name] = String(value)));

  const say = (text: string, lamp?: Lamp) => setWord((last) => ({ text, lamp, id: (last?.id ?? 0) + 1 }));
  const wordOf = (word: Word) => {
    if (word.say === "wind") return t(word.to < 0 ? "says.windLeft" : "says.windRight");
    if (word.say === "rock") return t("says.rock", { shape: t(`shapes.${word.shape}`), side: word.side < 0 ? "left" : "right" });
    return t(`says.${word.say}`);
  };

  const pair = useLink<Mail>({
    toy: "farol",
    read: readMail,
    onMeet(first) {
      setMet(true);
      // O convite costuma sair da tela maior: é nela que o mapa fica melhor.
      if (first) start("keeper", true, 1, roll(), true);
    },
    onPart() {
      setMet(false);
      setTheirMic(false);
      const now = game.current;
      if (!now?.person || now.over) return;
      // Quem ficou segue a viagem de onde estava, com o ajudante no lugar do outro.
      say(t("took"));
      if (now.role === "skipper") return void (now.person = false);
      const { far, trip } = now;
      const from = { time: far?.at ?? 0, x: far?.x ?? trip.boat.x, y: far?.y ?? trip.boat.y, h: far?.h ?? 0, woken: [], crew: now.farBumps.flatMap(({ beast }) => (beast ? [beast] : [])) };
      Object.assign(now, { person: false, trip: createTrip(trip.chart.seed, (event) => heard.current(event), from) });
    },
    onHear(mail) {
      const now = game.current;
      if (mail.t === "start") {
        // Se os dois pedirem outra noite ao mesmo tempo, vale a de quem chegou primeiro.
        if (now?.person && !(mail.id > now.id || (mail.id === now.id && !pair.view.first))) return;
        return start(other(mail.role), true, mail.id, mail.seed, false);
      }
      if (mail.t === "mic") return setTheirMic(mail.open);
      if (mail.t === "bit" && typeof mail.data !== "string") {
        mark("voices", Number(host.current?.dataset.voices ?? 0) + 1);
        return deck.current?.speak(mail.data);
      }
      if (!now?.person) return;
      if (mail.t === "sign") return now.role === "keeper" ? showSign(mail.sign) : undefined;
      if (!("id" in mail) || mail.id !== now.id) return;
      if (mail.t === "boat" && now.role === "keeper") now.far = { ...mail, got: clock() };
      if (mail.t === "lamp" && now.role === "skipper") {
        if (mail.lamp !== now.light.lamp || (mail.on && !now.light.on)) lit(mail.lamp);
        Object.assign(now.light, { lamp: mail.lamp, on: mail.on });
        now.aim = { x: mail.x, y: mail.y };
      }
      if (mail.t === "bump" && now.role === "keeper") {
        now.farBumps.push({ x: mail.x, y: mail.y, beast: mail.beast });
        deck.current?.bump(mail.beast, 0);
        say(mail.beast ? t("bumpFar", { beast: t(`beasts.${mail.beast}`) }) : t("bumpBare"));
      }
      if (mail.t === "end" && now.role === "keeper" && !now.over) {
        pair.read()?.send({ t: "trail", id: now.id, path: packPath(now.trail) });
        finish(now, mail.how, mail.at, unpackPath(mail.path) ?? [], now.farBumps);
      }
      if (mail.t === "trail" && now.role === "skipper") setTrail(unpackPath(mail.path) ?? []);
    },
    onVoice(voice) {
      audio.current ??= new Audio();
      audio.current.srcObject = voice;
      audio.current.muted = !soundFlag.read();
      if (voice) void audio.current.play().catch(() => {});
      mark("voice", voice ? "ready" : "none");
    },
  });
  const { path } = pair.view;
  const linked = pair.view.state === "on";

  function start(mine: Role, person: boolean, id: number, seed: number, tell: boolean) {
    const trip = createTrip(seed, (event) => heard.current(event));
    const { chart } = trip;
    game.current = { id, idle: false, role: mine, person, trip, light: { x: chart.way[0], y: 15, lamp: "white", on: true }, aim: { x: chart.way[0], y: 15 }, trail: [], traced: 0, turn: 0, sail: false, seen: null, sign: null, flashed: -9, keeper: createKeeper(chart), skipper: createSkipper(chart), over: null, overAt: 0, sent: 0, far: null, farBumps: [], look: "" };
    if (tell) pair.read()?.send({ t: "start", id, seed, role: mine });
    setRole(mine);
    setRound((round) => round + 1);
    setPhase("go");
    setSail(false);
    setLamp("white");
    setResult(null);
    setTrail([]);
    say(t(mine === "keeper" ? "beginKeeper" : "beginSkipper"));
  }
  const begin = (mine: Role) => {
    deck.current?.wake();
    start(mine, met, (game.current?.id ?? 0) + 1, roll(), met);
  };

  function finish(now: Game, how: "home" | "dawn", time: number, route: Spot[], bumps: Result["bumps"]) {
    [now.over, now.overAt] = [how, clock()];
    setPhase("over");
    setTrail(now.trail);
    setTimeout(() => game.current === now && setResult({ how, time, route, bumps, chart: now.trip.chart }), REST);
    deck.current?.chime(how === "home" ? "green" : "white", 0.3);
  }
  /** O que acontece com o barco, no aparelho que faz a conta dele. */
  const heard = useRef<(event: TripEvent) => void>(() => {});
  const onEvent = (event: TripEvent) => {
    const now = game.current;
    if (!now || now.idle) return;
    const link = now.person ? pair.read() : null;
    if (event.kind === "bump") {
      const { beast, x, y } = event.bump;
      deck.current?.bump(beast, event.side);
      link?.send({ t: "bump", id: now.id, x, y, beast });
      if (now.role === "skipper") navigator.vibrate?.([30, 40, 60]);
      say(beast ? t(now.role === "skipper" ? "bump" : "bumpFar", { beast: t(`beasts.${beast}`) }) : t("bumpBare"));
      mark("bumps", now.trip.bumps.length);
    }
    if (event.kind === "gust" && now.role === "skipper") say(t(event.held ? "held" : "blown"));
    if (event.kind === "leg") {
      deck.current?.chime("green", 0.22);
      say(t("leg", { leg: event.leg }));
    }
    if (event.kind === "home" || event.kind === "dawn") {
      link?.send({ t: "end", id: now.id, how: event.kind, at: now.trip.time, path: packPath(now.trip.route) });
      finish(now, event.kind, now.trip.time, now.trip.route, now.trip.bumps);
    }
  };
  useEffect(() => void (heard.current = onEvent));

  function showSign(sign: Sign) {
    const now = game.current;
    if (!now) return;
    now.flashed = clock();
    now.sign = { text: t(`signs.${sign}`), at: clock() };
    setTold(t("signTold", { sign: t(`signs.${sign}`) }));
    deck.current?.sign(sign);
  }
  /** O lampião do barco: quem está no farol vê de onde veio. */
  const flash = (sign: Sign) => {
    const now = game.current;
    if (!now || now.over || clock() - now.flashed < 0.5) return;
    deck.current?.wake();
    deck.current?.sign(sign);
    now.flashed = clock();
    if (now.person) pair.read()?.send({ t: "sign", sign });
  };
  const hoist = (up?: boolean) => {
    const now = game.current;
    if (!now || now.over) return;
    deck.current?.wake();
    now.sail = up ?? !now.sail;
    setSail(now.sail);
    deck.current?.play("creak", { loud: 0.6 });
  };
  const light = (next: Lamp) => {
    const now = game.current;
    if (!now) return;
    deck.current?.wake();
    now.light.lamp = next;
    setLamp(next);
    deck.current?.chime(next);
  };
  /** A luz mudou de cor para quem está no barco: a tela e o som dizem o que ela quer. */
  function lit(next: Lamp) {
    setLamp(next);
    say(t(`means.${next}`), next);
    deck.current?.chime(next);
  }

  /** Um instante do jogo inteiro. As duas telas passam por aqui, cada uma com a sua metade do que se sabe. */
  const advance = (seconds: number, at: number): Game | null => {
    const now = game.current;
    if (!now) return null;
    const { trip, light } = now;
    const { idle } = now;
    const waits = now.person && !linked;
    if (now.role === "skipper" || idle) {
      if (!now.person || idle) {
        const flashed = clock() - now.flashed < SHOWN;
        const order = now.keeper.step(seconds, trip.time, litBy(trip.chart, light, trip.boat) > 0.12 || flashed ? trip.boat : null);
        if (order.lamp !== light.lamp) {
          light.lamp = order.lamp;
          if (!idle) lit(order.lamp);
        }
        now.aim = order.to;
        if (order.word && !idle && !now.over) say(wordOf(order.word));
      }
      if (idle) {
        const { helm } = now.skipper.step(seconds, trip.time, trip.boat, light);
        [now.turn, now.sail] = [helm.turn, helm.sail];
      } else {
        const held = (keys.current.has("ArrowRight") ? 1 : 0) - (keys.current.has("ArrowLeft") ? 1 : 0);
        if (held || keys.current.size) now.turn += (held - now.turn) * Math.min(1, seconds * 7);
      }
      if (!waits && !now.over) trip.step(seconds, { turn: now.turn, sail: now.sail });
      if (now.over === "home") trip.boat.v *= 0.97;
      if (now.person && linked && at - now.sent > 1 / PACE) {
        now.sent = at;
        const { x, y, h, v } = trip.boat;
        pair.read()?.cast({ t: "boat", id: now.id, at: trip.time, x, y, h, v, sail: now.sail });
      }
      if (!idle) tellLight(now);
    } else {
      const [aside, along] = [(keys.current.has("ArrowRight") ? 1 : 0) - (keys.current.has("ArrowLeft") ? 1 : 0), (keys.current.has("ArrowUp") ? 1 : 0) - (keys.current.has("ArrowDown") ? 1 : 0)];
      now.aim.x += aside * seconds * 34;
      now.aim.y += along * seconds * 34;
      if (now.person && linked && at - now.sent > 1 / PACE) {
        now.sent = at;
        pair.read()?.cast({ t: "lamp", id: now.id, x: now.aim.x, y: now.aim.y, lamp: light.lamp, on: light.on });
      }
      let boat: Spot & { h: number } = trip.boat;
      if (!now.person) {
        const { helm, flash: sent, word } = now.skipper.step(seconds, trip.time, trip.boat, light);
        if (!now.over) trip.step(seconds, helm);
        if (sent && !now.over) showSign("here");
        if (word && !now.over) say(wordOf(word));
      } else if (now.far) {
        // Entre um recado e outro, o barco segue no rumo em que estava.
        const { far } = now;
        const late = Math.min(0.4, clock() - far.got);
        boat = { x: far.x + Math.sin(far.h) * far.v * late, y: far.y + Math.cos(far.h) * far.v * late, h: far.h };
      }
      if (litBy(trip.chart, light, boat) > 0.12 || clock() - now.flashed < SHOWN || now.over) now.seen = { x: boat.x, y: boat.y, h: boat.h, at };
      mark("seen", now.seen && at - now.seen.at < 0.5 ? "yes" : "no");
    }
    steer(light, now.aim, seconds);
    const time = timeOf(now);
    if (!now.over && time - now.traced >= TRACE) {
      now.traced = time;
      now.trail.push({ x: light.x, y: light.y });
    }
    hear(now, time, idle);
    if (!idle) {
      mark("x", trip.boat.x.toFixed(1));
      mark("y", (now.far?.y ?? trip.boat.y).toFixed(1));
      mark("lamp", light.lamp);
      mark("light", `${light.x.toFixed(0)},${light.y.toFixed(0)}`);
    }
    // Na vitrine, a viagem de mentira recomeça em outro mar quando acaba.
    if (idle && trip.over) preview();
    return now;
  };
  const timeOf = (now: Game) => (now.role === "keeper" && now.person ? (now.far?.at ?? 0) + (now.far ? Math.min(0.4, clock() - now.far.got) : 0) : now.trip.time);
  /** Para quem não vê a tela: de que lado a luz está, e o que ela pede. */
  const tellLight = (now: Game) => {
    const { boat } = now.trip;
    const turn = Math.atan2(now.light.x - boat.x, now.light.y - boat.y) - boat.h;
    const bearing = Math.atan2(Math.sin(turn), Math.cos(turn));
    const look = `${now.light.lamp} ${Math.abs(bearing) < 0.3 ? "ahead" : bearing < 0 ? "left" : "right"}`;
    if (look === now.look) return;
    now.look = look;
    const [lamp, side] = look.split(" ") as [Lamp, string];
    setTold(t("lightTold", { lamp: t(`lamps.${lamp}`), side }));
  };
  const hear = (now: Game, time: number, idle: boolean) => {
    const { trip } = now;
    const { boat, chart } = trip;
    const wind = windOf(chart, time);
    let [rock, side] = [0, 0];
    if (now.role === "skipper")
      for (const one of chart.rocks) {
        const [dx, dy] = [one.x - boat.x, one.y - boat.y];
        const near = clamp(1 - (Math.hypot(dx, dy) - one.r) / 13);
        if (near > rock) [rock, side] = [near, Math.sin(Math.atan2(dx, dy) - boat.h)];
      }
    const leg = now.person && now.role === "keeper" ? Math.max(0, Math.min(2, Math.floor((now.far?.y ?? 0) / 150))) : trip.leg;
    deck.current?.sea({ speed: now.role === "keeper" ? 0.5 : clamp(boat.v / 3.5), rock, side, wind: wind.now ? 1 : wind.soon ? 0.25 * (1 - wind.left / 9) : 0, leg, on: !idle && !now.over, party: now.over === "home", crew: trip.crew });
  };

  const preview = () => {
    const trip = createTrip(roll());
    const { chart } = trip;
    game.current = { id: game.current?.id ?? 0, idle: true, role: "skipper", person: false, trip, light: { x: chart.way[0], y: 15, lamp: "green", on: true }, aim: { x: 0, y: 15 }, trail: [], traced: 0, turn: 0, sail: true, seen: null, sign: null, flashed: -9, keeper: createKeeper(chart), skipper: createSkipper(chart), over: null, overAt: 0, sent: 0, far: null, farBumps: [], look: "" };
  };
  const turnOf = useRef(advance);
  useEffect(() => void (turnOf.current = advance));
  const open = useEffectEvent(() => {
    if (!game.current) preview();
  });
  useEffect(() => {
    open();
    const made = createDesk({ volume: 0.85, limitAt: -12, room: 2, wet: 0.35 });
    desk.current = made;
    deck.current = createDeck(made);
    return () => {
      deck.current?.stop();
      made.stop();
      desk.current = deck.current = null;
      if (audio.current) audio.current.srcObject = null;
    };
  }, []);

  // A voz, com a mesma ligação dos outros experimentos: direta quando dá, e em pedaços pelo servidor quando não dá.
  const blockOf = useRef<(block: Float32Array, rate: number) => void>(() => {});
  const mic = useSense((opening) => openEar(opening, (block, rate) => blockOf.current(block, rate), CALL_FILTERS), { onStop: () => void (tape.current = { sieve: null, rest: [], quiet: 9 }) });
  const hearing = mic.state === "on";
  const openMic = hearing && !muted && met;
  const { read: readMic } = mic;
  const { read: readLink } = pair;
  useEffect(() => {
    readLink()?.talk(openMic && path === "direct" ? (readMic()?.stream.getAudioTracks()[0] ?? null) : null);
    readLink()?.send({ t: "mic", open: openMic });
  }, [openMic, path, readMic, readLink]);
  useEffect(() => soundFlag.subscribe(() => void (audio.current && (audio.current.muted = !soundFlag.read()))), []);
  useEffect(() => {
    blockOf.current = (block, rate) => {
      const now = tape.current;
      if (!openMic || path !== "relay") return void (now.rest.length = 0);
      now.sieve ??= createSieve(rate);
      now.rest.push(...now.sieve(block));
      while (now.rest.length >= PIECE) {
        const piece = Float32Array.from(now.rest.splice(0, PIECE));
        const loud = Math.sqrt(piece.reduce((sum, value) => sum + value * value, 0) / piece.length);
        // Silêncio não viaja: só a fala, e o instante depois dela.
        now.quiet = loud > 0.008 ? 0 : now.quiet + 1;
        if (now.quiet < 2) pair.read()?.send({ t: "bit", data: pack(piece) });
      }
    };
  });
  useAwakeScreen(phase === "go");

  const onKey = useEffectEvent((event: KeyboardEvent, down: boolean) => {
    if (phase !== "go" || event.ctrlKey || event.metaKey || event.altKey || (event.target as Element).closest?.("input")) return;
    if (event.key.startsWith("Arrow")) {
      event.preventDefault();
      if (down) keys.current.add(event.key);
      else {
        keys.current.delete(event.key);
        if (!keys.current.size && role === "skipper" && game.current) game.current.turn = 0;
      }
      return;
    }
    if (!down || event.repeat) return;
    const number = Number(event.key) - 1;
    if (number >= 0 && number < 3) {
      if (role === "keeper") light(LAMPS[number]);
      else flash(SIGNS[number]);
    }
    if (event.key !== " " || (event.target as Element).closest?.("button, a")) return;
    event.preventDefault();
    if (role === "skipper") hoist();
  });
  useEffect(() => {
    const [down, up] = [(event: KeyboardEvent) => onKey(event, true), (event: KeyboardEvent) => onKey(event, false)];
    const blur = () => keys.current.clear();
    addEventListener("keydown", down);
    addEventListener("keyup", up);
    addEventListener("blur", blur);
    return () => {
      removeEventListener("keydown", down);
      removeEventListener("keyup", up);
      removeEventListener("blur", blur);
    };
  }, []);

  const way = t(path === "relay" ? "viaServer" : "viaDirect");
  const going = phase === "go";
  const beasts = result?.bumps.flatMap(({ beast }) => (beast ? [t(`beasts.${beast}`)] : [])) ?? [];
  const LAMP_ICONS = { white: Lightbulb, green: Flag, red: X };
  const SIGN_ICONS = { here: Flashlight, yes: Check, no: X };
  return (
    <>
      <div ref={host} data-phase={phase} data-role={role} data-mate={met ? "person" : "virtual"} data-over={result?.how} className={cn(wood.className, "lab-beacon-stage absolute inset-0 overflow-hidden")}>
        {role === "keeper" && phase !== "idle" ? (
          <PaperStage key={`p${round}`} turn={turnOf} tone={tone} still={still} label={t("scenePaper")} words={{ left: t("windLeft"), right: t("windRight") }} wake={() => deck.current?.wake()} />
        ) : (
          <SeaStage key="sea" turn={turnOf} tone={tone} still={still} label={t("scene")} wake={() => deck.current?.wake()} />
        )}
        {word && phase !== "idle" && !result && (
          <p key={word.id} role="status" data-lamp={word.lamp} className="lab-beacon-word">
            {word.text}
          </p>
        )}
        <p role="status" className="sr-only">
          {told}
        </p>
      </div>
      {result && (
        <section aria-label={t("routeTitle")} className={cn(wood.className, "lab-beacon-end")}>
          <h2>{t(result.how === "home" ? "home" : "dawn")}</h2>
          <p>{result.how === "home" ? t("homeLine", { time: format.number(Math.floor(result.time / 60)) + ":" + String(Math.floor(result.time % 60)).padStart(2, "0") }) : t("dawnLine")}</p>
          <Route result={result} trail={trail} press={PAINTS[tone].press} still={still} label={t("routeAlt", { bumps: result.bumps.length })} />
          <p className="lab-beacon-crew">{beasts.length ? t("crew", { crew: format.list(beasts, { type: "conjunction" }) }) : t("crewNone")}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" autoFocus onClick={() => begin(other(role))} className="button button-primary min-h-11">
              <ArrowLeftRight aria-hidden className="size-4.5" />
              {t("swap")}
            </button>
            <button type="button" onClick={() => begin(role)} className="button button-quiet min-h-11">
              <Moon aria-hidden className="size-4.5" />
              {t("again")}
            </button>
          </div>
        </section>
      )}
      <Controls>
        {phase === "idle" && !met && (
          <div className="lab-beacon-roles">
            <button type="button" onClick={() => begin("skipper")} className="button button-primary">
              <Sailboat aria-hidden className="size-5" />
              {t("steerBoat")}
            </button>
            <button type="button" onClick={() => begin("keeper")} className="button button-quiet">
              <MapIcon aria-hidden className="size-5" />
              {t("keepLight")}
            </button>
          </div>
        )}
        {going && role === "skipper" && (
          <div className="lab-beacon-deck">
            <button type="button" aria-pressed={sail} onClick={() => hoist()} className="lab-beacon-sail">
              <Sailboat aria-hidden className="size-5" />
              {t(sail ? "lower" : "raise")}
            </button>
            <div role="group" aria-label={t("lantern")} className="lab-beacon-row">
              {SIGNS.map((sign) => {
                const Icon = SIGN_ICONS[sign];
                return (
                  <button key={sign} type="button" onClick={() => flash(sign)}>
                    <Icon aria-hidden className="size-4.5" />
                    {t(`signs.${sign}`)}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {going && role === "keeper" && (
          <div role="group" aria-label={t("lampOf")} className="lab-beacon-row lab-beacon-lamps">
            {LAMPS.map((one) => {
              const Icon = LAMP_ICONS[one];
              return (
                <button key={one} type="button" data-lamp={one} aria-pressed={lamp === one} onClick={() => light(one)}>
                  <Icon aria-hidden className="size-4.5" />
                  {t(`asks.${one}`)}
                </button>
              );
            })}
          </div>
        )}
        {met && hearing && (
          <div className="lab-beacon-voice">
            <button type="button" aria-pressed={muted} onClick={() => setMuted(!muted)} className="button min-h-11 border border-line bg-raised px-4">
              {muted ? <MicOff aria-hidden className="size-4.5" /> : <Mic aria-hidden className="size-4.5 text-accent" />}
              {t(muted ? "unmute" : "mute")}
            </button>
            <p role="status" data-way={path ?? "none"}>{theirMic ? way : t("theyMute")}</p>
          </div>
        )}
        {met && !hearing && <SenseCard id="microphone" sense={mic} folded why={t("whyVoice")} privacy={way} without={t("withoutVoice")} />}
        {!result && <Pairing pair={pair} why={t("pairWhy")} />}
      </Controls>
    </>
  );
}

type Turn = RefObject<(seconds: number, now: number) => Game | null>;
type StageProps = { turn: Turn; tone: "light" | "dark"; still: boolean; label: string; wake(): void };

function SeaStage({ turn, tone, still, label, wake }: StageProps) {
  const host = useRef<HTMLDivElement>(null);
  const grip = useRef<{ id: number; x: number } | null>(null);
  const current = useRef<Game | null>(null);
  const { engine, failed } = useEngine(host, (node) =>
    mountSea(node, {
      paint: PAINTS[tone].sea,
      still,
      foot: () => footOf(node),
      step(seconds, now) {
        const game = turn.current(seconds, now);
        current.current = game;
        const night = (game?.trip.time ?? 0) / NIGHT;
        const since = game?.over ? clock() - game.overAt : 0;
        const dawn = game?.over === "dawn" ? 0.42 + clamp(since / 3) * 0.58 : clamp((night - 0.72) / 0.28) * 0.42;
        return { trip: game?.trip ?? null, light: game?.light ?? { x: 0, y: 0, lamp: "white", on: false }, sail: !!game?.sail, crew: game?.trip.crew ?? [], flashed: game?.flashed ?? -9, dawn, party: game?.over === "home" };
      },
    }),
  );
  useEffect(() => void engine.current?.paint(PAINTS[tone].sea), [engine, tone]);
  const turnTo = (turn: number) => void (current.current && (current.current.turn = turn));
  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={label}
        className="lab-stage cursor-ew-resize touch-none"
        onPointerDown={(event) => {
          wake();
          event.currentTarget.setPointerCapture(event.pointerId);
          grip.current = { id: event.pointerId, x: event.clientX };
        }}
        onPointerMove={({ pointerId, clientX, currentTarget }) => {
          if (grip.current?.id === pointerId) turnTo(clamp((clientX - grip.current.x) / (Math.min(440, currentTarget.clientWidth) * 0.24), -1, 1));
        }}
        onPointerUp={() => {
          grip.current = null;
          turnTo(0);
        }}
        onPointerCancel={() => {
          grip.current = null;
          turnTo(0);
        }}
      />
      {failed && <Failed />}
    </>
  );
}

function PaperStage({ turn, tone, still, label, words, wake }: StageProps & { words: { left: string; right: string } }) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<PaperView | null>(null);
  const grip = useRef<{ id: number; x: number; y: number } | null>(null);
  const current = useRef<Game | null>(null);
  const aim = () => {
    const at = grip.current && view.current?.at(grip.current.x, grip.current.y);
    if (at && current.current) current.current.aim = at;
  };
  const { engine, failed } = useEngine(host, (node) => {
    const made = mountPaper(node, {
      press: PAINTS[tone].press,
      still,
      font: getComputedStyle(node).fontFamily,
      words,
      foot: () => footOf(node),
      head: () => (node.clientHeight < 480 ? 8 : 60),
      step(seconds, now) {
        // O papel corre por baixo do dedo parado: a luz continua sob ele.
        aim();
        const game = turn.current(seconds, now);
        current.current = game;
        const far = game?.person && game.role === "keeper";
        return { chart: game?.trip.chart ?? null, time: far ? (game?.far?.at ?? 0) : (game?.trip.time ?? 0), light: game?.light ?? { x: 0, y: 0, lamp: "white", on: false }, seen: game?.seen ?? null, sign: game?.sign ?? null, bumps: far ? (game?.farBumps ?? []) : (game?.trip.bumps ?? []), leg: far ? Math.max(0, Math.min(2, Math.floor((game?.far?.y ?? 0) / 150))) : (game?.trip.leg ?? 0) };
      },
    });
    view.current = made;
    return made;
  });
  useEffect(() => void engine.current?.paint(PAINTS[tone].press), [engine, tone]);
  const follow = (event: { pointerId: number; clientX: number; clientY: number; currentTarget: Element }) => {
    const box = event.currentTarget.getBoundingClientRect();
    grip.current = { id: event.pointerId, x: event.clientX - box.left, y: event.clientY - box.top };
    aim();
  };
  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={label}
        className="lab-stage cursor-crosshair touch-none"
        onPointerDown={(event) => {
          wake();
          event.currentTarget.setPointerCapture(event.pointerId);
          follow(event);
        }}
        onPointerMove={(event) => grip.current?.id === event.pointerId && follow(event)}
        onPointerUp={() => void (grip.current = null)}
        onPointerCancel={() => void (grip.current = null)}
      />
      {failed && <Failed />}
    </>
  );
}

function Route({ result, trail, press, still, label }: { result: Result; trail: readonly Spot[]; press: Press; still: boolean; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    let stop = () => {};
    const draw = () => {
      stop();
      stop = drawRoute(node, { chart: result.chart, route: result.route, trail, bumps: result.bumps, press, font: getComputedStyle(node).fontFamily, still });
    };
    const observer = new ResizeObserver(draw);
    observer.observe(node);
    return () => {
      observer.disconnect();
      stop();
    };
  }, [result, trail, press, still]);
  return <canvas ref={canvas} role="img" aria-label={label} className="lab-beacon-route" />;
}
