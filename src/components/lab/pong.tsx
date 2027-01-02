"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Eye, EyeOff, RotateCcw } from "lucide-react";
import { Barlow_Condensed } from "next/font/google";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { Pairing } from "@/components/lab/pairing";
import { SenseCard } from "@/components/lab/stage";
import { useAwakeScreen } from "@/components/lab/use-awake-screen";
import { useDock } from "@/components/lab/use-dock";
import { useEngine } from "@/components/lab/use-engine";
import { useLink } from "@/components/lab/use-link";
import { useSense } from "@/components/lab/use-sense";
import { useStill, useTone } from "@/components/lab/use-tone";
import { createMatch, CUE, GOAL, PERFECT, readMail, RIVALS, roomOf, windowOf, type Event, type Mail, type Match, type RivalId, type Who } from "@/lab/pong/game";
import { createTableSound, type TableSound } from "@/lab/pong/sound";
import { openPaddle } from "@/lab/pong/paddle";
import { mountPong, type Look, type Night, type PongView } from "@/lab/pong/view";
import { cn } from "@/lib/utils";

const sport = Barlow_Condensed({ subsets: ["latin", "latin-ext"], weight: ["500", "600"], preload: false });
const NIGHT: Record<"light" | "dark", Night> = {
  light: { sky: "#1d5a66", deep: "#0c3440", mine: "#ffc36b", theirs: "#9fe8ff", eye: "#e9fbff" },
  dark: { sky: "#07090e", deep: "#020305", mine: "#ffb04a", theirs: "#62cdf5", eye: "#dfe9ef" },
};
const LOOKS: Record<RivalId | "person", Look> = {
  lurdes: { lid: 0.85, tilt: 0.16, gap: 1, size: 1, tint: null },
  tonho: { lid: 0.62, tilt: -0.3, gap: 1.12, size: 1.18, tint: "#ff9a7a" },
  wall: { lid: 0.16, tilt: 0, gap: 1.5, size: 1.05, tint: "#c9d3da" },
  person: { lid: 1, tilt: 0.04, gap: 1, size: 1.05, tint: null },
};
/** Em quantas batidas do primeiro jogo a bola some. */
const FADING = 7;
/** O sensor conta a batida um instante depois de ela acontecer, em segundos. */
const LAG = 0.03;
/** O motor da vibração demora para girar, em segundos. */
const SPIN_UP = 0.03;
/** Cada pessoa adianta ou atrasa do seu jeito. Com o movimento, o jogo aprende esse jeito, até aqui. */
const HABIT = 0.07;
/** Ninguém começa outro jogo sem querer, com o braço ainda no embalo. */
const LOCK = 1.4;
type Call = { text: string; loud?: boolean; id: number };
const local = () => performance.now() / 1000;

export default function PongLab() {
  const t = useTranslations("lab.items.pong");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const view = useRef<PongView | null>(null);
  const sound = useRef<TableSound | null>(null);
  const match = useRef<Match | null>(null);
  const [rival, setRival] = useState<RivalId>("lurdes");
  const [score, setScore] = useState<readonly [number, number]>([0, 0]);
  const [call, setCall] = useState<Call | null>(null);
  const [over, setOver] = useState(false);
  const [helped, setHelped] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [rally, setRally] = useState(0);
  const told = useRef(0);
  /** Quantas bolas já voaram nesta visita: as primeiras se veem. */
  const flown = useRef(0);
  const ended = useRef(-9);
  const met = useRef(false);

  /** O sensor e o outro aparelho chamam de fora, e precisam da versão de agora. */
  const paddle = useRef<(at: number) => boolean>(() => false);
  const loose = useRef(false);
  const habit = useRef(0);
  const cue = useRef<{ timer?: ReturnType<typeof setTimeout>; at: number }>({ at: -9 });
  const hooks = useRef<{ meet(first: boolean): void; part(): void; hear(mail: Mail): void } | null>(null);
  const pair = useLink<Mail>({
    toy: "pingue",
    read: readMail,
    onMeet: (first) => hooks.current?.meet(first),
    onPart: () => hooks.current?.part(),
    onHear: (mail) => hooks.current?.hear(mail),
  });
  /** Com outro aparelho, os dois contam o tempo pelo mesmo relógio. Aqui dentro, tudo volta para o meu. */
  const ahead = () => (met.current ? pair.read()!.now() / 1000 - local() : 0);
  const motion = useSense(
    (opening) =>
      openPaddle(opening, {
        near: () => !!match.current?.near(local() - LAG - habit.current + ahead()),
        shaken: () => cue.current.at,
        onSwing: () => paddle.current(local() - LAG - habit.current),
      }),
    { onStart: () => sound.current?.wake() },
  );
  useEffect(() => void (loose.current = motion.state === "on"), [motion.state]);
  /** Um toque curto na mão, sempre na mesma distância da hora de bater. */
  const warn = (due: number) => {
    clearTimeout(cue.current.timer);
    if (due - local() < CUE) return;
    if (!navigator.vibrate) return void (matchMedia("(pointer: coarse)").matches && sound.current?.cue(due - CUE));
    cue.current.timer = setTimeout(() => {
      cue.current.at = local();
      navigator.vibrate(18);
    }, (due - CUE - SPIN_UP - local()) * 1000);
  };
  const say = (text: string, loud = false) => setCall({ text, loud, id: ++told.current });

  const onEvent = (event: Event) => {
    const [scene, ears, game] = [view.current, sound.current, match.current];
    if (!scene || !ears || !game) return;
    const them = met.current ? t("other") : t(`rivals.${rival}`);
    if (event.kind === "fly") {
      const ball = { ...event.ball, at: event.ball.at - ahead() };
      flown.current++;
      // Quando a bola chega em mim, para os testes baterem na hora como uma pessoa.
      if (host.current) host.current.dataset.due = ball.from === 1 ? String(Math.round((ball.at + ball.long) * 1000)) : "";
      scene.show(false);
      scene.dim(Math.max(0, 1 - Math.max(0, flown.current - 2) / (FADING - 2)));
      scene.fly(ball);
      scene.ask(false);
      scene.wake(Math.max(0, event.rally - 2) * 0.8);
      ears.fly(ball, event.rally);
      setRally(event.rally);
      if (ball.from === 0) {
        clearTimeout(cue.current.timer);
        navigator.vibrate?.(ball.touch === "perfect" ? 24 : 12);
      } else warn(ball.at + ball.long);
      if (event.ball.touch === "serve") setCall(null);
      return;
    }
    if (event.kind === "whiff") {
      if (event.who === 0) clearTimeout(cue.current.timer);
      return ears.whiff(event.who);
    }
    if (event.kind === "turn") {
      scene.ask(event.who === 0);
      setScore([...game.score]);
      setRally(0);
      return say(event.who === 0 ? t(motion.state === "on" ? "serveMove" : "serve") : t("theirServe", { name: them }));
    }
    if (event.kind === "over") {
      ended.current = local();
      setOver(true);
      ears.finish(event.who === 0, local());
      if (!met.current && RIVALS[rival].talk) setTimeout(() => sound.current?.say(event.who ? "laugh" : "bye", told.current, RIVALS[rival].size), 1300);
      return say(event.who === 0 ? t("won") : t("lost", { name: them }), true);
    }
    const loser: Who = event.who ? 0 : 1;
    const at = event.at - ahead();
    ears.hush();
    ears.drop(loser, event.lane, at);
    ears.clap(event.rally, at);
    scene.lose(event.lane);
    if (event.rally > 5) scene.gasp();
    setScore([...game.score]);
    say(event.who === 0 ? t("point") : t("theirPoint", { name: them }), true);
    if (loser === 0) navigator.vibrate?.([30, 50, 30]);
    const { talk, size } = RIVALS[rival];
    if (!met.current && Math.random() < talk) setTimeout(() => match.current?.phase !== "over" && sound.current?.say(event.who ? (Math.random() < 0.6 ? "laugh" : "chat") : "ouch", told.current * 7, size), 520);
  };
  const call_ = useRef(onEvent);
  useEffect(() => void (call_.current = onEvent));

  const begin = (against: RivalId | null, first = true) => {
    clearTimeout(cue.current.timer);
    sound.current?.hush();
    setOver(false);
    setScore([0, 0]);
    setRally(0);
    setCall(null);
    view.current?.face(LOOKS[against ?? "person"]);
    view.current?.wake(0);
    match.current = createMatch({ rival: against, first, seed: Math.floor(Math.random() * 1e6) + 1, loose: () => loose.current, onEvent: (event) => call_.current(event), send: (mail) => void pair.read()?.send(mail) });
  };
  useEffect(() => {
    hooks.current = {
      meet(first) {
        met.current = true;
        setPlaying(true);
        view.current?.show(false);
        begin(null, first);
        match.current?.hello();
      },
      part() {
        met.current = false;
        begin(rival);
        say(t("left"));
        view.current?.ask(true);
      },
      hear: (mail) => match.current?.hear(mail, pair.read()!.now() / 1000),
    };
  });
  const tick = useEffectEvent(() => match.current?.step(local() + ahead()));

  // Antes do primeiro saque, uma bola de mentira vai e volta sem som: quem chega já vê do que se trata.
  const ghost = useRef({ at: -9, from: 0 as Who });
  const show = useEffectEvent(() => {
    if (playing) return tick();
    const now = local();
    if (still || now - ghost.current.at < 1.45) return;
    ghost.current = { at: now, from: ghost.current.from ? 0 : 1 };
    view.current?.fly({ n: 0, from: ghost.current.from, at: now, long: 1.45, lane: Math.sin(now * 1.7) * 0.8, touch: "good" });
    view.current?.ask(true);
  });
  const step = useRef(() => {});
  useEffect(() => void (step.current = () => show()), []);
  const { failed } = useEngine(host, (node) => {
    const ears = createTableSound(local);
    sound.current = ears;
    const made = mountPong(node, {
      night: NIGHT[tone],
      still,
      clock: local,
      low: () => (document.querySelector(".lab-dock")?.getBoundingClientRect().top ?? node.getBoundingClientRect().bottom) - node.getBoundingClientRect().top,
      step: () => step.current(),
    });
    view.current = made;
    if (!match.current) begin(rival);
    made.ask(true);
    return {
      stop() {
        clearTimeout(cue.current.timer);
        view.current = sound.current = null;
        made.stop();
        ears.stop();
      },
    };
  });
  useEffect(() => view.current?.paint(NIGHT[tone]), [tone]);
  useEffect(() => view.current?.help(helped), [helped]);
  useDock(host, () => (view.current ? view.current.place() : false));
  useAwakeScreen(playing);

  const swing = (at: number): boolean => {
    sound.current?.wake();
    const game = match.current;
    if (!game) return false;
    if (!playing) {
      setPlaying(true);
      view.current?.show(false);
    }
    const { ball, phase } = game;
    const gap = ball ? at - (ball.at - ahead() + ball.long) : 0;
    const room = windowOf(roomOf(game.rally, game.ease), loose.current)[gap < 0 ? 0 : 1];
    if (phase === "over" && at - ended.current < LOCK) return false;
    const done = game.swing(at + ahead());
    if (done === "again") {
      setOver(false);
      setScore([0, 0]);
      game.restart();
      return true;
    }
    if (done !== "hit" && done !== "whiff") return done === "serve";
    if (loose.current && done === "hit") habit.current = Math.max(-HABIT, Math.min(HABIT, habit.current + gap * 0.3));
    view.current?.mark(gap / room, done === "hit");
    const exact = Math.abs(gap) <= PERFECT;
    say(t(exact ? "exact" : gap < 0 ? "early" : "late"), exact);
    return true;
  };
  useEffect(() => void (paddle.current = swing));

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || (event.key !== " " && event.key !== "Enter") || (event.target as Element).closest?.("a, button, input")) return;
    event.preventDefault();
    swing(event.timeStamp / 1000);
  });
  useEffect(() => {
    const key = (event: KeyboardEvent) => onKey(event);
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  const linked = pair.view.state === "on" || pair.view.state === "away";
  const choose = (next: RivalId) => {
    setRival(next);
    begin(next);
    sound.current?.wake();
    if (RIVALS[next].talk) sound.current?.say("hello", 5, RIVALS[next].size);
    setPlaying(true);
    view.current?.show(false);
    view.current?.ask(true);
    say(t(motion.state === "on" ? "serveMove" : "serve"));
  };
  return (
    <>
      <div
        ref={host}
        role="img"
        aria-label={t("scene")}
        data-score={score.join("-")}
        data-rally={rally}
        data-running={playing}
        className="lab-stage cursor-pointer touch-none"
        // Com o celular na mão como raquete, um dedo que encosta na tela não é uma batida.
        onPointerDown={(event) => motion.state !== "on" && swing(event.timeStamp / 1000)}
      />
      {failed && <Failed />}
      <div className={cn(sport.className, "lab-pong-board")}>
        {playing && (
          <p aria-label={t("score", { mine: score[0], theirs: score[1] })} className="lab-pong-score">
            <span aria-hidden>{score[0]}</span>
            <span aria-hidden className="lab-pong-theirs">
              {score[1]}
            </span>
          </p>
        )}
        <p role="status" key={call?.id} data-loud={call?.loud || undefined} className="lab-pong-call">
          {call?.text ?? (playing ? "" : t("serve"))}
        </p>
        {rally > 2 && !over && <p className="lab-pong-rally">{t("rally", { count: rally })}</p>}
      </div>
      <Controls>
        {over && (
          <button
            type="button"
            onClick={() => {
              setOver(false);
              setScore([0, 0]);
              match.current?.restart();
            }}
            className="button button-primary"
          >
            <RotateCcw aria-hidden className="size-4.5" />
            {t("again")}
          </button>
        )}
        <div className="flex max-w-full flex-wrap gap-2">
          {!linked && (
            <div role="group" aria-label={t("against")} className="lab-pong-rivals">
              {(Object.keys(RIVALS) as RivalId[]).map((id) => (
                <button key={id} type="button" aria-pressed={rival === id} onClick={() => choose(id)}>
                  {t(`rivals.${id}`)}
                </button>
              ))}
            </div>
          )}
          <button type="button" aria-pressed={helped} onClick={() => setHelped(!helped)} title={t("help")} className="icon-button border border-line bg-raised hover:border-quiet">
            {helped ? <Eye aria-hidden className="size-5 text-accent" /> : <EyeOff aria-hidden className="size-5" />}
            <span className="sr-only">{t("help")}</span>
          </button>
        </div>
        <SenseCard id="motion" sense={motion} why={t("why")} privacy={t("privacy")} without={t("without")} folded />
        <Pairing pair={pair} why={t("pairWhy")} />
      </Controls>
      <p className="sr-only">{t("goal", { goal: GOAL })}</p>
    </>
  );
}
