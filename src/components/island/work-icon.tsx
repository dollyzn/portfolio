import type { Work } from "@/island/plan";

const TONES: Record<string, string> = { r: "#c23a30", w: "#efece3", y: "#ffd27a", g: "#aab0b9", b: "#5a4026", s: "#82868d", o: "#2a1f3d", p: "#8a4be0", q: "#c48bff", t: "#b48a54", d: "#8f4334", l: "#8fd0ff", c: "#dff2ff", m: "#5c9a3c" };

/** Cada construção em 14 por 14, com as cores da ilha. */
const DRAWINGS: Record<Work, string[]> = {
  lighthouse: ["......gg......", ".....rrrr.....", "....rrrrrr....", ".....yyyy.....", "yy...yyyy...yy", "....gggggg....", ".....wwww.....", ".....wwww.....", ".....rrrr.....", ".....rrrr.....", "....wwwwww....", "....wwbbww....", "....rrbbrr....", "..mmmmmmmmmm.."],
  portal: ["..............", "...oooooooo...", "...oooooooo...", "...ooppqpoo...", "...ooqpppoo...", "...oopqqpoo...", "...ooppqpoo...", "...ooqppqoo...", "...oopqppoo...", "...ooppqpoo...", "...oooooooo...", "...oooooooo...", ".ssssssssssss.", "mmmmmmmmmmmmmm"],
  house: ["..........ss..", "......dd..ss..", ".....dddd.ss..", "....ddddddss..", "...dddddddd...", "..dddddddddd..", ".dddddddddddd.", "dddddddddddddd", "..tttttttttt..", "..tyyttttyyt..", "..tyytbbtyyt..", "..ttttbbtttt..", "..ttttbbtttt..", "mmmmmmmmmmmmmm"],
  windmill: ["ww..........ww", ".ww...dd...ww.", "..ww.dddd.ww..", "...wwddddww...", "....wwbbww....", ".....bbbb.....", "....wwbbww....", "...wwwwwwww...", "..ww.wwww.ww..", ".ww..wyyw..ww.", "ww...wyyw...ww", ".....ssss.....", "....ssbbss....", "..mmmmmmmmmm.."],
  beacon: ["......cc......", "......cc......", ".....lccl.....", ".....lccl.....", ".....lccl.....", ".....lccl.....", ".....lccl.....", "....llccll....", ".....yyyy.....", "....yyyyyy....", "....oooooo....", "..gggggggggg..", "..gggggggggg..", ".ssssssssssss."],
  flag: ["....bb........", "....bbrrrrrr..", "....bbrrrrrr..", "....bbrrrrrr..", "....bbrrrrrr..", "....bb........", "....bb........", "....bb........", "....bb........", "....bb........", "....bb........", "....bb........", "....bb........", "..mmmmmmmmmm.."],
};

export function WorkIcon({ work, className }: { work: Work; className?: string }) {
  const paths = new Map<string, string>();
  DRAWINGS[work].forEach((row, y) => {
    for (const { 0: run, index } of row.matchAll(/([a-z])\1*/g)) paths.set(run[0], `${paths.get(run[0]) ?? ""}M${index} ${y}h${run.length}v1h-${run.length}z`);
  });
  return (
    <svg aria-hidden viewBox="0 0 14 14" shapeRendering="crispEdges" className={className}>
      {[...paths].map(([tone, d]) => (
        <path key={tone} d={d} fill={TONES[tone]} />
      ))}
    </svg>
  );
}
