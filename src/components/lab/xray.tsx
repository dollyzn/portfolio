"use client";

import { useEffect, useEffectEvent, useRef, useSyncExternalStore } from "react";
import { createLoop, onSize } from "@/lab/loop";
import { createPen, xray, type Pen } from "@/lab/xray";

export const useXray = () => useSyncExternalStore(xray.subscribe, xray.read, () => false);

type Props = { /** O que se está vendo, em uma frase. */ caption: string; /** Desenha o que acontece por baixo, a cada quadro. */ draw(pen: Pen): void };

/** A chapa por cima da cena: escurece o que há embaixo e acende o que normalmente não se vê. */
export function Xray(props: Props) {
  return useXray() && <Plate {...props} />;
}

function Plate({ caption, draw }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const paint = useEffectEvent((pen: Pen) => draw(pen));
  useEffect(() => {
    const node = canvas.current!;
    const host = node.parentElement!;
    const c = node.getContext("2d")!;
    const font = getComputedStyle(document.body).fontFamily;
    const ratio = Math.min(devicePixelRatio, 2);
    let [width, height] = [1, 1];
    const unsize = onSize(host, (wide, tall) => {
      [width, height] = [wide, tall];
      [node.width, node.height] = [Math.round(wide * ratio), Math.round(tall * ratio)];
    });
    let age = 0;
    const loop = createLoop({
      step(seconds) {
        age += seconds;
        const foot = (document.querySelector(".lab-dock")?.getBoundingClientRect().top ?? innerHeight) - host.getBoundingClientRect().top;
        c.setTransform(ratio, 0, 0, ratio, 0, 0);
        c.clearRect(0, 0, width, height);
        c.save();
        c.globalAlpha = Math.min(1, age / 0.35);
        c.shadowBlur = 8;
        paint(createPen(c, width, height, age, foot, font));
        c.restore();
      },
    });
    return () => {
      loop.stop();
      unsize();
    };
  }, []);
  return (
    <div className="lab-xray">
      <canvas ref={canvas} aria-hidden />
      <p role="status" className="lab-xray-caption">
        {caption}
      </p>
    </div>
  );
}
