import { readProgress } from "@/aim/store";
import { canFlash } from "@/lib/flag";

/** Tempo até estourar, e quanto o branco segura e demora a sumir. Em ms. */
const FUSE = 1150;
const HOLD = 650;
const FADE = 2600;

const GRENADE = `<svg viewBox="0 0 40 72" width="40" height="72" fill="none"><path d="M23 9h9v24" stroke="#c9ced6" stroke-width="3"/><circle cx="9" cy="9" r="6" stroke="#c9ced6" stroke-width="2.5"/><path d="M13 5h13v11H13z" fill="#7d8590"/><rect x="7" y="16" width="26" height="50" rx="4" fill="#5b6470"/><rect x="7" y="16" width="8" height="50" rx="4" fill="#79838f"/><path d="M7 27h26M7 55h26" stroke="#3b424c" stroke-width="2.5"/><path d="M7 36h26v9H7z" fill="#e9edf2"/><rect x="6.5" y="15.5" width="27" height="51" rx="4.5" stroke="#1d2126"/></svg>`;

/** Os sons, sintetizados: a granada quicando, o estouro e o zumbido que fica no ouvido. */
function play(volume: number) {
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
  for (const [wait, loud] of [[430, 0.16], [800, 0.09]]) {
    tone(2350, 1900, loud, wait, 0.09);
    tone(3900, 3300, loud * 0.5, wait, 0.06);
  }
  const boom = audio.createBuffer(1, audio.sampleRate * 0.5, audio.sampleRate);
  const samples = boom.getChannelData(0);
  for (let at = 0; at < samples.length; at++) samples[at] = (Math.random() * 2 - 1) * (1 - at / samples.length) ** 7;
  const burst = audio.createBufferSource();
  const loud = audio.createGain();
  loud.gain.value = 0.35;
  burst.buffer = boom;
  burst.connect(loud).connect(out);
  burst.start(audio.currentTime + FUSE / 1000);
  tone(140, 45, 0.4, FUSE, 0.35);
  // Baixo de propósito: é para lembrar o jogo, não para doer.
  tone(3150, 3100, 0.05, FUSE, (HOLD + FADE) / 1000);
  setTimeout(() => void audio.close(), FUSE + HOLD + FADE + 200);
}

let flying = false;

/** Uma granada quica pela tela e tudo fica branco, uma vez só. Não prende clique nem foco. */
export async function throwFlashbang() {
  if (flying || !canFlash()) return;
  flying = true;
  const { sound, soundVolume } = readProgress();
  const layer = document.createElement("div");
  layer.popover = "manual";
  layer.ariaHidden = "true";
  layer.dataset.flashbang = "";
  Object.assign(layer.style, { position: "fixed", inset: "0", width: "100%", height: "100%", maxWidth: "none", maxHeight: "none", margin: "0", padding: "0", border: "0", background: "transparent", overflow: "hidden", pointerEvents: "none" });
  // De fora para dentro: o caminho de lado, a altura dos quiques e o giro.
  layer.innerHTML = `<div style="position:absolute;left:0;top:0"><div><div style="width:40px">${GRENADE}</div></div></div>`;
  document.body.append(layer);
  try {
    layer.showPopover?.();
    if (sound) play(soundVolume);
    const across = layer.firstElementChild as HTMLElement;
    const up = across.firstElementChild as HTMLElement;
    const spin = up.firstElementChild as HTMLElement;
    const [width, floor] = [innerWidth, innerHeight * 0.74];
    across.animate({ translate: [`${width + 40}px 0`, `${width * 0.5 - 20}px 0`] }, { duration: FUSE, easing: "cubic-bezier(0.2, 0.6, 0.5, 1)", fill: "forwards" });
    const at = (part: number, y: number, easing: string) => ({ offset: part, translate: `0 ${y}px`, easing });
    const [fall, rise] = ["cubic-bezier(0.5, 0, 0.9, 0.6)", "cubic-bezier(0.1, 0.4, 0.5, 1)"];
    up.animate([at(0, floor * 0.35, fall), at(0.37, floor, rise), at(0.53, floor * 0.76, fall), at(0.69, floor, rise), at(0.78, floor * 0.93, fall), at(0.87, floor, rise), at(1, floor, rise)], { duration: FUSE, fill: "forwards" });
    await spin.animate({ rotate: ["40deg", "-630deg"] }, { duration: FUSE, easing: "cubic-bezier(0.2, 0.6, 0.5, 1)", fill: "forwards" }).finished;
    across.remove();
    layer.style.background = "#fff";
    layer.dataset.flashbang = "branco";
    await layer.animate({ opacity: [1, 0] }, { duration: FADE, delay: HOLD, easing: "cubic-bezier(0.45, 0, 0.6, 1)", fill: "both" }).finished;
  } finally {
    layer.remove();
    flying = false;
  }
}
