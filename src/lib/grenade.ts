import { readProgress } from "@/aim/store";
import { canFlash } from "@/lib/flag";

export type Grenade = "flash" | "smoke";

/** Tempo até estourar, em ms. */
const FUSE = 1150;
/** Quanto o branco da flash segura e demora a sumir. */
const FLASH = { hold: 650, fade: 2600 };
/** A fumaça se espalha, segura e se desfaz. */
const SMOKE = { grow: 1300, hold: 2300, fade: 2400 };
const SMOKE_TIME = SMOKE.grow + SMOKE.hold + SMOKE.fade;

const PAINT = { flash: ["#5b6470", "#79838f", "#e9edf2"], smoke: ["#46523f", "#66745c", "#c3cbb4"] } as const;
const drawing = (kind: Grenade) => {
  const [body, shine, band] = PAINT[kind];
  return `<svg viewBox="0 0 40 72" width="40" height="72" fill="none"><path d="M23 9h9v24" stroke="#c9ced6" stroke-width="3"/><circle cx="9" cy="9" r="6" stroke="#c9ced6" stroke-width="2.5"/><path d="M13 5h13v11H13z" fill="#7d8590"/><rect x="7" y="16" width="26" height="50" rx="4" fill="${body}"/><rect x="7" y="16" width="8" height="50" rx="4" fill="${shine}"/><path d="M7 27h26M7 55h26" stroke="#2c323a" stroke-width="2.5"/><path d="M7 36h26v9H7z" fill="${band}"/><rect x="6.5" y="15.5" width="27" height="51" rx="4.5" stroke="#1d2126"/></svg>`;
};

/** Os sons, sintetizados: a granada quicando e depois o estouro com zumbido, ou o chiado da fumaça. */
function play(kind: Grenade, volume: number) {
  const audio = new AudioContext();
  const out = audio.createGain();
  out.gain.value = volume;
  out.connect(audio.destination);
  const tone = (from: number, to: number, loud: number, wait: number, seconds: number) => {
    const at = audio.currentTime + wait / 1000;
    const wave = audio.createOscillator();
    const gain = audio.createGain();
    wave.frequency.setValueAtTime(from, at);
    wave.frequency.exponentialRampToValueAtTime(to, at + seconds);
    gain.gain.setValueAtTime(loud, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    wave.connect(gain).connect(out);
    wave.start(at);
    wave.stop(at + seconds);
  };
  /** `fade` maior morre mais rápido. */
  const noise = (loud: number, seconds: number, fade: number, pitch?: number) => {
    const buffer = audio.createBuffer(1, audio.sampleRate * seconds, audio.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let at = 0; at < samples.length; at++) samples[at] = (Math.random() * 2 - 1) * (1 - at / samples.length) ** fade;
    const source = audio.createBufferSource();
    const gain = audio.createGain();
    gain.gain.value = loud;
    source.buffer = buffer;
    let last: AudioNode = source;
    if (pitch) {
      const filter = audio.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = pitch;
      filter.Q.value = 0.6;
      last = source.connect(filter);
    }
    last.connect(gain).connect(out);
    source.start(audio.currentTime + FUSE / 1000);
  };
  for (const [wait, loud] of [[430, 0.16], [800, 0.09]]) {
    tone(2350, 1900, loud, wait, 0.09);
    tone(3900, 3300, loud * 0.5, wait, 0.06);
  }
  if (kind === "flash") {
    noise(0.35, 0.5, 7);
    tone(140, 45, 0.4, FUSE, 0.35);
    // Baixo de propósito: é para lembrar o jogo, não para doer.
    tone(3150, 3100, 0.05, FUSE, (FLASH.hold + FLASH.fade) / 1000);
  } else {
    tone(210, 70, 0.3, FUSE, 0.18);
    noise(0.3, 3, 1.6, 3400);
  }
  setTimeout(() => void audio.close(), FUSE + (kind === "flash" ? FLASH.hold + FLASH.fade : SMOKE_TIME) + 200);
}

const between = (low: number, high: number) => low + Math.random() * (high - low);
const ease = (part: number) => {
  const at = Math.min(1, Math.max(0, part));
  return at * at * (3 - 2 * at);
};

/** Um tufo de fumaça: várias bolas macias juntas. */
function tuft(tone: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 192;
  const pen = canvas.getContext("2d")!;
  for (let ball = 0; ball < 11; ball++) {
    const [angle, far, radius] = [between(0, 7), between(0, 46), between(34, 50)];
    const [x, y] = [96 + Math.cos(angle) * far, 96 + Math.sin(angle) * far];
    const soft = pen.createRadialGradient(x, y, 0, x, y, radius);
    soft.addColorStop(0, `rgba(${tone},.5)`);
    soft.addColorStop(1, `rgba(${tone},0)`);
    pen.fillStyle = soft;
    pen.fillRect(0, 0, 192, 192);
  }
  return canvas;
}

/** A fumaça sai de onde a granada caiu e cobre a tela. O cursor abre passagem, e um clique abre um buraco. */
function billow(layer: HTMLElement, from: { x: number; y: number }) {
  // Fumaça não tem contorno: um terço da nitidez basta, e pesa bem menos.
  const scale = 1 / 3;
  const [width, height] = [innerWidth * scale, innerHeight * scale];
  const canvas = document.createElement("canvas");
  Object.assign(canvas, { width, height });
  Object.assign(canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%" });
  layer.append(canvas);
  const pen = canvas.getContext("2d")!;
  const tufts = ["30,33,38", "46,50,57", "68,73,82", "96,102,112"].map(tuft);
  const wide = Math.ceil(Math.sqrt((44 * width) / height));
  const tall = Math.ceil(44 / wide);
  const puffs = Array.from({ length: wide * tall }, (_, at) => ({
    x: (((at % wide) + between(0, 1)) / wide) * width,
    y: ((Math.floor(at / wide) + between(0, 1)) / tall) * height,
    size: (Math.max(width / wide, height / tall) * between(2.6, 4)),
    look: tufts[at % tufts.length],
    wait: between(0, 0.4),
    turn: between(-0.5, 0.5),
    phase: between(0, 7),
    gone: between(0, 0.45),
  })).sort(() => Math.random() - 0.5);

  const events = new AbortController();
  const holes: { x: number; y: number; size: number; born: number }[] = [];
  const open = (event: PointerEvent, size: number) => {
    holes.push({ x: event.clientX * scale, y: event.clientY * scale, size: size * scale, born: performance.now() });
    if (holes.length > 40) holes.shift();
  };
  addEventListener("pointermove", (event) => open(event, 95), { signal: events.signal, passive: true });
  addEventListener("pointerdown", (event) => open(event, 260), { signal: events.signal, passive: true });

  return new Promise<void>((done) => {
    const start = performance.now();
    const frame = (now: number) => {
      const time = now - start;
      if (time >= SMOKE_TIME) {
        events.abort();
        return done();
      }
      const spread = time / SMOKE.grow;
      const leaving = (time - SMOKE.grow - SMOKE.hold) / SMOKE.fade;
      pen.globalCompositeOperation = "source-over";
      pen.clearRect(0, 0, width, height);
      // Por trás dos tufos, o escuro: sem ele, o site aparece nas frestas.
      pen.globalAlpha = 0.94 * ease(spread * 1.4 - 0.4) * (1 - ease(leaving * 1.5));
      pen.fillStyle = "#15181d";
      pen.fillRect(0, 0, width, height);
      for (const { x, y, size, look, wait, turn, phase, gone } of puffs) {
        const out = 1 - (1 - Math.min(1, Math.max(0, (spread - wait) / 0.6))) ** 3;
        const left = 1 - ease((leaving - gone) / 0.55);
        if (out <= 0 || left <= 0) continue;
        const big = size * (0.25 + out * 0.75) * (1 + (1 - left) * 0.4);
        pen.globalAlpha = Math.min(1, out * 1.6) * left * 0.8;
        pen.setTransform(1, 0, 0, 1, from.x * scale + (x - from.x * scale) * out + Math.sin(time / 1400 + phase) * 9, from.y * scale + (y - from.y * scale) * out + Math.cos(time / 1700 + phase) * 6 - (1 - left) * 30);
        pen.rotate(phase + (time / 1000) * turn);
        pen.drawImage(look, -big / 2, -big / 2, big, big);
      }
      pen.resetTransform();
      pen.globalCompositeOperation = "destination-out";
      for (const { x, y, size, born } of holes) {
        const age = (now - born) / 1100;
        if (age < 0 || age >= 1) continue;
        pen.globalAlpha = (1 - ease(age)) * Math.min(1, age * 12 + 0.2);
        const hole = pen.createRadialGradient(x, y, 0, x, y, size);
        hole.addColorStop(0, "rgba(0,0,0,.9)");
        hole.addColorStop(0.45, "rgba(0,0,0,.6)");
        hole.addColorStop(1, "rgba(0,0,0,0)");
        pen.fillStyle = hole;
        pen.fillRect(x - size, y - size, size * 2, size * 2);
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}

/**
 * O espaço guardado para a barra de rolagem fica fora do alcance da camada, e só aceita uma cor lisa: a do fundo do site.
 * Ele muda de cor junto, com o fundo de sempre pintado por cima no resto da página.
 */
function edges(color: string, timing: KeyframeAnimationOptions, parts: readonly number[]) {
  const root = document.documentElement;
  const { scrollbarGutter, backgroundColor: page, backgroundImage } = getComputedStyle(root);
  if (scrollbarGutter === "auto" || backgroundImage !== "none") return;
  const paper = getComputedStyle(document.body).backgroundColor;
  const base = page === "rgba(0, 0, 0, 0)" ? paper : page;
  root.animate(parts.map((offset, at) => ({ offset, easing: "cubic-bezier(0.45, 0, 0.6, 1)", backgroundImage: `linear-gradient(${base}, ${base})`, backgroundColor: at === 0 || at === parts.length - 1 ? base : color })), timing);
}

let flying = false;

/** Uma granada quica pela tela e estoura, uma por vez. Sem dizer qual, é no sorteio. Não prende clique nem foco. */
export async function throwGrenade(kind: Grenade = Math.random() < 0.5 ? "flash" : "smoke") {
  if (flying || !canFlash()) return;
  flying = true;
  const { sound, soundVolume } = readProgress();
  const layer = document.createElement("div");
  layer.popover = "manual";
  layer.ariaHidden = "true";
  layer.dataset.grenade = kind;
  Object.assign(layer.style, { position: "fixed", inset: "0", width: "100%", height: "100%", maxWidth: "none", maxHeight: "none", margin: "0", padding: "0", border: "0", background: "transparent", overflow: "hidden", pointerEvents: "none" });
  // De fora para dentro: o caminho de lado, a altura dos quiques e o giro.
  layer.innerHTML = `<div style="position:absolute;left:0;top:0"><div><div style="width:40px">${drawing(kind)}</div></div></div>`;
  document.body.append(layer);
  try {
    layer.showPopover?.();
    if (sound) play(kind, soundVolume);
    const across = layer.firstElementChild as HTMLElement;
    const up = across.firstElementChild as HTMLElement;
    const spin = up.firstElementChild as HTMLElement;
    const [width, floor] = [innerWidth, innerHeight * 0.74];
    // De um lado ou do outro, e nunca no mesmo lugar.
    const left = Math.random() < 0.5;
    const spot = width * between(0.3, 0.7);
    across.animate({ translate: [`${left ? -80 : width + 40}px 0`, `${spot - 20}px 0`] }, { duration: FUSE, easing: "cubic-bezier(0.2, 0.6, 0.5, 1)", fill: "forwards" });
    const at = (part: number, y: number, easing: string) => ({ offset: part, translate: `0 ${y}px`, easing });
    const [fall, rise] = ["cubic-bezier(0.5, 0, 0.9, 0.6)", "cubic-bezier(0.1, 0.4, 0.5, 1)"];
    up.animate([at(0, floor * 0.35, fall), at(0.37, floor, rise), at(0.53, floor * 0.76, fall), at(0.69, floor, rise), at(0.78, floor * 0.93, fall), at(0.87, floor, rise), at(1, floor, rise)], { duration: FUSE, fill: "forwards" });
    await spin.animate({ rotate: left ? ["-40deg", "630deg"] : ["40deg", "-630deg"] }, { duration: FUSE, easing: "cubic-bezier(0.2, 0.6, 0.5, 1)", fill: "forwards" }).finished;
    layer.dataset.burst = "";
    if (kind === "smoke") {
      // Ela fica no chão soltando fumaça, até sumir dentro dela.
      across.animate({ opacity: [1, 0] }, { duration: 300, delay: 600, fill: "forwards" });
      edges("#24282f", { duration: SMOKE_TIME }, [0.04, SMOKE.grow / SMOKE_TIME, (SMOKE.grow + SMOKE.hold) / SMOKE_TIME, 0.85]);
      await billow(layer, { x: spot, y: floor + 36 });
    } else {
      across.remove();
      layer.style.background = "#fff";
      edges("#fff", { duration: FLASH.hold + FLASH.fade }, [0, 0.001, FLASH.hold / (FLASH.hold + FLASH.fade), 1]);
      await layer.animate({ opacity: [1, 0] }, { duration: FLASH.fade, delay: FLASH.hold, easing: "cubic-bezier(0.45, 0, 0.6, 1)", fill: "both" }).finished;
    }
  } finally {
    layer.remove();
    flying = false;
  }
}
