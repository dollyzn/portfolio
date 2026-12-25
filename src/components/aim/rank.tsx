import { RANK_IDS } from "@/aim/progress";

/** Divisas: uma por patente acima da primeira; a última ganha a estrela. */
export function RankBadge({ level, className }: { level: number; className?: string }) {
  const top = level === RANK_IDS.length - 1;
  const rows = Math.min(3, level);
  return (
    <svg aria-hidden viewBox="0 0 32 32" className={className} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
      {Array.from({ length: rows }, (_, at) => (
        <path key={at} d={`M8 ${25 - at * 6}l8-6 8 6`} />
      ))}
      {top && <path fill="currentColor" stroke="none" d="M16 .8l1.6 3.3 3.6.5-2.6 2.5.6 3.6L16 9l-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" />}
    </svg>
  );
}
