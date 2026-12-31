import type { ComponentType } from "react";
import { BandFace } from "@/components/lab/band-face";
import { SafeDial } from "@/components/lab/safe-dial";
import { HandIcon } from "@/components/lab/hand-icon";
import { BlinkScene } from "@/components/lab/blink-scene";
import { STORY } from "@/lab/blink/story";
import { seedsOf } from "@/lab/breath/plant";
import type { ExperimentId } from "@/lab/experiments";

/** Folhas que deslizam em ritmos diferentes, como quem olha de um lado e do outro. */
function WindowPreview() {
  const holes = [
    "M40 60C120 20 250 48 330 30S520 20 566 66s14 150-8 214-120 74-240 66S96 372 52 316 0 96 40 60Z",
    "M86 92C150 52 262 78 330 60s150-6 186 34 12 120-6 176-104 62-198 54-170 16-208-28S52 120 86 92Z",
    "M134 122c50-34 130-10 194-26s112 2 140 34 6 88-8 134-86 48-156 40-128 12-156-20-46-138-14-162Z",
    "M184 150c36-24 94-6 142-16s80 4 100 26 2 62-8 96-62 34-112 28-92 6-112-16-32-102-10-118Z",
  ];
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      <rect width="600" height="380" fill="var(--sheet-back)" />
      <circle className="lab-window-disc" cx="278" cy="184" r="34" fill="var(--sheet-disc)" />
      {holes.toReversed().map((hole, at) => (
        <g key={hole} className="lab-window-sheet" style={{ "--deep": 3 - at } as React.CSSProperties}>
          <path d={`M-200-200H800V600H-200Z${hole}`} fillRule="evenodd" fill={`var(--sheet-${3 - at})`} />
        </g>
      ))}
    </svg>
  );
}

/** A orquestra vista como linhas, e a mão que passa puxando. */
function ConductorPreview() {
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMin slice" fill="none">
      <rect width="600" height="380" fill="var(--page)" />
      <g className="lab-conductor-swell" stroke="var(--accent)" strokeWidth="2.2">
        {Array.from({ length: 21 }, (_, line) => {
          const y = 104 + line * 13;
          const rise = 96 * Math.exp(-(((line - 9) / 6.5) ** 2)) + 6;
          const beat = Math.sin(line * 0.9) * 16;
          return <path key={line} opacity={0.35 + (rise / 102) * 0.65} d={`M-300 ${y}H150C205 ${y} 226 ${(y - rise * 0.5).toFixed(1)} ${(262 + beat).toFixed(1)} ${(y - rise).toFixed(1)}S${(330 + beat).toFixed(1)} ${(y - rise * 0.55).toFixed(1)} 362 ${(y - rise * 0.62).toFixed(1)} 410 ${y} 450 ${y}H900`} />;
        })}
        <circle cx="300" cy="62" r="20" strokeWidth="5" />
      </g>
    </svg>
  );
}

/** Anéis de tinta que saem de uma laranja. */
function ColourPreview() {
  const inks = ["#f07818", "#0f5257", "#ffb347", "#b8430a", "#e8dcc4", "#4f7d3a", "#f07818", "#0b3c49", "#ffb347"];
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      <rect width="600" height="380" fill="#0f5257" />
      <g transform="translate(300 190)">
        {inks.map((ink, at) => (
          <path key={at} className="lab-colour-wave" d="M330 0C338 150 196 318 14 326S-322 176-330 12-188-322-8-330 322-152 330 0Z" transform={`scale(${1.3 - at * 0.135})`} style={{ "--wave": ink, "--late": `${at - 9}s` } as React.CSSProperties} />
        ))}
        <circle r="66" fill="#fff" />
        <circle r="60" fill="#f07818" />
        <circle cx="-16" cy="-18" r="30" fill="#ffb347" opacity="0.7" />
        <path d="M2-44Q26-84 56-66 38-36 2-44Z" fill="#4f7d3a" />
      </g>
    </svg>
  );
}

/** Duas ondas que se cruzam na frente de uma cor chapada. */
function LiquidPreview() {
  const wave = "M-600 0C-500-46-400-46-300 0S-100 46 0 0 200-46 300 0 500 46 600 0 800-46 900 0 1100 46 1200 0V400H-600Z";
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      <circle cx="300" cy="176" r="118" fill="var(--liquid-word)" />
      <g transform="translate(0 168)">
        <path className="lab-liquid-wave" d={wave} fill="var(--liquid-bright)" opacity="0.92" style={{ "--slosh": "13s" } as React.CSSProperties} />
      </g>
      <g transform="translate(0 204)">
        <path className="lab-liquid-wave" d={wave} fill="var(--liquid-deep)" opacity="0.9" style={{ "--slosh": "8s" } as React.CSSProperties} />
      </g>
    </svg>
  );
}

/** Um dente-de-leão perdendo algumas sementes para o vento. */
function BreathPreview() {
  const tuft = Array.from({ length: 11 }, (_, ray) => `M0 0L${(Math.cos((ray / 11) * Math.PI * 2) * 13).toFixed(1)} ${(Math.sin((ray / 11) * Math.PI * 2) * 13).toFixed(1)}`).join("");
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice" fill="none" strokeLinecap="round">
      <rect width="600" height="380" fill="var(--meadow)" />
      <circle cx="418" cy="108" r="58" fill="var(--meadow-light)" />
      <path d="M252 400Q262 290 250 178" stroke="var(--meadow-stem)" strokeWidth="6" />
      <g stroke="#fff" strokeWidth="1.3">
        {seedsOf(84).map(({ x, y, z }, at) => (
          <g key={at} opacity={z > 0 ? 0.95 : 0.4} transform={`translate(${(250 + x * 82).toFixed(1)} ${(178 + y * 82).toFixed(1)})`}>
            <path d={`M0 0L${(-x * 74).toFixed(1)} ${(-y * 74).toFixed(1)}`} opacity="0.5" />
            <path d={tuft} />
          </g>
        ))}
        {[0, 1, 2, 3, 4, 5].map((seed) => (
          <g key={seed} className="lab-breath-seed" style={{ "--late": `${seed * -1.4}s`, "--fall": `${(seed % 3) * 46 - 70}px` } as React.CSSProperties}>
            <path d={`${tuft}M0 0L-4 24`} transform={`translate(330 ${140 + seed * 13})`} />
          </g>
        ))}
      </g>
      <circle cx="250" cy="178" r="9" fill="#5b3f22" />
    </svg>
  );
}

/** A terra em cada paralelo, tirada do mapa do experimento. */
const LANDS = "M188 46h29M272 46h81M524 46h9M592 46h57M708 46h9M32 57h161M228 57h5M288 57h13M412 57h25M448 57h341M112 69h105M224 69h49M380 69h5M392 69h9M412 69h305M748 69h5M124 80h129M268 80h13M392 80h313M124 92h109M380 92h21M432 92h5M444 92h65M520 92h165M132 103h97M384 103h37M480 103h185M680 103h5M692 103h17M148 115h49M212 115h5M376 115h129M512 115h157M160 127h21M364 127h113M484 127h29M520 127h5M548 127h113M164 138h17M200 138h5M364 138h117M488 138h41M560 138h29M604 138h29M192 150h21M364 150h121M496 150h17M564 150h13M616 150h21M208 161h5M236 161h5M364 161h129M568 161h5M628 161h13M228 173h41M376 173h129M620 173h5M228 184h57M420 184h81M616 184h13M648 184h13M220 196h85M420 196h69M624 196h9M644 196h13M664 196h5M692 196h21M220 207h101M428 207h57M708 207h17M228 219h85M432 219h57M232 230h77M428 230h61M504 230h5M676 230h25M716 230h5M244 242h65M428 242h49M496 242h9M660 242h69M244 253h49M432 253h45M496 253h5M652 253h81M240 265h45M436 265h29M656 265h81M240 277h29M708 277h25M236 288h21M232 300h17M236 311h9M92 334h61M172 334h85M364 334h401";

/** O globo gravado em linhas, girando, com a agulha que o atravessa. */
function AntipodePreview() {
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice" fill="none" strokeLinecap="round">
      <clipPath id="lab-globe">
        <circle cx="300" cy="190" r="150" />
      </clipPath>
      <circle cx="300" cy="190" r="152" fill="var(--globe-sea)" />
      <g clipPath="url(#lab-globe)">
        <g className="lab-antipode-turn" stroke="var(--globe-land)" strokeWidth="6.5">
          <path d={LANDS} />
          <path d={LANDS} transform="translate(800)" />
        </g>
      </g>
      <path className="lab-antipode-needle" d="M96 62L504 318" stroke="var(--globe-pin)" strokeWidth="5" strokeDasharray="2 13" />
      <circle cx="173" cy="110" r="11" fill="var(--globe-pin)" />
      <circle cx="427" cy="270" r="11" fill="var(--globe-pin)" />
    </svg>
  );
}

/** Dois recortes do mesmo lago, com um peixe que some em um e aparece no outro. */
function PondPreview() {
  const koi = (
    <g className="lab-pond-koi">
      <path d="M-8 0Q-34-24-52-20-40 0-52 20-34 24-8 0Z" fill="#ffe3cf" />
      <path d="M26-14Q18-36 2-38 6-22 10-12ZM26 14Q18 36 2 38 6 22 10 12Z" fill="#ffe3cf" />
      <path d="M64 0C54-18 20-20-14 0 20 20 54 18 64 0Z" fill="#fff8ee" />
      <path d="M64 0C60-9 50-14 40-15 34-4 36 6 42 14 52 12 60 8 64 0ZM24-15C14-13 6-9-2-6 4 4 16 10 26 14 30 4 30-6 24-15Z" fill="#e5391b" />
    </g>
  );
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      <rect width="600" height="380" fill="var(--pond-paper)" />
      <clipPath id="lab-panes">
        <rect x="58" y="80" width="212" height="184" rx="18" />
        <rect x="330" y="122" width="212" height="184" rx="18" />
      </clipPath>
      <g clipPath="url(#lab-panes)">
        <rect width="600" height="380" fill="var(--pond-water)" />
        <g fill="none" stroke="var(--pond-ring)" strokeWidth="2.5">
          {[36, 78, 126, 180, 240, 306, 378].map((ring) => (
            <circle key={ring} cx="196" cy="170" r={ring} opacity={1 - ring / 460} />
          ))}
        </g>
        <path d="M112 226 146 218A35 35 0 1 1 134 199ZM486 176 516 166A32 32 0 1 1 504 150Z" fill="var(--pond-pad)" />
        {koi}
      </g>
    </svg>
  );
}

/** Linhas de uma digital que se desenham uma depois da outra. */
function TypingPreview() {
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice" fill="none" stroke="var(--print-ink)" strokeWidth="6.4" strokeLinecap="round">
      <rect width="600" height="380" fill="var(--print-paper)" stroke="none" />
      <g transform="translate(300 214)">
        {Array.from({ length: 13 }, (_, at) => {
          const wide = 8 + at * 11.5;
          const tall = 14 + at * 13;
          const foot = 26 + at * 5 + Math.max(0, 60 - at * 5);
          return <path key={at} className="lab-typing-line" pathLength={100} d={`M${-wide} ${foot}C${-wide - 4} ${-tall * 1.05} ${wide - at * 3} ${-tall * 1.35} ${wide} ${at * 2}S${wide * 0.8 + 6} ${foot + 24} ${wide * 0.4 + 40} ${foot + 52 - at * 2}`} strokeDasharray={`${31 + ((at * 37) % 23)} 3.5 ${17 + ((at * 13) % 19)} 3 100`} style={{ "--late": `${at * -0.42}s` } as React.CSSProperties} />;
        })}
      </g>
    </svg>
  );
}

/** A casa ao longe, com uma janela acesa. */
const BlinkPreview = () => <BlinkScene scene={STORY[0]} />;

/** Uma pessoa em fatias, cada fatia um instante depois da outra. */
function SlitPreview() {
  const slices = Array.from({ length: 24 }, (_, at) => at);
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      <rect width="600" height="380" fill="#ffd21f" />
      <circle cx="300" cy="180" r="158" fill="#fff3c2" />
      <defs>
        <g id="slit-figure">
          <path d="M300 44c20 0 28 16 28 32s-10 30-28 30-28-14-28-30 8-32 28-32z" fill="#fff9ec" />
          <path d="M272 72c0-22 12-34 28-34s28 12 28 34q-28-16-56 0z" fill="#1a1512" />
          <path d="M280 118h40l-6 72h-28z" fill="#e5261f" />
          <path d="M284 124l-92-34M316 124l92-34" stroke="#fff9ec" strokeWidth="14" strokeLinecap="round" />
          <path d="M286 186h28l84 58H202z" fill="#e5261f" />
          <path d="M300 244v110" stroke="#fff9ec" strokeWidth="18" strokeLinecap="round" />
        </g>
        {slices.map((at) => (
          <clipPath key={at} id={`slit-${at}`}>
            <rect y={at * 16} width="600" height="16.5" />
          </clipPath>
        ))}
      </defs>
      {slices.map((at) => (
        <g key={at} clipPath={`url(#slit-${at})`}>
          <use href="#slit-figure" className="lab-slit-slice" style={{ "--late": `${at * -0.09}s` } as React.CSSProperties} />
        </g>
      ))}
    </svg>
  );
}

/** A mão na luz da vela, com a orelha do coelho já mexendo. */
function ShadowsPreview() {
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="shadows-pool" cx="0.5" cy="0.42" r="0.68">
          <stop offset="0" stopColor="#ffd68c" />
          <stop offset="0.5" stopColor="#c8621f" />
          <stop offset="1" stopColor="#2b0d06" />
        </radialGradient>
      </defs>
      <rect width="600" height="380" fill="url(#shadows-pool)" />
      <g className="lab-shadows-hand" color="#200903">
        <path d="M262 262l76 0 34 130h-132z" fill="currentColor" />
        <foreignObject x="150" y="20" width="300" height="270">
          <HandIcon pose="rabbit" className="size-full" />
        </foreignObject>
      </g>
    </svg>
  );
}

/** Dois rostos da banda, cada um cantando no seu tempo. */
function BandPreview() {
  return (
    <span className="lab-band-pair">
      {(["drums", "bass"] as const).map((player) => (
        <span key={player} data-player={player} className="lab-band-panel">
          <BandFace player={player} />
        </span>
      ))}
    </span>
  );
}

/** A linha do assobio, já virando serra, com o sol e a andorinha. */
function WhistlePreview() {
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      <rect width="600" height="380" fill="#ffd9d0" />
      <circle cx="402" cy="146" r="66" fill="#ff7a3d" />
      <path d="M0 236C60 210 96 150 156 168s76 60 130 46 74-92 128-84 78 78 186 62V380H0z" fill="#b9bdf0" />
      <path d="M0 292C50 270 74 206 126 188s70 66 116 70 62-86 104-104 62 62 104 90 78 6 150 30V380H0z" fill="#2a37b8" />
      <path d="M0 292C50 270 74 206 126 188s70 66 116 70 62-86 104-104 62 62 104 90 78 6 150 30" fill="none" stroke="#ff5327" strokeWidth="9" strokeLinecap="round" />
      <g className="lab-whistle-swallow" style={{ transformBox: "fill-box", transformOrigin: "center" }}>
        <path d="M150 104Q104 46 44 40q46 30 66 68zM112 106Q70 98 20 74q34 30 58 36-32 6-62 24 52 2 100-18zM196 108q-24-20-62-12-24 4-32 14 44 26 94-2z" fill="#1a2170" />
        <path d="M194 110q-18 14-32 8 12-10 32-8z" fill="#ff5327" />
        <path d="M194 104l20 4-20 4z" fill="#1a2170" />
      </g>
    </svg>
  );
}

/** O botão do cofre girando, com os riscos de giz que já saíram. */
function SafePreview() {
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice" fontFamily="var(--font-sans)" fontWeight="700">
      <rect width="600" height="380" fill="var(--enamel)" />
      <rect x="16" y="16" width="568" height="348" rx="22" fill="none" stroke="var(--trim)" strokeWidth="3" />
      <g transform="translate(300 214) scale(0.56)">
        <g className="lab-safe-spin">
          {[5, 9, 14, 24, 44, 78, 118, 82, 40, 20, 12].map((long, at) => (
            <path key={at} d={`M0 -268V${-268 - long}`} transform={`rotate(${at * 6 - 60})`} stroke="var(--chalk)" strokeWidth="9" strokeLinecap="round" />
          ))}
          <circle r="256" fill="#d9a94a" stroke="#5d3d0e" strokeWidth="12" />
          <circle r="112" fill="#a9731d" stroke="#5d3d0e" strokeWidth="8" />
          <SafeDial />
        </g>
      </g>
    </svg>
  );
}

/** Um pedaço de verdade do céu, com Órion no meio, girando devagar. */
function SkyPreview() {
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      <rect width="600" height="380" fill="#1a73d6" />
      <g transform="translate(300 182) scale(0.72)">
        <g className="lab-sky-turn">
          <path d="M-78 -156L-46 -211L-68 -210L-89 -150L-66 -105L-49 -82L25 -72L98 -110M90 -27L100 -34L108 -65L111 -78L109 -98L98 -110L94 -143L74 -162L61 -164M50 71L26 14L8 -7L25 -72L0 -107L-49 -82L-14 9L-30 85M-14 9L-2 2L8 -7" fill="none" stroke="#ffe98f" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M-174.5 159a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0 -13 0M45 71a5 5 0 1 0 10 0a5 5 0 1 0 -10 0M-315.8 -64a4.8 4.8 0 1 0 9.6 0a4.8 4.8 0 1 0 -9.6 0M-53.8 -82a4.8 4.8 0 1 0 9.6 0a4.8 4.8 0 1 0 -9.6 0M138.7 -175a4.3 4.3 0 1 0 8.6 0a4.3 4.3 0 1 0 -8.6 0M-194.8 288a3.8 3.8 0 1 0 7.6 0a3.8 3.8 0 1 0 -7.6 0M21.3 -72a3.7 3.7 0 1 0 7.4 0a3.7 3.7 0 1 0 -7.4 0M16.3 -296a3.7 3.7 0 1 0 7.4 0a3.7 3.7 0 1 0 -7.4 0M-5.6 2a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0 -7.2 0M-17.6 9a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0 -7.2 0M-220.5 263a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0M-154.4 -174a3.4 3.4 0 1 0 6.8 0a3.4 3.4 0 1 0 -6.8 0M-116.3 169a3.3 3.3 0 1 0 6.6 0a3.3 3.3 0 1 0 -6.6 0M-33.2 85a3.2 3.2 0 1 0 6.4 0a3.2 3.2 0 1 0 -6.4 0M4.9 -7a3.1 3.1 0 1 0 6.2 0a3.1 3.1 0 1 0 -6.2 0M-252.9 299a2.9 2.9 0 1 0 5.8 0a2.9 2.9 0 1 0 -5.8 0M385.2 -53a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0 -5.6 0M3.3 166a2.7 2.7 0 1 0 5.4 0a2.7 2.7 0 1 0 -5.4 0M-12.7 333a2.7 2.7 0 1 0 5.4 0a2.7 2.7 0 1 0 -5.4 0M-55.7 -389a2.7 2.7 0 1 0 5.4 0a2.7 2.7 0 1 0 -5.4 0M83.4 -346a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0 -5.2 0M-3.5 48a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M64.5 40a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M13.5 195a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M253.5 -262a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M-115.4 -235a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0 -4.8 0M-280.4 -95a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0 -4.8 0M234.6 129a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0 -4.8 0M-8.4 -219a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0 -4.8 0M-104.4 293a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0 -4.8 0M-209.4 235a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0 -4.8 0M-163.3 -265a2.3 2.3 0 1 0 4.6 0a2.3 2.3 0 1 0 -4.6 0M-36.3 351a2.3 2.3 0 1 0 4.6 0a2.3 2.3 0 1 0 -4.6 0M108.8 -78a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0 -4.4 0M67.8 212a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0 -4.4 0M50.9 150a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0 -4.2 0M-96.1 -235a2.1 2.1 0 1 0 4.2 0a2.1 2.1 0 1 0 -4.2 0M24 14a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M-173 -139a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M-2 -107a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M159 -169a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M230 -137a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M-200.9 278a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0 -3.8 0M-168.9 324a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0 -3.8 0M-253.9 -239a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0 -3.8 0M275.1 92a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0 -3.8 0M158.1 -203a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0 -3.8 0M170.2 339a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0 -3.6 0M-29.8 136a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0 -3.6 0M-252.8 -181a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0 -3.6 0M41.2 57a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0 -3.6 0M-23.8 212a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0 -3.6 0M324.2 -105a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0 -3.6 0M250.2 -261a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0 -3.6 0M181.2 -168a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0 -3.6 0M106.3 -65a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0M325.3 225a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0M98.3 -34a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0M-52.7 130a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0M301.3 90a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0M261.3 -263a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0M317.3 -112a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0M-39.6 197a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0M-132.6 60a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0M172.4 -187a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0M-10.6 16a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0M-260.6 -303a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0M133.4 300a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0M159.4 -170a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0M-105.6 329a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0M135.5 133a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0M7.5 347a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0M258.5 -265a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0M-186.5 237a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0M226.5 -70a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0M142.5 24a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0M-314.5 92a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0M-147.4 184a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0M156.6 340a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0M-98.4 52a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0M120.6 22a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0M-214.4 -221a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0M-233.4 269a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0M203.6 60a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0M92.7 -143a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0M-193.3 112a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0M-5.3 -101a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0M-215.3 150a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0M-67.3 -105a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0M25.7 67a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0M-129.3 -212a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0M306.7 -146a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0M257.7 -261a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0" fill="#fff" />
        </g>
      </g>
      <path d="M0 338q80-22 170-8t190-10 240 14v46H0zM92 332l11-52 11 52zM126 330l7-34 8 34zM470 330l10-46 11 46z" fill="#0b3d7a" />
    </svg>
  );
}

/** Uma letra de chumbo que despenca e uma de pena que não tem pressa. */
function LettersPreview() {
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice" fontFamily="var(--font-sans)" fontWeight="900">
      <rect width="600" height="380" fill="#ffcf24" />
      <rect y="306" width="600" height="74" fill="#1b1402" />
      <g fill="#1b1402">
        <text x="76" y="306" fontSize="250" className="lab-letters-drop">
          P
        </text>
        <text x="252" y="306" fontSize="250" className="lab-letters-drop" style={{ animationDelay: "0.13s" }}>
          Á
        </text>
      </g>
      <g className="lab-letters-float" style={{ transformBox: "fill-box", transformOrigin: "center" }}>
        <text x="470" y="150" fontSize="120" fill="#fff" transform="rotate(-14 500 110)">
          a
        </text>
      </g>
    </svg>
  );
}

/** As teclas que viram pista, com a lua que vira globo. */
function FloorPreview() {
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      <rect width="600" height="380" fill="#4a0a0c" />
      <circle cx="300" cy="92" r="120" fill="#ff4a26" opacity="0.22" />
      <circle cx="300" cy="92" r="46" fill="#fff1d0" />
      <path d="M256 82q44 14 88 0M256 100q44 16 88 0M282 50q-12 42 0 85M318 50q12 42 0 85" fill="none" stroke="#c9713f" strokeWidth="2.500" />
      <path d="M0 380V208H600V380z" fill="#1c0405" />
      {Array.from({ length: 9 }, (_, at) => {
        const [near, far] = [at * 78 - 51, 246 + at * 12];
        return (
          <g key={at}>
            <path d={`M${near} 380L${far} 208h11L${near + 75} 380z`} fill="#fff3dc" opacity="0.2" />
            <path d={`M${near} 380L${far} 208h11L${near + 75} 380z`} fill="#fff3dc" className="lab-floor-lane" style={{ animationDelay: `${[0, 1.1, 0.4, 2.2, 1.5, 0.7, 2.6, 1.9, 0.2][at]}s` }} />
          </g>
        );
      })}
      <path d="M0 380V318H600V380z" fill="#fff3dc" />
      <path d="M24 318h3v62h-3zM102 318h3v62h-3zM180 318h3v62h-3zM258 318h3v62h-3zM336 318h3v62h-3zM414 318h3v62h-3zM492 318h3v62h-3zM570 318h3v62h-3z" fill="#120709" />
      <path d="M80 318h48v32H80zM158 318h48v32h-48zM314 318h48v32h-48zM392 318h48v32h-48zM470 318h48v32h-48z" fill="#120709" />
    </svg>
  );
}

/** Uma linha só, escrita a duas mãos. */
function ReplyPreview() {
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <rect width="600" height="380" fill="var(--page)" />
      <path d="M60 236H86C112 236 104 176 128 176H146C172 176 160 128 188 128H214C240 128 232 196 258 196H276" stroke="var(--ink)" strokeWidth="6" pathLength="1" className="lab-reply-you" />
      <path d="M276 196C306 196 300 150 326 150H344C370 150 362 102 388 102H402C430 102 424 168 450 168H470C500 168 492 214 522 214H546" stroke="var(--accent)" strokeWidth="6" pathLength="1" className="lab-reply-him" />
      <g fill="var(--ink)">
        <circle cx="60" cy="236" r="10" />
        <circle cx="128" cy="176" r="12" />
        <circle cx="188" cy="128" r="9" />
        <circle cx="258" cy="196" r="13" />
      </g>
      <g fill="var(--accent)" className="lab-reply-dots">
        <circle cx="326" cy="150" r="10" />
        <circle cx="388" cy="102" r="12" />
        <circle cx="450" cy="168" r="9" />
        <circle cx="522" cy="214" r="13" />
      </g>
    </svg>
  );
}

/** O disco de quatro anéis e as faixas que saem dele. */
function BoothPreview() {
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice" fill="none">
      <rect width="600" height="380" fill="#e9d9c1" />
      {[["#7f8a35", 166], ["#6fa9bd", 153], ["#d9593a", 140], ["#e8a92c", 127]].map(([ink, far]) => (
        <path key={ink} d={`M620 ${190 - Number(far)}H250A${far} ${far} 0 0 0 250 ${190 + Number(far)}H620`} stroke={ink as string} strokeWidth="13.500" />
      ))}
      <circle cx="250" cy="190" r="116" fill="#2b1710" />
      <g className="lab-booth-spin" strokeLinecap="round">
        <circle cx="250" cy="190" r="102" stroke="#e8a92c" strokeWidth="9" strokeDasharray="12 41.400" />
        <circle cx="250" cy="190" r="80" stroke="#d9593a" strokeWidth="9" strokeDasharray="40 22 14 49.600" />
        <circle cx="250" cy="190" r="59" stroke="#6fa9bd" strokeWidth="9" strokeDasharray="20 72.680" />
        <circle cx="250" cy="190" r="39" stroke="#a5b04f" strokeWidth="7" strokeDasharray="6 18 9 48.700" />
      </g>
      <circle cx="250" cy="190" r="25" fill="#fff6e3" />
      <path d="M243 179v22l17-11z" fill="#2b1710" />
      <path d="M250 70V163" stroke="#fff6e3" strokeWidth="3" />
    </svg>
  );
}

/** A dançarina recortada e os ecos do próprio corpo. */
function BodyPreview() {
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <rect width="600" height="380" fill="#25c5bb" />
      <circle cx="330" cy="200" r="160" fill="#5fdcd2" />
      <path d="M0 348h600v32H0z" fill="#12a39b" />
      <g className="lab-body-sway">
      <g transform="translate(96 0)" stroke="#ffeeb0" fill="#ffeeb0"><circle cx="300" cy="92" r="21" stroke="none" /><path d="M262 134l-46 -22 -34 -46M338 134l50 10 26 -48" strokeWidth="21" /><path d="M264 134h72l-22 56 14 46h-60l14 -46z" strokeWidth="16" /><path d="M278 236l-34 50 20 54M322 236l44 44 -8 60" strokeWidth="30" /></g>
      <g transform="translate(64 0)" stroke="#ffc94d" fill="#ffc94d"><circle cx="300" cy="92" r="21" stroke="none" /><path d="M262 134l-46 -22 -34 -46M338 134l50 10 26 -48" strokeWidth="21" /><path d="M264 134h72l-22 56 14 46h-60l14 -46z" strokeWidth="16" /><path d="M278 236l-34 50 20 54M322 236l44 44 -8 60" strokeWidth="30" /></g>
      <g transform="translate(32 0)" stroke="#ff8a1f" fill="#ff8a1f"><circle cx="300" cy="92" r="21" stroke="none" /><path d="M262 134l-46 -22 -34 -46M338 134l50 10 26 -48" strokeWidth="21" /><path d="M264 134h72l-22 56 14 46h-60l14 -46z" strokeWidth="16" /><path d="M278 236l-34 50 20 54M322 236l44 44 -8 60" strokeWidth="30" /></g>
      <g transform="translate(0 0)" stroke="#e8420c" fill="#e8420c"><circle cx="300" cy="92" r="21" stroke="none" /><path d="M262 134l-46 -22 -34 -46M338 134l50 10 26 -48" strokeWidth="21" /><path d="M264 134h72l-22 56 14 46h-60l14 -46z" strokeWidth="16" /><path d="M278 236l-34 50 20 54M322 236l44 44 -8 60" strokeWidth="30" /></g>
      </g>
    </svg>
  );
}

export const PREVIEWS: Record<ExperimentId, ComponentType> = { window: WindowPreview, conductor: ConductorPreview, colour: ColourPreview, liquid: LiquidPreview, breath: BreathPreview, antipode: AntipodePreview, pond: PondPreview, typing: TypingPreview, blink: BlinkPreview, slit: SlitPreview, shadows: ShadowsPreview, band: BandPreview, whistle: WhistlePreview, safe: SafePreview, sky: SkyPreview, letters: LettersPreview, floor: FloorPreview, reply: ReplyPreview, booth: BoothPreview, body: BodyPreview };
