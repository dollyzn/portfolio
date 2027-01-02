"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Bird, Check, CircleDot, Clapperboard, Fish, Footprints, ImageUp, PawPrint, Pencil, Rabbit, Sparkles, Square, Trash2, Undo2, Worm, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Clip } from "@/components/lab/clip";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { SenseCard } from "@/components/lab/stage";
import { useAwakeScreen } from "@/components/lab/use-awake-screen";
import { useDock } from "@/components/lab/use-dock";
import { useEngine } from "@/components/lab/use-engine";
import { useSense } from "@/components/lab/use-sense";
import { useStill, useTone } from "@/components/lab/use-tone";
import { Xray } from "@/components/lab/xray";
import { openEye, type Eye } from "@/lab/paper/eye";
import type { Spot } from "@/lab/paper/flat";
import { GAITS, type Gait } from "@/lab/paper/kind";
import type { Trouble } from "@/lab/paper/sheet";
import { createPad, frame, PENS, pixels, SAMPLES, THICK, type Pad } from "@/lab/paper/pad";
import { ROOM, shelf } from "@/lab/paper/shelf";
import { createBandstand, type Bandstand } from "@/lab/paper/sound";
import { mountWorld, type Saved, type World } from "@/lab/paper/world";
import { film, videoKind, type Film } from "@/lab/record";
import { openCamera } from "@/lab/senses/media";
import { BONE, DIM, GOLD } from "@/lab/xray";
import { cn } from "@/lib/utils";

const ICONS: Record<Gait, typeof Bird> = { walk: Footprints, fly: Bird, swim: Fish, crawl: Worm, hop: Rabbit, roll: CircleDot };
/** O que a tela diz a quem aponta a câmera. */
type Word = "look" | "still" | "reading" | Trouble;
type Mode = "world" | "camera" | "pad" | "photo" | "sample";
/** A folha precisa ficar quieta por este tempo, em ms, antes de soltar o desenho. */
const CALM = 850;
const EVERY = 170;
/** O quanto os cantos podem tremer, em partes da tela. */
const SHAKE = 0.016;
let born = 0;
const nextId = () => (born = Math.max(born + 1, Date.now()));
const dice = (count: number) => Math.floor(Math.random() * count);
const thumbOf = ({ skin }: Saved) => {
  const canvas = Object.assign(document.createElement("canvas"), { width: skin.width, height: skin.height });
  canvas.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(skin.data), skin.width, skin.height), 0, 0);
  const small = Object.assign(document.createElement("canvas"), { width: Math.round((96 * skin.width) / Math.max(skin.width, skin.height)), height: Math.round((96 * skin.height) / Math.max(skin.width, skin.height)) });
  small.getContext("2d")!.drawImage(canvas, 0, 0, small.width, small.height);
  return small.toDataURL();
};

export default function PaperLab() {
  const t = useTranslations("lab.items.paper");
  const host = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const tone = useTone();
  const still = useStill();
  const world = useRef<World | null>(null);
  const band = useRef<Bandstand | null>(null);
  const eye = useRef<Eye | null>(null);
  const pad = useRef<Pad | null>(null);
  const dock = useRef(0.2);
  const [mode, setMode] = useState<Mode>("world");
  const [word, setWord] = useState<Word>("look");
  const [beasts, setBeasts] = useState<{ info: Saved; thumb: string }[]>([]);
  const [open, setOpen] = useState(false);
  const [sure, setSure] = useState(false);
  const [kept, setKept] = useState(true);
  const [pen, setPen] = useState<string>(PENS[0]);
  const [lines, setLines] = useState(0);
  const [filming, setFilming] = useState(false);
  const [clip, setClip] = useState<Blob | null>(null);
  const [broken, setBroken] = useState(false);
  const [moving, setMoving] = useState(false);
  const reel = useRef<Film | null>(null);
  const now = useRef<Mode>("world");
  const hold = useRef<{ at: number; id: number } | null>(null);
  /** Quem está no mundo agora: a leitura de uma foto demora, e no meio dela a lista pode mudar. */
  const crew = useRef<{ info: Saved; thumb: string }[]>([]);
  const look = useRef({ since: 0, last: null as Spot[] | null, busy: false, wait: 0 });

  const go = (next: Mode) => {
    now.current = next;
    setMode(next);
  };
  /** Quanto do pé da tela os botões cobrem agora. No computador eles ficam no canto, e a folha passa ao lado. */
  const footOf = () => {
    const [box, low] = [host.current!.getBoundingClientRect(), document.querySelector(".lab-dock")?.getBoundingClientRect()];
    return low && box.height && box.width < 768 ? Math.min(0.55, Math.max(0, (box.bottom - low.top) / box.height)) : 0.06;
  };
  /** Ao sair da página, a cena fica uns instantes sem tamanho: uma folha nascida ali teria zero de largura. */
  const aspect = () => {
    const { clientWidth, clientHeight } = host.current!;
    return clientWidth && clientHeight ? clientWidth / clientHeight : innerWidth / innerHeight;
  };
  const seat = (list: readonly { info: Saved }[]) => band.current?.seat(list.map(({ info }) => ({ id: info.id, gait: info.gait, size: info.tall })));
  const settle = (next: typeof beasts) => {
    crew.current = next;
    setBeasts(next);
    seat(next);
  };
  const join = (made: Saved[], keep: boolean) => {
    const next = [...crew.current, ...made.map((info) => ({ info, thumb: thumbOf(info) }))];
    settle(next);
    if (keep) for (const one of made) void shelf.keep(one).then(setKept);
  };

  /** Lê a imagem parada e, se houver desenho, solta. Devolve o que faltou, ou nada. `gone`: no meio da leitura, a pessoa foi fazer outra coisa. */
  const free = async (still: HTMLCanvasElement, corners: Spot[] | null, { trust = false, keep = true } = {}): Promise<Trouble | "gone" | null> => {
    const [made, reader, mine] = [world.current, eye.current, now.current];
    if (!made || !reader) return "gone";
    const lifted = await reader.lift(pixels(still), corners?.map(([x, y]): Spot => [x * still.width, y * still.height]) ?? null, trust);
    if (world.current !== made || now.current !== mine) return "gone";
    if (typeof lifted === "string") return lifted;
    const room = ROOM - crew.current.length;
    lifted.cuts = lifted.cuts.slice(0, Math.max(1, room));
    setMoving(true);
    const saved = made.release(lifted, lifted.cuts.map(() => (keep ? nextId() : -nextId())), corners ?? [[0, 0], [1, 0], [1, 1], [0, 1]]);
    join(saved, keep);
    setKept(true);
    return null;
  };

  const camera = useSense((opening) => openCamera(opening, "environment", [1280, 720]), {
    onStart: ({ video }) => {
      band.current?.wake();
      go("camera");
      setWord("look");
      setOpen(false);
      Object.assign(look.current, { since: 0, last: null, busy: false, wait: performance.now() + 700 });
      world.current?.show(video);
    },
    onStop: () => {
      world.current?.aim(null);
      if (now.current !== "camera") return;
      go("world");
      world.current?.close();
    },
  });

  const catchIt = async (video: HTMLVideoElement, trust: boolean) => {
    const [made, reader] = [world.current!, eye.current!];
    look.current.busy = true;
    setWord("reading");
    // A imagem para no instante certo, e é nela que tudo acontece.
    const shot = frame(video, aspect(), 1280);
    made.show(shot, true);
    try {
      const small = frame(shot, aspect(), 320);
      const seen = await reader.find(pixels(small));
      const corners = seen !== "dark" && seen.corners ? seen.corners.map(([x, y]): Spot => [x / small.width, y / small.height]) : null;
      made.aim(corners);
      const why = seen === "dark" ? "dark" : await free(shot, corners, { trust });
      if (why === "gone") return;
      if (!why) {
        go("world");
        camera.stop();
        return;
      }
      setWord(why);
    } catch {
      setWord("nosheet");
    }
    if (now.current === "camera") made.show(video, true);
    made.aim(null);
    Object.assign(look.current, { busy: false, last: null, since: 0, wait: performance.now() + 1600 });
  };
  /** Procura a folha enquanto a câmera está ligada, e solta o desenho quando a mão para. */
  const watch = useEffectEvent(async () => {
    const [video, reader, made, mine] = [camera.read()?.video, eye.current, world.current, look.current];
    if (!video?.videoWidth || !reader || !made || mine.busy || reader.busy) return;
    const small = frame(video, aspect(), 320);
    const seen = await reader.find(pixels(small)).catch(() => null);
    if (!seen || mine.busy || now.current !== "camera") return;
    const at = performance.now();
    const corners = seen !== "dark" && seen.corners ? seen.corners.map(([x, y]): Spot => [x / small.width, y / small.height]) : null;
    const held = corners && mine.last && corners.every(([x, y], side) => Math.hypot(x - mine.last![side][0], y - mine.last![side][1]) < SHAKE);
    mine.last = corners;
    made.aim(corners);
    if (!held) mine.since = at;
    if (at < mine.wait) return;
    setWord(seen === "dark" ? "dark" : corners ? "still" : "look");
    if (corners && at - mine.since > CALM) void catchIt(video, false);
  });
  useEffect(() => {
    if (mode !== "camera") return;
    const timer = setInterval(() => void watch(), EVERY);
    return () => clearInterval(timer);
  }, [mode]);

  const spread = (next: Mode) => {
    const fresh = createPad(aspect(), tone, footOf());
    pad.current = fresh;
    go(next);
    setLines(0);
    setOpen(false);
    return fresh;
  };
  const startPad = () => {
    band.current?.wake();
    camera.stop();
    setWord("look");
    world.current?.show(spread("pad").canvas);
  };
  const leave = () => {
    go("world");
    world.current?.close();
  };
  const finishPad = async () => {
    const sheet = pad.current;
    if (!sheet?.lines.length) return;
    band.current?.wake();
    setWord("reading");
    const why = await free(sheet.canvas, sheet.corners, { trust: true });
    if (!why) return go("world");
    if (why !== "gone") setWord(why);
  };
  const showPhoto = async (chosen: File | undefined) => {
    if (!chosen) return;
    setBroken(false);
    try {
      const image = await createImageBitmap(chosen, { imageOrientation: "from-image" });
      band.current?.wake();
      camera.stop();
      const sheet = spread("photo");
      const { x, y, w, h } = sheet.lay(image);
      image.close();
      const { canvas } = sheet;
      const around = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([px, py]): Spot => [px / canvas.width, py / canvas.height]);
      world.current?.show(canvas);
      setWord("reading");
      // A folha pode ser só um pedaço da foto.
      const inner = Object.assign(document.createElement("canvas"), { width: Math.round((w * 320) / Math.max(w, h)), height: Math.round((h * 320) / Math.max(w, h)) });
      inner.getContext("2d")!.drawImage(canvas, x, y, w, h, 0, 0, inner.width, inner.height);
      const seen = await eye.current!.find(pixels(inner));
      const corners = seen !== "dark" && seen.corners ? seen.corners.map(([px, py]): Spot => [(x + (px / inner.width) * w) / canvas.width, (y + (py / inner.height) * h) / canvas.height]) : around;
      world.current?.aim(corners);
      // Espera a foto pousar na mesa antes de o desenho sair dela.
      await new Promise((done) => setTimeout(done, still ? 50 : 950));
      if (now.current !== "photo") return;
      const why = await free(canvas, corners, { trust: true });
      if (!why) return go("world");
      if (why !== "gone") setWord(why);
    } catch {
      setBroken(true);
      if (now.current === "photo") leave();
    }
  };

  /** O primeiro a viver ali: um bicho desenhado na hora, que sai do papel sozinho. */
  const sample = async (made: World) => {
    const sheet = spread("sample");
    made.show(sheet.canvas, true);
    for (const line of SAMPLES[dice(SAMPLES.length)]) {
      const fit = Math.min(1, sheet.ratio / 0.98);
      const dots = line.dots.map(([x, y]) => [x * fit + sheet.ratio / 2, y * fit + 0.5] as const);
      sheet.begin({ ...line, dots: [dots[0]] });
      for (let at = 1; at < dots.length; at++) {
        sheet.extend(dots[at]);
        made.fresh();
        // Mais ou menos dois segundos de caneta, no ritmo da tela.
        if (!still && at % 4 === 0) await new Promise(requestAnimationFrame);
        if (now.current !== "sample" || world.current !== made) return;
      }
    }
    made.fresh();
    if (await free(sheet.canvas, sheet.corners, { trust: true, keep: false })) return;
    go("world");
  };

  const { failed } = useEngine(host, async (node) => {
    const sound = createBandstand();
    const sideOf = ({ x }: { x: number }) => Math.max(-0.8, Math.min(0.8, x / 2));
    const made = mountWorld(node, {
      night: tone === "dark",
      still,
      beat: sound.beat,
      onPeel: sound.peel,
      onTear: sound.tear,
      onBorn: () => (sound.born(), setMoving(false)),
      onStep: () => {},
      onSplash: (hard, one) => sound.splash(hard, sideOf(one)),
      onLand: (hard, one) => sound.land(hard, sideOf(one)),
      onMeet(_, one, two) {
        sound.sing(one.gait, one.size, sideOf(one));
        setTimeout(() => sound.sing(two.gait, two.size, sideOf(two)), 380);
      },
    });
    const reader = openEye();
    [world.current, band.current, eye.current] = [made, sound, reader];
    made.dock(dock.current);
    const old = await shelf.all();
    if (world.current === made) {
      old.slice(-ROOM).forEach((one) => made.add(one));
      if (old.length) join(old.slice(-ROOM), false);
      else void sample(made);
    }
    return {
      stop() {
        [world.current, band.current, eye.current] = [null, null, null];
        reel.current?.cancel();
        reader.stop();
        made.stop();
        sound.stop();
      },
    };
  });
  useEffect(() => world.current?.paint(tone === "dark"), [tone]);
  useDock(host, (part) => {
    dock.current = part;
    if (!world.current) return false;
    world.current.dock(part);
  });
  useAwakeScreen(mode === "camera" || filming);

  const spotOf = ({ clientX, clientY }: { clientX: number; clientY: number }) => {
    const box = host.current!.getBoundingClientRect();
    return { x: clientX - box.left, y: clientY - box.top, u: (clientX - box.left) / box.width, v: (clientY - box.top) / box.height };
  };
  const onDown = (event: React.PointerEvent) => {
    band.current?.wake();
    const { x, y, u, v } = spotOf(event);
    hold.current = { at: event.timeStamp, id: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
    if (mode === "pad" && pad.current) {
      const dot = pad.current.spot(u, v);
      if (!dot) return void (hold.current = null);
      pad.current.begin({ ink: pen, thick: THICK, dots: [[...dot]] });
      setLines(pad.current.lines.length);
      world.current?.fresh();
    } else world.current?.press(x, y);
  };
  const onMove = (event: React.PointerEvent) => {
    const { x, y } = spotOf(event);
    world.current?.look(x, y);
    const mine = hold.current;
    if (!mine || mine.id !== event.pointerId) return;
    if (mode !== "pad") {
      world.current?.drag(x, y, (event.timeStamp - mine.at) / 1000);
      mine.at = event.timeStamp;
      return;
    }
    for (const one of event.nativeEvent.getCoalescedEvents?.() ?? [event.nativeEvent]) {
      const { u, v } = spotOf(one);
      const dot = pad.current?.spot(u, v);
      const last = pad.current?.lines.at(-1)?.dots.at(-1);
      if (dot && last && Math.hypot(dot[0] - last[0], dot[1] - last[1]) > 0.004) pad.current!.extend(dot);
    }
    if (event.timeStamp - mine.at > 90) {
      mine.at = event.timeStamp;
      band.current?.draw();
    }
    world.current?.fresh();
  };
  const onUp = (event: React.PointerEvent) => {
    if (hold.current?.id !== event.pointerId) return;
    hold.current = null;
    if (mode === "pad") return;
    const { x, y } = spotOf(event);
    const done = world.current?.lift(x, y);
    if (done && typeof done === "object") sing(done.id);
  };
  const sing = (id: number) => {
    const one = beasts.find(({ info }) => info.id === id)?.info;
    if (one) band.current?.sing(one.gait, one.tall);
  };

  const change = (id: number, gait: Gait) => {
    band.current?.wake();
    world.current?.change(id, gait);
    const next = beasts.map((one) => (one.info.id === id ? { ...one, info: { ...one.info, gait } } : one));
    settle(next);
    sing(id);
    const info = next.find((one) => one.info.id === id)?.info;
    if (info && id > 0) void shelf.keep(info);
  };
  const remove = (ids: number[]) => {
    ids.forEach((id) => world.current?.remove(id));
    const next = beasts.filter(({ info }) => !ids.includes(info.id));
    settle(next);
    setSure(false);
    if (!next.length) setOpen(false);
    if (ids.length > 1) void shelf.clear();
    else if (ids[0] > 0) void shelf.drop(ids[0]);
  };
  const record = () => {
    if (filming) return reel.current?.stop();
    const sound = band.current;
    sound?.wake();
    reel.current = film(world.current!.canvas, sound?.audio && sound.end ? { audio: sound.audio, end: sound.end } : null, (blob) => {
      reel.current = null;
      setFilming(false);
      if (blob) setClip(blob);
    });
    setFilming(!!reel.current);
  };

  const full = beasts.length >= ROOM;
  const idle = mode === "world" || mode === "sample";
  const say = mode === "camera" || (mode !== "world" && word !== "look" && mode !== "sample" && mode !== "pad") || (mode === "pad" && (word === "blank" || word === "reading"));
  return (
    <>
      <div ref={host} role="img" aria-label={mode === "camera" ? t("sceneCamera") : mode === "pad" ? t("scenePad") : t("scene", { count: beasts.length })} data-mode={mode} data-beasts={beasts.length} data-word={word} className={cn("lab-stage lab-paper-stage", mode === "pad" && "lab-paper-drawing")} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onDragOver={(event) => event.preventDefault()} onDrop={(event) => (event.preventDefault(), void showPhoto(event.dataTransfer.files[0]))} />
      <Xray
        caption={t("xray.caption")}
        draw={(pen) => {
          const made = world.current;
          if (!made) return;
          const corners = made.corners?.map(([x, y]) => ({ x: x * pen.width, y: y * pen.height }));
          if (corners) {
            pen.line([...corners, corners[0]], GOLD, 2);
            corners.forEach(({ x, y }) => pen.dot(x, y, 4, GOLD));
            pen.tag(t("xray.sheet"), corners[0].x, corners[0].y - 16, GOLD);
          }
          for (const { gait, box, middle, limbs, goal } of made.seen()) {
            if (goal) {
              pen.line([middle, goal], DIM, 1);
              pen.ring(goal.x, goal.y, 5, 1, DIM);
            }
            for (const { role, root, tip } of limbs) {
              const colour = role === "leg" || role === "wing" ? GOLD : BONE;
              pen.line([middle, root], DIM, 1);
              pen.line([root, tip], colour, 2);
              pen.dot(root.x, root.y, 3, colour);
            }
            pen.dot(middle.x, middle.y, 4, BONE);
            pen.tag(t(`gaits.${gait}`), box.x, box.y - box.tall - 16, GOLD, "center");
          }
        }}
      />
      {failed && <Failed />}
      {clip && <Clip blob={clip} file={t("file")} title={t("filmed")} note={t("filmNote")} keepIt={t("keep")} drop={t("discard")} onClose={() => setClip(null)} />}
      <Controls>
        <input ref={file} type="file" accept="image/*" tabIndex={-1} aria-hidden onChange={(event) => (void showPhoto(event.target.files?.[0]), (event.target.value = ""))} className="hidden" />
        <div role="status" className="contents">
          {say && (
            <p className="lab-paper-word" data-word={word}>
              {t(`words.${word}`)}
            </p>
          )}
          {broken && <p className="lab-paper-word">{t("broken")}</p>}
          {!kept && idle && <p className="lab-paper-word">{t("notKept")}</p>}
        </div>
        {open && idle && (
          <section aria-label={t("beasts")} className="lab-paper-drawer">
            <ul>
              {beasts.map(({ info, thumb }, at) => (
                <li key={info.id}>
                  <button type="button" onClick={() => (band.current?.wake(), world.current?.greet(info.id), sing(info.id))} className="lab-paper-thumb">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={thumb} alt={t("greet", { number: at + 1, gait: t(`gaits.${info.gait}`) })} />
                  </button>
                  <div role="group" aria-label={t("gait", { number: at + 1 })}>
                    {GAITS.map((gait) => {
                      const Icon = ICONS[gait];
                      return (
                        <button key={gait} type="button" aria-pressed={info.gait === gait} title={t(`gaits.${gait}`)} onClick={() => change(info.id, gait)}>
                          <Icon aria-hidden className="size-4.5" />
                          <span className="sr-only">{t(`gaits.${gait}`)}</span>
                        </button>
                      );
                    })}
                  </div>
                  <button type="button" onClick={() => remove([info.id])} title={t("remove", { number: at + 1 })} className="icon-button hover:bg-surface">
                    <Trash2 aria-hidden className="size-4.5" />
                    <span className="sr-only">{t("remove", { number: at + 1 })}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <p className="text-soft">{t("keptHere")}</p>
              <button type="button" onClick={() => (sure ? remove(beasts.map(({ info }) => info.id)) : setSure(true))} className="button min-h-11 px-4 hover:bg-surface">
                {sure ? t("removeSure") : t("removeAll")}
              </button>
            </div>
          </section>
        )}
        {mode === "pad" && (
          <div className="lab-paper-case">
            <div role="group" aria-label={t("pens")} className="flex">
              {PENS.map((ink, at) => (
                <button key={ink} type="button" aria-pressed={pen === ink} onClick={() => setPen(ink)} className="lab-paper-pen" style={{ color: ink }}>
                  <i aria-hidden />
                  <span className="sr-only">{t(`pen.${at}` as "pen.0")}</span>
                </button>
              ))}
            </div>
            <button type="button" disabled={!lines} onClick={() => (pad.current?.undo(), world.current?.fresh(), setLines((count) => count - 1))} title={t("undo")} className="icon-button hover:bg-surface disabled:opacity-40">
              <Undo2 aria-hidden className="size-5" />
              <span className="sr-only">{t("undo")}</span>
            </button>
            <button type="button" disabled={!lines || word === "reading"} onClick={() => void finishPad()} className="button button-primary min-h-11 text-[0.9375rem]">
              <Sparkles aria-hidden className="size-4.5" />
              {t("wake")}
            </button>
            <button type="button" onClick={leave} title={t("leave")} className="icon-button hover:bg-surface">
              <X aria-hidden className="size-5" />
              <span className="sr-only">{t("leave")}</span>
            </button>
          </div>
        )}
        {mode === "photo" && word !== "reading" && (
          <button type="button" onClick={leave} className="button button-quiet text-[0.9375rem]">
            {t("leave")}
          </button>
        )}
        {mode === "camera" && (
          <button type="button" disabled={word === "reading"} onClick={() => camera.read() && void catchIt(camera.read()!.video, true)} className="button button-primary text-[0.9375rem]">
            <Check aria-hidden className="size-4.5" />
            {t("now")}
          </button>
        )}
        {(idle || mode === "camera") && !full && <SenseCard id="camera" sense={camera} why={t("why")} privacy={t("privacy")} without={t("without")} folded={moving || beasts.some(({ info }) => info.id > 0)} />}
        {idle && (
          <>
            {full && <p className="lab-paper-word">{t("full", { count: ROOM })}</p>}
            {!full && (
              <div className="lab-paper-row">
                <button type="button" disabled={moving} onClick={startPad} className="button button-quiet text-[0.9375rem]">
                  <Pencil aria-hidden className="size-4.5" />
                  {t("draw")}
                </button>
                <button type="button" disabled={moving} onClick={() => file.current?.click()} className="button button-quiet text-[0.9375rem]">
                  <ImageUp aria-hidden className="size-4.5" />
                  {t("upload")}
                </button>
              </div>
            )}
            <div className="lab-paper-row">
            {beasts.length > 0 && (
              <button type="button" aria-expanded={open} onClick={() => (setOpen(!open), setSure(false))} className="button button-quiet text-[0.9375rem]">
                <PawPrint aria-hidden className="size-4.5" />
                {t("beastsCount", { count: beasts.length })}
              </button>
            )}
            {beasts.length > 0 && videoKind() && !clip && (
              <button type="button" disabled={moving} onClick={record} className="button button-quiet text-[0.9375rem]">
                {filming ? <Square aria-hidden className="size-4 fill-current" /> : <Clapperboard aria-hidden className="size-4.5" />}
                <span className="max-md:sr-only">{filming ? t("stopFilm") : t("film")}</span>
              </button>
            )}
            </div>
          </>
        )}
      </Controls>
    </>
  );
}
