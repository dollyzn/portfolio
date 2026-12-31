import type { Ref } from "react";
import { NOTCHES } from "@/lab/safe/lock";

const TURN = 360 / NOTCHES;
/** De onde sai o risco de giz e até onde ele chega, a partir do centro. */
export const CHALK = { from: 268, long: 122 };

/** O disco do botão. As marcas correm ao contrário do relógio, para o número crescer quando se gira para a direita. */
export function SafeDial({ face, chalk }: { face?: Ref<SVGGElement>; chalk?: Ref<SVGGElement> }) {
  return (
    <g ref={face} data-part="face">
      <g ref={chalk} stroke="var(--chalk)" strokeWidth="9" strokeLinecap="round">
        {Array.from({ length: NOTCHES }, (_, at) => (
          <line key={at} y1={-CHALK.from} y2={-CHALK.from} opacity="0" transform={`rotate(${-at * TURN})`} />
        ))}
      </g>
      {Array.from({ length: NOTCHES }, (_, at) => (
        <g key={at} transform={`rotate(${-at * TURN})`}>
          <path d={`M0 -244V${at % 5 ? -226 : -212}`} stroke="#2c1b06" strokeWidth={at % 5 ? 3.5 : 6} />
          {at % 10 === 0 && (
            <text y={-172} textAnchor="middle" fontSize="38" fill="#2c1b06">
              {at}
            </text>
          )}
        </g>
      ))}
      {Array.from({ length: 24 }, (_, at) => (
        <path key={at} d="M-7 -132L0 -118L7 -132z" transform={`rotate(${at * 15})`} fill="#5d3d0e" />
      ))}
      <path d="M0 -104V-60" stroke="#2c1b06" strokeWidth="9" strokeLinecap="round" />
    </g>
  );
}
