declare global {
  interface Window {
    /** Um vídeo com um rosto desenhado, que o leitor de rostos reconhece. */
    __face(): MediaStream;
    /** O sorriso dele, de 0 a 1. */
    __smile: number;
  }
}

/** Uma câmera com um rosto de desenho animado: nenhum rosto de verdade entra nos testes. Roda dentro da página. */
export const drawnFace = () => {
  window.__smile = 0;
  window.__face = () => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 480, height: 480 });
    const c = canvas.getContext("2d")!;
    const oval = (x: number, y: number, a: number, b: number, fill: string | CanvasGradient) => {
      c.fillStyle = fill;
      c.beginPath();
      c.ellipse(x, y, a, b, 0, 0, 7);
      c.fill();
    };
    const shape = (fill: string, text: string) => {
      c.fillStyle = fill;
      c.fill(new Path2D(text));
    };
    const line = (colour: string, wide: number, text: string) => {
      Object.assign(c, { strokeStyle: colour, lineWidth: wide, lineCap: "round" });
      c.stroke(new Path2D(text));
    };
    setInterval(() => {
      c.fillStyle = "#9fb2bf";
      c.fillRect(0, 0, 480, 480);
      c.save();
      c.translate(240 + Math.sin(performance.now() / 300) * 3, 250);
      oval(0, -25, 128, 160, "#3a2418");
      c.fillStyle = "#c98d6c";
      c.fillRect(-42, 90, 84, 90);
      oval(0, 240, 190, 90, "#3b5a86");
      const skin = c.createRadialGradient(-20, -30, 20, 0, 0, 160);
      skin.addColorStop(0, "#eab592");
      skin.addColorStop(0.7, "#d99f7c");
      skin.addColorStop(1, "#a86e50");
      oval(0, 0, 98, 132, skin);
      for (const side of [-1, 1]) oval(side * 99, 5, 14, 26, "#c98d6c");
      shape("#3a2418", "M-101-86A101 62 0 0 1 101-86Z");
      for (const side of [-1, 1]) {
        line("#2e1b12", 8, `M${side * 20}-48Q${side * 44}-62 ${side * 66}-46`);
        oval(side * 42, -20, 26, 15, "#b9805f");
        oval(side * 42, -19, 20, 10, "#fbf7f2");
        oval(side * 42, -19, 9, 9.5, "#4a2c1a");
        oval(side * 42, -19, 4, 4, "#0c0705");
        line("#2e1b12", 3.5, `M${side * 42 - 21}-18A21 11 0 0 1 ${side * 42 + 21}-18`);
      }
      shape("#c08563", "M-8-20L-20 34Q0 48 20 34L8-20Z");
      oval(0, 28, 13, 12, "#e3ad8b");
      for (const side of [-1, 1]) oval(side * 10, 37, 5, 3, "#6d3e2b");
      const [wide, up] = [34 + window.__smile * 16, window.__smile * 14];
      shape("#b4524f", `M${-wide} ${72 - up}Q-12 62 0 67 12 62 ${wide} ${72 - up} 0 ${94 + up * 0.6} ${-wide} ${72 - up}Z`);
      line("#6b2424", 2.5, `M${-wide} ${72 - up}Q0 ${76 + up * 0.5} ${wide} ${72 - up}`);
      c.restore();
    }, 40);
    return canvas.captureStream(25);
  };
};
