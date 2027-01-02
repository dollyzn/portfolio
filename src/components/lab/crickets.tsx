"use client";

import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import { Ear as EarIcon, Music2, PenLine, QrCode, Volume2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { Qr } from "@/components/lab/pairing";
import { SenseCard } from "@/components/lab/stage";
import { useEngine } from "@/components/lab/use-engine";
import { useSense } from "@/components/lab/use-sense";
import { useStill, useTone } from "@/components/lab/use-tone";
import { useXray, Xray } from "@/components/lab/xray";
import { cn } from "@/lib/utils";
import { playClip, type Playing } from "@/lab/audio/clips";
import { createDesk, type Desk } from "@/lab/audio/desk";
import { createEar, type Ear, type Heard } from "@/lab/crickets/ear";
import { createPal, replyTo } from "@/lab/crickets/pal";
import { CALL, compose, lengthOf, NOTES, notesOf, ON, render, SIZES, startOf } from "@/lab/crickets/song";
import { mountMeadow, PAINTS, type Meadow, type placesOf, type Role } from "@/lab/crickets/view";
import { fit, markOf, MOST, read, READY, write, type Word } from "@/lab/crickets/words";
import { plateOf } from "@/lab/crickets/xray";
import { openEar } from "@/lab/senses/media";

/** Depois do próprio canto, a sala ainda soa: só então o ouvido volta a valer. Em segundos. */
const HUSH = 0.35;
/** Quanto esperar pela resposta de um grilo de verdade, em segundos. */
const PATIENCE = 7;
/** Quantas vezes ele repete sozinho quando o outro não entende. */
const AGAIN = 2;
const wait = (seconds: number) => new Promise<void>((done) => setTimeout(done, seconds * 1000));

/** O que está escrito na folha de cada grilo. */
type Leaf = { word: Word; sure: boolean } | null;
type Now = "idle" | "singing" | "waiting" | "hearing" | "got" | "doubt" | "lost" | "alone";

function footOf(node: HTMLElement) {
  const wide = node.clientWidth >= 768;
  const box = node.getBoundingClientRect();
  const dock = document.querySelector(wide ? ".lab-dock > div:first-child" : ".lab-dock");
  const panel = wide && document.querySelector(".lab-crickets-panel");
  return { low: (dock?.getBoundingClientRect().top ?? node.clientHeight) - box.top, free: panel ? panel.getBoundingClientRect().left - box.left - 12 : node.clientWidth };
}

const clock = () => performance.now() / 1000;
/** Um tempo sorteado antes de pedir de novo: dois grilos não pedem na mesma hora. */
const pause = () => 0.5 + Math.random() * 0.7;

export default function CricketsLab() {
  const t = useTranslations("lab.items.crickets");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const seeing = useXray();
  const view = useRef<Meadow | null>(null);
  const desk = useRef<Desk | null>(null);
  const ear = useRef<Ear | null>(null);
  /** O microfone está ligado: quem responde é um aparelho de verdade. */
  const open = useRef(false);
  const pal = useRef<ReturnType<typeof createPal> | null>(null);
  const [places, setPlaces] = useState<ReturnType<typeof placesOf> | null>(null);
  const [typed, setTyped] = useState("");
  const [volume, setVolume] = useState(60);
  const [now, setNow] = useState<Now>("idle");
  const [mine, setMine] = useState<Leaf>(null);
  const [theirs, setTheirs] = useState<Leaf>(null);
  const [inviting, setInviting] = useState(false);
  /** Em tela estreita, escrever e o volume ficam guardados atrás de um botão. */
  const [writing, setWriting] = useState(false);
  const [who] = useState(() => Math.floor(Math.random() * 8));
  const turn = useRef(0);
  const deaf = useRef(0);
  const singing = useRef<{ playing: Playing | null; notes: readonly number[]; from: number; theirs: boolean } | null>(null);
  const last = useRef<{ word: Word; body: number[]; at: number; left: number } | null>(null);
  const asked = useRef(0);
  const heardBefore = useRef({ key: "", at: 0 });
  const waiting = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const songs = useRef(0);
  /** Cada conversa nova cancela a que ainda estava no ar. */
  const talk = useRef(0);
  const tell = (name: string, value: string | number) => void (host.current && (host.current.dataset[name] = String(value)));
  const role = (one: "mine" | "theirs", next: Role) => view.current?.role(one, next);

  const textOf = (word: Word) => (word.kind === "ready" ? t(`ready.${word.which}`) : word.kind === "text" ? word.text : "");

  /** Canta de verdade, pela caixa de som. Resolve quando a última nota acaba. */
  async function sing(body: readonly number[], asThem = false) {
    const { audio, out } = desk.current!.wake();
    const notes = compose(body);
    const sound = render(notes, audio.sampleRate);
    const buffer = audio.createBuffer(1, sound.length, audio.sampleRate);
    buffer.copyToChannel(sound, 0);
    const playing = playClip(audio, buffer, out, audio.currentTime + 0.06, (asThem ? 0.55 : 1) * (volume / 100) ** 1.6 * 0.62);
    const long = lengthOf(notes.length);
    const late = 0.06 + (audio.outputLatency || 0);
    deaf.current = clock() + late + long + HUSH;
    singing.current = { playing, notes, from: clock() + late, theirs: asThem };
    tell("songs", ++songs.current);
    role(asThem ? "theirs" : "mine", "sing");
    role(asThem ? "mine" : "theirs", "listen");
    await wait(late + long);
  }
  const hush = () => {
    singing.current?.playing?.cut(0.04);
    singing.current = null;
    clearTimeout(waiting.current);
    talk.current++;
  };

  async function say(word: Word) {
    hush();
    const mineTalk = talk.current;
    const live = () => talk.current === mineTalk && !!view.current;
    const body = write(word, who, ++turn.current);
    last.current = { word, body, at: clock(), left: AGAIN };
    setMine({ word, sure: true });
    setTheirs(null);
    setNow("singing");
    if (open.current) {
      await sing(body);
      if (live()) rest();
      return;
    }
    await chat(word, body, live);
  }
  /** Terminou de cantar para um aparelho de verdade: espera o "entendi" dele. */
  function rest() {
    role("mine", "listen");
    role("theirs", "rest");
    setNow("waiting");
    clearTimeout(waiting.current);
    waiting.current = setTimeout(() => {
      role("mine", "rest");
      setNow("alone");
    }, PATIENCE * 1000);
  }

  /** Sozinho, o grilo do outro lado é virtual, mas o ouvido dele é o mesmo: só responde o que entendeu. */
  async function chat(word: Word, body: number[], live: () => boolean) {
    pal.current ??= createPal();
    const friend = (who + 3) & 7;
    let understood: Heard | null = null;
    // De vez em quando passa um vento, e ele pede para repetir.
    for (let gust = turn.current % 4 === 3; ; gust = false) {
      const hearing = pal.current.hear(body, gust);
      if (gust) setTimeout(() => live() && view.current?.blow(), 900);
      await sing(body);
      understood = await hearing;
      if (!live()) return;
      if (understood.kind === "said") break;
      role("mine", "rest");
      role("theirs", "doubt");
      setNow("doubt");
      tell("doubts", Number(host.current?.dataset.doubts ?? 0) + 1);
      await wait(0.9);
      if (!live()) return;
      await sing(write({ kind: "ask" }, friend, turn.current), true);
      role("theirs", "doubt");
      if (!live()) return;
      await wait(0.5);
      if (!live()) return;
      setNow("singing");
    }
    const heard = understood.kind === "said" ? read(understood.body) : null;
    if (!heard) return;
    setTheirs({ word: heard.word, sure: true });
    role("mine", "rest");
    role("theirs", "joy");
    setNow("got");
    tell("got", Number(host.current?.dataset.got ?? 0) + 1);
    await wait(1.5);
    if (!live()) return;
    const reply = replyTo(word, { here: t("pal.here"), grass: t("pal.grass"), wait: t("pal.wait"), hm: t("pal.hm") }, turn.current);
    const song = write(reply, friend, turn.current);
    setNow("hearing");
    const hearing = pal.current.hear(song, false);
    await sing(song, true);
    const back = await hearing;
    const told = back.kind === "said" ? read(back.body) : null;
    if (!live()) return;
    role("theirs", "rest");
    if (!told) return setNow("idle");
    setTheirs({ word: told.word, sure: true });
    role("mine", "joy");
    setNow("idle");
    tell("replies", Number(host.current?.dataset.replies ?? 0) + 1);
    await wait(1.4);
    if (live()) role("mine", "rest");
  }

  /** O que o microfone trouxe. */
  async function onHeard(heard: Heard) {
    const mineTalk = talk.current;
    const live = () => talk.current === mineTalk && open.current;
    if (heard.kind === "call") {
      if (!heard.clear) return;
      clearTimeout(waiting.current);
      role("mine", "listen");
      role("theirs", "sing");
      return setNow("hearing");
    }
    role("theirs", "rest");
    if (heard.kind === "lost") {
      if (!heard.clear) return;
      role("mine", "doubt");
      setNow("lost");
      tell("doubts", Number(host.current?.dataset.doubts ?? 0) + 1);
      if (++asked.current > AGAIN) return void (asked.current = 0);
      await wait(pause());
      if (!live()) return;
      await sing(write({ kind: "ask" }, who, turn.current));
      if (live()) role("mine", "doubt");
      return;
    }
    const said = read(heard.body);
    if (!said) return;
    const sent = last.current;
    const { word } = said;
    // O eco do meu próprio canto não é conversa.
    if (sent && said.who === who && markOf(heard.body) === markOf(sent.body) && clock() - sent.at < 12) return;
    if (word.kind === "got") {
      if (!sent || word.of !== markOf(sent.body)) return setNow("idle");
      clearTimeout(waiting.current);
      view.current?.coat("theirs", said.who);
      role("mine", "joy");
      role("theirs", "joy");
      tell("got", Number(host.current?.dataset.got ?? 0) + 1);
      setNow("got");
      setTimeout(() => live() && (role("mine", "rest"), role("theirs", "rest")), 1600);
      return;
    }
    if (word.kind === "ask") {
      if (!sent || clock() - sent.at > 30 || sent.left-- <= 0) return;
      clearTimeout(waiting.current);
      role("theirs", "doubt");
      setNow("doubt");
      await wait(0.7);
      if (!live()) return;
      setNow("singing");
      await sing(sent.body);
      if (live()) rest();
      return;
    }
    asked.current = 0;
    view.current?.coat("theirs", said.who);
    setTheirs({ word, sure: true });
    setMine(null);
    role("mine", "joy");
    setNow("idle");
    const key = heard.body.join();
    if (heardBefore.current.key !== key || clock() - heardBefore.current.at > 20) tell("replies", Number(host.current?.dataset.replies ?? 0) + 1);
    heardBefore.current = { key, at: clock() };
    await wait(0.6);
    if (!live()) return;
    await sing(write({ kind: "got", of: markOf(heard.body) }, who, turn.current));
    if (live()) role("mine", "rest");
  }
  const hearOf = useRef<(heard: Heard) => void>(() => {});
  useEffect(() => {
    hearOf.current = (heard) => void onHeard(heard);
  });

  const mic = useSense(
    (opening) =>
      openEar(opening, (block, rate) => {
        ear.current ??= createEar(rate, (heard) => hearOf.current(heard));
        if (clock() < deaf.current) return ear.current.deafen();
        ear.current.feed(block);
      }),
    {
      onStart() {
        open.current = true;
        hush();
        setMine(null);
        setTheirs(null);
        setNow("idle");
        role("mine", "rest");
        role("theirs", "rest");
      },
      onStop() {
        open.current = false;
        hush();
        ear.current = null;
        setNow("idle");
        role("mine", "rest");
        role("theirs", "rest");
      },
    },
  );
  const listening = mic.state === "on";

  /** A força de cada nota agora: as do canto que sai daqui, ou as que o microfone ouve. */
  const levelsNow = () => {
    const song = singing.current;
    const out = new Array<number>(NOTES).fill(0);
    if (song) {
      const passed = clock() - song.from;
      const at = song.notes.findIndex((_, one) => passed >= startOf(one) && passed < startOf(one) + ON + 0.01);
      if (at >= 0) out[song.notes[at]] = 1;
      if (passed < lengthOf(song.notes.length) + 0.2) return out;
    }
    return ear.current && clock() > deaf.current ? ear.current.peek().notes.map((value) => Math.min(1, Math.max(0, Math.log10(1 + value) - 1.3))) : out;
  };
  const levelsOf = useRef<() => readonly number[]>(() => []);
  useEffect(() => {
    levelsOf.current = levelsNow;
  });

  const { engine, failed } = useEngine(host, (node) => {
    desk.current = createDesk({ volume: 0.9, limitAt: -8, room: 1, wet: 0 });
    const made = mountMeadow(node, { paint: PAINTS[tone], still, foot: () => footOf(node), notes: () => levelsOf.current(), onPlaces: setPlaces });
    view.current = made;
    made.coat("mine", who);
    made.coat("theirs", who + 3);
    return {
      paint: made.paint,
      stop() {
        hush();
        desk.current?.stop();
        desk.current = view.current = null;
        made.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(PAINTS[tone]), [engine, tone]);
  const onEscape = useEffectEvent((event: KeyboardEvent) => void (event.key === "Escape" && setInviting(false)));
  useEffect(() => {
    const press = (event: KeyboardEvent) => onEscape(event);
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, []);

  const used = mine !== null || theirs !== null || listening;
  useEffect(() => {
    if (!used) return;
    document.documentElement.dataset.labBusy = "";
    return () => void delete document.documentElement.dataset.labBusy;
  }, [used]);

  const busy = now === "singing" || now === "hearing" || now === "doubt";
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const text = fit(typed).trim();
    if (!text) return;
    setTyped("");
    void say({ kind: "text", text });
  };
  const leaf = (one: Leaf, place: { x: number; y: number; size: number } | undefined, side: "mine" | "theirs") =>
    one && place && (
      <p data-leaf={side} className="lab-crickets-leaf" style={{ left: place.x, top: Math.max(118, place.y - place.size * 0.86) }}>
        {textOf(one.word)}
      </p>
    );
  return (
    <>
      <div ref={host} role="img" aria-label={t("scene")} data-state={now} data-far={listening ? "phone" : "pal"} className="lab-stage">
        {seeing && (
          <Xray
            caption={t("xray.caption")}
            draw={(pen) => {
              const song = singing.current;
              const passed = song ? clock() - song.from : 0;
              const size = song && SIZES.find((one) => CALL.length + notesOf(one) === song.notes.length);
              plateOf(pen, song && size ? { notes: song.notes, done: song.notes.filter((_, at) => startOf(at) <= passed).length, body: size.body * 2 } : null, levelsNow(), { call: t("xray.call"), body: t("xray.body"), spare: t("xray.spare"), note: t("xray.note"), idle: t(listening ? "xray.listen" : "xray.idle") });
            }}
          />
        )}
      </div>
      <div>
        {leaf(mine, places?.mine, "mine")}
        {leaf(theirs, places?.theirs, "theirs")}
      </div>
      {failed && <Failed />}
      <Controls>
        <p role="status" data-now={now} className={cn("lab-crickets-now", now === "idle" && !theirs && "max-sm:sr-only")}>
          {now === "idle" ? (theirs ? t("said", { text: textOf(theirs.word) }) : t(listening ? "now.ears" : "now.idle")) : t(`now.${now}`)}
        </p>
        <div className="lab-crickets-panel">
          <div role="group" aria-label={t("ready.name")} className="lab-crickets-ready">
            {READY.map((which) => (
              <button key={which} type="button" disabled={busy} onClick={() => void say({ kind: "ready", which })}>
                {t(`ready.${which}`)}
              </button>
            ))}
            <button type="button" aria-expanded={writing} aria-controls="grilos-escrever" title={t("more")} onClick={() => setWriting(!writing)} data-more>
              <PenLine aria-hidden className="size-4.5" />
              <span className="sr-only">{t("more")}</span>
            </button>
          </div>
          <form id="grilos-escrever" onSubmit={submit} className={cn("flex gap-1.5", !writing && "max-sm:hidden")}>
            <input aria-label={t("write")} placeholder={t("write")} value={typed} maxLength={MOST} onChange={({ target }) => setTyped(fit(target.value))} autoComplete="off" autoCapitalize="none" spellCheck={false} className="h-11.5 min-w-0 flex-1 rounded-full border border-quiet bg-page px-4" />
            <button type="submit" disabled={busy || !typed.trim()} className="button button-primary">
              <Music2 aria-hidden className="size-4.5" />
              {t("sing")}
            </button>
          </form>
          <label className={cn("flex min-h-11 items-center gap-2.5", !writing && "max-sm:hidden")}>
            <Volume2 aria-hidden className="size-4.5 shrink-0" />
            <span className="shrink-0">{t("volume")}</span>
            <input type="range" min={20} max={100} step={5} value={volume} onChange={({ target }) => setVolume(Number(target.value))} className="w-24 min-w-0 flex-1 accent-(--accent)" />
          </label>
          <p className="flex items-start gap-2 text-sm leading-snug">
            <EarIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t("open")}
          </p>
        </div>
        {inviting && (
          <section aria-label={t("other")} className="flex w-[23rem] max-w-full items-center gap-4 rounded-3xl border border-line bg-raised p-4 text-[0.9375rem] leading-snug">
            <Qr text={`${location.origin}${location.pathname}`} label={t("qr")} />
            <p className="min-w-0">{t("otherHow")}</p>
          </section>
        )}
        <div className="flex flex-wrap items-end gap-1.5 md:justify-end">
          <button type="button" aria-expanded={inviting} onClick={() => setInviting(!inviting)} className="button border border-line bg-raised text-[0.9375rem]">
            {inviting ? <X aria-hidden className="size-4.5" /> : <QrCode aria-hidden className="size-4.5" />}
            {t("other")}
          </button>
          <SenseCard id="microphone" sense={mic} folded why={t("why")} privacy={t("privacy")} without={t("without")} />
        </div>
      </Controls>
    </>
  );
}
