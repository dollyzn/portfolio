import type { Ref } from "react";
import type { Player } from "@/lab/band/songs";

/**
 * Cada rosto é um painel inteiro. O que se mexe tem nome em `data-part`, e a tela
 * muda só esses pedaços a cada quadro.
 */
export function BandFace({ player, ref }: { player: Player; ref?: Ref<SVGSVGElement> }) {
  return (
    <svg ref={ref} aria-hidden viewBox="0 0 300 340" className="lab-band-face" data-player={player}>
      {player === "drums" && (
        <>
          <Eye x={92} y={104} r={44} pupil={19} />
          <Eye x={208} y={104} r={44} pupil={19} />
          <path data-part="brows" d="M44 38l84-10M256 38l-84-10" stroke="var(--ink)" strokeWidth="17" strokeLinecap="round" />
          <Mouth y={228} rx={96} teeth />
        </>
      )}
      {player === "bass" && (
        <>
          <Eye x={104} y={96} r={31} pupil={15} lid={0.46} />
          <Eye x={196} y={96} r={31} pupil={15} lid={0.46} />
          <Mouth y={232} rx={122} lips />
        </>
      )}
      {player === "melody" && (
        <g data-part="rise">
          <Eye x={98} y={136} r={36} pupil={20} />
          <Eye x={202} y={136} r={36} pupil={20} />
          <path d="M62 96L46 78M84 86L76 62M238 96l16-18M216 86l8-24" stroke="var(--ink)" strokeWidth="9" strokeLinecap="round" />
          <circle cx="48" cy="206" r="21" fill="var(--blush)" />
          <circle cx="252" cy="206" r="21" fill="var(--blush)" />
          <Mouth y={236} rx={38} />
        </g>
      )}
      {player === "choir" &&
        [
          { x: 60, y: 150 },
          { x: 150, y: 96 },
          { x: 240, y: 150 },
        ].map(({ x, y }, at) => (
          <g key={at} transform={`translate(${x - 150 * 0.42} ${y - 60}) scale(0.42)`}>
            <Eye x={106} y={110} r={42} pupil={20} />
            <Eye x={194} y={110} r={42} pupil={20} />
            <Mouth y={250} rx={66} />
          </g>
        ))}
    </svg>
  );
}

function Eye({ x, y, r, pupil, lid = 0 }: { x: number; y: number; r: number; pupil: number; lid?: number }) {
  return (
    <g>
      <g className="lab-band-awake">
        <circle cx={x} cy={y} r={r} fill="var(--eye)" />
        <circle data-part="pupil" cx={x} cy={y} r={pupil} fill="var(--pupil)" />
        {lid > 0 && <path d={`M${x - r - 3} ${y + 2 - r * (1 - lid) * 0.2}a${r + 3} ${r + 3} 0 0 1 ${(r + 3) * 2} 0z`} fill="var(--panel)" stroke="var(--ink)" strokeWidth="8" strokeLinejoin="round" />}
      </g>
      <path className="lab-band-asleep" d={`M${x - r * 0.8} ${y}q${r * 0.8} ${r * 0.7} ${r * 1.6} 0`} stroke="var(--ink)" strokeWidth="11" strokeLinecap="round" fill="none" />
    </g>
  );
}

/** A boca é uma elipse de altura 1, esticada pelo canto. */
function Mouth({ y, rx, teeth, lips }: { y: number; rx: number; teeth?: boolean; lips?: boolean }) {
  return (
    <g data-part="mouth" data-y={y} transform={`translate(150 ${y}) scale(1 0.12)`}>
      {lips && <ellipse rx={rx + 20} ry="112" fill="var(--lips)" />}
      <ellipse rx={rx} ry="80" fill="var(--throat)" />
      {teeth && <path d={`M${-rx * 0.8} -46Q0 -82 ${rx * 0.8} -46L${rx * 0.72} -20Q0 -46 ${-rx * 0.72} -20z`} fill="var(--eye)" />}
      <path d={`M${-rx * 0.62} 50Q0 6 ${rx * 0.62} 50Q0 94 ${-rx * 0.62} 50z`} fill="var(--tongue)" />
    </g>
  );
}
