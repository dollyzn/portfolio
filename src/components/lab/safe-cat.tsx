import { useId, type Ref } from "react";

const FUR = "#15110f";
const EDGE = "#3a302b";

/** Uma barra de ouro em perspectiva, com o canto de baixo em x e y. */
function Bar({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 0L16 -46H122L138 0z" fill="#e7a72c" />
      <path d="M16 -46L30 -60H134L122 -46z" fill="#ffe291" />
      <path d="M122 -46L134 -60L152 -14L138 0z" fill="#a8690f" />
      <path d="M34 -14H104L98 -33H40z" fill="none" stroke="#a8690f" strokeWidth="3" />
    </g>
  );
}

const Pile = () =>
  [
    { y: 600, from: 190, count: 4 },
    { y: 548, from: 266, count: 3 },
  ].flatMap(({ y, from, count }) => Array.from({ length: count }, (_, at) => <Bar key={`${y}-${at}`} x={from + at * 152} y={y} />));

function Ear({ side, d, inside }: { side: string; d: string; inside: string }) {
  return (
    <g data-part={`ear-${side}`}>
      <path d={d} fill={FUR} strokeLinejoin="round" stroke={FUR} strokeWidth="6" />
      <path data-part={`inner-${side}`} d={inside} fill="#7a3f3a" />
    </g>
  );
}

/** O que estava guardado. As partes marcadas são movidas por `src/lab/safe/cat.ts`. */
export function SafeCat({ ref }: { ref: Ref<SVGSVGElement> }) {
  const id = useId();
  return (
    <svg ref={ref} viewBox="0 0 1000 700" preserveAspectRatio="xMidYMid meet" aria-hidden>
      <defs>
        <clipPath id={`${id}-shelf`}>
          <path d="M-200 -200H1200V600H-200z" />
        </clipPath>
        <clipPath id={`${id}-skull`}>
          <ellipse rx="83" ry="65" />
        </clipPath>
      </defs>
      <path d="M96 600H904L960 634H40z" fill="#4a2610" />
      <path d="M40 634H960V652H40z" fill="#2b1407" />
      <Pile />
      <g data-part="cat" className="lab-safe-cat" clipPath={`url(#${id}-shelf)`}>
        <path data-part="tail" fill="none" stroke={FUR} strokeWidth="30" strokeLinecap="round" />
        <path data-part="body" fill={FUR} />
        <path data-part="haunch" fill="none" stroke={EDGE} strokeWidth="5" strokeLinecap="round" />
        <path data-part="paw-b" fill="none" stroke="#2a221e" strokeWidth="42" strokeLinecap="round" />
        <path data-part="paw-a" fill="none" stroke={FUR} strokeWidth="38" strokeLinecap="round" />
        <g data-part="head">
          <Ear side="a" d="M-72 -22L-76 -100L-20 -62z" inside="M-64 -46L-66 -84L-38 -62z" />
          <Ear side="b" d="M72 -22L76 -100L20 -62z" inside="M64 -46L66 -84L38 -62z" />
          <ellipse rx="84" ry="66" fill={FUR} />
          <g clipPath={`url(#${id}-skull)`}>
            <g data-part="face">
              {[
                { side: "a", x: -36 },
                { side: "b", x: 36 },
              ].map(({ side, x }) => (
                <g key={side} transform={`translate(${x} -6)`}>
                  <path data-part={`lid-${side}`} d="M-16 0q16 15 32 0" fill="none" stroke="#d9a441" strokeWidth="5" strokeLinecap="round" />
                  <ellipse data-part={`eye-${side}`} rx="18" ry="17" fill="#ffc83d" />
                  <ellipse data-part={`pupil-${side}`} rx="5" ry="15" fill={FUR} />
                </g>
              ))}
              <path d="M-8 18h16l-8 9z" fill="#a4574f" />
              <path d="M0 27q-9 13 -20 6M0 27q9 13 20 6" fill="none" stroke={EDGE} strokeWidth="4" strokeLinecap="round" />
              <ellipse data-part="mouth" cy="42" rx="11" ry="0" fill="#a4574f" />
            </g>
          </g>
          <path data-part="whiskers" d="M-54 22L-108 14M-54 32L-106 38M54 22L108 14M54 32L106 38" stroke="#8d7f76" strokeWidth="2.5" strokeLinecap="round" />
          {/* O miado desenhado, para quem está sem som. */}
          <path data-part="shout" opacity="0" d="M-104 40L-140 52M-108 14L-148 10M-100 -14L-134 -32" stroke="#fff1c9" strokeWidth="7" strokeLinecap="round" />
          {[0, 1, 2].map((at) => (
            <g key={at} transform={`translate(${-64 - at * 30} ${-96 - at * 44})`}>
              <text fontSize={30 + at * 12} className="lab-safe-snore" style={{ animationDelay: `${at * 0.9}s` }}>
                z
              </text>
              <text fontSize={30 + at * 10} className="lab-safe-rumble" style={{ animationDelay: `${at * 0.3}s` }}>
                r
              </text>
            </g>
          ))}
        </g>
      </g>
      <g data-part="front" opacity="0">
        <Pile />
      </g>
    </svg>
  );
}
