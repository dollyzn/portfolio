"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Check, Download, Eye, Mic, MicOff, PenLine, Radio, Shuffle, Smile, Sparkle, X } from "lucide-react";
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
import { useXray, Xray } from "@/components/lab/xray";
import { createDesk } from "@/lab/audio/desk";
import { soundFlag } from "@/lab/audio/speaker";
import { createCalm, createFraming, createSmile, createTie } from "@/lab/call/calm";
import { CALM, DOLLS, dollOf, faceOf, type Doll, type Mood } from "@/lab/call/dolls";
import { likenessOf } from "@/lab/call/likeness";
import { createAlbum, readMail, type Mail, type MicState } from "@/lab/call/mail";
import { createNobody } from "@/lab/call/nobody";
import { KEEP, packFace, packLine, turned, type Face, type Portrait } from "@/lab/call/points";
import { createChimes, type Chimes } from "@/lab/call/sound";
import { mountCall, PAINTS, type CallView, type Layout } from "@/lab/call/view";
import { plateOf } from "@/lab/call/xray";
import { createInbox } from "@/lab/cans/mail";
import { createSieve, gainOf, join, LEVELS, levelsOf, LONGEST, pack, PIECE, RATE } from "@/lab/cans/voice";
import { keepCanvas } from "@/lab/keep";
import { SHEET } from "@/lab/oneline/frame";
import { CALL_FILTERS, openEar } from "@/lab/senses/media";
import type { Point } from "@/lab/senses/reader";
import { openWatcher } from "@/lab/senses/watcher";
import { cn } from "@/lib/utils";

/** Quantas vezes por segundo o rosto viaja. O outro lado preenche o caminho entre uma e outra. */
const PACE = 20;
/** Quadros guardados para o retrato: meio segundo. */
const FRAMES = 14;
/** Quanto um pedido de retrato espera pela resposta, em segundos. */
const PATIENCE = 20;
/** Quem vira a cabeça demais some de perfil: a marionete para antes. */
const TURN = 0.34;
const LOOKS = ["smile", "wink", "wow"] as const;
type Look = (typeof LOOKS)[number];
type Shot = { state: "idle" | "asking" | "asked" | "no" | "late"; id: number } | { state: "count"; left: number };
type Take = { id: number; sieve: ((block: Float32Array) => number[]) | null; rest: number[]; parts: Float32Array[]; size: number };
const IDLE: Shot = { state: "idle", id: 0 };

function footOf(node: HTMLElement) {
  const wide = node.clientWidth >= 768;
  const topOf = (what: string) => {
    const top = (document.querySelector(what)?.getBoundingClientRect().top || node.clientHeight - 90) - node.getBoundingClientRect().top;
    return Math.max(node.clientHeight * 0.46, Math.min(node.clientHeight - 60, top - 8));
  };
  if (!wide) return { mine: topOf(".lab-dock"), theirs: topOf(".lab-dock") };
  return { mine: topOf(".lab-controls"), theirs: topOf(".lab-dock > div:first-child") };
}

export default function CallLab() {
  const t = useTranslations("lab.items.call");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const seeing = useXray();
  const view = useRef<CallView | null>(null);
  const chimes = useRef<Chimes | null>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [doll, setDoll] = useState<Doll>("curls");
  const [look, setLook] = useState<Look | null>(null);
  const [drawing, setDrawing] = useState<"no" | "wait" | "draw" | "done">("no");
  const [met, setMet] = useState(false);
  const [muted, setMuted] = useState(false);
  const [theirMic, setTheirMic] = useState<MicState>("off");
  const [taping, setTaping] = useState(false);
  const [left, setLeft] = useState(LONGEST);
  const [shot, setShot] = useState<Shot>(IDLE);
  const [ties, setTies] = useState(0);

  const aim = useRef({ x: 0, y: 0, at: 0 });
  const mood = useRef<Mood>(CALM);
  const wink = useRef(2);
  const nobody = useRef<ReturnType<typeof createNobody> | null>(null);
  const eye = useRef({ calm: createCalm(), framing: createFraming(), smile: createSmile(), frames: [] as Point[][], at: 0, face: null as Face | null, smiled: 0, seen: 0, drawn: false });
  const mine = useRef<Portrait | null>(null);
  const they = useRef({ smile: 0, loud: 0, until: 0, levels: null as { data: number[]; from: number } | null });
  const loud = useRef(0);
  const tie = useRef(createTie());
  const sent = useRef({ at: 0, count: 0, bytes: 0 });
  const album = useRef(createAlbum());
  const inbox = useRef(createInbox());
  const take = useRef<Take | null>(null);
  const work = useRef<AbortController | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const frameOf = useRef<(seconds: number) => void>(() => {});
  const blockOf = useRef<(block: Float32Array, rate: number) => void>(() => {});
  const tell = (name: string, value: string | number) => void (host.current && (host.current.dataset[name] = String(value)));

  const pair = useLink<Mail>({
    toy: "desenho",
    read: readMail,
    onMeet() {
      calm();
      setMet(true);
      post();
      pair.read()?.send({ t: "mic", state: micState() });
    },
    onPart() {
      calm();
      setMet(false);
      setTheirMic("off");
      setShot(IDLE);
      view.current?.swap("theirs", dollOf("glasses"));
    },
    onHear(mail) {
      const now = performance.now() / 1000;
      if (mail.t === "face" && typeof mail.p !== "string") {
        view.current?.face("theirs", turned(mail.p, SHEET.width));
        Object.assign(they.current, { smile: mail.smile, loud: mail.loud, until: now + 0.5 });
        tell("heard", Number(host.current?.dataset.heard ?? 0) + 1);
      }
      if (mail.t === "line") {
        const portrait = album.current.add(mail);
        if (portrait) view.current?.swap("theirs", { ...portrait, line: turned(portrait.line, SHEET.width), face: turned(portrait.face, SHEET.width) });
        if (portrait) tell("drawn", Number(host.current?.dataset.drawn ?? 0) + 1);
      }
      if (mail.t === "mic") setTheirMic(mail.state);
      if (mail.t === "drop") inbox.current.clear();
      if (mail.t === "bit" && typeof mail.data !== "string") inbox.current.bit(mail.id, mail.data);
      if (mail.t === "say") {
        const parts = inbox.current.say(mail.id);
        if (!parts) return;
        const data = join(parts, mail.gain);
        const playing = chimes.current?.speak(data);
        they.current.levels = { data: levelsOf(data), from: now + (playing ? Math.max(0, playing.start - playing.source.context.currentTime) : 0) };
        tell("voices", Number(host.current?.dataset.voices ?? 0) + 1);
      }
      if (mail.t === "ask") setShot({ state: "asked", id: mail.id });
      if (mail.t === "unask") setShot((shot) => (shot.state === "asked" && shot.id === mail.id ? IDLE : shot));
      if (mail.t === "answer") setShot((shot) => (shot.state === "asking" && shot.id === mail.id ? (mail.yes ? { state: "count", left: 3 } : { state: "no", id: shot.id }) : shot));
    },
    onVoice(voice) {
      audio.current ??= new Audio();
      audio.current.srcObject = voice;
      audio.current.muted = !soundFlag.read();
      if (voice) void audio.current.play().catch(() => {});
      tell("voice", voice ? "ready" : "none");
    },
  });
  const { path } = pair.view;
  const straight = met && path === "direct";

  function calm() {
    album.current.clear();
    inbox.current.clear();
    they.current = { smile: 0, loud: 0, until: 0, levels: null };
  }
  /** Manda o meu desenho parado. Depois dele, só os pontos do rosto viajam. */
  function post() {
    const link = pair.read();
    if (!link || !mine.current) return;
    const parts = packLine(mine.current);
    const id = Date.now();
    parts.forEach((data, part) => link.send({ t: "line", id, part, of: parts.length, data, ...(part === parts.length - 1 ? { face: packFace(mine.current!.face) } : {}) }));
  }
  function wear(portrait: Portrait) {
    mine.current = portrait;
    view.current?.swap("mine", portrait);
    post();
  }

  const camera = useSense(
    (opening) =>
      openWatcher("portrait", opening, ([face], at, video) => {
        const now = eye.current;
        const seconds = Math.min(2, (at - now.at) / 1000);
        now.at = at;
        if (!face) return void (now.frames = []);
        now.frames = [...now.frames.slice(1 - FRAMES), face];
        now.face = now.calm.feed(now.framing.place(face, video.videoWidth, video.videoHeight, seconds), seconds);
        now.smiled = now.smile.feed(now.face, seconds);
        now.seen++;
        tell("seen", now.seen);
        // O primeiro retrato sai sozinho, assim que o rosto para de chegar. Os outros, só quando a pessoa pede.
        if (now.drawn || now.frames.length < FRAMES || now.seen <= 24) return;
        now.drawn = true;
        void sketch();
      }),
    {
      onStart() {
        eye.current.drawn = false;
        setDrawing("wait");
        setLook(null);
      },
      onStop() {
        work.current?.abort();
        Object.assign(eye.current, { face: null, frames: [], seen: 0, smiled: 0 });
        eye.current.calm.reset();
        eye.current.framing.reset();
        eye.current.smile.reset();
        setDrawing("no");
        wear(dollOf(doll));
      },
    },
  );
  const watching = camera.state === "on";

  async function sketch() {
    const source = camera.read();
    if (!source) return;
    work.current?.abort();
    const turn = new AbortController();
    work.current = turn;
    setDrawing("draw");
    const made = await likenessOf(source, eye.current.frames, turn.signal).catch(() => null);
    if (turn.signal.aborted) return;
    setDrawing("done");
    if (!made) return;
    wear(made);
    chimes.current?.ready();
    tell("sketched", "yes");
  }

  const mic = useSense((opening) => openEar(opening, (block, rate) => blockOf.current(block, rate), CALL_FILTERS), {
    onStop() {
      take.current = null;
      loud.current = 0;
      setTaping(false);
    },
  });
  const hearing = mic.state === "on";
  const micState = (): MicState => (!hearing ? "off" : taping ? "taping" : muted ? "muted" : "open");
  const mouth = micState();

  // A minha voz só sai ligada, sem mudo, e pelo caminho direto.
  const { read: readMic } = mic;
  const { read: readLink } = pair;
  useEffect(() => {
    readLink()?.talk(hearing && !muted && straight ? (readMic()?.stream.getAudioTracks()[0] ?? null) : null);
    readLink()?.send({ t: "mic", state: mouth });
  }, [hearing, muted, straight, mouth, readMic, readLink]);
  useEffect(() => soundFlag.subscribe(() => void (audio.current && (audio.current.muted = !soundFlag.read()))), []);
  useEffect(
    () => () => {
      work.current?.abort();
      if (audio.current) audio.current.srcObject = null;
    },
    [],
  );

  function onBlock(block: Float32Array, rate: number) {
    const force = Math.sqrt(block.reduce((sum, value) => sum + value * value, 0) / block.length);
    loud.current = muted && !take.current ? 0 : Math.min(1, Math.max(0, force - 0.006) * 9);
    const now = take.current;
    if (!now) return;
    now.sieve ??= createSieve(rate);
    now.rest.push(...now.sieve(block));
    while (now.rest.length >= PIECE) tape(now, now.rest.splice(0, PIECE));
    const spent = (now.size + now.rest.length) / RATE;
    setLeft(Math.max(0, Math.ceil(LONGEST - spent)));
    if (spent >= LONGEST) say();
  }
  function tape(now: Take, samples: number[]) {
    const part = Float32Array.from(samples);
    now.parts.push(part);
    now.size += part.length;
    pair.read()?.send({ t: "bit", id: now.id, data: pack(part) });
  }
  function hold() {
    if (take.current) return;
    take.current = { id: Date.now(), sieve: null, rest: [], parts: [], size: 0 };
    setLeft(LONGEST);
    setTaping(true);
  }
  function say() {
    const now = take.current;
    take.current = null;
    setTaping(false);
    if (!now) return;
    const link = pair.read();
    if (now.size + now.rest.length < RATE * 0.25) return void link?.send({ t: "drop", id: now.id });
    if (now.rest.length > 64) tape(now, now.rest);
    link?.send({ t: "say", id: now.id, gain: gainOf(join(now.parts)) });
  }

  function onFrame(seconds: number) {
    const now = performance.now() / 1000;
    const scene = view.current;
    if (!scene) return;
    const seen = eye.current;
    // Sem câmera, o rosto é dos dedos e das teclas.
    if (!watching) {
      const { x, y, at } = aim.current;
      const free = now - at > 4 && !still;
      const ease = (from: number, to: number, pace: number) => from + (to - from) * (1 - Math.exp(-seconds * pace));
      const goal = { x: free ? 0.55 + Math.sin(now * 0.5) * 0.3 : x, y: free ? Math.sin(now * 0.8) * 0.15 : y };
      const old = mood.current;
      wink.current -= seconds;
      if (wink.current < -0.16) wink.current = 2 + Math.random() * 3;
      const lids = wink.current < 0 && !still ? Math.sin((-wink.current / 0.16) * Math.PI) : 0;
      mood.current = {
        yaw: ease(old.yaw, goal.x * TURN, 9),
        pitch: ease(old.pitch, -goal.y * 0.26, 9),
        roll: ease(old.roll, look === "wink" ? -0.13 : goal.x * 0.05, 7),
        smile: ease(old.smile, look === "smile" ? 1 : look === "wink" ? 0.7 : look === "wow" ? -0.1 : 0.12, 10),
        gape: ease(old.gape, look === "wow" ? 1 : 0, 12),
        brow: ease(old.brow, look === "wow" ? 1 : 0, 10),
        look: { x: ease(old.look.x, goal.x, 14), y: ease(old.look.y, goal.y, 14) },
        shut: [Math.max(lids, ease(old.shut[0], look === "wink" ? 1 : 0, 24)), Math.max(lids, old.shut[1] * Math.exp(-seconds * 24))],
      };
    }
    const face = watching ? seen.face : faceOf(mood.current);
    const smile = watching ? seen.smiled : Math.max(0, (mood.current.smile - 0.2) / 0.8);
    if (face) scene.face("mine", face);
    scene.loud("mine", loud.current);

    const other = they.current;
    if (met) {
      if (other.levels) {
        const at = Math.floor((now - other.levels.from) * LEVELS);
        other.loud = other.levels.data[at] ?? 0;
        if (at >= other.levels.data.length) other.levels = null;
      } else if (now > other.until) other.loud = 0;
    } else {
      nobody.current ??= createNobody();
      const dummy = nobody.current.step(seconds, { smile, loud: loud.current, yaw: watching ? 0 : mood.current.yaw }, still, view.current?.layout.stacked ? 0 : 1);
      scene.face("theirs", faceOf(dummy));
      other.smile = Math.max(0, (dummy.smile - 0.2) / 0.8);
      other.loud = 0;
    }
    scene.loud("theirs", other.loud);
    if (tie.current.feed(smile, other.smile, seconds)) {
      scene.tie();
      chimes.current?.tie();
      setTies((count) => count + 1);
    }
    if (met && face && now - sent.current.at > 1 / PACE) {
      const p = packFace(face);
      sent.current = { at: now, count: sent.current.count + 1, bytes: p.length };
      pair.read()?.cast({ t: "face", p, smile: Math.round(smile * 100) / 100, loud: Math.round(Math.min(1, straight && muted ? 0 : loud.current) * 100) / 100 });
    }
  }
  // O microfone e o desenho chamam de fora, e precisam da versão de agora.
  useEffect(() => {
    frameOf.current = onFrame;
    blockOf.current = onBlock;
  });

  const { engine, failed } = useEngine(host, (node) => {
    const desk = createDesk({ volume: 0.8, limitAt: -12, room: 1.2, wet: 0.12 });
    chimes.current = createChimes(desk);
    mine.current ??= dollOf(doll);
    const made = mountCall(node, { mine: mine.current, theirs: dollOf("glasses") }, { paint: PAINTS[tone], still, foot: () => footOf(node), onFrame: (seconds) => frameOf.current(seconds), onLayout: setLayout });
    view.current = made;
    const wake = () => void desk.wake();
    addEventListener("click", wake);
    return {
      paint: made.paint,
      stop() {
        removeEventListener("click", wake);
        chimes.current?.stop();
        chimes.current = view.current = null;
        made.stop();
        desk.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(PAINTS[tone]), [engine, tone]);

  /** O retrato só existe se os dois quiserem, na hora. Sozinho, não há a quem perguntar. */
  const ask = () => {
    if (!met) return setShot({ state: "count", left: 3 });
    const id = Date.now();
    pair.read()?.send({ t: "ask", id });
    setShot({ state: "asking", id });
  };
  const answer = (yes: boolean) => {
    if (shot.state !== "asked") return;
    pair.read()?.send({ t: "answer", id: shot.id, yes });
    setShot(yes ? { state: "count", left: 3 } : IDLE);
  };
  const giveUp = () => {
    if (shot.state === "asking") pair.read()?.send({ t: "unask", id: shot.id });
    setShot(IDLE);
  };
  const step = useEffectEvent(() => {
    if (shot.state === "count" && shot.left > 1) {
      chimes.current?.tick();
      return setShot({ state: "count", left: shot.left - 1 });
    }
    if (shot.state === "count" && view.current) {
      view.current.tie();
      chimes.current?.tie();
      void keepCanvas(view.current.print(), `${t("file")}.png`);
      tell("prints", Number(host.current?.dataset.prints ?? 0) + 1);
    }
    if (shot.state === "asking") {
      pair.read()?.send({ t: "unask", id: shot.id });
      return setShot({ state: "late", id: shot.id });
    }
    setShot(IDLE);
  });
  useEffect(() => {
    if (shot.state === "idle") return;
    const wait = setTimeout(() => step(), shot.state === "count" ? 900 : shot.state === "no" || shot.state === "late" ? 4000 : PATIENCE * 1000);
    return () => clearTimeout(wait);
  }, [shot]);

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (watching || event.ctrlKey || event.metaKey || event.altKey || (event.target as Element).closest?.("input, textarea, select")) return;
    const turn = { ArrowLeft: [-0.25, 0], ArrowRight: [0.25, 0], ArrowUp: [0, -0.3], ArrowDown: [0, 0.3] }[event.key];
    if (turn) {
      event.preventDefault();
      const held = (value: number) => Math.max(-1, Math.min(1, value));
      aim.current = { x: held(aim.current.x + turn[0]), y: held(aim.current.y + turn[1]), at: performance.now() / 1000 };
    }
    const chosen = LOOKS[Number(event.key) - 1];
    if (chosen) setLook(look === chosen ? null : chosen);
  });
  useEffect(() => {
    const press = (event: KeyboardEvent) => onKey(event);
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, []);

  const used = ties > 0 || look !== null || watching || met;
  useEffect(() => {
    if (!used) return;
    document.documentElement.dataset.labBusy = "";
    return () => void delete document.documentElement.dataset.labBusy;
  }, [used]);
  const dress = (one: Doll) => {
    setDoll(one);
    wear(dollOf(one));
  };

  const way = t(path === "relay" ? "viaServer" : "viaDirect");
  /** Lado a lado, cada nome fica na ponta de fora: o meio é do raio X. */
  const tagOf = (who: "mine" | "theirs") => {
    if (!layout) return undefined;
    const { x, y } = layout[who].area;
    return { top: y + (y < 40 ? 60 : 0), ...(who === "mine" && !layout.stacked ? { right: 0 } : { left: x }) };
  };
  const MIC_ICONS = { off: MicOff, muted: MicOff, open: Mic, taping: Radio };
  const sign = (state: MicState) => {
    const Icon = MIC_ICONS[state];
    return (
      <span data-mic={state} className="lab-call-mic">
        <Icon aria-hidden className="size-3.5" />
        {t(`mic.${state}`)}
      </span>
    );
  };
  const LOOK_ICONS = { smile: Smile, wink: Eye, wow: Sparkle };
  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={t("scene")}
        data-far={met ? "person" : "nobody"}
        data-ties={ties}
        className="lab-stage"
        onPointerMove={({ clientX, clientY, currentTarget }) => {
          const box = currentTarget.getBoundingClientRect();
          const place = view.current?.layout.mine.sheet ?? box;
          aim.current = { x: Math.max(-1, Math.min(1, (clientX - box.left - place.x - place.width / 2) / (box.width * 0.4))), y: Math.max(-1, Math.min(1, (clientY - box.top - place.y - place.height * 0.45) / (box.height * 0.4))), at: performance.now() / 1000 };
        }}
        onClick={() => !watching && setLook(look === "smile" ? null : "smile")}
      >
        {seeing && (
          <Xray
            caption={t("xray.caption")}
            draw={(pen) => {
              if (!view.current) return;
              plateOf(pen, view.current.spots("mine"), view.current.spots("theirs"), { points: t("xray.points", { count: KEEP.length }), pace: met ? t("xray.pace", { bytes: sent.current.bytes, pace: PACE }) : t("xray.alone"), images: t("xray.images") });
            }}
          />
        )}
      </div>
      {layout && (
        <>
          <p style={tagOf("mine")} className="lab-call-tag" data-who="mine">
            <span>{t("you")}</span>
            {mouth !== "off" && sign(mouth)}
          </p>
          <p style={tagOf("theirs")} className="lab-call-tag" data-who="theirs">
            <span>{met ? t("other") : t("nobody")}</span>
            {met && sign(theirMic)}
          </p>
        </>
      )}
      {shot.state === "count" && (
        <p role="status" className="lab-call-count">
          <span key={shot.left}>{shot.left}</span>
        </p>
      )}
      <p role="status" className="sr-only">
        {ties > 0 && t("tied", { count: ties })}
      </p>
      {failed && <Failed />}
      <Controls>
        {(shot.state === "asked" || shot.state === "asking" || shot.state === "no" || shot.state === "late") && (
          <div role={shot.state === "asked" ? "alertdialog" : "status"} aria-label={t("both")} className="lab-call-ask">
            <p>{t(`shot.${shot.state}`)}</p>
            {shot.state === "asked" && (
              <div className="flex gap-2">
                <button type="button" autoFocus onClick={() => answer(true)} className="button button-primary min-h-11 px-4.5">
                  <Check aria-hidden className="size-4.5" />
                  {t("shot.yes")}
                </button>
                <button type="button" onClick={() => answer(false)} className="button button-quiet min-h-11 px-4.5">
                  {t("shot.not")}
                </button>
              </div>
            )}
            {shot.state === "asking" && (
              <button type="button" onClick={giveUp} className="button min-h-11 px-4.5 hover:bg-surface">
                <X aria-hidden className="size-4.5" />
                {t("shot.cancel")}
              </button>
            )}
          </div>
        )}
        {!watching && (
          <div className="lab-call-doll">
            <div role="group" aria-label={t("looks.name")} className="flex flex-wrap gap-1.5">
              {LOOKS.map((one) => {
                const Icon = LOOK_ICONS[one];
                return (
                  <button key={one} type="button" aria-pressed={look === one} onClick={() => setLook(look === one ? null : one)} className="lab-call-chip">
                    <Icon aria-hidden className="size-4 max-sm:size-5" />
                    <span className="max-sm:sr-only">{t(`looks.${one}`)}</span>
                  </button>
                );
              })}
            </div>
            {/* Em tela estreita não cabem os quatro: um botão passa de um rosto para o outro. */}
            <div className="sm:hidden">
              <button type="button" onClick={() => dress(DOLLS[(DOLLS.indexOf(doll) + 1) % DOLLS.length])} className="lab-call-chip">
                <Shuffle aria-hidden className="size-4" />
                {t("dolls.next")}
              </button>
            </div>
            <div role="group" aria-label={t("dolls.name")} className="flex flex-wrap gap-1.5 max-sm:hidden">
              {DOLLS.map((one) => (
                <button key={one} type="button" aria-pressed={doll === one} onClick={() => dress(one)} className="lab-call-chip">
                  {t(`dolls.${one}`)}
                </button>
              ))}
            </div>
          </div>
        )}
        {watching && (
          <div className="flex flex-wrap items-center gap-1.5">
            <p role="status" className={cn("rounded-full bg-raised px-4 py-2 text-[0.9375rem]", drawing === "done" && "sr-only")}>
              {t(`drawing.${drawing === "no" ? "wait" : drawing}`)}
            </p>
            {drawing === "done" && (
              <button type="button" onClick={() => void sketch()} className="button border border-line bg-raised text-[0.9375rem]">
                <PenLine aria-hidden className="size-4.5" />
                {t("redraw")}
              </button>
            )}
          </div>
        )}
        {hearing && (
          <div className="lab-call-voice">
            {met && !straight ? (
              <Hold pressed={taping} className="button-primary w-full" onStart={hold} onEnd={say}>
                <Radio aria-hidden className="size-4.5" />
                {taping ? t("left", { left }) : t("hold")}
              </Hold>
            ) : (
              <button type="button" aria-pressed={muted} data-muted={muted || undefined} onClick={() => setMuted(!muted)} className="lab-call-mute">
                {muted ? <MicOff aria-hidden className="size-5" /> : <Mic aria-hidden className="size-5" />}
                {t(muted ? "unmute" : "mute")}
              </button>
            )}
            <p role="status" data-way={met ? (path ?? "none") : "alone"} className="text-sm leading-snug">
              {met ? way : t("voiceAlone")}
            </p>
          </div>
        )}
        <div className="flex flex-wrap items-end gap-1.5 md:justify-end">
          {shot.state === "idle" && (
            <button type="button" onClick={ask} title={t("both")} className="button border border-line bg-raised text-[0.9375rem] max-sm:size-11.5 max-sm:p-0">
              <Download aria-hidden className="size-4.5" />
              <span className="max-sm:sr-only">{t("both")}</span>
            </button>
          )}
          <SenseCard id="camera" sense={camera} folded why={t("why")} privacy={t("privacy")} without={t("without")} />
          <SenseCard id="microphone" sense={mic} folded why={t(met ? "whyVoice" : "whyVoiceAlone")} privacy={met ? way : t("privacyVoice")} without={t("withoutVoice")} />
        </div>
        <Pairing pair={pair} why={t("pairWhy")} />
      </Controls>
    </>
  );
}
