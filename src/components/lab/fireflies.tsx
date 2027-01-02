"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Camera, Hand, Minus, Plus, RefreshCw, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { Gathering } from "@/components/lab/gathering";
import { useAwakeScreen } from "@/components/lab/use-awake-screen";
import { useCrowd } from "@/components/lab/use-crowd";
import { useEngine } from "@/components/lab/use-engine";
import { useStill } from "@/components/lab/use-tone";
import { Xray } from "@/components/lab/xray";
import { readMail, type Mail } from "@/lab/fireflies/mail";
import { CALLS } from "@/lab/fireflies/song";
import { createVoice, type FireflyVoice, type Player } from "@/lab/fireflies/sound";
import { driftOf, orderOf, partsOf, scare, scatter, type Fly } from "@/lab/fireflies/swarm";
import { drawCircle } from "@/lab/fireflies/xray";
import { mountNight, type NightView } from "@/lab/fireflies/view";
import { keepCanvas } from "@/lab/keep";

const TOY = "vagalumes";
const ME = "eu";
/** Quem faz companhia a quem está sozinho. */
const GHOSTS = ["v1", "v2", "v3", "v4", "v5"] as const;
/** Um toque de ajuste no som, em ms. Caixa sem fio atrasa, e nem sempre o navegador sabe. */
const NUDGE = 20;
const FAR = 400;

/** A hora só deste aparelho, para quem está sozinho. */
const local = () => performance.now();

type One = { id: string; seat: number; fly: Fly; mine: boolean; lost?: boolean };

export default function FirefliesLab() {
  const t = useTranslations("lab.items.fireflies");
  const host = useRef<HTMLDivElement>(null);
  const still = useStill();
  const voice = useRef<FireflyVoice | null>(null);
  const view = useRef<NightView | null>(null);
  const [playing, setPlaying] = useState(false);
  const [turn, setTurn] = useState(0);
  const [nudge, setNudge] = useState(0);
  const [together, setTogether] = useState(false);
  /** O que o som e o desenho leem a cada instante. */
  const live = useRef({ flies: new Map<string, Fly>(), turn: 0, told: false, linked: false, wanted: false });

  const ring = useCrowd<Mail>({
    toy: TOY,
    read: readMail,
    onCome(life) {
      // O relógio comum vale desde já para quem estava: quem chega fica sabendo em que pé está cada um.
      if (live.current.told) ring.read()?.send({ t: "fly", fly: live.current.flies.get(ME)! }, life);
      if (live.current.turn) ring.read()?.send({ t: "turn", turn: live.current.turn }, life);
    },
    onGo: (life) => void live.current.flies.delete(life),
    onHear(from, mail) {
      const { flies } = live.current;
      if (mail.t === "fly") flies.set(from, mail.fly);
      if (mail.t === "spark") voice.current?.spark(mail.at, callOf(seatOf(from)), 0.8);
      if (mail.t === "boo") startle(ME, ring.read()?.view.seat ?? ring.view.seat);
      if (mail.t === "turn" && mail.turn > live.current.turn) pass(mail.turn);
    },
  });
  const now = () => {
    const crowd = live.current.linked ? ring.read() : null;
    return crowd?.settled ? crowd.now() : local();
  };
  const callOf = (seat: number) => CALLS[Math.max(0, seat) % CALLS.length];
  /** O lugar de alguém na fila de chegada, igual em todos os aparelhos. */
  function seatOf(life: string) {
    const { mates, seat } = ring.read()?.view ?? ring.view;
    const at = mates.findIndex((one) => one.life === life);
    return at < seat ? at : at + 1;
  }
  /** Quem está aqui agora: a roda de verdade ou, sozinho, os de mentira. */
  function everyone(): One[] {
    const { flies, linked } = live.current;
    const mine = { id: ME, mine: true, fly: flies.get(ME)! };
    if (!linked) return [{ ...mine, seat: 0 }, ...GHOSTS.map((id, at) => ({ id, seat: at + 1, fly: flies.get(id)!, mine: false }))];
    const { mates, seat } = ring.read()?.view ?? ring.view;
    return [{ ...mine, seat }, ...mates.flatMap(({ life, path }) => (flies.has(life) ? [{ id: life, seat: seatOf(life), fly: flies.get(life)!, mine: false, lost: !path }] : []))];
  }
  const size = () => (live.current.linked ? (ring.read()?.view.mates.length ?? 0) + 1 : GHOSTS.length + 1);
  const partOf = (seat: number, count = size()) => partsOf(count, seat, live.current.turn);

  /** Com o lugar na roda, é o susto de todos: cada um vai para um lado. */
  function startle(id: string, seat?: number) {
    const { flies, linked } = live.current;
    const before = flies.get(id);
    const twist = (before?.twist ?? 0) + 1;
    flies.set(id, seat === undefined ? scare(now(), twist) : scatter(now(), twist, seat));
    voice.current?.flutter(id === ME ? 1 : 0.6);
    if (id === ME && linked) ring.read()?.send({ t: "fly", fly: flies.get(ME)! });
  }
  function startleAll() {
    if (live.current.linked) ring.read()?.send({ t: "boo" });
    everyone().forEach(({ id, seat, mine }) => (mine || !live.current.linked) && startle(id, seat));
  }
  /** Um toque no meu: solta uma corrida de notas e muda o jeito de tocar, sem sair do tempo. */
  function flare() {
    const { flies, linked } = live.current;
    const mine = flies.get(ME)!;
    const fly = { ...mine, twist: mine.twist + 1 };
    flies.set(ME, fly);
    // Cai na próxima semicolcheia, para soar dentro da música.
    const at = Math.ceil((now() + 30) / 62.5) * 62.5;
    voice.current?.spark(at, callOf(live.current.linked ? (ring.read()?.view.seat ?? 0) : 0));
    if (!linked) return;
    ring.read()?.send({ t: "spark", at });
    ring.read()?.send({ t: "fly", fly });
  }
  function pass(to: number, mine = false) {
    live.current.turn = to;
    setTurn(to);
    if (mine && live.current.linked) ring.read()?.send({ t: "turn", turn: to });
  }
  function go() {
    if (voice.current?.playing) return;
    live.current.wanted = true;
    voice.current?.wake();
    // Os sons ainda estão sendo desenhados: começa assim que ficarem prontos.
    if (!voice.current?.playing) return;
    setPlaying(true);
    // Sozinho, a música começa do começo: cada um no seu tempo.
    if (!live.current.linked) everyone().forEach(({ id, seat }) => startle(id, seat));
  }

  const labels = (seat: number, mine: boolean, count: number) => {
    const name = t(`parts.${partOf(seat, count)[0]}`);
    return mine ? t("mine", { part: name }) : name;
  };
  const named = useRef(labels);
  const crew = useRef(everyone);
  const begin = useRef(go);
  useEffect(() => {
    named.current = labels;
    crew.current = everyone;
    begin.current = go;
  });

  const { failed } = useEngine(host, (node) => {
    const { flies } = live.current;
    [ME, ...GHOSTS].forEach((id, at) => flies.set(id, scare(performance.now() - 1500, at, ((at * 0.37 + 0.08) % 1))));
    const clock = () => now();
    const calm = () => orderOf(crew.current().map(({ fly }) => driftOf(fly, clock())));
    const sound = createVoice({
      now: clock,
      order: calm,
      players(): Player[] {
        const all = crew.current();
        return (live.current.linked ? all.filter(({ mine }) => mine) : all).map(({ id, fly, seat }) => ({ id, fly, call: callOf(seat), parts: partOf(seat) }));
      },
    });
    voice.current = sound;
    void sound.ready.then(() => voice.current === sound && (live.current.wanted || navigator.userActivation?.hasBeenActive) && begin.current());
    const made = mountNight(node, {
      now: clock,
      still,
      font: getComputedStyle(node).fontFamily,
      flies: () => crew.current().map((one) => ({ ...one, label: named.current(one.seat, one.mine, size()) })),
      foot: () => (document.querySelector(".lab-dock")?.getBoundingClientRect().top ?? node.clientHeight) - node.getBoundingClientRect().top,
    });
    view.current = made;
    return {
      stop() {
        voice.current = view.current = null;
        made.stop();
        sound.stop();
      },
    };
  });
  useAwakeScreen(playing);

  // A roda começa e acaba aqui. Ao chegar, espera a hora comum para contar aos outros em que pé está.
  const met = ring.view.mates.length > 0;
  const watch = useEffectEvent(() => {
    const state = live.current;
    if (state.linked !== met) {
      state.linked = met;
      state.told = false;
      if (!met) {
        state.flies.forEach((_, id) => id !== ME && !GHOSTS.includes(id as (typeof GHOSTS)[number]) && state.flies.delete(id));
        [ME, ...GHOSTS].forEach(startle);
      }
    }
    const crowd = ring.read();
    if (met && !state.told && crowd?.settled) {
      state.told = true;
      // Quem já estava continua no passo. Só quem chega vem de fora do tempo.
      if (crowd.view.seat > 0) startle(ME);
      else {
        const mine = state.flies.get(ME)!;
        crowd.send({ t: "fly", fly: mine });
      }
    }
    const all = crew.current();
    setTogether(all.length > 1 && all.every(({ fly }) => !!fly) && orderOf(all.map(({ fly }) => driftOf(fly, now()))) > 0.97);
  });
  useEffect(() => {
    const often = setInterval(() => watch(), FAR / 2);
    return () => clearInterval(often);
  }, []);
  useEffect(() => {
    if (voice.current) voice.current.nudge = nudge;
  }, [nudge]);

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || (event.target as Element).closest?.("button, a, input")) return;
    if (event.code !== "Space") return;
    event.preventDefault();
    if (playing) flare();
    else go();
  });
  useEffect(() => {
    const key = (event: KeyboardEvent) => onKey(event);
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  const seat = met ? ring.view.seat : 0;
  const parts = partsOf(met ? ring.view.mates.length + 1 : GHOSTS.length + 1, seat, turn);

  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={t("scene")}
        data-parts={parts.join(" ")}
        data-ring={met ? ring.view.mates.length + 1 : 1}
        data-running={playing}
        className="lab-stage cursor-pointer"
        onPointerDown={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          const id = view.current?.near(event.clientX - box.left, event.clientY - box.top);
          if (!playing) return go();
          if (id === ME) return flare();
          if (!id) return;
          if (met) ring.read()?.send({ t: "boo" }, id);
          else startle(id);
        }}
      />
      {failed && <Failed />}
      <Xray
        caption={t("xray.caption")}
        draw={(pen) => {
          const at = now();
          drawCircle(pen, { now: at, hands: everyone().map(({ fly, mine, seat, lost }) => ({ drift: driftOf(fly, at), mine, lost, label: labels(seat, mine, size()) })), words: { order: t("xray.order") } });
        }}
      />
      <Controls>
        <p role="status" className="sr-only">
          {t(together ? "together" : "apart")} {t("yours", { parts: parts.map((part) => t(`parts.${part}`)).join(", ") })}
        </p>
        {!playing && (
          <button type="button" onClick={go} className="button button-primary">
            <Sparkles aria-hidden className="size-4.5" />
            {t("light")}
          </button>
        )}
        {playing && (
          <div className="flex flex-wrap items-center gap-1 rounded-3xl border border-line bg-raised p-1 text-[0.9375rem]">
            <button type="button" onClick={startleAll} className="button min-h-11 px-4 hover:bg-surface">
              <Hand aria-hidden className="size-4.5" />
              {t("scare")}
            </button>
            <button type="button" onClick={() => pass(live.current.turn + 1, true)} className="button min-h-11 px-4 hover:bg-surface">
              <RefreshCw aria-hidden className="size-4.5" />
              {t("pass")}
            </button>
            <button type="button" onClick={() => view.current && void keepCanvas(view.current.photo(), `${t("file")}.png`)} className="button min-h-11 px-4 hover:bg-surface">
              <Camera aria-hidden className="size-4.5" />
              {t("photo")}
            </button>
          </div>
        )}
        {playing && met && (
          <div role="group" aria-label={t("nudge")} className="flex items-center gap-1 rounded-full border border-line bg-raised p-1 pl-4 text-[0.9375rem]">
            <span>{t("late")}</span>
            <button type="button" onClick={() => setNudge((ms) => Math.max(-400, ms - NUDGE))} className="icon-button hover:bg-surface">
              <Minus aria-hidden className="size-4.5" />
              <span className="sr-only">{t("later")}</span>
            </button>
            <output className="min-w-14 text-center tabular-nums">{t("ms", { ms: nudge })}</output>
            <button type="button" onClick={() => setNudge((ms) => Math.min(400, ms + NUDGE))} className="icon-button hover:bg-surface">
              <Plus aria-hidden className="size-4.5" />
              <span className="sr-only">{t("sooner")}</span>
            </button>
          </div>
        )}
        <Gathering ring={ring} toy={TOY} why={t("pairWhy")} />
      </Controls>
    </>
  );
}
