"use client";

import type { ReactNode, RefObject } from "react";
import Image from "next/image";
import { useFormatter, useTranslations } from "next-intl";
import { CalendarDays, Star } from "lucide-react";
import type { Engine, View } from "@/aim/engine";
import type { Dare } from "@/aim/challenge";
import { rankOf, scoreOf, skinOf, timed, wasted, type RoundResult, type Won } from "@/aim/progress";
import { useProgress } from "@/aim/store";
import { RankBadge } from "@/components/aim/rank";
import { Charts } from "@/components/aim/round-chart";
import { Share } from "@/components/aim/share";
import { Key } from "@/components/aim/tabs";
import { Portrait } from "@/components/aim/portrait";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

export type Finish = { result: RoundResult; won: Won; record: boolean; promoted: boolean };

const BIG = "button button-primary pointer-events-auto min-h-14 px-7.5 text-lg";

type Props = {
  engine: Engine | null;
  state: "loading" | "ready" | "failed";
  finish: Finish | null;
  paused: boolean;
  /** Três estrelas na rodada pausada. */
  wanted: boolean;
  onLetter(letter: string): void;
  verdict: RefObject<HTMLHeadingElement | null>;
  resumeButton: RefObject<HTMLButtonElement | null>;
  /** O dia de hoje, só no navegador, e o desafio que veio no link. */
  today: string | null;
  dare: Dare | null;
  /** Com um dia, joga o desafio daquele dia. */
  onStart(day?: string): void;
  onRestart(): void;
  onResume(): void;
  onView(view: View): void;
};

/** A aba Jogar: o convite, a pausa ou o resultado, e um atalho para o que está em uso. */
export function PlayView(props: Props) {
  const { paused, finish } = props;
  return (
    <div className="flex w-full min-h-0 flex-col justify-end gap-6 tall:mt-auto wide:flex-row wide:self-end wide:items-end wide:justify-between">
      <div className={cn("max-w-[36rem] min-h-0", finish && "pointer-events-auto overflow-y-auto [scrollbar-width:thin]")}>{paused ? <Paused {...props} /> : finish ? <Result {...props} finish={finish} /> : <Invite {...props} />}</div>
      {!finish && !paused && <InUse {...props} />}
    </div>
  );
}

function Invite({ state, today, dare, onStart }: Props) {
  const t = useTranslations("aim");
  const { gun, daily } = useProgress();
  const best = daily && daily.day === today ? daily.time : null;
  if (dare) {
    return (
      <>
        <h2 className="text-[clamp(2.25rem,5vw,4rem)] leading-[1.05] tracking-[-0.045em]">{dare.time === null ? t("dare.open") : t("dare.headline", { time: dare.time })}</h2>
        <p className="mb-7 mt-4 max-w-[30rem] text-[#d3dae6]">{t("dare.body")}</p>
        {state === "ready" ? (
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => onStart(dare.day)} className={BIG}>
              {t("dare.accept")}
            </button>
            <button type="button" onClick={() => onStart()} className="button button-quiet pointer-events-auto min-h-14 px-6">
              {t("dare.free")}
            </button>
          </div>
        ) : (
          <p role="status" className="grid min-h-14 items-center">
            {t(state)}
          </p>
        )}
      </>
    );
  }
  return (
    <>
      <h2 className="text-[clamp(2.25rem,5vw,4rem)] leading-[1.05] tracking-[-0.045em]">{t(`guns.${gun}.headline`)}</h2>
      {/* Tela em pé e muito baixa, ou com zoom alto: some o que não é o botão de começar. */}
      <p className="mb-7 mt-4 max-w-[30rem] text-[#d3dae6] tall:[@media(height<25rem)]:hidden">
        {t(`guns.${gun}.body`)} <span className="pointer-coarse:hidden">{gun === "sniper" && t("guns.sniper.scope")}</span>
      </p>
      {state === "ready" ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 tall:[@media(height<25rem)]:mt-4">
          <button type="button" onClick={() => onStart()} className={BIG}>
            {t("start")}
          </button>
          <Key>Enter</Key>
          {today && (
            <button type="button" onClick={() => onStart(today)} className="button button-quiet pointer-events-auto min-h-14 px-6">
              <CalendarDays aria-hidden className="size-4.5" />
              {t("daily")}
              {best !== null && <span className="tabular-nums text-soft">{t("ms", { time: Math.round(best) })}</span>}
            </button>
          )}
        </div>
      ) : (
        <p role="status" className="grid min-h-14 items-center">
          {t(state)}
        </p>
      )}
      <Link href="/mira/como-foi-feito" className="link pointer-events-auto mt-4 inline-block py-2 text-[0.9375rem] text-[#d3dae6] tall:[@media(height<25rem)]:hidden">
        {t("making")}
      </Link>
    </>
  );
}

function Paused({ wanted, onLetter, resumeButton, onRestart, onResume }: Props) {
  const t = useTranslations("aim");
  return (
    <>
      <h2 className="text-[clamp(2.25rem,5vw,4rem)] tracking-[-0.045em]">{t("paused")}</h2>
      {wanted && (
        // Tocar nas estrelas abre o teclado do celular. Para quê, cada um que descubra.
        <label className="pointer-events-auto relative mt-4 inline-flex gap-1.5 rounded-lg focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-white/40">
          <span className="sr-only">{t("wanted", { count: 3 })}</span>
          {[1, 2, 3].map((star) => (
            <Star key={star} aria-hidden className="size-8 fill-[#ffd24a] text-[#ffd24a]" />
          ))}
          <input
            type="text"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            onInput={({ currentTarget: { value } }) => value && onLetter(value.slice(-1))}
            className="absolute inset-0 w-full cursor-pointer text-base opacity-0"
          />
        </label>
      )}
      <div className="mt-7 flex flex-wrap gap-3">
        <button ref={resumeButton} type="button" onClick={onResume} className={BIG}>
          {t("resume")}
        </button>
        <button type="button" onClick={onRestart} className="button button-quiet pointer-events-auto min-h-14 px-7.5">
          {t("restart")}
        </button>
      </div>
    </>
  );
}

function Result({ finish, verdict, dare, onRestart, onView }: Props & { finish: Finish }) {
  const t = useTranslations("aim");
  const format = useFormatter();
  const { result, won, record, promoted } = finish;
  const { gun, accuracy, avg, best, day } = result;
  const { history } = useProgress();
  /** Quanto faltou, ou sobrou, para o tempo de quem mandou o link. */
  const gap = dare?.time && day === dare.day && avg !== null ? Math.round(avg) - dare.time : null;
  const lost = wasted(result);
  const score = scoreOf(result);
  const rank = rankOf(gun, score ?? 0);
  const percent = (value: number) => format.number(value, { style: "percent" });
  const ms = (time: number | null) => (time === null ? "–" : t("ms", { time: Math.round(time) }));
  const items = [...won.guns.map((id) => t(`guns.${id}.name`)), ...won.worlds.map((id) => t(`world.${id}.name`)), ...won.skins.map((id) => t(`skin.${id}.name`)), ...(won.knife ? [t("knife.name")] : [])];

  const title = lost
    ? t("wasted")
    : gap !== null
      ? t(gap < 0 ? "dare.won" : gap === 0 ? "dare.tie" : "dare.lost", { time: Math.abs(gap) })
    : items.length
      ? t("won", { items: format.list(items) })
      : promoted
        ? t("promoted", { rank: t(`rank.${rank.id}`) })
        : t(record ? "record" : "done");
  const numbers: [ReactNode, string][] = timed(gun)
    ? [[ms(avg), t("avg")], [ms(best), t("best")], [percent(accuracy), t("accuracy")]]
    : gun === "smg"
      ? [[percent(accuracy), t("onTarget")], [t("seconds", { time: format.number(best ?? 0, { maximumFractionDigits: 1 }) }), t("streak")]]
      : [[percent(accuracy), t("bullets")], [t("of20", { count: best ?? 0 }), t("mag")]];

  return (
    <>
      <h2 ref={verdict} tabIndex={-1} className={cn("text-[1.625rem] outline-none sm:text-[2.25rem]", lost && "wasted")}>
        {title}
      </h2>
      {gap !== null && !lost && items.length > 0 && <p className="mt-3">{t("won", { items: format.list(items) })}</p>}
      {score !== null && !lost && (
        <p className="mt-3 flex items-center gap-2.5 text-[#d3dae6]">
          {rank.level > 0 && <RankBadge level={rank.level} className="size-8 flex-none text-[#ffd24a]" />}
          <span>
            <strong className="font-medium text-ink">{t(`rank.${rank.id}`)}</strong>
            {rank.next !== null && `. ${t(timed(gun) ? "nextMs" : "nextPercent", { value: timed(gun) ? String(rank.next) : percent(rank.next) })}`}
          </span>
        </p>
      )}
      <dl className="mb-6 mt-5 grid grid-cols-3 gap-x-3 sm:flex sm:gap-x-10">
        {numbers.map(([value, label]) => (
          <div key={label} className="flex flex-col-reverse justify-end">
            <dt className="text-sm leading-snug text-soft sm:text-[0.9375rem]">{label}</dt>
            <dd className="whitespace-nowrap text-xl font-medium tracking-tight min-[22rem]:text-2xl sm:text-5xl">{value}</dd>
          </div>
        ))}
      </dl>
      <Charts key={result.series.join()} result={result} rounds={history[gun] ?? []} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={onRestart} className={BIG}>
          {t("again")}
        </button>
        {won.skins.length + won.guns.length + Number(won.knife) > 0 && (
          <button type="button" onClick={() => onView("arsenal")} className="button button-quiet pointer-events-auto min-h-14 px-7.5">
            {t("openArsenal")}
          </button>
        )}
        {!lost && <Share result={result} />}
      </div>
    </>
  );
}

function InUse({ engine, onView }: Props) {
  const t = useTranslations("aim");
  const progress = useProgress();
  const { gun, world } = progress;
  const skin = skinOf(progress, gun);
  const slot = "game-slot pointer-events-auto flex-1 overflow-hidden text-left backdrop-blur-md wide:w-52 wide:flex-none";
  return (
    <div className="flex gap-3 short:hidden">
      <button type="button" onClick={() => onView("arsenal")} className={slot}>
        <span aria-hidden className="block aspect-[20/11] bg-[#14171d] tall:hidden">
          <Portrait engine={engine} gun={gun} skin={skin} className="size-full object-cover" />
        </span>
        <span className="block px-3.5 py-2.5 leading-snug">
          <span className="sr-only">{t("weapon")}: </span>
          <span className="block font-medium">{t(`guns.${gun}.name`)}</span>
          <span className="block text-sm text-soft">{t(`skin.${skin}.name`)}</span>
        </span>
      </button>
      <button type="button" onClick={() => onView("cenarios")} className={slot}>
        <span aria-hidden className="relative block aspect-[20/11] bg-[#14171d] tall:hidden">
          <Image src={`/mira/${world}.webp`} alt="" fill sizes="13rem" className="object-cover" />
        </span>
        <span className="block px-3.5 py-2.5 leading-snug">
          <span className="block font-medium">{t(`world.${world}.name`)}</span>
          <span className="block text-sm text-soft">{t("worldNow")}</span>
        </span>
      </button>
    </div>
  );
}
