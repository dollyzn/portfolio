import { CanvasTexture, NearestFilter, RepeatWrapping, SRGBColorSpace } from "three";
import type { SkinId } from "./progress";

export type Draw = (context: CanvasRenderingContext2D, width: number, height: number) => void;

/** Textura desenhada em código: nenhuma imagem para baixar. */
export function paint(w: number, h: number, draw: Draw, pixels = false) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  // Pixel aparente, sem borrar.
  if (pixels) t.magFilter = NearestFilter;
  return t;
}
/** Sorteio previsível, para a textura sair igual toda vez. */
export function seeded(n: number) { return () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646; }

type Skin = {
  slide: { color?: number; metalness: number; roughness: number };
  frame: number;
  accent: number;
  map?: Draw;
  /** Pintura em pixels: o tamanho da tela, em vez do padrão. */
  size?: [number, number];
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
  neon: {
    slide: { metalness: 0.35, roughness: 0.3 }, frame: 0x1c1038, accent: 0x35f0ff,
    map: (g, w, h) => {
      const l = g.createLinearGradient(0, 0, 0, h);
      l.addColorStop(0, '#2a1259'); l.addColorStop(0.55, '#e0358f'); l.addColorStop(1, '#ff9d5c');
      g.fillStyle = l; g.fillRect(0, 0, w, h);
      const sun = g.createLinearGradient(0, 40, 0, 230);
      sun.addColorStop(0, '#ffe27a'); sun.addColorStop(1, '#ff4d8d');
      g.fillStyle = sun; g.beginPath(); g.arc(w * 0.66, h * 0.56, 92, 0, 7); g.fill();
      g.fillStyle = '#e0358f';
      for (let i = 0; i < 6; i++) g.fillRect(w * 0.66 - 100, h * 0.52 + i * 18, 200, 3 + i * 1.6);
      g.strokeStyle = '#35f0ff'; g.lineWidth = 5;
      for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(0, h - 14 - i * 26); g.lineTo(w * 0.52 - i * 30, h - 14 - i * 26); g.stroke(); }
      g.strokeStyle = '#170a30'; g.fillStyle = '#170a30';
      for (const [x, top] of [[w * 0.83, 74], [w * 0.92, 112]]) {
        g.lineWidth = 9; g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x - 14, h * 0.6, x + 6, top); g.stroke();
        g.lineWidth = 8;
        for (let a = 0; a < 7; a++) { const r = Math.PI * (0.92 + a * 0.19); g.beginPath(); g.moveTo(x + 6, top); g.quadraticCurveTo(x + 6 + Math.cos(r) * 34, top + Math.sin(r) * 34 - 10, x + 6 + Math.cos(r) * 58, top + Math.sin(r) * 34 + 18); g.stroke(); }
      }
    },
  },
  camuflagem: {
    slide: { metalness: 0.1, roughness: 0.75 }, frame: 0x2c2f22, accent: 0xffb648,
    size: [128, 32],
    map: (g, w, h) => {
      const r = seeded(19);
      g.fillStyle = '#6f7350'; g.fillRect(0, 0, w, h);
      for (const color of ['#4a5236', '#8d8560', '#2b3022']) {
        g.fillStyle = color;
        for (let i = 0; i < 20; i++) {
          let x = Math.floor(r() * w), y = Math.floor(r() * h);
          for (let j = 0; j < 16; j++) { g.fillRect(x, y, 3, 2); x += Math.floor(r() * 5) - 2; y += Math.floor(r() * 3) - 1; }
        }
      }
    },
  },
  dragao: {
    slide: { metalness: 0.7, roughness: 0.28 }, frame: 0x3a0f10, accent: 0xffc24a,
    map: (g, w, h) => {
      g.fillStyle = '#5b1013'; g.fillRect(0, 0, w, h);
      for (let row = -1; row < 9; row++) for (let col = -1; col < 27; col++) {
        const x = col * 40 + (row % 2 ? 20 : 0), y = row * 30;
        const q = g.createLinearGradient(x, y, x, y + 44);
        const lit = 0.45 + 0.55 * Math.sin((x / w) * Math.PI);
        q.addColorStop(0, `rgba(255,214,110,${lit})`); q.addColorStop(1, 'rgba(120,40,12,.9)');
        g.fillStyle = q; g.strokeStyle = 'rgba(40,6,6,.8)'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(x - 20, y); g.quadraticCurveTo(x - 18, y + 34, x, y + 44); g.quadraticCurveTo(x + 18, y + 34, x + 20, y); g.closePath(); g.fill(); g.stroke();
      }
    },
  },
  diamante: {
    slide: { metalness: 0.25, roughness: 0.3 }, frame: 0x5a4027, accent: 0xc9fffb,
    size: [64, 16],
    map: (g, w, h) => {
      const r = seeded(64), tones = ['#4fe0d6', '#33c9c4', '#7df3ea', '#22a7a8', '#b9fff8'];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { g.fillStyle = tones[Math.floor(r() ** 1.6 * tones.length)]; g.fillRect(x, y, 1, 1); }
      g.fillStyle = '#0f6f78';
      for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 1, h);
      g.fillRect(0, 0, w, 1); g.fillRect(0, h - 1, w, 1);
    },
  },
  abissal: {
    slide: { metalness: 0.3, roughness: 0.18 }, frame: 0x080d1c, accent: 0xff5fd2,
    map: (g, w, h) => {
      const r = seeded(4546);
      const l = g.createLinearGradient(0, 0, 0, h);
      l.addColorStop(0, '#0a1838'); l.addColorStop(1, '#03060f');
      g.fillStyle = l; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) {
        const x = r() * w, y = r() * h, s = 3 + r() * 15, color = r() > 0.4 ? '70,240,255' : '255,95,210';
        const q = g.createRadialGradient(x, y, 0, x, y, s);
        q.addColorStop(0, `rgba(${color},1)`); q.addColorStop(0.3, `rgba(${color},.55)`); q.addColorStop(1, `rgba(${color},0)`);
        g.fillStyle = q; g.fillRect(x - s, y - s, s * 2, s * 2);
      }
      g.strokeStyle = 'rgba(70,240,255,.6)'; g.lineWidth = 6;
      for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(i * 90, h); g.quadraticCurveTo(i * 90 + 34, h * 0.6, i * 90 + 6, h * 0.3); g.stroke(); }
    },
  },
};
