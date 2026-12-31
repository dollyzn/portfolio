"use client";

import { useId, useMemo, useRef, useState, type PointerEvent } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Expand } from "@/components/home/expand";
import { Link } from "@/i18n/navigation";
import type { Contributions } from "@/lib/github/contributions";
import { COLUMNS, dice, landscapeOf } from "@/lib/github/landscape";

const DAY = 86_400_000;
/** Lado do bloco, em px, e quanto o desenho sobe acima do mar, em blocos. */
const BLOCK = 7;
const ROWS = 20;
const TIP_HALF = 92;
/** O grão das texturas: meio bloco, sorteado em um quadro que se repete. */
const GRAIN = 13;
const speckles = (seed: number) =>
  Array.from({ length: (GRAIN * 2) ** 2 }, (_, at) => (dice(at * 7 + seed * 1013) < 24 ? `M${(at % (GRAIN * 2)) / 2} ${Math.floor(at / GRAIN / 2) / 2}h.5v.5h-.5z` : "")).join("");
const [DARK, LIGHT] = [speckles(3), speckles(8)];

/** Quem chegou perto do cartão deve abrir: a cena já vem baixando. */
const fetchIsland = () => void Promise.all([import("@/island/scene"), import("@/island/song")]).catch(() => {});

type Spot = { week: number; x: number; y: number; tall: number; tip: number };

/** O ano do GitHub visto de lado: a mesma ilha de `/github`, em uma linha do tempo. */
export function GithubMap({ start, counts }: Contributions) {
  const t = useTranslations("home");
  const format = useFormatter();
  const land = useRef<SVGSVGElement>(null);
  const grain = useId();
  const [spot, setSpot] = useState<Spot | null>(null);
  const total = counts.reduce((sum, count) => sum + count, 0);
  const { weeks, tops, columns, ridges, ground } = useMemo(() => landscapeOf(counts), [counts]);
  const size = { width: columns * BLOCK, height: ROWS * BLOCK, viewBox: `0 ${-ROWS} ${columns} ${ROWS}`, "aria-hidden": true } as const;

  // A semana sai da posição do cursor: um ouvinte só, e o cartão inteiro continua sendo o link.
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType === "touch" || !land.current) return;
    const card = event.currentTarget.getBoundingClientRect();
    const map = land.current.getBoundingClientRect();
    const wide = COLUMNS * BLOCK;
    const week = Math.floor((event.clientX - map.left) / wide);
    const tall = (tops[week] ?? 0) * BLOCK;
    // Só em cima da terra: no céu e no mar não há nada para contar.
    if (!tall || event.clientY < map.bottom - tall - BLOCK * 3 || event.clientY > map.bottom + BLOCK) return setSpot(null);
    if (week === spot?.week) return;
    const x = map.left + week * wide - card.left;
    setSpot({ week, x, tall, y: map.bottom - tall - card.top, tip: Math.min(card.width - TIP_HALF, Math.max(TIP_HALF, x + wide / 2)) });
  };

  return (
    // O balão passa da borda, e por isso mora fora do cartão, que corta o que sobra. Cortar por dentro travava a primeira abertura.
    <div
      className="bento-wide rise relative z-3"
      style={{ "--i": 11 } as React.CSSProperties}
      onPointerEnter={fetchIsland}
      onFocus={fetchIsland}
      onPointerMove={onPointerMove}
      onPointerLeave={() => setSpot(null)}
      onClick={() => setSpot(null)}
    >
      <article data-morph="github" className="card peaks group isolate h-full px-6 py-4.5">
        <div role="img" aria-label={t("github.map")} className="peaks-view absolute inset-0 -z-1">
          <svg aria-hidden className="peaks-stars absolute inset-0 size-full">
            <pattern id={`${grain}s`} width="190" height="120" patternUnits="userSpaceOnUse">
              <path d="M12 18h1v1h-1zM47 66h1v1h-1zM71 9h2v2h-2zM96 41h1v1h-1zM118 82h1v1h-1zM139 24h1v1h-1zM163 58h2v2h-2zM181 12h1v1h-1zM28 97h1v1h-1zM84 104h1v1h-1z" />
            </pattern>
            <rect width="100%" height="100%" fill={`url(#${grain}s)`} />
          </svg>
          <span className="peaks-sun absolute size-6" />
          <svg {...size} viewBox="0 0 106 20" className="peaks-clouds absolute bottom-0 right-0">
            <path d="M45 7h9v1h-9zM47 6h5v1h-5zM48 5h2v1h-2zM66 3h11v1h-11zM68 2h6v1h-6zM69 1h3v1h-3zM17 11h8v1h-8zM19 10h4v1h-4z" />
          </svg>
          <svg {...size} className="peaks-far absolute right-0">
            <path d={ridges[0]} />
            <path d={ridges[1]} />
          </svg>
          <svg ref={land} {...size} className="peaks-land absolute right-0">
            <pattern id={grain} width={GRAIN} height={GRAIN} patternUnits="userSpaceOnUse">
              <path className="peaks-dark" d={DARK} />
              <path className="peaks-light" d={LIGHT} />
            </pattern>
            {Object.entries(ground).map(([kind, path]) => (
              <path key={kind} d={path} style={{ fill: `var(--peak-${kind})` }} />
            ))}
            <path d={Object.values(ground).join("")} fill={`url(#${grain})`} />
          </svg>
          <div className="peaks-sea absolute inset-x-0 bottom-0" />
        </div>
        <Expand />
        <h2 className="text-xl leading-tight tracking-tight sm:text-2xl">
          <Link href="/github" className="card-link">
            {t("github.title", { count: total })}
          </Link>
        </h2>
        <p className="mt-0.5 text-sm">{t("github.year")}</p>
      </article>
      {spot && (
        <div aria-hidden className="pointer-events-none absolute left-0 top-0 z-2">
          <span className="tip-move peaks-week absolute" style={{ width: COLUMNS * BLOCK + 4, height: spot.tall + 4, translate: `${spot.x - 2}px ${spot.y - 2}px` }} />
          <div className="tip-move absolute" style={{ translate: `${spot.tip}px ${spot.y - 10}px` }}>
            <div className="tip w-max -translate-x-1/2 -translate-y-full rounded-xl bg-ink px-3 py-2 text-center leading-tight text-page">
              <p className="text-sm font-medium">{t("github.count", { count: weeks[spot.week] })}</p>
              <p className="mt-0.5 text-xs opacity-75">
                {t("github.week", { date: format.dateTime(new Date(Date.parse(start) + spot.week * 7 * DAY), { day: "numeric", month: "long", timeZone: "UTC" }) })}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
