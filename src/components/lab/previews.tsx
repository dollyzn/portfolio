import type { ComponentType } from "react";
import { beamAt, melodyAt, placeOn } from "@/lab/conductor/score";
import type { ExperimentId } from "@/lab/experiments";

/** Folhas que deslizam em ritmos diferentes, como quem olha de um lado e do outro. */
function WindowPreview() {
  const holes = [
    "M40 60C120 20 250 48 330 30S520 20 566 66s14 150-8 214-120 74-240 66S96 372 52 316 0 96 40 60Z",
    "M86 92C150 52 262 78 330 60s150-6 186 34 12 120-6 176-104 62-198 54-170 16-208-28S52 120 86 92Z",
    "M134 122c50-34 130-10 194-26s112 2 140 34 6 88-8 134-86 48-156 40-128 12-156-20-46-138-14-162Z",
    "M184 150c36-24 94-6 142-16s80 4 100 26 2 62-8 96-62 34-112 28-92 6-112-16-32-102-10-118Z",
  ];
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      <rect width="600" height="380" fill="var(--sheet-back)" />
      <circle className="lab-window-disc" cx="278" cy="184" r="34" fill="var(--sheet-disc)" />
      {holes.toReversed().map((hole, at) => (
        <g key={hole} className="lab-window-sheet" style={{ "--deep": 3 - at } as React.CSSProperties}>
          <path d={`M-200-200H800V600H-200Z${hole}`} fillRule="evenodd" fill={`var(--sheet-${3 - at})`} />
        </g>
      ))}
    </svg>
  );
}

/** A primeira frase da música correndo pela pauta. */
function ConductorPreview() {
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      {[-2, -1, 0, 1, 2].map((line) => (
        <path key={line} className="lab-conductor-string" d={`M-200 ${200 + line * 34}H800`} />
      ))}
      <g className="lab-conductor-tune">
        {Array.from({ length: 32 }, (_, step) => {
          const note = melodyAt(step % 16);
          if (!note) return null;
          const x = step * 40 - 70;
          const y = 200 - placeOn(note.pitch) * 17;
          const { up, place } = beamAt(step % 16);
          const stem = x + (up ? 10.5 : -12.5);
          const tip = 200 - place * 17;
          return (
            <g key={step} fill={step % 4 === 0 ? "var(--accent)" : "var(--ink)"}>
              <ellipse cx={x} cy={y} rx="14" ry="9.5" transform={`rotate(-20 ${x} ${y})`} />
              <rect x={stem} y={Math.min(y, tip)} width="2.4" height={Math.abs(y - tip)} />
              {note.length === 1 && step % 4 < 3 && <rect x={stem} y={up ? tip : tip - 10} width="42.4" height="10" fill="var(--ink)" />}
            </g>
          );
        })}
      </g>
    </svg>
  );
}

/** Anéis de tinta que saem de uma laranja. */
function ColourPreview() {
  const inks = ["#f07818", "#0f5257", "#ffb347", "#b8430a", "#e8dcc4", "#4f7d3a", "#f07818", "#0b3c49", "#ffb347"];
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      <rect width="600" height="380" fill="#0f5257" />
      <g transform="translate(300 190)">
        {inks.map((ink, at) => (
          <path key={at} className="lab-colour-wave" d="M330 0C338 150 196 318 14 326S-322 176-330 12-188-322-8-330 322-152 330 0Z" transform={`scale(${1.3 - at * 0.135})`} style={{ "--wave": ink, "--late": `${at - 9}s` } as React.CSSProperties} />
        ))}
        <circle r="66" fill="#fff" />
        <circle r="60" fill="#f07818" />
        <circle cx="-16" cy="-18" r="30" fill="#ffb347" opacity="0.7" />
        <path d="M2-44Q26-84 56-66 38-36 2-44Z" fill="#4f7d3a" />
      </g>
    </svg>
  );
}

/** Duas ondas que se cruzam na frente de uma cor chapada. */
function LiquidPreview() {
  const wave = "M-600 0C-500-46-400-46-300 0S-100 46 0 0 200-46 300 0 500 46 600 0 800-46 900 0 1100 46 1200 0V400H-600Z";
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      <circle cx="300" cy="176" r="118" fill="var(--liquid-word)" />
      <g transform="translate(0 168)">
        <path className="lab-liquid-wave" d={wave} fill="var(--liquid-bright)" opacity="0.92" style={{ "--slosh": "13s" } as React.CSSProperties} />
      </g>
      <g transform="translate(0 204)">
        <path className="lab-liquid-wave" d={wave} fill="var(--liquid-deep)" opacity="0.9" style={{ "--slosh": "8s" } as React.CSSProperties} />
      </g>
    </svg>
  );
}

export const PREVIEWS: Record<ExperimentId, ComponentType> = { window: WindowPreview, conductor: ConductorPreview, colour: ColourPreview, liquid: LiquidPreview };
