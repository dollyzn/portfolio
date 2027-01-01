"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Ear, Hand, Mic, MoveDiagonal, ServerCog, Smartphone } from "lucide-react";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { Hold } from "@/components/lab/hold";
import { Pairing } from "@/components/lab/pairing";
import { SenseCard } from "@/components/lab/stage";
import { useEngine } from "@/components/lab/use-engine";
import { useLink } from "@/components/lab/use-link";
import { useSense } from "@/components/lab/use-sense";
import { useStill, useTone } from "@/components/lab/use-tone";
import { createDesk } from "@/lab/audio/desk";
import type { Label } from "@/lab/cans/actors";
import { createInbox, readMail, type Mail } from "@/lab/cans/mail";
import { createStreet, type Street } from "@/lab/cans/sound";
import { PAINTS } from "@/lab/cans/town";
import { mountStreet, type StreetView } from "@/lab/cans/view";
import { createSieve, gainOf, join, levelsOf, LONGEST, pack, parrotOf, PIECE, RATE } from "@/lab/cans/voice";
import { createRhythm, knockWave, PERCH, REST, TRAVEL, voiceWave } from "@/lab/cans/wire";
import { openEar } from "@/lab/senses/media";

/** Menos que isto é uma batida na lata, e não uma fala. */
const TAP = 0.28;
/** A ida até o papagaio é só para ver: uma fala comprida passa apressada, para o eco não demorar. */
const GLANCE = 1.3;
const clock = () => performance.now() / 1000;
const KEYS: Record<string, number> = { ArrowLeft: 0.08, ArrowDown: 0.08, ArrowRight: -0.08, ArrowUp: -0.08 };

/** A altura do parapeito: em tela larga os botões ficam sobre o prédio, e em tela estreita, embaixo de tudo. */
function footOf(node: HTMLElement) {
  const wide = node.clientWidth >= 768;
  const linked = document.documentElement.dataset.labLinked !== undefined;
  const card = document.querySelector(wide ? ".lab-dock > div:first-child" : ".lab-dock");
  const top = (!(wide && linked) && card?.getBoundingClientRect().top) || node.clientHeight - 100;
  return Math.max(150, Math.min(node.clientHeight - 90, top - node.getBoundingClientRect().top - 34));
}

/** O que sai do microfone enquanto a pessoa segura a lata. */
type Take = { id: number; from: number; sieve: ((block: Float32Array) => number[]) | null; rest: number[]; parts: Float32Array[]; size: number };

export default function CansLab() {
  const t = useTranslations("lab.items.cans");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const [pull, setPull] = useState(REST);
  const [holding, setHolding] = useState(false);
  const [left, setLeft] = useState(LONGEST);
  const [coming, setComing] = useState(false);
  const [met, setMet] = useState(false);
  const view = useRef<StreetView | null>(null);
  const street = useRef<Street | null>(null);
  const take = useRef<Take | null>(null);
  const level = useRef({ mine: 0, theirs: 0, until: 0 });
  const inbox = useRef(createInbox());
  const rhythm = useRef(createRhythm());
  /** As falas que chegaram com a lata ainda na boca. */
  const waiting = useRef<{ data: Float32Array; beak: boolean }[]>([]);
  /** Até quando o fio traz uma voz para cá: uma fala de cada vez. */
  const busy = useRef(0);
  const sent = useRef({ at: 0, much: -1 });
  const grip = useRef<{ id: number; x: number; y: number; from: number; moved: boolean } | null>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const live = useRef<{ block(block: Float32Array, rate: number): void; frame(taut: number): void } | null>(null);
  const counts = useRef({ sent: 0, heard: 0, knocks: 0 });

  const later = (seconds: number, run: () => void) => {
    const wait = setTimeout(() => {
      timers.current.delete(wait);
      run();
    }, seconds * 1000);
    timers.current.add(wait);
  };
  const count = (what: keyof typeof counts.current) => {
    counts.current[what]++;
    if (host.current) host.current.dataset[what] = String(counts.current[what]);
  };

  const pair = useLink<Mail>({
    toy: "latas",
    read: readMail,
    onMeet() {
      reset();
      setMet(true);
      view.current?.meet(true);
      view.current?.theirs(REST);
      sent.current.much = -1;
    },
    onPart() {
      reset();
      setMet(false);
      view.current?.meet(false);
      view.current?.theirs(PERCH);
    },
    onHear(mail) {
      if (mail.t === "pull") view.current?.theirs(mail.much);
      if (mail.t === "drop") inbox.current.clear();
      if (mail.t === "knock") knocked(here(mail.at), mail.force);
      if (mail.t === "pluck") {
        view.current?.pluck(1 - mail.where);
        street.current?.pluck(0, 0.7, true);
      }
      if (mail.t === "bit" && typeof mail.data !== "string") {
        inbox.current.bit(mail.id, mail.data);
        // A lata dela treme enquanto ela fala, antes de a voz entrar no fio.
        const loud = Math.sqrt(mail.data.reduce((sum, value) => sum + value * value, 0) / mail.data.length);
        level.current = { ...level.current, theirs: Math.min(1, 0.25 + loud * 5), until: clock() + 0.45 };
      }
      if (mail.t === "say") {
        const parts = inbox.current.say(mail.id);
        if (parts) arrive(join(parts, mail.gain), here(mail.at));
      }
    },
  });
  /** Uma hora do relógio comum, no relógio desta página. */
  const here = (at: number) => clock() + (at - (pair.read()?.now() ?? performance.now())) / 1000;

  function reset() {
    for (const wait of timers.current) clearTimeout(wait);
    timers.current.clear();
    inbox.current.clear();
    rhythm.current.clear();
    view.current?.clear();
    busy.current = 0;
    waiting.current = [];
    setComing(false);
  }

  /** Uma voz sai da outra lata em `at` e toca aqui quando a onda chega. */
  function arrive(data: Float32Array, at: number, beak = false) {
    const levels = levelsOf(data);
    // Quem ainda está com a lata na boca escuta depois, e duas falas nunca se atropelam.
    if (take.current) return void waiting.current.push({ data, beak });
    const from = Math.max(at, clock() - TRAVEL + 0.08, busy.current);
    const long = data.length / RATE;
    busy.current = from + long;
    view.current?.add({ ...voiceWave("far", from, levels), beak });
    street.current?.speak(data, from + TRAVEL - clock());
    setComing(true);
    later(from + TRAVEL + long - clock() + 0.1, () => {
      count("heard");
      if (clock() >= busy.current + TRAVEL) setComing(false);
    });
  }

  function knocked(at: number, force: number) {
    const from = Math.max(at, clock() - TRAVEL + 0.03);
    view.current?.add(knockWave("far", from, force));
    street.current?.play("far", from + TRAVEL - clock(), 0.8 * force, true);
    later(from + TRAVEL - clock(), () => count("knocks"));
  }
  function knock(force = 1) {
    wake();
    const now = clock();
    street.current?.play("near", 0, 0.7 * force);
    view.current?.add(knockWave("near", now, force));
    if (met) pair.read()?.send({ t: "knock", at: pair.read()!.now(), force });
    else rhythm.current.add(now);
  }
  function pluck(where: number) {
    wake();
    view.current?.pluck(where);
    street.current?.pluck(0, 0.75);
    if (met) pair.read()?.send({ t: "pluck", at: pair.read()!.now(), where });
  }
  const wake = () => street.current?.wake();

  const mic = useSense((opening) => openEar(opening, (block, rate) => live.current?.block(block, rate)), {
    onStop() {
      if (take.current) finish(true);
    },
  });

  function onBlock(block: Float32Array, rate: number) {
    const now = take.current;
    if (!now) return;
    const loud = Math.sqrt(block.reduce((sum, value) => sum + value * value, 0) / block.length);
    level.current.mine = Math.min(1, loud * 9);
    now.sieve ??= createSieve(rate);
    now.rest.push(...now.sieve(block));
    while (now.rest.length >= PIECE) post(now, now.rest.splice(0, PIECE));
    const spent = (now.size + now.rest.length) / RATE;
    setLeft(Math.max(0, Math.ceil(LONGEST - spent)));
    if (spent >= LONGEST) finish();
  }
  /** Cada quarto de segundo já vai andando, para a fala não esperar no fim. */
  function post(now: Take, samples: number[]) {
    const part = Float32Array.from(samples);
    now.parts.push(part);
    now.size += part.length;
    if (met) pair.read()?.send({ t: "bit", id: now.id, data: pack(part) });
  }

  function start() {
    wake();
    if (take.current || coming) return;
    setHolding(true);
    if (mic.state !== "on") return;
    take.current = { id: Date.now(), from: clock(), sieve: null, rest: [], parts: [], size: 0 };
    setLeft(LONGEST);
  }
  /** A lata sai da boca, e a fala entra no fio. */
  function finish(lost = false) {
    const now = take.current;
    take.current = null;
    level.current.mine = 0;
    setHolding(false);
    if (!now) return lost || coming || !holding ? undefined : knock();
    const link = met ? pair.read() : null;
    if (lost || clock() - now.from < TAP || now.size + now.rest.length < RATE * 0.15) {
      link?.send({ t: "drop", id: now.id });
      if (!lost) knock();
    } else {
      if (now.rest.length > 64) post(now, now.rest);
      const data = join(now.parts);
      const gain = gainOf(data);
      const at = clock() + 0.05;
      const long = data.length / RATE;
      count("sent");
      if (link) {
        view.current?.add(voiceWave("near", at, levelsOf(data)));
        link.send({ t: "say", id: now.id, at: link.now() + 50, gain });
      } else {
        const pace = Math.max(1, long / GLANCE);
        view.current?.add(voiceWave("near", at, levelsOf(data), pace));
        const reply = parrotOf(data);
        const back = at + TRAVEL + long / pace + 0.3;
        later(back - 0.28 - clock(), () => street.current?.play("wink", 0, 0.16, true));
        arrive(reply, back, true);
      }
    }
    for (const { data, beak } of waiting.current.splice(0)) arrive(data, clock(), beak);
  }

  function tug(next: number, aside = 0) {
    const much = Math.max(0, Math.min(1, next));
    setPull(much);
    view.current?.pull(much, aside);
  }

  function frame(taut: number) {
    street.current?.pull(taut);
    const now = clock();
    // O puxão vai pelo caminho ligeiro; parado, uma lembrança por vez, porque ele pode perder o último.
    if (met && now - sent.current.at > (Math.abs(sent.current.much - pull) > 0.002 ? 0.05 : 0.4)) {
      sent.current = { at: now, much: pull };
      pair.read()?.cast({ t: "pull", much: pull });
    }
    const told = met ? null : rhythm.current.answer(now);
    told?.forEach((at) => {
      view.current?.add({ ...knockWave("far", now + 0.15 + at), beak: true });
      street.current?.play("far", 0.15 + at + TRAVEL, 0.8, true);
      later(0.15 + at + TRAVEL, () => count("knocks"));
    });
    if (host.current) host.current.dataset.taut = taut.toFixed(2);
  }
  // O microfone e o desenho chamam de fora, e precisam da versão de agora: alguém pode ter chegado no meio.
  useEffect(() => {
    live.current = { block: onBlock, frame };
  });

  const labels = (): [Label, Label] => [
    { paper: "#fff4dc", band: "#e5392b", ink: "#8c1d1d", name: t("tomato"), fruit: "tomato" },
    { paper: "#fdf3cf", band: tone === "dark" ? "#ffc21f" : "#f2a900", ink: "#1f5a3a", name: t("corn"), fruit: "corn" },
  ];
  const { engine, failed } = useEngine(host, (node) => {
    const desk = createDesk({ volume: 0.85, limitAt: -12, room: 1.5, wet: 0.16 });
    street.current = createStreet(desk);
    const made = mountStreet(node, {
      paint: PAINTS[tone],
      labels: labels(),
      font: getComputedStyle(node).fontFamily,
      still,
      foot: () => footOf(node),
      talk: () => level.current.mine,
      farTalk: () => (clock() < level.current.until ? level.current.theirs * (0.55 + 0.45 * Math.sin(clock() * 19)) : 0),
      onFrame: (taut) => live.current?.frame(taut),
    });
    view.current = made;
    // Antes de qualquer toque, ele bate na lata dele e chama: a ideia chega sem ler nada.
    later(0.9, () => [0, 0.24, 0.48].forEach((at) => made.add({ ...knockWave("far", clock() + at), beak: true })));
    return {
      paint: made.paint,
      stop() {
        reset();
        street.current?.stop();
        street.current = view.current = null;
        made.stop();
        desk.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(PAINTS[tone]), [engine, tone]);

  // No controle do fio, as setas são dele, e o espaço continua sendo a lata.
  const inField = (event: KeyboardEvent) => event.ctrlKey || event.metaKey || event.altKey || !!(event.target as Element).closest?.(event.code === "Space" ? "button, a, input:not([type=range])" : "button, a, input");
  const onDown = useEffectEvent((event: KeyboardEvent) => {
    if (inField(event)) return;
    const step = KEYS[event.key];
    if (step) {
      event.preventDefault();
      tug(pull + step);
    }
    if (event.code !== "Space") return;
    event.preventDefault();
    if (!event.repeat) start();
  });
  const onUp = useEffectEvent((event: KeyboardEvent) => {
    if (event.code === "Space" && !inField(event) && holding) finish();
  });
  const onBlur = useEffectEvent(() => void (holding && finish()));
  // A voz do outro só pode tocar depois de um toque nesta tela: qualquer um serve, até o do convite.
  const onTouch = useEffectEvent(() => void wake());
  useEffect(() => {
    const [down, up, blur, touch] = [(event: KeyboardEvent) => onDown(event), (event: KeyboardEvent) => onUp(event), () => onBlur(), () => onTouch()];
    addEventListener("keydown", down);
    addEventListener("keyup", up);
    addEventListener("blur", blur);
    addEventListener("click", touch);
    return () => {
      removeEventListener("keydown", down);
      removeEventListener("keyup", up);
      removeEventListener("blur", blur);
      removeEventListener("click", touch);
    };
  }, []);

  const drop = (pointerId: number) => {
    const held = grip.current;
    if (held?.id !== pointerId) return;
    grip.current = null;
    tug(pull);
    // Só puxou, sem microfone: não é batida.
    if (held.moved && !take.current) return setHolding(false);
    finish();
  };
  const talking = mic.state === "on";
  const { path } = pair.view;
  const way = t(path === "relay" ? "viaServer" : "viaDirect");
  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={t("scene")}
        data-far={met ? "person" : "echo"}
        data-sent={0}
        data-heard={0}
        data-knocks={0}
        className="lab-stage cursor-grab active:cursor-grabbing"
        onPointerDown={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          const found = view.current?.at(event.clientX - box.left, event.clientY - box.top);
          wake();
          if (found?.spot === "wire") pluck(found.along);
          if (found?.spot === "bird") {
            view.current?.pet();
            street.current?.play("hello", 0, 0.22);
          }
          if (found?.spot !== "can" || grip.current) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          grip.current = { id: event.pointerId, x: event.clientX, y: event.clientY, from: pull, moved: false };
          start();
        }}
        onPointerMove={(event) => {
          const held = grip.current;
          if (!held || held.id !== event.pointerId || !view.current) return;
          const [dx, dy] = [event.clientX - held.x, event.clientY - held.y];
          held.moved ||= Math.hypot(dx, dy) > 10;
          const { much, aside } = view.current.dragOf(dx, dy);
          tug(held.from + much, aside);
        }}
        onPointerUp={({ pointerId }) => drop(pointerId)}
        onPointerCancel={({ pointerId }) => drop(pointerId)}
      />
      {failed && <Failed />}
      <Controls>
        <div className="lab-cans-panel">
          <Hold pressed={holding} disabled={coming} className="button-primary w-full" onStart={start} onEnd={() => holding && finish()}>
            {coming ? <Ear aria-hidden className="size-4.5" /> : talking ? <Mic aria-hidden className="size-4.5" /> : <Hand aria-hidden className="size-4.5" />}
            <span>{coming ? t("listen") : talking ? (holding ? t("left", { left }) : t("talk")) : t("knock")}</span>
          </Hold>
          <label className="flex min-h-11 items-center gap-2.5">
            <MoveDiagonal aria-hidden className="size-4.5 shrink-0" />
            <span className="shrink-0">{t("wire")}</span>
            <input type="range" min={0} max={100} value={Math.round(pull * 100)} aria-valuetext={t("pulled", { how: pull < 0.3 ? "slack" : pull < 0.7 ? "half" : "taut" })} onChange={({ target }) => tug(Number(target.value) / 100)} className="w-32 min-w-0 flex-1 accent-(--accent)" />
          </label>
          {met && talking && (
            <p role="status" data-way={path ?? "none"} className="flex items-start gap-2.5 border-t border-line pt-2 text-sm leading-snug">
              {path === "relay" ? <ServerCog aria-hidden className="mt-0.5 size-4 shrink-0" /> : <Smartphone aria-hidden className="mt-0.5 size-4 shrink-0" />}
              <span>{way}</span>
            </p>
          )}
        </div>
        <SenseCard id="microphone" sense={mic} why={t(met ? "whyPair" : "why")} privacy={met ? `${way} ${t("privacyPair")}` : t("privacy")} without={t("without")} />
        <Pairing pair={pair} why={t("pairWhy")} />
      </Controls>
    </>
  );
}
