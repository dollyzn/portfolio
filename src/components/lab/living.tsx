"use client";

import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { Circle, Drama, EyeOff, ImageDown, ImageUp, Mic, MicOff, Repeat2, Square, Undo2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Clip } from "@/components/lab/clip";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { Hold } from "@/components/lab/hold";
import { SenseCard } from "@/components/lab/stage";
import { useAwakeScreen } from "@/components/lab/use-awake-screen";
import { useDock } from "@/components/lab/use-dock";
import { useEngine } from "@/components/lab/use-engine";
import { useSense } from "@/components/lab/use-sense";
import { useStill, useTone } from "@/components/lab/use-tone";
import { Xray } from "@/components/lab/xray";
import { createSpeaker, type Speaker } from "@/lab/audio/speaker";
import { createSieve, join, RATE } from "@/lab/cans/voice";
import { keepCanvas } from "@/lab/keep";
import { mountLife, type Event, type LifeView } from "@/lab/living/view";
import { drawMesh } from "@/lab/living/xray";
import { babble, borrow, lipsOf } from "@/lab/living/voice";
import { film, LONGEST, videoKind, type Film } from "@/lab/record";
import { openCamera, openEar } from "@/lab/senses/media";
import { cn } from "@/lib/utils";

/** A maior fala, em segundos, e o maior lado de uma foto enviada, em pontos. */
const SPEECH = 8;
const WIDEST = 1600;
/** As vozes próprias são mais baixas que a emprestada: quem importa é a da pessoa. */
const LOUD: Partial<Record<Event["kind"], number>> = { chat: 0.3, yawn: 0.3, dizzy: 0.42 };
const noop = () => () => {};
type Take = { sieve: ReturnType<typeof createSieve> | null; parts: Float32Array[]; size: number };

export default function LivingLab() {
  const t = useTranslations("lab.items.living");
  const say = useTranslations("lab");
  const host = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const tone = useTone();
  const still = useStill();
  const view = useRef<LifeView | null>(null);
  const sounds = useRef<Speaker | null>(null);
  const voice = useRef<AudioBufferSourceNode | null>(null);
  const take = useRef<Take | null>(null);
  const said = useRef<Float32Array | null>(null);
  const roll = useRef<Film | null>(null);
  const [{ count, chosen }, setCast] = useState<{ count: number; chosen: number | null }>({ count: 0, chosen: null });
  const [kind, setKind] = useState<LifeView["kind"]>("table");
  const [lending, setLending] = useState(false);
  const [holding, setHolding] = useState(false);
  const [spoken, setSpoken] = useState(false);
  const [broken, setBroken] = useState(false);
  const [shot, setShot] = useState<number | null>(null);
  const [clip, setClip] = useState<Blob | null>(null);
  const canFilm = useSyncExternalStore(noop, () => videoKind() !== null, () => false);

  /** Toca uma fala e leva a boca junto. Sem som liberado, a boca mexe do mesmo jeito. */
  const speak = (id: number | null, data: Float32Array, loud: number) => {
    voice.current?.stop();
    voice.current = null;
    const out = sounds.current?.now;
    if (out) {
      const buffer = out.audio.createBuffer(1, data.length, RATE);
      buffer.getChannelData(0).set(data);
      const source = out.audio.createBufferSource();
      source.buffer = buffer;
      const gain = out.audio.createGain();
      gain.gain.value = loud;
      source.connect(gain).connect(out.out);
      source.start();
      voice.current = source;
    }
    view.current?.say(id, lipsOf(data), out ? Math.min(0.25, out.audio.outputLatency || out.audio.baseLatency || 0) : 0);
  };
  const onEvent = ({ kind: mood, id, seed, size }: Event) => {
    // Quem está ouvindo a pessoa não fala por cima.
    if (take.current) return;
    speak(id, babble(mood, seed, size), LOUD[mood] ?? 0.5);
  };
  // O microfone chama de fora, e precisa da versão de agora.
  const live = useRef<{ block(block: Float32Array, rate: number): void; finish(lost?: boolean): void } | null>(null);
  const call = useRef(onEvent);
  useEffect(() => void (call.current = onEvent));

  const { failed } = useEngine(host, (node) => {
    sounds.current = createSpeaker(0.9);
    const made = mountLife(node, {
      still,
      dark: tone === "dark",
      low: () => (document.querySelector(".lab-dock")?.getBoundingClientRect().top ?? node.getBoundingClientRect().bottom) - node.getBoundingClientRect().top,
      onEvent: (event) => call.current(event),
      onCast: (many, one) => setCast({ count: many, chosen: one }),
    });
    view.current = made;
    return {
      stop() {
        roll.current?.cancel();
        roll.current = null;
        view.current = null;
        made.stop();
        sounds.current?.stop();
        sounds.current = null;
      },
    };
  });
  useEffect(() => view.current?.shade(tone === "dark"), [tone]);
  useDock(host, () => (view.current ? view.current.settle() : false));

  const wake = () => {
    sounds.current?.wake();
    view.current?.chatter(true);
  };
  const camera = useSense((opening) => openCamera(opening, "environment", [1280, 720]), {
    onStart({ video }) {
      wake();
      setKind("camera");
      view.current?.show({ draw: video, w: video.videoWidth, h: video.videoHeight, live: true });
    },
    onStop() {
      setKind("table");
      view.current?.show(null);
    },
  });
  const mic = useSense((opening) => openEar(opening, (block, rate) => live.current?.block(block, rate)), { onStop: () => take.current && live.current?.finish(true) });
  useAwakeScreen(camera.state === "on");

  function onBlock(block: Float32Array, rate: number) {
    const now = take.current;
    if (!now) return;
    let power = 0;
    for (const sample of block) power += sample * sample;
    view.current?.hear(Math.min(1, Math.sqrt(power / block.length) * 8));
    now.sieve ??= createSieve(rate);
    const part = Float32Array.from(now.sieve(block));
    now.parts.push(part);
    now.size += part.length;
    if (now.size > SPEECH * RATE) finish();
  }
  const start = () => {
    wake();
    if (take.current) return;
    voice.current?.stop();
    voice.current = null;
    take.current = { sieve: null, parts: [], size: 0 };
    view.current?.hear(0);
    setHolding(true);
  };
  function finish(lost = false) {
    const now = take.current;
    take.current = null;
    view.current?.hear(null);
    setHolding(false);
    if (!now || lost || now.size < RATE * 0.15) return;
    said.current = join(now.parts);
    repeat();
  }
  function repeat() {
    const scene = view.current;
    if (!scene || !said.current) return;
    if (!scene.count) scene.wakeNext();
    const id = scene.chosen;
    const data = borrow(said.current, scene.voiceOf(id));
    if (!data) return;
    setSpoken(true);
    speak(id, data, 1);
    scene.react(data.length / RATE + 0.35);
  }

  useEffect(() => void (live.current = { block: onBlock, finish }));

  const showFile = async (chosenFile: Blob | undefined) => {
    if (!chosenFile) return;
    try {
      const image = await createImageBitmap(chosenFile);
      if (camera.state === "on") camera.stop();
      const fit = Math.min(1, WIDEST / Math.max(image.width, image.height));
      const sheet = Object.assign(document.createElement("canvas"), { width: Math.round(image.width * fit), height: Math.round(image.height * fit) });
      sheet.getContext("2d")!.drawImage(image, 0, 0, sheet.width, sheet.height);
      image.close();
      view.current?.show({ draw: sheet, w: sheet.width, h: sheet.height, live: false });
      setKind("photo");
      setBroken(false);
    } catch {
      setBroken(true);
    }
  };
  const record = () => {
    if (roll.current) return roll.current.stop();
    const live = view.current;
    if (!live) return;
    wake();
    const out = sounds.current?.now ?? sounds.current?.wake();
    const end = sounds.current?.end;
    live.film(true);
    roll.current = film(live.canvas, out && end ? { audio: out.audio, end } : null, (blob) => {
      roll.current = null;
      view.current?.film(false);
      setShot(null);
      setClip(blob);
    });
    if (!roll.current) return live.film(false);
    setClip(null);
    setShot(0);
  };
  const filming = shot !== null;
  useEffect(() => {
    if (!filming) return;
    const tick = setInterval(() => setShot((old) => (old === null ? null : Math.min(LONGEST, old + 1))), 1000);
    return () => clearInterval(tick);
  }, [filming]);

  const act = (what: "change" | "remove" | "repeat" | "picture" | "film") => {
    wake();
    if (what === "film") return record();
    if (what === "repeat") return repeat();
    if (what === "picture") return view.current && void keepCanvas(view.current.canvas, `${t("file")}.png`);
    view.current?.[what]();
  };
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const live = view.current;
    if (!live || event.ctrlKey || event.metaKey || event.altKey || (event.target as Element).closest?.("a, button, input, video")) return;
    const arrow = ({ ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] } as Record<string, [number, number]>)[event.key];
    if (arrow) live.nudge(...arrow);
    else if (event.key === "+" || event.key === "=") live.zoom(1.1);
    else if (event.key === "-") live.zoom(1 / 1.1);
    else if (event.key === "Delete" || event.key === "Backspace") live.remove();
    else if (event.key.toLowerCase() === "v") live.pick();
    else if (event.key === "Enter") live.wakeNext();
    else return;
    event.preventDefault();
    wake();
  });
  useEffect(() => {
    const key = (event: KeyboardEvent) => onKey(event);
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  // A roda do mouse aumenta e diminui o rosto. O React não deixa impedir a rolagem por ele.
  useEffect(() => {
    const node = host.current;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      view.current?.zoom(Math.exp(-event.deltaY * 0.0012));
    };
    node?.addEventListener("wheel", wheel, { passive: false });
    return () => node?.removeEventListener("wheel", wheel);
  }, []);
  // Na câmera e na foto, a frase de baixo não pode cobrir o que se vê.
  useEffect(() => {
    const panel = host.current?.closest("[data-panel]");
    panel?.classList.toggle("lab-living-live", kind !== "table");
  }, [kind]);

  // Em tela estreita, o texto sai da frente assim que a pessoa entende.
  const busy = kind !== "table" && count > 0;
  useEffect(() => {
    if (!busy) return;
    document.documentElement.dataset.labBusy = "";
    return () => void delete document.documentElement.dataset.labBusy;
  }, [busy]);

  const spot = ({ clientX, clientY, pointerId }: React.PointerEvent): [number, number, number] => {
    const box = host.current!.getBoundingClientRect();
    return [pointerId, clientX - box.left, clientY - box.top];
  };
  const round = "icon-button max-sm:size-10 hover:bg-surface disabled:opacity-40";
  const nobody = chosen === null;
  const hearing = mic.state === "on";
  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={t(kind === "camera" ? "sceneCamera" : "scene")}
        data-cast={count}
        data-kind={kind}
        className="lab-stage cursor-pointer touch-none"
        onPointerDown={(event) => {
          wake();
          event.currentTarget.setPointerCapture(event.pointerId);
          view.current?.down(...spot(event));
        }}
        onPointerMove={(event) => view.current?.move(...spot(event))}
        onPointerUp={(event) => view.current?.up(...spot(event))}
        onPointerCancel={(event) => view.current?.up(...spot(event), true)}
        onPointerLeave={() => view.current?.leave()}
      />
      {clip && <Clip blob={clip} file={t("file")} title={t("filmed")} note={t("filmNote")} keepIt={t("keep")} drop={t("discard")} onClose={() => setClip(null)} />}
      {failed && <Failed />}
      <Xray caption={t("xray.caption")} draw={(pen) => view.current && drawMesh(pen, view.current.marks(), { points: t("xray.points"), lost: t("xray.lost") })} />
      {kind === "camera" && !count && <p className="lab-living-point">{t("point")}</p>}
      <p role="status" className="sr-only">
        {t("cast", { count })}
      </p>
      <Controls>
        <input ref={file} type="file" accept="image/*" tabIndex={-1} aria-hidden onChange={(event) => void showFile(event.target.files?.[0])} className="hidden" />
        {broken && (
          <p role="alert" className="rounded-2xl border border-line bg-raised px-4 py-2 text-[0.9375rem] text-ink">
            {t("broken")}
          </p>
        )}
        <div className="lab-living-case">
          {hearing ? (
            <Hold pressed={holding} disabled={nobody} className="button-primary min-h-11 px-4 text-[0.9375rem] max-sm:min-h-10" onStart={start} onEnd={() => holding && finish()}>
              <Mic aria-hidden className="size-4.5" />
              {t(holding ? "holding" : "hold")}
            </Hold>
          ) : (
            <button type="button" aria-expanded={lending} onClick={() => setLending(!lending)} className="button button-primary min-h-11 px-4 text-[0.9375rem] max-sm:min-h-10 max-sm:gap-1.5 max-sm:whitespace-nowrap max-sm:px-3">
              <Mic aria-hidden className="size-4.5 max-[23rem]:hidden" />
              {t("lend")}
            </button>
          )}
          {spoken && (
            <button type="button" aria-label={t("again")} title={t("again")} disabled={holding} onClick={() => act("repeat")} className={round}>
              <Repeat2 aria-hidden className="size-5" />
            </button>
          )}
          <button type="button" aria-label={t("change")} title={t("change")} disabled={nobody} onClick={() => act("change")} className={round}>
            <Drama aria-hidden className="size-5" />
          </button>
          <button type="button" aria-label={t("remove")} title={t("remove")} disabled={nobody} onClick={() => act("remove")} className={round}>
            <EyeOff aria-hidden className="size-5" />
          </button>
          <button type="button" aria-label={t("picture")} title={t("picture")} onClick={() => act("picture")} className={round}>
            <ImageDown aria-hidden className="size-5" />
          </button>
          {canFilm && (
            <button type="button" aria-label={t(filming ? "stopFilm" : "film")} title={t(filming ? "stopFilm" : "film")} onClick={() => act("film")} className={cn(round, filming && "bg-accent text-page hover:bg-accent")}>
              {filming ? <Square aria-hidden className="size-4 fill-current" /> : <Circle aria-hidden className="size-5 fill-accent text-accent" />}
            </button>
          )}
          {filming && <span className="pr-2.5 text-sm tabular-nums">{shot} s</span>}
        </div>
        {lending && !hearing && <SenseCard id="microphone" sense={mic} why={t("micWhy")} privacy={t("micPrivacy")} without={t("micWithout")} next />}
        <div className="flex max-w-full flex-wrap gap-2 md:justify-end">
          {hearing && (
            <button type="button" aria-label={say("senses.microphone.stop")} title={say("senses.microphone.stop")} onClick={mic.stop} className="icon-button border border-line bg-raised hover:border-quiet">
              <MicOff aria-hidden className="size-4.5" />
            </button>
          )}
          {kind === "photo" ? (
            <button
              type="button"
              onClick={() => {
                view.current?.show(null);
                setKind("table");
              }}
              className="button border border-line bg-raised text-[0.9375rem] hover:border-quiet"
            >
              <Undo2 aria-hidden className="size-4.5" />
              {t("table")}
            </button>
          ) : (
            kind === "table" && (
              <button type="button" aria-label={t("upload")} title={t("upload")} onClick={() => file.current?.click()} className="icon-button border border-line bg-raised hover:border-quiet">
                <ImageUp aria-hidden className="size-4.5" />
              </button>
            )
          )}
          {!(lending && !hearing) && <SenseCard id="camera" sense={camera} why={t("why")} privacy={t("privacy")} without={t("without")} folded={count > 2 || lending} />}
        </div>
      </Controls>
    </>
  );
}
