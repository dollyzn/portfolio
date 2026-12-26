"use client";

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { CHAPTERS, LAYERS, type Chapter } from "@/aim/chapters";
import type { Facts, Making } from "@/aim/making";
import { GUN_IDS, RARITY, type GunId, type SkinId } from "@/aim/progress";
import { useProgress } from "@/aim/store";
import { useSkins } from "@/components/aim/collection";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { whenSettled } from "@/lib/morph";
import { renew } from "@/lib/renew";
import { cn } from "@/lib/utils";

/** O filme inteiro, em segundos. */
const FILM = 6;
const REELS = ["color", "relief", "glow"] as const;
/** A linha de `src/aim/skins/bodies.ts` que pinta a pupila. */
const PUPIL = `b.fill(
  (p) => p.ellipse(x, y, 3.8 * u, 22 * u, 0.08, 0, TAU),
  { color: "#0a0000", rough: 0.05 },
);`;

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A bancada: o texto rola e a arma fica, mostrando a parte que está sendo lida. */
export function Bench({ children }: { children: ReactNode }) {
  const t = useTranslations("making");
  const aim = useTranslations("aim");
  const format = useFormatter();
  const { open: unlocked } = useProgress();
  const seen = useSkins().all;
  // As secretas continuam secretas para quem ainda não achou.
  const skins = seen.filter((id) => RARITY[id] !== "secreta" || unlocked.includes(id));

  const root = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLCanvasElement>(null);
  const reels = useRef<HTMLDivElement>(null);
  const flat = useRef<HTMLDivElement>(null);
  const stage = useRef<Making | null>(null);
  const visited = useRef(new Set<Chapter>());

  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [chapter, setChapter] = useState<Chapter>("inicio");
  const [gun, setGun] = useState<GunId>("pistol");
  const [skin, setSkin] = useState<SkinId>("dragao");
  const [facts, setFacts] = useState<Facts | null>(null);
  const [apart, setApart] = useState(0);
  const [mesh, setMesh] = useState(false);
  const [layer, setLayer] = useState(LAYERS.length - 1);
  const [climbing, setClimbing] = useState(false);
  const [film, setFilm] = useState(100);
  const [strokes, setStrokes] = useState(0);
  const [playing, setPlaying] = useState(false);

  const show = (part: number) => {
    setFilm(part);
    setStrokes(stage.current?.seek(part / 100) ?? 0);
  };
  const wear = (nextGun: GunId, nextSkin: SkinId) => {
    setGun(nextGun);
    setSkin(nextSkin);
    stage.current?.wear(nextGun, nextSkin);
    show(film);
    setFacts(stage.current?.facts() ?? null);
  };
  const turn = (by: number) => wear(gun, skins[(skins.indexOf(skin) + by + skins.length) % skins.length]);
  const pull = (part: number) => {
    setApart(part);
    stage.current?.open(part / 100);
  };
  const peel = (next: number) => {
    setLayer(next);
    stage.current?.peel(next);
  };
  const play = () => {
    visit("pincel");
    if (film >= 100) show(0);
    setPlaying(true);
  };

  /** Chegou em outra parte do texto. Na primeira vez, cada uma se apresenta sozinha. */
  const enter = (next: Chapter) => {
    if (!stage.current || (next === chapter && visited.current.has(next))) return;
    const first = !visited.current.has(next);
    visited.current.add(next);
    setChapter(next);
    // Saiu no meio da subida: a pintura fica pronta para quando a pessoa voltar.
    if (climbing) peel(LAYERS.length - 1);
    setClimbing(false);
    setPlaying(false);
    stage.current.enter(next);
    if (next === "pecas" && first) pull(100);
    if (next === "camadas" && first && !still()) {
      peel(0);
      setClimbing(true);
    }
    if (next === "pincel") {
      const intro = first && !still();
      show(intro ? 0 : film);
      setPlaying(intro);
      setFacts(stage.current.facts());
    }
  };

  /** Mexeu num controle: o palco mostra a parte dele, mesmo que a próxima já esteja aparecendo na tela. */
  const visit = (part: Chapter) => {
    visited.current.add(part);
    enter(part);
  };

  const read = useEffectEvent(() => {
    const scroller = root.current?.closest("main");
    if (!root.current || !scroller) return;
    const { top, height } = scroller.getBoundingClientRect();
    // Empilhado, o palco cobre a parte de cima: a linha de leitura fica mais embaixo.
    const line = top + height * (getComputedStyle(root.current).display === "grid" ? 0.6 : 0.68);
    const passed = [...root.current.querySelectorAll<HTMLElement>("[data-chapter]")].filter((part) => part.getBoundingClientRect().top < line);
    enter(CHAPTERS.find((id) => id === passed.at(-1)?.dataset.chapter) ?? "inicio");
  });
  const start = useEffectEvent((next: Making) => {
    stage.current = next;
    wear(gun, skin);
    setState("ready");
    read();
  });

  useEffect(() => {
    let gone = false;
    // Espera a tela abrir: montar o 3D no meio da animação daria um tranco.
    Promise.all([import("@/aim/making"), whenSettled()])
      .then(([{ mountMaking }]) => {
        if (gone || !host.current || !sheet.current || !reels.current || !flat.current) return;
        const next = mountMaking(host.current, { sheet: sheet.current, reels: [...reels.current.querySelectorAll("canvas")], strips: [flat.current, reels.current] });
        Object.assign(host.current, { making: next });
        start(next);
      })
      .catch(async (error: unknown) => {
        await renew(error);
        if (!gone) setState("failed");
      });
    const scroller = root.current?.closest("main");
    const onScroll = () => read();
    scroller?.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      gone = true;
      scroller?.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      stage.current?.dispose();
      stage.current = null;
    };
  }, []);

  const climb = useEffectEvent(() => {
    if (layer < LAYERS.length - 1) peel(layer + 1);
    else setClimbing(false);
  });
  useEffect(() => {
    if (!climbing) return;
    const timer = setInterval(() => climb(), 1100);
    return () => clearInterval(timer);
  }, [climbing]);

  const roll = useEffectEvent((seconds: number) => {
    const next = Math.min(100, film + (seconds / FILM) * 100);
    show(next);
    if (next === 100) setPlaying(false);
  });
  useEffect(() => {
    if (!playing) return;
    let last = 0;
    let frame = requestAnimationFrame(function step(time) {
      roll(last ? Math.min(0.05, (time - last) / 1000) : 0);
      last = time;
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  const id = LAYERS[layer];
  const caption = chapter === "armas" ? t("guns.sheet") : id === "luz" && facts && !facts.glows ? t("layers.dark") : t(`layers.${id}.sheet`);
  const part = "flex flex-col items-start gap-4 py-11 wide:min-h-[82cqh] wide:justify-center wide:py-8";

  return (
    <div ref={root} className="wide:grid wide:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] wide:gap-x-14">
      <section data-chapter="inicio" className="pb-7 wide:col-start-1 wide:flex wide:min-h-[100cqh] wide:flex-col wide:justify-center wide:pb-24 wide:pl-8">
        {children}
      </section>

      {/* O navegador conta o respiro da tela na hora de grudar: daí o topo negativo. */}
      <div className="dark sticky -top-5 z-1 -mx-5 h-[46cqh] min-h-72 overflow-hidden bg-[radial-gradient(90%_75%_at_50%_42%,#262b36,#0d0f14_78%)] text-ink sm:-mx-10 wide:top-0 wide:col-start-2 wide:row-span-5 wide:row-start-1 wide:mx-0 wide:h-[100cqh] wide:self-start wide:rounded-[1.25rem]">
        <div ref={host} role="img" aria-label={t("stage")} data-stage={state} className={cn("absolute inset-0 transition-opacity duration-500", state !== "ready" && "opacity-0")} />
        {state === "ready" ? (
          <div className="absolute left-2 top-2 z-1 flex items-center sm:left-1/2 sm:-translate-x-1/2">
            <button type="button" onClick={() => turn(-1)} className="icon-button hover:bg-white/10">
              <ChevronLeft aria-hidden className="size-5" />
              <span className="sr-only">{t("previous")}</span>
            </button>
            <p aria-live="polite" className="min-w-32 text-center font-medium sm:min-w-40">
              {aim(`skin.${skin}.name`)}
            </p>
            <button type="button" onClick={() => turn(1)} className="icon-button hover:bg-white/10">
              <ChevronRight aria-hidden className="size-5" />
              <span className="sr-only">{t("next")}</span>
            </button>
          </div>
        ) : (
          <p role="status" className="absolute inset-0 grid place-items-center p-6 text-center text-soft">
            {t(state)}
          </p>
        )}
        <div ref={flat} hidden={state !== "ready" || (chapter !== "camadas" && chapter !== "armas")} className="pointer-events-none absolute inset-x-0 bottom-0 px-5 pb-4 text-center text-sm text-soft wide:px-8 wide:pb-7">
          <canvas ref={sheet} aria-hidden className="mx-auto mb-1.5 max-h-[11cqh] max-w-full rounded-md wide:max-h-[22cqh]" />
          {caption}
        </div>
        <div ref={reels} hidden={state !== "ready" || chapter !== "pincel"} className="pointer-events-none absolute inset-x-0 bottom-0 px-5 pb-4 text-sm text-soft wide:px-8 wide:pb-7">
          <div className="mx-auto grid max-w-[max(18.75rem,48cqh)] gap-1.5 wide:max-w-[min(72cqh,47rem)]">
            {REELS.map((name) => (
              <div key={name} className="grid grid-cols-[4.2em_minmax(0,1fr)] items-center gap-2.5">
                {t(`brush.${name}`)}
                <canvas aria-hidden className="w-full rounded-md" />
              </div>
            ))}
          </div>
        </div>
      </div>

      <section data-chapter="pecas" aria-labelledby="pecas" className={cn(part, "wide:col-start-1 wide:pl-8")}>
        <h2 id="pecas" className="text-3xl">
          {t("parts.title")}
        </h2>
        <p className="max-w-[34rem] text-soft">
          {t("parts.body")} {facts && t("parts.count", { gun: aim(`guns.${gun}.name`), pieces: facts.pieces, triangles: format.number(facts.triangles) })}
        </p>
        <label className="grid w-full max-w-[26rem] font-medium">
          {t("parts.open")}
          <Slider
            value={apart}
            min={0}
            max={100}
            onChange={(next) => {
              visit("pecas");
              pull(next);
            }}
          />
        </label>
        <Switch
          checked={mesh}
          onChange={(on) => {
            visit("pecas");
            setMesh(on);
            stage.current?.wire(on);
          }}
        >
          {t("parts.mesh")}
        </Switch>
      </section>

      <section data-chapter="camadas" aria-labelledby="camadas" className={cn(part, "wide:col-start-1 wide:pl-8")}>
        <h2 id="camadas" className="text-3xl">
          {t("layers.title")}
        </h2>
        <p className="max-w-[34rem] text-soft">{t("layers.body")}</p>
        <fieldset className="w-full max-w-[34rem]">
          <legend className="sr-only">{t("layers.label")}</legend>
          {LAYERS.map((name, at) => (
            <label key={name} className="-mx-3 grid cursor-pointer grid-cols-[1.25rem_minmax(0,1fr)] gap-x-3 rounded-2xl px-3 py-2 hover:bg-surface has-checked:bg-surface">
              <input
                type="radio"
                name="camada"
                checked={layer === at}
                onChange={() => {
                  visit("camadas");
                  setClimbing(false);
                  peel(at);
                }}
                className="mt-1 size-4.5 accent-accent"
              />
              <span>
                <span className="font-medium">{t(`layers.${name}.name`)}</span>
                <span className="block text-[0.9375rem] leading-snug text-soft">{t(`layers.${name}.note`)}</span>
              </span>
            </label>
          ))}
        </fieldset>
      </section>

      <section data-chapter="pincel" aria-labelledby="pincel" className={cn(part, "wide:col-start-1 wide:pl-8")}>
        <h2 id="pincel" className="text-3xl">
          {t("brush.title")}
        </h2>
        <p className="max-w-[34rem] text-soft">{t("brush.body")}</p>
        <div className="w-full max-w-[26rem]">
          <p className="flex flex-wrap justify-between gap-x-4">
            <span id="filme" className="font-medium">
              {t("brush.film")}
            </span>
            {facts && facts.strokes > 0 && <span className="tabular-nums text-soft">{t("brush.strokes", { count: format.number(strokes), total: format.number(facts.strokes) })}</span>}
          </p>
          <Slider
            value={film}
            min={0}
            max={100}
            step={0.1}
            onChange={(next) => {
              visit("pincel");
              setPlaying(false);
              show(next);
            }}
            aria-labelledby="filme"
            className="w-full"
          />
        </div>
        <button type="button" onClick={playing ? () => setPlaying(false) : play} className="button button-quiet">
          {t(playing ? "brush.stop" : "brush.play")}
        </button>
        <p className="max-w-[34rem] text-soft">{t("brush.code")}</p>
        <pre tabIndex={0} role="region" aria-label={t("brush.codeLabel")} className="max-w-full overflow-x-auto rounded-2xl border bg-page p-3.5 font-mono text-[0.8125rem] leading-relaxed">
          <code>{PUPIL}</code>
        </pre>
      </section>

      <section data-chapter="armas" aria-labelledby="armas" className={cn(part, "wide:col-start-1 wide:pl-8")}>
        <h2 id="armas" className="text-3xl">
          {t("guns.title")}
        </h2>
        <p className="max-w-[34rem] text-soft">{t("guns.body")}</p>
        <div role="group" aria-label={t("guns.label")} className="flex flex-wrap gap-2.5">
          {GUN_IDS.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={gun === id}
              onClick={() => {
                visit("armas");
                wear(id, skin);
              }}
              className={cn("button", gun === id ? "button-primary border border-ink" : "button-quiet")}
            >
              {aim(`guns.${id}.name`)}
            </button>
          ))}
        </div>
        {facts && <p className="max-w-[34rem] text-soft">{t("guns.painted", { count: facts.painted, ms: facts.ms })}</p>}
      </section>
    </div>
  );
}
