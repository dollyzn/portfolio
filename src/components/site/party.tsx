"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { readParty, readSeason, subscribeSeason } from "@/lib/season";

/** As faíscas e o rastro: claros no tema escuro, fortes no claro. */
const INK = {
  dark: { sparks: ["#ffd66e", "#ff7a8a", "#7db0ff", "#6fdcb1", "#f7f3e8"], trail: "#ffd9a0", head: "#fff4d8" },
  light: { sparks: ["#d98a00", "#d8324a", "#1a5bd0", "#0c8a62", "#8a3fd0"], trail: "#c9841f", head: "#a85f0a" },
};
const { random, PI, cos, sin, min } = Math;

type Draw = (pen: CanvasRenderingContext2D, width: number, height: number, delta: number, left: number) => void;

function snow(width: number, height: number): Draw {
  const flakes = Array.from({ length: min(220, width / 5) }, () => ({ x: random() * width, y: -random() * height, r: 1.2 + random() * 3, way: random() * 6 }));
  return (pen, _width, tall, delta) => {
    // O contorno azulado faz o floco aparecer também no tema claro.
    pen.fillStyle = "#ffffff";
    pen.strokeStyle = "rgb(110 150 220 / 0.55)";
    pen.lineWidth = 1;
    for (const flake of flakes) {
      flake.way += delta;
      flake.y += (28 + flake.r * 26) * delta;
      flake.x += sin(flake.way) * 14 * delta;
      if (flake.y > tall + 8) flake.y = -8;
      pen.beginPath();
      pen.arc(flake.x, flake.y, flake.r, 0, 7);
      pen.fill();
      pen.stroke();
    }
  };
}

const GRAVITY = 190;

/** O foguete sobe do pé da tela, freando e soltando faísca, e abre quando chega no alto. */
function rockets({ sparks: colors, trail, head }: (typeof INK)["dark"]): Draw {
  type Spark = { x: number; y: number; vx: number; vy: number; life: number; full: number; size: number; color: string };
  type Rocket = { x: number; y: number; vx: number; vy: number; color: string; force: number };
  let sparks: Spark[] = [];
  let flying: Rocket[] = [];
  let wait = 0;

  const open = ({ x, y, color, force }: Rocket) => {
    const other = random() < 0.4 ? colors[Math.floor(random() * colors.length)] : color;
    for (let at = 0; at < 120; at++) {
      const turn = (at / 120) * PI * 2 + random() * 0.1;
      const speed = force * (at % 3 ? 0.85 + random() * 0.15 : 0.35 + random() * 0.3);
      const life = 1.2 + random() * 0.8;
      sparks.push({ x, y, vx: cos(turn) * speed, vy: sin(turn) * speed, life, full: life, size: 2.4, color: at % 3 ? color : other });
    }
  };

  return (pen, width, height, delta, left) => {
    wait -= delta;
    // Para de lançar a tempo de o último abrir e apagar.
    if (wait < 0 && left > 3.6) {
      wait = 0.3 + random() * 0.45;
      const rise = height * (0.55 + random() * 0.33);
      flying.push({
        x: width * (0.1 + random() * 0.8),
        y: height + 10,
        vx: (random() - 0.5) * 60,
        // A velocidade exata para parar na altura sorteada.
        vy: -Math.sqrt(2 * GRAVITY * 2.6 * rise),
        color: colors[Math.floor(random() * colors.length)],
        force: min(300, 140 + width * 0.11) * (0.7 + random() * 0.6),
      });
    }

    pen.lineCap = "round";
    flying = flying.filter((rocket) => {
      rocket.vy += GRAVITY * 2.6 * delta;
      rocket.x += rocket.vx * delta;
      rocket.y += rocket.vy * delta;
      if (rocket.vy > -45) {
        open(rocket);
        return false;
      }
      for (let at = 0; at < 2; at++) {
        const life = 0.3 + random() * 0.45;
        sparks.push({ x: rocket.x, y: rocket.y + random() * 10, vx: (random() - 0.5) * 26, vy: 30 + random() * 50, life, full: life, size: 1.5, color: trail });
      }
      pen.globalAlpha = 1;
      pen.strokeStyle = head;
      pen.lineWidth = 3;
      pen.beginPath();
      pen.moveTo(rocket.x, rocket.y);
      pen.lineTo(rocket.x - rocket.vx * 0.05, rocket.y - rocket.vy * 0.05);
      pen.stroke();
      return true;
    });

    sparks = sparks.filter((spark) => (spark.life -= delta) > 0);
    for (const spark of sparks) {
      const drag = Math.exp(-delta * 1.7);
      spark.vx *= drag;
      spark.vy = spark.vy * drag + GRAVITY * 0.45 * delta;
      spark.x += spark.vx * delta;
      spark.y += spark.vy * delta;
      const fade = spark.life / spark.full;
      // No fim cada faísca pisca antes de sumir.
      pen.globalAlpha = fade < 0.35 && random() < 0.4 ? 0.15 : min(1, fade * 1.6);
      pen.strokeStyle = spark.color;
      pen.lineWidth = spark.size;
      pen.beginPath();
      pen.moveTo(spark.x, spark.y);
      pen.lineTo(spark.x - spark.vx * 0.07, spark.y - spark.vy * 0.07);
      pen.stroke();
    }
  };
}

/** Neve ou fogos por cima do site, por alguns segundos, quando alguém comemora no console. */
export function Party() {
  const party = useSyncExternalStore(subscribeSeason, readParty, () => 0);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current;
    const pen = element?.getContext("2d");
    if (!party || !element || !pen || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Na camada de cima, para aparecer também sobre o console aberto.
    element.showPopover?.();
    const scale = min(devicePixelRatio, 2);
    const { clientWidth: width, clientHeight: height } = element;
    element.width = width * scale;
    element.height = height * scale;
    const snowing = readSeason() === "natal";
    const draw = snowing ? snow(width, height) : rockets(INK[document.documentElement.classList.contains("dark") ? "dark" : "light"]);
    let left = snowing ? 14 : 11;
    let last = performance.now();
    let id = requestAnimationFrame(function frame(now) {
      const delta = min(0.05, (now - last) / 1000);
      last = now;
      left -= delta;
      pen.setTransform(scale, 0, 0, scale, 0, 0);
      pen.clearRect(0, 0, width, height);
      if (left <= 0) return element.hidePopover?.();
      pen.globalAlpha = min(0.9, left / 2);
      draw(pen, width, height, delta, left);
      id = requestAnimationFrame(frame);
    });
    return () => {
      cancelAnimationFrame(id);
      if (element.matches(":popover-open")) element.hidePopover();
    };
  }, [party]);

  if (!party) return null;
  return <canvas ref={canvas} popover="manual" aria-hidden className="pointer-events-none fixed inset-0 m-0 size-full max-h-none max-w-none border-0 bg-transparent p-0" />;
}
