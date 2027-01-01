"use client";

import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { FilePlus2, FlipHorizontal2, Hand, Undo2 } from "lucide-react";
import { Kaisei_Decol } from "next/font/google";
import { useTranslations } from "next-intl";
import { Controls } from "@/components/lab/experiment";
import { Failed } from "@/components/lab/failed";
import { useDock } from "@/components/lab/use-dock";
import { useEngine } from "@/components/lab/use-engine";
import { useStill, useTone } from "@/components/lab/use-tone";
import { createSpeaker } from "@/lab/audio/speaker";
import { BEASTS, madeOf, RECIPES, type BeastId } from "@/lab/fold/beasts";
import { ENOUGH, know } from "@/lab/fold/know";
import { boundsOf, fold, sheet, snap, turn, type Paper, type Spot } from "@/lab/fold/paper";
import { readShelf, shelf } from "@/lab/fold/shelf";
import { createRustle } from "@/lab/fold/sound";
import { mountTable, type Drag, type Look, type Paint, type Print, type Table } from "@/lab/fold/table";
import { cn } from "@/lib/utils";

const brush = Kaisei_Decol({ subsets: ["latin"], weight: "500", preload: false });

const PAINT: Record<"light" | "dark", Paint> = {
  light: { page: "#d5dea9", plain: "#fffbef", edge: "rgb(60 40 20 / 0.38)", shade: "rgb(52 58 14 / 0.42)", guide: "#a3341c", eye: "#1d1712" },
  dark: { page: "#1a2110", plain: "#f3ecd8", edge: "rgb(40 25 10 / 0.5)", shade: "rgb(0 0 0 / 0.6)", guide: "#ff9d6e", eye: "#17120e" },
};
/** Um papel para cada bicho; na folha livre, um por vez. */
const PRINTS: Record<BeastId, Print> = {
  dog: { ground: "#c98a2b", mark: "#f0c26b", motif: "scales" },
  cat: { ground: "#7a2d5c", mark: "#d58ab6", motif: "dots" },
  fox: { ground: "#dd4f24", mark: "#ffb27d", motif: "arrows" },
  fish: { ground: "#d8405a", mark: "#ffc4b8", motif: "waves" },
  whale: { ground: "#23407e", mark: "#8fb4e6", motif: "waves" },
  swan: { ground: "#2f7f76", mark: "#a6dccb", motif: "leaves" },
};
/** Perto disto, em px, o dedo pega o canto e o papel encaixa. */
const REACH = 46;

type Page = { paper: Paper; /** Como voltar. */ undo: { from: Spot; to: Spot } | "turn"; guided: boolean };

/** O desenho pequeno de um bicho na prateleira. */
function Figure({ id, on }: { id: BeastId; on: boolean }) {
  const paper = madeOf(id);
  const { stand, eyes } = RECIPES[id];
  const box = boundsOf(paper);
  const [wide, tall] = stand ? [box.height, box.width] : [box.width, box.height];
  const size = Math.max(wide, tall) * 1.08;
  return (
    <svg aria-hidden viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`} style={{ "--print": PRINTS[id].ground } as CSSProperties} data-on={on || undefined}>
      <g transform={`rotate(${(stand * 180) / Math.PI}) translate(${-box.x} ${-box.y})`}>
        {paper.map(({ at, print }, index) => (
          <path key={index} data-print={print || undefined} d={`M${at.map(({ x, y }) => `${x.toFixed(3)} ${y.toFixed(3)}`).join("L")}z`} />
        ))}
        {on && eyes.map(({ x, y }) => <circle key={x} cx={x} cy={y} r={id === "swan" ? 0.03 : 0.055} />)}
      </g>
    </svg>
  );
}

export default function FoldLab() {
  const t = useTranslations("lab.items.fold");
  const host = useRef<HTMLDivElement>(null);
  const tone = useTone();
  const still = useStill();
  const table = useRef<Table | null>(null);
  const rustle = useRef<ReturnType<typeof createRustle> | null>(null);
  const held = useRef<{ from: Spot; id: number; last: Spot; at: number } | null>(null);
  const drag = useRef<Drag>(null);
  const pointer = useRef<Spot | null>(null);
  const [pages, setPages] = useState<Page[]>([]);
  const [paper, setPaper] = useState<Paper>(sheet);
  const [guide, setGuide] = useState<BeastId | null>(null);
  const [living, setLiving] = useState<BeastId | null>(null);
  const [turnNo, setTurnNo] = useState(0);
  const found = useSyncExternalStore(shelf.subscribe, shelf.read, () => "");
  const have = readShelf(found);

  const track = pages.every(({ guided }) => guided);
  const step = guide && track ? RECIPES[guide].steps[pages.length] : undefined;
  const count = guide ? RECIPES[guide].steps.length : 0;
  const printOf = (id: BeastId | null, turnAt: number) => PRINTS[id ?? BEASTS[(turnAt * 5 + 2) % BEASTS.length]];

  const settle = (next: Paper, page: Page) => {
    setPaper(next);
    const now = [...pages, page];
    setPages(now);
    // Com passos a seguir, o bicho só acorda no último. Na folha livre, assim que aparecer.
    const last = guide && now.every(({ guided }) => guided) && now.length < count;
    const seen = last ? null : know(next);
    if (!seen || seen.score < ENOUGH) return;
    table.current?.wake(seen);
    rustle.current?.sing(seen.id);
    shelf.add(seen.id);
    setLiving(seen.id);
  };
  const crease = (from: Spot, to: Spot) => {
    const bent = fold(paper, from, to);
    if (!bent) return;
    rustle.current?.crease();
    const near = step && Math.hypot(step.from.x - from.x, step.from.y - from.y) < 0.14 && Math.hypot(step.to.x - to.x, step.to.y - to.y) < 0.14;
    const exact = near ? fold(paper, step.from, step.to) : null;
    settle((exact ?? bent).paper, { paper, undo: { from: near ? step.from : from, to: near ? step.to : to }, guided: !!near });
  };
  /** O próximo passo, dobrado sem a mão: para quem usa teclado, leitor de tela ou só quer ver. */
  const perform = () => {
    if (!step || table.current?.busy) return;
    rustle.current?.wake();
    const { from, to } = step;
    table.current?.perform(paper, from, to, false, () => hooks.current.crease(from, to));
  };
  const undo = () => {
    const page = pages.at(-1);
    if (!page || living || table.current?.busy) return;
    const back = () => {
      setPaper(page.paper);
      setPages(pages.slice(0, -1));
    };
    rustle.current?.crease();
    if (page.undo === "turn") return back();
    table.current?.perform(page.paper, page.undo.from, page.undo.to, true, back);
  };
  const flip = () => {
    if (living || table.current?.busy) return;
    rustle.current?.crease();
    setPages([...pages, { paper, undo: "turn", guided: false }]);
    setPaper(turn(paper));
  };
  const renew = (id: BeastId | null) => {
    rustle.current?.wake();
    drag.current = held.current = null;
    setGuide(id);
    setLiving(null);
    setPages([]);
    setPaper(sheet());
    setTurnNo(turnNo + 1);
    table.current?.fresh(printOf(id, turnNo + 1));
  };

  const hooks = useRef<{ look(): Look; crease(from: Spot, to: Spot): void }>({ look: () => ({ paper: sheet(), drag: null, guide: null, fresh: true, pointer: null }), crease() {} });
  const look = useEffectEvent((): Look => ({ paper, drag: drag.current, guide: step ?? null, fresh: !pages.length && !guide, pointer: pointer.current }));
  const press = useEffectEvent(crease);
  useEffect(() => {
    hooks.current = { look: () => look(), crease: (from, to) => press(from, to) };
  }, []);

  const { engine, failed } = useEngine(host, (node) => {
    const speaker = createSpeaker(0.8, -10);
    const paperSound = createRustle(speaker);
    rustle.current = paperSound;
    const built = mountTable(node, { paint: PAINT[tone], print: printOf(null, 0), still, look: () => hooks.current.look() });
    table.current = built;
    return {
      paint: built.paint,
      stop() {
        table.current = null;
        rustle.current = null;
        paperSound.stop();
        built.stop();
        speaker.stop();
      },
    };
  });
  useEffect(() => engine.current?.paint(PAINT[tone]), [engine, tone]);
  useDock(host, (low) => {
    table.current?.raise(low);
    return !!table.current;
  });

  const onDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || !table.current || table.current.busy) return;
    rustle.current?.wake();
    if (living) {
      table.current.cheer();
      return rustle.current?.sing(living);
    }
    const spot = table.current.spot(event.clientX, event.clientY);
    // Seguindo os passos, o canto certo puxa de mais longe.
    const near = REACH / table.current.scale;
    const from = step && Math.hypot(step.from.x - spot.x, step.from.y - spot.y) < near * 1.4 ? step.from : table.current.corner(paper, spot, near);
    if (!from) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    held.current = { from, id: event.pointerId, last: spot, at: event.timeStamp };
  };
  const onMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    pointer.current = { x: event.clientX - box.left, y: event.clientY - box.top };
    const hand = held.current;
    if (!hand || hand.id !== event.pointerId || !table.current) return;
    const spot = table.current.spot(event.clientX, event.clientY);
    rustle.current?.drag(Math.hypot(spot.x - hand.last.x, spot.y - hand.last.y) / Math.max(0.008, (event.timeStamp - hand.at) / 1000));
    Object.assign(hand, { last: spot, at: event.timeStamp });
    if (Math.hypot(spot.x - hand.from.x, spot.y - hand.from.y) < 0.04) return void (drag.current = null);
    const near = REACH / table.current.scale;
    const goal = step && step.from === hand.from && Math.hypot(step.to.x - spot.x, step.to.y - spot.y) < near ? { to: step.to, caught: true } : snap(paper, hand.from, spot, near * 0.62);
    drag.current = { from: hand.from, ...goal };
  };
  const onUp = () => {
    const [hand, last] = [held.current, drag.current];
    held.current = drag.current = null;
    rustle.current?.drag(0);
    if (hand && last && Math.hypot(last.to.x - last.from.x, last.to.y - last.from.y) > 0.08) crease(last.from, last.to);
  };

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "z") {
      event.preventDefault();
      undo();
    }
  });
  useEffect(() => {
    const key = (event: KeyboardEvent) => onKey(event);
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  const says = living ? t(`says.${living}`) : guide ? (track ? t("step", { name: t(`names.${guide}`), at: pages.length + 1, count }) : t("lost")) : pages.length ? null : t("call");

  return (
    <>
      <div ref={host} role="img" aria-label={living ? t("sceneAlive", { name: t(`names.${living}`) }) : t("scene")} className="lab-stage cursor-grab active:cursor-grabbing" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => ((held.current = drag.current = null), rustle.current?.drag(0))} />
      <p role="status" className={cn(brush.className, "lab-fold-says")}>
        {says && <span key={says}>{says}</span>}
      </p>
      {failed && <Failed />}
      <Controls>
        <div className="lab-fold-desk">
          <div role="group" aria-label={t("shelf")} className="lab-fold-shelf">
            {BEASTS.map((id) => (
              <button key={id} type="button" aria-pressed={guide === id} aria-label={t(have.includes(id) ? "have" : "want", { name: t(`names.${id}`) })} title={t(`names.${id}`)} onClick={() => renew(guide === id && !living ? null : id)}>
                <Figure id={id} on={have.includes(id)} />
              </button>
            ))}
          </div>
          <div className="lab-fold-hands">
            {step && !living && (
              <button type="button" onClick={perform} className="button button-primary">
                <Hand aria-hidden className="size-4.5" />
                {t("perform")}
              </button>
            )}
            {!living && (
              <>
                <button type="button" onClick={undo} disabled={!pages.length} className="button border border-line bg-raised">
                  <Undo2 aria-hidden className="size-4.5" />
                  {t("undo")}
                </button>
                <button type="button" onClick={flip} className="button border border-line bg-raised">
                  <FlipHorizontal2 aria-hidden className="size-4.5" />
                  {t("flip")}
                </button>
              </>
            )}
            {(living || pages.length > 0) && (
              <button type="button" onClick={() => renew(null)} className={cn("button", living ? "button-primary" : "border border-line bg-raised")}>
                <FilePlus2 aria-hidden className="size-4.5" />
                {t("renew")}
              </button>
            )}
          </div>
        </div>
      </Controls>
    </>
  );
}
