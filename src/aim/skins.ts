import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";
import type { SkinId } from "./progress";

export type Draw = (context: CanvasRenderingContext2D, width: number, height: number) => void;

/** Textura desenhada em código: nenhuma imagem para baixar. */
export function paint(w: number, h: number, draw: Draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
/** Sorteio previsível, para a textura sair igual toda vez. */
export function seeded(n: number) { return () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646; }

type Skin = {
  slide: { color?: number; metalness: number; roughness: number };
  frame: number;
  accent: number;
  map?: Draw;
};

export const SKINS: Record<SkinId, Skin> = {
  grafite: { slide: { color: 0x59606c, metalness: 0.6, roughness: 0.46 }, frame: 0x24272d, accent: 0x6aa5ff },
  eletrico: {
    slide: { metalness: 0.55, roughness: 0.3 }, frame: 0x14213c, accent: 0xffffff,
    map: (g, w, h) => {
      g.fillStyle = '#1f5fd0'; g.fillRect(0, 0, w, h);
      g.lineWidth = 34; g.strokeStyle = '#6fb0ff';
      for (let x = -h; x < w + h; x += 128) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.stroke(); }
    },
  },
  precisao: {
    slide: { metalness: 0.15, roughness: 0.35 }, frame: 0xd9dde4, accent: 0x2f6fd6,
    map: (g, w, h) => {
      g.fillStyle = '#eef1f5'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#2f6fd6'; g.lineWidth = 5;
      for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(w * 0.72, h * 0.5, 22 + i * 34, 0, 7); g.stroke(); }
    },
  },
  mar: {
    slide: { metalness: 0.4, roughness: 0.22 }, frame: 0x06222e, accent: 0x5ff2dc,
    map: (g, w, h) => {
      const l = g.createLinearGradient(0, 0, w, 0);
      l.addColorStop(0, '#031a3a'); l.addColorStop(0.5, '#0a7f93'); l.addColorStop(1, '#031a3a');
      g.fillStyle = l; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(150,255,238,.75)'; g.lineWidth = 4;
      for (let j = 0; j < 9; j++) {
        g.beginPath();
        for (let x = 0; x <= w; x += 8) {
          const y = (j + 0.5) * h / 9 + Math.sin(x / w * Math.PI * 6 + j * 1.7) * 14 + Math.sin(x / w * Math.PI * 14 + j) * 6;
          if (x) g.lineTo(x, y); else g.moveTo(x, y);
        }
        g.stroke();
      }
    },
  },
  terminal: {
    slide: { metalness: 0.3, roughness: 0.5 }, frame: 0x0a0d0a, accent: 0x7dff9a,
    map: (g, w, h) => {
      const r = seeded(7);
      g.fillStyle = '#0b110c'; g.fillRect(0, 0, w, h);
      g.font = '600 30px monospace'; g.fillStyle = '#7dff9a';
      const ch = '01{}<>/;=+*#$_';
      for (let y = 30; y < h; y += 34) for (let x = 0; x < w; x += 24) if (r() > 0.45) { g.globalAlpha = 0.35 + r() * 0.65; g.fillText(ch[Math.floor(r() * ch.length)], x, y); }
      g.globalAlpha = 1;
    },
  },
  pastel: {
    slide: { metalness: 0.05, roughness: 0.55 }, frame: 0x6b3510, accent: 0xffd65a,
    map: (g, w, h) => {
      const r = seeded(42);
      g.fillStyle = '#d98d2e'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) {
        const x = r() * w, y = r() * h, s = 6 + r() * 26;
        const q = g.createRadialGradient(x - s * 0.3, y - s * 0.3, 0, x, y, s);
        q.addColorStop(0, 'rgba(255,214,130,.9)'); q.addColorStop(0.7, 'rgba(190,105,25,.55)'); q.addColorStop(1, 'rgba(120,58,10,0)');
        g.fillStyle = q; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill();
      }
      g.fillStyle = '#ffdc5e';
      g.beginPath(); g.moveTo(0, 0);
      for (let x = 0; x <= w; x += 32) g.quadraticCurveTo(x + 8, 40 + r() * 95, x + 32, 26 + r() * 22);
      g.lineTo(w, 0); g.fill();
    },
  },
};
