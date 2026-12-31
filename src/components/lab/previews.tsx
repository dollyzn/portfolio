import type { ComponentType } from "react";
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

export const PREVIEWS: Record<ExperimentId, ComponentType> = { window: WindowPreview };
