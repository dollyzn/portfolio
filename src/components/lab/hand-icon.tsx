import { handsFor, type Beast } from "@/lab/shadows/hands";

const JOINTS = [
  [1, 2, 3, 4],
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [17, 18, 19, 20],
];

/** A pose em miniatura, de uma mão ou de duas, com os mesmos pontos do desenho grande. */
export function HandIcon({ pose, className }: { pose: Beast; className?: string }) {
  const hands = handsFor(pose);
  return (
    <svg aria-hidden viewBox={hands.length > 1 ? "-23 -24 46 42" : "-15 -16 30 27"} className={className} fill="currentColor" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {hands.map((hand, which) => {
        const path = (at: readonly number[]) => at.map((index, order) => `${order ? "L" : "M"}${(hand[index].x * 10).toFixed(1)} ${(hand[index].y * 10).toFixed(1)}`).join("");
        return (
          <g key={which}>
            <path d={`${path([0, 1, 2, 5, 9, 13, 17])}Z`} strokeWidth="2.6" />
            {JOINTS.map((joints) => (
              <path key={joints[0]} d={path(joints)} fill="none" strokeWidth="2.3" />
            ))}
          </g>
        );
      })}
    </svg>
  );
}
