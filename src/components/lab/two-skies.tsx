import { useId, useRef } from "react";
import { bodiesAt, phaseOf, skyOf } from "@/lab/sky/heavens";
import type { Place } from "@/lab/antipode/geo";
import { cn } from "@/lib/utils";

const R = 100;
/** A cor do céu pela altura do sol: em cima e no horizonte. */
const SKIES = [[-18, "#070b22", "#141b45"], [-7, "#1b2457", "#8a4f7d"], [0, "#3f5aa8", "#ff9d5f"], [9, "#3c7fd6", "#ffd9a0"], [28, "#2f74d8", "#b5dcf6"]] as const;
const mix = (from: string, to: string, part: number) => `#${[1, 3, 5].map((at) => Math.round(parseInt(from.slice(at, at + 2), 16) * (1 - part) + parseInt(to.slice(at, at + 2), 16) * part).toString(16).padStart(2, "0")).join("")}`;
function skyColours(height: number) {
  const next = Math.max(1, SKIES.findIndex(([at]) => at >= height));
  if (height >= 28) return [SKIES[4][1], SKIES[4][2]];
  const [low, high] = [SKIES[next - 1], SKIES[next]];
  const part = Math.min(1, Math.max(0, (height - low[0]) / (high[0] - low[0])));
  return [mix(low[1], high[1], part), mix(low[2], high[2], part)];
}
/** Estrelas de enfeite, no mesmo lugar sempre: as de verdade ficam no Céu de agora. */
const STARS = Array.from({ length: 46 }, (_, at) => {
  const [angle, reach] = [((at * 137.5) % 180) * (Math.PI / 180), 22 + ((at * 61) % 76)];
  return { x: Math.cos(angle) * reach, y: -Math.sin(angle) * reach, r: 0.6 + ((at * 7) % 5) * 0.22 };
});

/** O céu de um lugar, olhando para o norte: o leste fica à direita, e o horizonte, embaixo. */
function Dome({ place, time, id }: { place: Place; time: number; id: string }) {
  const bodies = bodiesAt(time, place);
  const turn = skyOf(place, time);
  const [sun, moon] = bodies.slice(0, 2).map(({ at }) => turn(at));
  const height = (Math.asin(sun[2]) * 180) / Math.PI;
  const [high, low] = skyColours(height);
  const night = Math.min(1, Math.max(0, (-height - 3) / 10));
  const { lit } = phaseOf(bodies);
  // A parte clara da lua olha para o sol.
  const face = (Math.atan2(-(sun[2] - moon[2]), sun[0] - moon[0]) * 180) / Math.PI;
  const size = 8;
  return (
    <g>
      <linearGradient id={`${id}-sky`} x2="0" y2="1">
        <stop stopColor={high} />
        <stop offset="1" stopColor={low} />
      </linearGradient>
      <clipPath id={`${id}-dome`}>
        <path d={`M${-R} 0A${R} ${R} 0 0 1 ${R} 0z`} />
      </clipPath>
      <g clipPath={`url(#${id}-dome)`}>
        <path d={`M${-R}-${R}H${R}V0H${-R}z`} fill={`url(#${id}-sky)`} />
        {night > 0 && STARS.map(({ x, y, r }) => <circle key={x} cx={x} cy={y} r={r} fill="#fff" opacity={night * 0.9} />)}
        {moon[2] > -0.1 && (
          <g transform={`translate(${moon[0] * 84} ${-moon[2] * 84}) rotate(${face})`} opacity={0.45 + night * 0.55}>
            <circle r={size} fill="#8e97b8" opacity="0.35" />
            <path d={`M0 ${-size}A${size} ${size} 0 0 1 0 ${size}A${Math.abs(1 - 2 * lit) * size} ${size} 0 0 ${lit > 0.5 ? 1 : 0} 0 ${-size}z`} fill="#f4f1e2" />
          </g>
        )}
        <circle cx={sun[0] * 84} cy={-sun[2] * 84} r="30" fill="#ffd27a" opacity={sun[2] > -0.25 ? 0.25 : 0} />
        <circle cx={sun[0] * 84} cy={-sun[2] * 84} r="12" fill={height > 12 ? "#fff3c4" : "#ffb05c"} />
      </g>
    </g>
  );
}
/** Quem está em pé em cada lado: um é o contrário do outro. */
const Person = ({ here }: { here: boolean }) => <path d="M0-1v-9M-3.500-7.500Q0-9 3.500-7.500M0-1l-2.500 1M0-1l2.500 1M-2-12.500a2 2 0 1 0 4 0a2 2 0 1 0-4 0z" stroke={here ? "#ff5a2c" : "#fff"} fill={here ? "#ff5a2c" : "#fff"} strokeWidth="2" strokeLinecap="round" />;

/**
 * Os dois céus do túnel, pé com pé. Quando os lugares são opostos, o sol dá a volta inteira no
 * círculo: o pedaço que falta para um é o que o outro está vendo. Arrastar o sol leva o relógio.
 */
export function TwoSkies({ from, to, time, label, onTurn, className }: { from: Place; to: Place; time: number; label: string; /** Quantos ms o relógio andou com o dedo. */ onTurn(ms: number): void; className?: string }) {
  const id = useId().replaceAll(":", "");
  const grip = useRef<number | null>(null);
  const angleOf = ({ clientX, clientY, currentTarget }: React.PointerEvent) => {
    const box = currentTarget.getBoundingClientRect();
    return Math.atan2(-(clientY - box.top - box.height / 2), clientX - box.left - box.width / 2);
  };
  return (
    <svg
      viewBox="-106 -106 212 212"
      role="img"
      aria-label={label}
      className={cn("touch-none cursor-grab select-none active:cursor-grabbing", className)}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        grip.current = angleOf(event);
      }}
      onPointerMove={(event) => {
        if (grip.current === null) return;
        const angle = angleOf(event);
        const moved = Math.atan2(Math.sin(angle - grip.current), Math.cos(angle - grip.current));
        grip.current = angle;
        // Olhando para o norte, o sol sobe pela direita: anda ao contrário do ponteiro do relógio.
        onTurn((moved / (Math.PI * 2)) * 86_400_000);
      }}
      onPointerUp={() => void (grip.current = null)}
      onPointerCancel={() => void (grip.current = null)}
    >
      <circle r="105" fill="var(--raised)" />
      <g transform="translate(0 -1.500)">
        <Dome place={to} time={time} id={`${id}a`} />
      </g>
      <g transform="translate(0 1.500) rotate(180)">
        <Dome place={from} time={time} id={`${id}b`} />
      </g>
      <path d={`M${-R} 0H${R}`} stroke="var(--raised)" strokeWidth="5" />
      <g transform="translate(0 -2.500)">
        <Person here />
      </g>
      <g transform="translate(0 2.500) rotate(180)">
        <Person here={false} />
      </g>
    </svg>
  );
}
