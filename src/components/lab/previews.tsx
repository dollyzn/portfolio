import type { ComponentType, CSSProperties } from "react";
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

/** Um rosto em uma linha só, no caderno. */
function OnelinePreview() {
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice" fill="none">
      <rect width="600" height="380" fill="#f7f4ea" />
      <path d="M0 58h600M0 98h600M0 138h600M0 178h600M0 218h600M0 258h600M0 298h600M0 338h600" stroke="#d5e0ea" />
      <path d="M66 0v380" stroke="#eeb3ae" strokeWidth="1.500" />
      <path className="lab-oneline-thread" pathLength="1" d="M-10 330C60 350 165 282 185.1 192.4L186.1 201.3 187.1 210.3 187.8 219.2 188.2 228.2 189.3 237.2 191.7 245.8 194.5 254.4 197.5 262.9 201.4 271.0 205.6 279.0 209.8 286.9 214.5 294.6 219.6 302.0 224.9 309.3 231.0 315.9 237.5 322.1 244.3 328.0 251.5 333.4 258.9 338.4 266.4 343.5 274.0 348.4 282.0 352.3 290.5 355.4 299.3 357.3 308.2 357.9 317.2 357.8 326.1 356.3 334.8 353.9 342.7 349.7 349.6 344.0 355.2 336.9 360.1 329.4 364.6 321.6 368.4 313.4 371.6 305.0 373.8 296.3 375.4 287.4 377.0 278.6 378.7 269.8 380.5 260.9 382.0 252.1 383.3 243.1 384.4 234.2 384.9 225.2 385.1 216.2 385.7 207.3 386.5 198.3 387.5 189.3 388.4 180.4 389.4 171.5 390.9 162.6 392.6 153.7 394.0 144.9 394.5 135.9 394.3 126.9 389.4 119.7 383.0 113.5 381.2 104.9 385.1 96.9 393.0 92.9 401.7 94.5 407.6 101.1 408.3 109.9 403.5 117.3 395.2 120.4 386.8 117.7 382.2 110.3 385.5 102.1 390.7 94.8 386.8 88.3 379.8 82.8 376.3 74.6 377.6 65.8 383.1 58.9 391.5 55.7 400.2 57.3 407.0 63.1 409.8 71.5 408.0 80.2 401.9 86.7 393.4 89.3 384.8 87.1 378.6 80.8 379.1 72.2 384.1 64.7 383.5 57.5 376.8 51.8 376.7 43.2 383.5 37.9 391.9 40.3 394.9 48.4 390.2 55.7 381.6 56.3 377.4 49.0 379.4 40.3 374.9 36.3 366.1 37.1 358.1 33.2 353.3 25.7 353.3 16.8 357.9 9.3 365.9 5.3 374.7 6.2 381.8 11.6 384.9 19.9 383.2 28.6 377.1 35.0 368.5 37.3 361.1 33.3 361.5 24.4 362.5 15.5 355.5 20.6 346.9 22.4 338.7 19.0 334.0 11.5 334.5 2.6 339.9 -4.3 348.4 -6.9 356.8 -4.1 362.1 2.9 362.3 11.8 357.5 19.2 349.2 21.9 342.1 16.7 336.8 9.5 330.2 4.9 323.7 11.0 315.0 11.3 309.3 4.8 310.8 -3.8 318.3 -8.1 326.4 -5.0 329.1 3.2 324.3 10.3 316.6 6.7 310.7 -0.1 304.6 0.5 300.8 8.6 293.7 14.0 284.9 15.2 276.6 12.1 270.9 5.2 269.3 -3.5 272.2 -12.0 278.8 -17.9 287.5 -19.8 296.0 -17.3 302.2 -10.9 304.5 -2.3 302.3 6.3 295.9 12.5 287.2 12.1 278.9 8.6 271.1 9.9 266.4 17.5 258.3 20.9 250.0 17.9 245.9 10.1 248.0 1.6 255.3 -3.3 264.0 -2.0 269.6 4.8 269.2 13.6 262.9 19.6 254.0 20.7 245.1 21.3 240.9 28.7 236.0 36.1 227.5 38.2 219.8 34.0 217.0 25.7 220.6 17.7 228.7 14.3 236.9 17.4 240.9 25.2 238.3 33.5 230.1 36.4 222.4 38.7 225.0 47.3 224.4 56.2 219.6 63.6 211.7 67.7 202.8 67.5 195.2 63.0 190.7 55.3 190.5 46.4 194.6 38.6 202.1 33.7 211.0 33.2 219.0 37.0 224.2 44.2 225.1 53.1 221.0 60.9 213.6 66.0 205.9 70.5 199.3 76.3 203.7 84.1 203.3 92.8 196.3 98.0 187.9 96.1 183.9 88.3 187.3 80.3 195.6 77.8 202.9 82.6 201.0 90.6 193.8 95.9 186.6 101.3 192.4 106.0 198.9 112.0 200.6 120.7 197.0 128.8 189.3 133.2 180.5 132.3 173.9 126.5 171.8 117.9 175.2 109.7 182.7 105.0 191.5 105.6 198.1 111.4 198.3 120.2 195.8 128.8 193.2 137.5 190.6 146.1 188.0 154.7 188.0 161.3 194.3 154.8 200.3 148.1 206.3 141.5 212.4 134.8 218.6 128.3 225.4 122.4 232.8 117.2 241.0 113.6 249.6 111.0 258.5 109.8 267.5 109.5 276.5 109.6 285.5 110.2 294.4 111.5 296.6 119.1 294.0 127.7 291.2 136.2 288.5 144.8 284.5 152.7 276.1 150.9 267.3 149.1 258.3 149.7 249.5 151.3 246.9 156.6 255.5 159.3 264.4 160.6 273.4 160.2 280.9 156.8 272.1 156.0 263.4 156.5 265.3 156.6 266.9 154.1 275.1 157.0 284.1 155.9 292.7 153.4 301.1 150.3 309.6 147.2 318.0 143.9 325.2 138.7 331.1 131.9 336.8 124.9 342.8 118.1 350.7 114.2 359.7 114.1 368.6 114.7 377.5 116.3 385.6 120.1 391.4 126.9 392.3 135.7 388.3 143.6 383.2 151.1 377.4 158.0 369.4 161.9 360.5 162.7 351.7 161.1 350.2 154.7 358.7 152.0 367.6 152.7 375.2 156.7 366.5 157.7 363.6 157.6 363.6 157.3 356.3 156.9 347.4 157.0 338.4 156.9 329.5 156.8 327.5 164.7 329.6 173.4 331.7 182.2 333.3 191.0 334.7 199.9 337.8 208.3 345.4 212.9 350.4 219.5 345.9 227.1 338.9 232.7 330.7 236.3 321.8 236.5 313.1 234.2 304.7 231.0 298.2 225.1 298.3 223.1 303.4 230.2 311.7 233.7 320.2 236.4 326.5 242.2 327.0 251.1 329.9 258.7 338.6 256.8 347.5 256.0 356.1 258.4 350.5 261.3 341.7 262.9 333.3 266.1 324.6 268.5 315.7 268.2 306.9 266.4 298.1 264.5 289.2 263.3 280.2 264.0 278.3 270.0 285.2 275.7 292.4 281.1 299.9 286.2 307.9 290.3 316.4 293.2 325.3 293.8 333.8 291.0 341.4 286.3 347.8 279.9 353.2 272.7 358.3 265.3 353.8 271.9 348.4 279.1 342.2 285.6 334.7 290.6 326.5 294.2C386 354 480 330 610 345" stroke="#1d3fbb" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A raposa de papel, que mexe a cabeça. */
function FoldPreview() {
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice" fill="none">
      <rect width="600" height="380" fill="#d5dea9" />
      <path d="M96 40h408M96 340h408" stroke="#a3341c" strokeWidth="3" strokeDasharray="10 9" strokeLinecap="round" opacity="0.450" />
      <g className="lab-fold-nod">
        <g fill="#6b7040" opacity="0.350" transform="translate(0 9)"><path d="M300.0 262.0L300.0 262.0L376.0 77.0L419.7 181.7z" /><path d="M419.7 181.7L376.0 77.0L300.0 262.0L300.0 262.0z" /><path d="M180.3 181.7L224.0 77.0L300.0 262.0z" /><path d="M224.0 77.0L180.3 181.7L300.0 262.0z" /><path d="M300.0 214.0L224.0 138.0L376.0 138.0z" /><path d="M224.0 138.0L300.0 214.0L376.0 138.0z" /><path d="M180.3 181.7L224.0 138.0L376.0 138.0L419.7 181.7L300.0 262.0z" /><path d="M224.0 138.0L180.3 181.7L300.0 262.0L419.7 181.7L376.0 138.0z" /></g>
        <g fill="#dd4f24" stroke="#7d2a10" strokeWidth="1.500" strokeLinejoin="round"><path d="M300.0 262.0L300.0 262.0L376.0 77.0L419.7 181.7z" /><path d="M419.7 181.7L376.0 77.0L300.0 262.0L300.0 262.0z" /><path d="M180.3 181.7L224.0 77.0L300.0 262.0z" /><path d="M224.0 77.0L180.3 181.7L300.0 262.0z" /><path d="M300.0 214.0L224.0 138.0L376.0 138.0z" /><path d="M224.0 138.0L300.0 214.0L376.0 138.0z" /><path d="M180.3 181.7L224.0 138.0L376.0 138.0L419.7 181.7L300.0 262.0z" /><path d="M224.0 138.0L180.3 181.7L300.0 262.0L419.7 181.7L376.0 138.0z" /></g>
        <circle cx="262" cy="182" r="10" fill="#1d1712" />
        <circle cx="338" cy="182" r="10" fill="#1d1712" />
        <ellipse cx="300" cy="250" rx="9" ry="6.500" fill="#1d1712" />
      </g>
    </svg>
  );
}

/** O círculo de luz passa pela parede, e o pássaro de bronze nunca está onde estava. */
function TorchPreview() {
  const scene = (
    <>
      <rect width="600" height="380" fill="var(--torch-wall)" />
      <path d="M0 322h600v58H0z" fill="var(--torch-floor)" />
      {[[52, 92, 150, 176], [248, 70, 126, 126], [424, 84, 132, 184]].map(([x, y, wide, tall], at) => (
        <g key={x}>
          <rect x={x - 12} y={y - 12} width={wide + 24} height={tall + 24} fill="var(--torch-gold)" />
          <rect x={x - 3} y={y - 3} width={wide + 6} height={tall + 6} fill="none" stroke="#5f3d10" strokeWidth="2" opacity="0.6" />
          <rect x={x} y={y} width={wide} height={tall} fill={["#3b2c22", "#24407c", "#d9cdb4"][at]} />
        </g>
      ))}
      <path d="M72 268c2-44 24-62 46-66h20c22 4 42 22 44 66Z" fill="#3d2c4e" />
      <ellipse cx="128" cy="168" rx="30" ry="38" fill="#dda172" />
      <path d="M96 168c-4-40 14-56 34-56s36 14 32 56c-8-22-18-30-32-30s-28 10-34 30Z" fill="#1c110c" />
      <circle cx="290" cy="106" r="17" fill="#f5dd9a" />
      <path d="M248 162c40-18 84-12 126-2v36H248Z" fill="#16224e" />
      <path d="M440 110h58v80h-58z" fill="#1f3a5f" />
      <circle cx="512" cy="134" r="28" fill="#e3a92f" />
      <path d="M470 176l74 18-32 62-56-24Z" fill="#c8502f" />
    </>
  );
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      <rect width="600" height="380" fill="#07090c" />
      <g opacity="0.1">{scene}</g>
      <clipPath id="lab-beam">
        <circle className="lab-torch-beam" cx="310" cy="140" r="118" />
      </clipPath>
      <g clipPath="url(#lab-beam)">
        {scene}
        <path d="M292 56c-22 0-34-12-34-26 0-12 8-20 20-22 2-8 10-12 18-10 8 2 12 8 12 16l10 4-10 5c0 20-4 33-16 33Zm-34-16-20 8 24 2ZM288 56v4m8-4v4" transform="translate(10 -4)" fill="#9c6a33" stroke="#5f3d10" strokeWidth="2" />
      </g>
      <circle className="lab-torch-beam" cx="310" cy="140" r="118" fill="none" stroke="#ffe3b0" strokeWidth="3" opacity="0.5" />
    </svg>
  );
}

/** As cordas dos dois lados do piano, que se cruzam e acendem. */
function DuetPreview() {
  const low = [70, 180, 290, 400, 510];
  const high = [40, 100, 160, 220, 280, 340, 400, 460, 520, 580];
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice" fill="none">
      <rect width="600" height="380" fill="var(--duet-ground)" />
      <path d="M0 62h600v70C500 150 470 280 290 300H0Z" fill="var(--duet-frame)" />
      <g stroke="var(--duet-low)" strokeWidth="3">
        {low.flatMap((x) => [-16, 0, 16].map((by) => <path key={x + by} d={`M${x + by} 62L${x * 0.72 + by + 150} 300`} opacity="0.6" />))}
      </g>
      <g stroke="var(--duet-high)" strokeWidth="2">
        {high.map((x) => (
          <path key={x} d={`M${x} 300L${x * 0.86 + 8} 62`} opacity="0.7" />
        ))}
      </g>
      <path className="lab-duet-hum" d="M286 62Q344 170 358 300Q300 190 286 62Z" fill="var(--duet-low)" />
      <path className="lab-duet-hum lab-duet-late" d="M340 300Q302 170 300 62Q340 180 340 300Z" fill="var(--duet-high)" />
      <circle className="lab-duet-glow" cx="318" cy="178" r="24" fill="var(--duet-glow)" />
      {low.map((x, at) => (
        <rect key={x} x={x - 50} y="-20" width="100" height="82" rx="10" fill={at === 2 ? "var(--duet-low)" : "#fff6ee"} />
      ))}
      {high.map((x, at) => (
        <rect key={x} x={x - 27} y="300" width="54" height="100" rx="8" fill={at === 5 ? "var(--duet-high)" : "#fff6ee"} />
      ))}
    </svg>
  );
}

/** O bicho de massinha que canta, e os arcos que acendem com a nota. */
function FacesPreview() {
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice" fill="none">
      <rect width="600" height="380" fill="var(--faces-ground)" />
      <g strokeWidth="9" strokeLinecap="round">
        {[0, 1, 2, 3, 4].map((at) => (
          <path key={at} className={at === 1 || at === 3 ? "lab-faces-arc" : undefined} style={{ animationDelay: `${at * -0.8}s` }} d={`M${150 - at * 26} ${212 - at * 8}A${156 + at * 27} ${156 + at * 27} 0 0 1 ${450 + at * 26} ${212 - at * 8}`} stroke="var(--faces-ring)" />
        ))}
      </g>
      <g className="lab-faces-head">
        <path d="M222 130C196 96 186 74 190 48M378 130C404 96 414 74 410 48" stroke="#7644e6" strokeWidth="26" strokeLinecap="round" />
        <circle cx="190" cy="46" r="19" fill="#ff5f7e" />
        <circle cx="410" cy="46" r="19" fill="#ff5f7e" />
        <path d="M300 84c92 0 132 50 132 122 0 110-50 190-132 190S168 316 168 206c0-72 40-122 132-122Z" fill="#8350f2" />
        <path d="M300 84c92 0 132 50 132 122 0 40-7 76-20 106 8-110-50-190-178-210 18-12 40-18 66-18Z" fill="#9b6dff" opacity="0.6" />
        <circle cx="252" cy="186" r="33" fill="#fffdf6" />
        <circle cx="348" cy="186" r="33" fill="#fffdf6" />
        <circle cx="260" cy="188" r="16" fill="#140a22" />
        <circle cx="340" cy="188" r="16" fill="#140a22" />
        <circle cx="255" cy="181" r="5" fill="#fff" />
        <circle cx="335" cy="181" r="5" fill="#fff" />
        <g className="lab-faces-brow" stroke="var(--faces-brow)" strokeWidth="18" strokeLinecap="round">
          <path d="M216 136q26-16 62-6M322 130q36-10 62 6" />
        </g>
        <g className="lab-faces-mouth">
          <ellipse cx="300" cy="288" rx="52" ry="40" fill="#ff5f7e" />
          <ellipse cx="300" cy="288" rx="43" ry="32" fill="#33051a" />
          <ellipse cx="300" cy="308" rx="26" ry="11" fill="#ff7d8f" />
        </g>
      </g>
    </svg>
  );
}

/** A janela embaçada à noite, e o dedo que desenha nela. */
function GlassPreview() {
  const lights = [[70, 90, 34, 0], [150, 210, 46, 1], [250, 70, 28, 2], [330, 250, 52, 3], [430, 120, 40, 0], [520, 230, 44, 1], [560, 70, 30, 2], [210, 310, 36, 1], [460, 330, 40, 3]] as const;
  const street = (
    <>
      <rect width="600" height="380" fill="var(--glass-sky)" />
      <path d="M0 200h80v-70h70v90h60v-130h90v150h70V120h80v110h60v-60h90v210H0Z" fill="var(--glass-wall)" />
      {lights.map(([x, y, size, colour]) => (
        <circle key={x} cx={x} cy={y} r={size} fill={["#ffb347", "#ff5d6c", "#5ad1ff", "#ffe9a8"][colour]} opacity="0.75" />
      ))}
    </>
  );
  const face = "M232 118v52M368 118v52M196 216q104 110 208 0";
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice" fill="none">
      {street}
      <rect width="600" height="380" fill="var(--glass-mist)" opacity="0.86" />
      <mask id="lab-finger">
        <path className="lab-glass-finger" pathLength="1" d={face} stroke="#fff" strokeWidth="30" strokeLinecap="round" />
        <path className="lab-glass-run" pathLength="1" d="M300 262v84" stroke="#fff" strokeWidth="10" strokeLinecap="round" />
      </mask>
      <g mask="url(#lab-finger)">{street}</g>
    </svg>
  );
}

/** As peças de uma fila em curva, de trás para a frente: onde ficam e o tamanho. */
const ROW = Array.from({ length: 15 }, (_, at) => {
  const part = at / 14;
  return { x: Math.round(70 + part * 440 + Math.sin(part * 6) * 18), y: Math.round(150 + Math.sin(part * Math.PI * 1.9 + 0.3) * 62 + part * 70), at };
});
function DominoPreview() {
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice" fill="none">
      <rect width="600" height="380" fill="var(--domino-table)" />
      {[...ROW].sort((a, b) => a.y - b.y).map(({ x, y, at }) => (
        <g key={at} transform={`translate(${x} ${y})`}>
          <path d="M0 78h40l34 26H34Z" fill="#000" opacity="0.16" />
          <g className="lab-domino-tile" style={{ animationDelay: `${at * 90}ms` }}>
            <path d="M40 4l9 6v74l-9-6Z" fill="var(--domino-edge)" />
            <rect width="42" height="80" rx="5" fill="var(--domino-tile)" />
            <path d="M8 40h26" stroke="var(--domino-dot)" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="12" cy="12" r="4" fill="var(--domino-dot)" />
            <circle cx="30" cy="28" r="4" fill="var(--domino-dot)" />
            <circle cx="21" cy={at % 2 ? 60 : 52} r="4" fill="var(--domino-dot)" />
            {at % 3 > 0 && <circle cx="12" cy="68" r="4" fill="var(--domino-dot)" />}
          </g>
        </g>
      ))}
    </svg>
  );
}

/** A capivara na água, e o bem-te-vi que pousa nela quando ninguém mexe. */
function QuietPreview() {
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice" fill="none">
      <rect width="600" height="380" fill="var(--quiet-sky)" />
      <circle cx="170" cy="118" r="58" fill="var(--quiet-sun)" />
      <path d="M0 196C90 130 170 190 260 168S430 110 600 172V240H0Z" fill="var(--quiet-leaf)" />
      <path d="M0 214q22-26 44-4t40-2 46-6 42 6 50-8 44 8 48-6 46 4 52-8 44 6 50-4 46 4 48-4V250H0Z" fill="var(--quiet-ink)" />
      <rect y="240" width="600" height="140" fill="var(--quiet-water)" />
      <path d="M40 268q60 5 120 0q-60-5-120 0M430 262q50 5 110 0q-60-5-110 0M90 344q70 6 150 0q-70-6-150 0M380 340q60 6 140 0q-70-6-140 0" fill="var(--quiet-paper)" />
      <g transform="translate(310 346) scale(1.55)">
        <path d="M-77 -30C-87 -46 -84 -78 -52 -88C-20 -98 18 -92 38 -86C44 -92 50 -100 62 -102C78 -104 96 -98 106 -92C114 -86 114 -66 108 -60C96 -54 80 -54 68 -52C64 -42 60 -35 56 -30Z" fill="var(--quiet-ink)" />
        <path d="M-60 -70q9 3 18 1q-9-4-18-1M-34 -78q9 3 18 1q-9-4-18-1M-4 -74q9 4 18 3q-8-5-18-3M-50 -50q9 3 18 1q-9-4-18-1M-18 -56q9 4 18 3q-8-5-18-3M12 -52q9 4 18 4q-8-6-18-4" fill="var(--quiet-sun)" />
        <path d="M52 -98C48 -112 60 -116 64 -104Z" fill="var(--quiet-ink)" />
        <circle className="lab-quiet-eye" cx="80" cy="-88" r="4" fill="var(--quiet-paper)" />
      </g>
      <g className="lab-quiet-bird">
        <g transform="translate(262 208) scale(0.95)">
          <path d="M-20 -30L-62 2L-50 8L-12 -14Z" fill="var(--quiet-ink)" /><path d="M-24 -22C-26 -44 -8 -58 12 -60C30 -62 40 -50 36 -38C34 -18 20 -6 2 -6C-12 -6 -22 -12 -24 -22Z" fill="var(--quiet-gold)" /><path d="M-26 -18C-30 -42 -14 -58 8 -58C2 -44 -2 -28 -26 -18Z" fill="var(--quiet-ink)" /><path d="M2 -56C6 -72 22 -78 34 -72C42 -68 44 -60 42 -54C32 -46 14 -46 2 -56Z" fill="var(--quiet-paper)" /><path d="M4 -62C10 -78 28 -80 38 -70C28 -72 14 -70 4 -62ZM0 -56C12 -66 30 -66 44 -60C34 -52 16 -50 0 -56ZM42 -63L62 -60L42 -58Z" fill="var(--quiet-ink)" />
        </g>
      </g>
    </svg>
  );
}

/** O vaso inteiro na mesa, e o ouro que corre pelas emendas dele. */
function KintsugiPreview() {
  const vase = "M262 62h76c0 32-16 42-10 66 54 22 86 62 86 112 0 62-46 100-114 100s-114-38-114-100c0-50 32-90 86-112 6-24-10-34-10-66Z";
  const seams = ["M276 128 318 178 286 226 336 262 312 340", "M318 178 405 196", "M286 226 188 262", "M336 262 412 258", "M262 62 318 178"];
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice" fill="none">
      <rect width="600" height="380" fill="var(--kintsugi-table)" />
      <ellipse cx="356" cy="338" rx="168" ry="22" fill="var(--kintsugi-shade)" />
      <clipPath id="lab-kintsugi-vase">
        <path d={vase} />
      </clipPath>
      <g clipPath="url(#lab-kintsugi-vase)">
        <rect width="600" height="380" fill="#15383f" />
        <path d="M0 0H600V228q-22 40-44 0t-44 0-44 26-44-8-44 40-44-36-44 20-44-26-44 34-44-30V0Z" fill="#7fb4a6" />
        <path d="M0 0H600V196q-22 30-44 0t-44 0-44 16-44-6-44 30-44-26-44 12-44-18-44 22-44-20V0Z" fill="#a9d0c2" opacity="0.5" />
        <path d="M206 210q18-52 62-70" stroke="#fff" strokeWidth="13" strokeLinecap="round" opacity="0.5" />
        <path d="M0 316H600V380H0Z" fill="#7d5a42" />
      </g>
      {seams.map((seam, at) => (
        <path key={seam} className="lab-kintsugi-seam" pathLength="1" style={{ animationDelay: `${at * 0.35}s` }} d={seam} stroke="var(--kintsugi-gold)" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      ))}
      <path d="M478 318l44-30 34 22-22 30-44 4Z" fill="#15383f" />
      <path d="M478 318l44-30 34 22-40 8Z" fill="#7fb4a6" />
      <path d="M62 330l30-42 48 14-12 38Z" fill="#7fb4a6" />
      <path d="M62 330l66 10-4 8-58-8Z" fill="#7d5a42" />
    </svg>
  );
}

/** A janela do trem: serra, postes e luzes que passam, cada um no passo da distância dele. */
function TrainPreview() {
  const ridge = "M0 214q60-46 130-22t120-26 130 18 120-22 100 52q60-46 130-22t120-26 130 18 120-22 100 52V400H0Z";
  const lights = [22, 74, 96, 168, 214, 262, 330, 352, 418, 476, 520, 574];
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      <rect width="600" height="380" fill="var(--train-high)" />
      <rect y="110" width="600" height="160" fill="var(--train-low)" opacity="0.55" />
      <circle cx="452" cy="96" r="30" fill="#fff0cf" />
      <g className="lab-train-pass" style={{ "--pass": "34s" } as React.CSSProperties}>
        <path d={ridge} fill="var(--train-fog)" />
      </g>
      <g className="lab-train-pass" style={{ "--pass": "13s" } as React.CSSProperties}>
        <path d={ridge} transform="translate(0 56)" fill="var(--train-ink)" />
        {[0, 600].map((shift) => lights.map((x, at) => <rect key={`${shift}-${x}`} x={x + shift} y={268 + ((at * 37) % 40)} width="6" height="7" fill="var(--train-lamp)" />))}
      </g>
      <g className="lab-train-pass" style={{ "--pass": "3.2s" } as React.CSSProperties} stroke="var(--train-ink)" fill="none">
        {[0, 600].map((shift) => (
          <g key={shift} transform={`translate(${shift} 0)`}>
            <path d="M0 92q300 74 600 0M0 108q300 78 600 0" strokeWidth="2" />
            <path d="M0 70V380M-26 92h52" strokeWidth="9" />
          </g>
        ))}
      </g>
      <path d="M0 132H600" stroke="var(--train-metal)" strokeWidth="13" />
      <rect x="262" y="138" width="76" height="17" rx="8" fill="var(--train-metal)" />
      <path d="M0 0H66q16 190-22 380H0ZM600 0H534q-16 190 22 380h44Z" fill="var(--train-cloth)" />
      <path d="M18 0q10 190-8 380M42 0q12 190-16 380M582 0q-10 190 8 380M558 0q-12 190 16 380" stroke="#000" strokeWidth="5" opacity="0.18" fill="none" />
    </svg>
  );
}

/** As duas latas: o fio treme por onde a voz passa, e o papagaio espera do outro lado. */
function CansPreview() {
  const houses = [[-10, 176, 76, 0], [62, 196, 64, 1], [122, 166, 80, 2], [198, 186, 70, 3], [264, 170, 82, 4]] as const;
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      <rect width="600" height="380" fill="var(--cans-sky)" />
      <path d="M0 180q110-70 240-34t360-20v254H0z" fill="var(--cans-hill)" />
      {houses.map(([x, y, w, tone]) => (
        <g key={x}>
          <path d={`M${x - 5} ${y}l16-24h${w - 22}l16 24z`} fill="var(--cans-roof)" />
          <rect x={x} y={y} width={w} height="220" fill={`var(--cans-${tone % 3})`} />
          <path d={`M${x + 12} ${y + 18}h16v24h-16zM${x + w - 30} ${y + 18}h16v24h-16z`} fill="var(--cans-glass)" />
        </g>
      ))}
      <path d="M352 30H600V380H352z" fill="var(--cans-front)" />
      <path d="M340 22H600V40H340z" fill="var(--cans-trim)" />
      <path d="M398 66H536V232H398z" fill="var(--cans-trim)" />
      <path d="M408 76H526V224H408z" fill="var(--cans-room)" />
      <path d="M360 62h34v172h-34zM540 62h34v172h-34z" fill="var(--cans-shutter)" />
      <g className="lab-cans-parrot">
        <path d="M478 214q26 34 30 70l-20-8q-8-32-26-58z" fill="#2456a8" />
        <path d="M452 122q-22 42-4 92 14 14 34 4 26-40 10-96z" fill="#3fa34d" />
        <path d="M472 140q36 8 22 74-24-10-28-44z" fill="#1f6b3c" />
        <circle cx="470" cy="116" r="27" fill="#3fa34d" />
        <ellipse cx="458" cy="120" rx="13" ry="15" fill="#ffd23f" />
        <path d="M444 104q8-16 26-15-8 12-26 15z" fill="#3fb2d8" />
        <path d="M447 104q-24-2-24 22 0 10 5 16 4-12 20-12 6-14-1-26z" fill="#3a3540" />
        <circle cx="463" cy="111" r="6" fill="#fffdf4" />
        <circle cx="462" cy="111" r="3.5" fill="#1b1420" />
      </g>
      <g transform="rotate(-24 408 146)">
        <path d="M392 130h34v32h-34z" fill="#b9c3c9" />
        <path d="M398 130h22v32h-22z" fill="#f2a900" />
        <ellipse cx="392" cy="146" rx="6" ry="16" fill="#eef3f4" stroke="#6f7984" strokeWidth="2" />
      </g>
      <path d="M392 226H544v12H392z" fill="var(--cans-trim)" />
      <path d="M196 262 204 262 212 262 220 261 229 260 237 258 245 256 253 254 261 251 270 248 278 244 286 240 294 236 302 231 310 226 318 220 327 214 335 207 343 200 351 193 359 185 368 177 376 168 384 159 392 150" fill="none" stroke="var(--cans-string)" strokeWidth="4" />
      <path className="lab-cans-wave" d="M196.0 262.0 204.7 276.2 203.7 271.0 196.7 253.7 195.5 248.0 203.9 261.6 212.6 275.7 212.0 271.1 205.1 254.2 203.8 248.1 211.9 260.9 220.5 274.9 220.2 270.8 213.6 254.2 212.1 247.7 219.8 259.7 228.4 273.5 228.4 270.0 222.1 253.9 220.4 246.9 227.8 258.2 236.3 271.8 236.6 268.8 230.5 253.0 228.7 245.8 235.7 256.3 244.2 269.6 244.8 267.1 239.0 251.8 237.0 244.2 243.7 254.0 252.1 267.1 253.0 265.0 247.4 250.1 245.3 242.2 251.7 251.3 260.0 264.1 261.1 262.4 255.8 248.0 253.7 239.9 259.8 248.2 267.9 260.7 269.3 259.4 264.3 245.5 262.0 237.1 267.8 244.7 275.8 256.8 277.4 256.0 272.7 242.5 270.4 233.9 275.8 240.8 283.7 252.6 285.5 252.1 281.1 239.1 278.7 230.4 283.9 236.6 291.6 248.0 293.6 247.8 289.5 235.3 287.1 226.4 292.0 231.9 299.6 242.9 301.7 243.0 297.8 231.0 295.5 222.0 300.0 226.9 307.5 237.4 309.8 237.8 306.2 226.3 303.8 217.2 308.1 221.5 315.4 231.6 317.9 232.2 314.6 221.1 312.2 212.0 316.3 215.6 323.3 225.3 326.0 226.1 322.9 215.5 320.6 206.4 324.4 209.4 331.2 218.6 334.0 219.6 331.2 209.4 329.0 200.4 332.5 202.8 339.2 211.5 342.1 212.6 339.5 203.0 337.4 193.9 340.7 195.9 347.1 204.0 350.1 205.3 347.9 196.0 345.7 187.1 348.8 188.5 355.1 196.1 358.1 197.4 356.2 188.7 354.1 179.8 357.0 180.7 363.0 187.8 366.1 189.2 364.4 180.9 362.5 172.1 365.2 172.6 371.0 179.1 374.2 180.5 372.7 172.6 370.9 164.0 373.4 164.0 379.0 170.0 382.2 171.4 381.0 163.9 379.3 155.5 381.6 155.1 386.9 160.5 390.2 161.9 389.2 154.8 387.7 146.5 389.9 145.7" fill="none" stroke="#e5392b" strokeWidth="5" strokeLinejoin="round" pathLength="1000" />
      <g transform="rotate(-26 130 292)">
        <path d="M70 236H194a24 56 0 0 1 0 112H70z" fill="#b9c3c9" />
        <path d="M88 236H178a24 56 0 0 1 0 112H88z" fill="#fff4dc" />
        <path d="M88 236H100a24 56 0 0 1 0 112H88zM166 236h12a24 56 0 0 1 0 112h-12a24 56 0 0 0 0-112z" fill="#e5392b" />
        <circle cx="150" cy="292" r="21" fill="#e5392b" />
        <path d="M150 272q10 6 8 16-12-2-8-16z" fill="#2f7d3b" />
        <ellipse cx="70" cy="292" rx="24" ry="56" fill="#3a3540" stroke="#eef3f4" strokeWidth="6" />
      </g>
    </svg>
  );
}

/** O campo no escuro: cada luz no seu tempo, e o capim que aparece com elas. */
function FirefliesPreview() {
  const flies = [[300, 196, 1, 2.4, "#dcff5c"], [120, 128, 0.62, 2.9, "#ffcf52"], [214, 84, 0.46, 3.3, "#9dff7a"], [404, 92, 0.5, 2.7, "#ffa94d"], [498, 142, 0.66, 3.1, "#7dffc8"]] as const;
  const grass = Array.from({ length: 46 }, (_, at) => {
    const [x, tall, lean] = [at * 13.5 - 4, 74 + ((at * 53) % 88), ((at * 29) % 44) - 22];
    return `M${x - 5} 384Q${x + lean * 0.2} ${384 - tall * 0.6} ${x + lean} ${384 - tall}Q${x + lean * 0.3 + 4} ${384 - tall * 0.55} ${x + 6} 384Z`;
  }).join("");
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      <defs>
        {flies.map(([x, , , , tint]) => (
          <radialGradient key={x} id={`fly-${x}`}>
            <stop offset="0" stopColor="#fffde0" />
            <stop offset="0.14" stopColor={tint} />
            <stop offset="0.45" stopColor={tint} stopOpacity="0.28" />
            <stop offset="1" stopColor={tint} stopOpacity="0" />
          </radialGradient>
        ))}
      </defs>
      <rect width="600" height="380" fill="#06141c" />
      <path d="M0 214q40-54 92-34 34-46 88-20 40-40 96-6 52-44 104-4 46-36 98 6 52-26 122 22v202H0z" fill="#04100f" />
      <path d={grass} fill="#0d2a1c" />
      {flies.map(([x, y, size, pace, tint]) => (
        <g key={x} className="lab-fireflies-glow" style={{ "--pace": `${pace}s` } as React.CSSProperties}>
          <circle cx={x} cy={y} r={150 * size} fill={`url(#fly-${x})`} opacity="0.75" />
          <clipPath id={`grass-${x}`}>
            <circle cx={x} cy={y + 60 * size} r={170 * size} />
          </clipPath>
          <path d={grass} fill={tint} opacity="0.34" clipPath={`url(#grass-${x})`} />
        </g>
      ))}
      <path d="M262 384Q282 290 318 214Q302 300 284 384Z" fill="#8fb53c" />
      <g transform="translate(302 200) rotate(-26)">
        <path d="M-30 4Q-8-14 14-2L10 8Q-10 14-30 4Z" fill="#17110b" />
        <ellipse cx="15" cy="0" rx="9" ry="7.500" fill="#e9d9a0" />
        <circle cx="15" cy="0" r="3.500" fill="#c4452c" />
        <circle cx="25" cy="1" r="5" fill="#17110b" />
        <path d="M28-2q8-9 15-8M28 0q9-4 16 0" stroke="#17110b" strokeWidth="1.500" fill="none" />
        <ellipse cx="-24" cy="6" rx="9" ry="6" fill="#f4ffb0" />
      </g>
    </svg>
  );
}

/** O disco visto de cima, com um sol desenhado nele, e o braço que lê do selo à borda. */
function VinylPreview() {
  const rays = Array.from({ length: 8 }, (_, at) => {
    const [angle, far] = [(at / 8) * Math.PI * 2, at % 2 ? 150 : 122];
    return `M${(Math.cos(angle) * 96).toFixed(1)} ${(Math.sin(angle) * 96).toFixed(1)}L${(Math.cos(angle + 0.14) * far).toFixed(1)} ${(Math.sin(angle + 0.14) * far).toFixed(1)}`;
  }).join("");
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      <rect width="600" height="380" fill="var(--page)" />
      <circle cx="306" cy="200" r="176" fill="#000" opacity="0.16" />
      <circle cx="300" cy="190" r="174" fill="var(--vinyl-dark)" />
      <g transform="translate(300 190)">
        <g className="lab-vinyl-spin">
          <circle r="168" fill="var(--vinyl-disc)" />
          <g fill="none" stroke="var(--vinyl-groove)" strokeWidth="1.5">
            {[66, 82, 98, 114, 130, 146, 160].map((r) => (
              <circle key={r} r={r} />
            ))}
          </g>
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <circle r="58" stroke="var(--vinyl-drums)" strokeWidth="7" strokeDasharray="0 11.400" />
            <path d="M78 0Q88 44 52 58 30 92 0 78 -46 88 -58 52 -92 30 -78 0 -88 -46 -52 -58 -30 -92 0 -78 46 -88 58 -52 92 -30 78 0Z" stroke="var(--vinyl-bass)" strokeWidth="11" />
            <path d={rays} stroke="var(--vinyl-piano)" strokeWidth="9" />
            <path d="M-108-20A110 110 0 0 1-20-108M-116-20A118 118 0 0 1-20-116M-100-20A102 102 0 0 1-20-100" stroke="var(--vinyl-chords)" strokeWidth="3.500" />
            <circle r="158" stroke="var(--vinyl-drums)" strokeWidth="9" strokeDasharray="0 124" />
          </g>
          <circle r="42" fill="var(--vinyl-label)" />
          <path d="M-22-12h44M-14 14h28" stroke="var(--vinyl-dark)" strokeWidth="4" strokeLinecap="round" />
          <circle r="5" fill="var(--vinyl-dark)" />
        </g>
      </g>
      <g transform="translate(300 190) rotate(-35)">
        <rect x="44" y="-6" width="158" height="12" rx="6" fill="var(--vinyl-dark)" />
        {[58, 72, 86, 100, 114, 128, 142, 156].map((x, at) => (
          <circle key={x} cx={x} r={at === 2 || at === 6 ? 5 : 2.6} fill={at === 2 ? "var(--vinyl-piano)" : at === 6 ? "var(--vinyl-drums)" : "#ffe9a8"} />
        ))}
        <circle cx="202" r="13" fill="#ffe9a8" />
        <circle cx="202" r="5" fill="var(--vinyl-dark)" />
      </g>
    </svg>
  );
}

/** Uma caneca acordada olha para a pera, que dorme. */
function LivingPreview() {
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      <rect width="600" height="380" className="fill-[#8dcabd] dark:fill-[#2c2347]" />
      <path d="M60 0h130L120 190H-10ZM210 0h130L270 190H140Z" className="fill-[#fff8d8]/40 dark:fill-[#ffb25c]/15" />
      <rect y="292" width="600" height="88" className="fill-[#f6d9ae] dark:fill-[#5c3733]" />
      <ellipse cx="262" cy="332" rx="160" ry="14" opacity="0.18" />
      <ellipse cx="482" cy="330" rx="70" ry="9" opacity="0.18" />
      <path d="M352 150q88-22 88 50t-98 66" fill="none" stroke="#a92d1d" strokeWidth="30" strokeLinecap="round" />
      <path d="M118 84H362C362 230 360 290 350 308Q342 330 306 330H174Q138 330 130 308C120 290 118 230 118 84Z" fill="#dc4a34" />
      <path d="M118 84H152C152 230 156 300 176 330H174Q138 330 130 308C120 290 118 230 118 84Z" fill="#f27b64" />
      <ellipse cx="240" cy="84" rx="122" ry="20" fill="#f6836c" />
      <ellipse cx="240" cy="85" rx="108" ry="14" fill="#3a1a10" />
      <g className="lab-living-blink">
        <circle cx="192" cy="176" r="39" fill="#fffaf0" stroke="#5a150c" strokeWidth="6" />
        <circle cx="288" cy="176" r="39" fill="#fffaf0" stroke="#5a150c" strokeWidth="6" />
        <g className="lab-living-look">
          <circle cx="197" cy="179" r="21" fill="#7a4a22" />
          <circle cx="283" cy="179" r="21" fill="#7a4a22" />
          <circle cx="197" cy="179" r="11" fill="#12080a" />
          <circle cx="283" cy="179" r="11" fill="#12080a" />
          <circle cx="190" cy="171" r="6" fill="#fff" />
          <circle cx="276" cy="171" r="6" fill="#fff" />
        </g>
      </g>
      <path d="M168 124q24-16 46-4M266 120q24-12 46 4" fill="none" stroke="#5a150c" strokeWidth="9" strokeLinecap="round" />
      <path d="M190 240q50 14 100 0-8 62-50 62t-50-62Z" fill="#3a0a12" stroke="#5a150c" strokeWidth="7" strokeLinejoin="round" />
      <path d="M204 246q36 9 72 0l-3 12q-33 9-66 0Z" fill="#fff8ea" />
      <path d="M212 288q28-22 56 0-12 12-28 12t-28-12Z" fill="#e0606a" />
      <path d="M482 178c20 0 24 22 27 40 5 22 33 32 33 68 0 30-26 42-60 42s-60-12-60-42c0-36 28-46 33-68 3-18 7-40 27-40Z" fill="#bcc645" />
      <path d="M482 178q0-18 12-28" fill="none" stroke="#4b2e17" strokeWidth="6" strokeLinecap="round" />
      <path d="M448 264q14 10 28 0M490 264q14 10 28 0" fill="none" stroke="#4d5a14" strokeWidth="5" strokeLinecap="round" />
      <path d="M474 294q9 5 18 0" fill="none" stroke="#4d5a14" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

/** A mesa no escuro, acesa só pela onda do quique, e quem espera do outro lado. */
function PongPreview() {
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      <rect width="600" height="380" className="fill-[#0f4350] dark:fill-[#04060a]" />
      <g fill="none" stroke="#ffb04a" strokeLinecap="round" opacity="0.5">
        <path d="M40 346L214 176H386L560 346Z" strokeWidth="5" />
        <path d="M300 346V176" strokeWidth="3.500" />
      </g>
      <path d="M128 236H472M128 212H472" stroke="#dff6ff" strokeWidth="2.500" opacity="0.55" />
      <g fill="none" stroke="#ffb04a">
        <ellipse className="lab-pong-wave" cx="352" cy="292" rx="190" ry="62" strokeWidth="7" />
        <ellipse className="lab-pong-wave" cx="352" cy="292" rx="190" ry="62" strokeWidth="7" />
      </g>
      <circle cx="352" cy="286" r="10" fill="#fffaf0" />
      <g fill="#8fdcf8">
        <ellipse cx="268" cy="106" rx="24" ry="26" />
        <ellipse cx="332" cy="106" rx="24" ry="26" />
      </g>
      <g className="lab-pong-eyes" fill="#04060a">
        <circle cx="270" cy="112" r="12" />
        <circle cx="334" cy="112" r="12" />
      </g>
      <g fill="#dfe9ef" opacity="0.5">
        <circle cx="92" cy="84" r="7" />
        <circle cx="112" cy="84" r="7" />
        <circle cx="492" cy="62" r="8" />
        <circle cx="515" cy="62" r="8" />
        <circle cx="436" cy="118" r="6" />
        <circle cx="453" cy="118" r="6" />
      </g>
    </svg>
  );
}

/** Os dois desenhos de linha, ligados pelo sorriso. */
function CallPreview() {
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      <rect width="300" height="380" fill="var(--call-mine)" />
      <rect x="300" width="300" height="380" fill="var(--call-theirs)" />
      <g fill="none" strokeWidth="3.500" strokeLinejoin="round" strokeLinecap="round">
        <path transform="translate(34 12) scale(0.9)" stroke="var(--call-line)" d="M-77.5 389.5q50.5-1 60-2.5 9.5-1.5 14-4 4.5-3 9.5-11 5-8 9-11 4.5-3.5 22-10 17-7 36.5-12.5 19.5-6 24.5-14.5 5.5-8.5 8-21.5 2.5-13 1.5-20-1.5-7.5-6.5-21-5.5-13.5 5 0 11 13.5 24 20.5 13 6.5 19.5 8 6.5 1 14 0 7.5-1.5 12.5-5 5-4 10-11.5 4.5-7.5 7-19.5 3-11.5 1.5 2-2 13.5-4 19.5-2.5 6-10.5 20-8.5 14-7.5 18.5 1 4 7 9.5 6 5.5 11.5 8.5 5.5 3 25 7.5 20 4.5 36.5 10.5 17 6.5 23 10 5.5 3.5 10.5 11.5 5 8 9.5 11 4 3 12 4.5 8 1.5 32.5 2.5 24 .5 26 2 1.5 1.5 .5 2.5-.5 .5-8 3.5-7.5 3-17 5-9.5 1.5-17.5 1.5-8 .5-14.5-1-6.5-1.5-10-4-3.5-2-10-12-7-10-12-14.5-5-4-24-12-18.5-7.5-38.5-13-20.5-5-24.5-7.5-3.5-3-11.5-11-8-8.5-8.5-11-.5-3 .5-7.5 1-4.5 8.5-15.5 7.5-11.5 10.5-18.5 2.5-7 7-48 4.5-40.5 7-41 2.5-1 5 .5 2 1.5 13.5 13 11.5 12 15 14 3 1.5 5.5 1 2.5-1 6.5-6.5 4-5.5 6.5-6 2.5-.5 5 2 2 3 1 6.5-1 4-3.5 4.5-2 .5-4-1-2-2-2.5-5.5-1-3.5 0-9 1-5 2.5-7.5 1.5-2 5-4 3.5-2 6-2 2.5 0 4 1.5 1.5 1.5-2 2.5-3.5 1-7-2.5-3.5-3.5-4.5-7-.5-4 1-9 1.5-5 3.5-6.5 2-1.5 3.5 .5 1.5 1.5 .5 4-1 2-2.5 2-1 .5-3-1-2-1.5-3-9.5-1-7.5-.5-11.5 1-4 3-7 2.5-3 6-3.5 4 0 6.5 2.5 2.5 3 4 8 1 5 0 9-1 3.5-4 5.5-3.5 1.5-8-1-4-2.5-8-9.5-3.5-6.5-4-12 0-5 4-10 4-5 6.5-5.5 2.5 0 3 1 .5 1-1 3-1.5 2-4 3-2.5 1-7.5-.5-5-1-6.5-4.5-2-3.5-1.5-8.5 1-5 4.5-6.5 3-1 6 1.5 2.5 3 3 5.5 .5 2.5-.5 4.5-1 2.5-3.5 3-2.5 0-5-1-2-1-6.5-6-4-5-7.5-12-3-7-3.5-11 0-3.5 1-6 1.5-2.5 5-3 4-1 6.5 1.5 3 2.5 4.5 6 1.5 3.5 .5 7-.5 4-3 5-2 1-6 .5-3.5-1-8-5.5-4.5-4.5-1.5-8 2.5-3.5 0-3-2 1-6 0-3.5-.5-8.5-5-4.5-4-7-8-3-4.5-3-8.5-.5-3.5 1.5-5.5 2-1.5 4.5-2 2.5 0 6 1.5 3 2 5 6.5 2.5 4.5 1.5 7-1 2-3.5 3-2.5 1-8.5 0-6.5-1-11.5-6.5-5-5.5-5.5-9-.5-4 2-6.5 3-3 7-3.5 3.5 0 8 2.5 4.5 2 6.5 5 2 3 0 6.5-1.5 3.5-7 5-5 1-10 0-5-.5-9.5-2.5-5-2-7.5-4.5-2.5-2.5-3.5-6.5-1-3.5 .5-5.5 1-2 1 1.5-.5 3-3.5 6-3 2.5-5.5 2.5-2.5 0-6.5-2.5-4.5-3-5.5-5-1.5-2-1.5-4.5 0-2.5 4.5-5.5 4.5-2.5 9.5-2 5.5 .5 8 2.5 2.5 2.5 1.5 6-1.5 4-5 6-3.5 2-8.5 3-5.5 .5-14.5 0-9-.5-11.5-1.5-2-1-3.5-3-1.5-2-1-3 .5-1 3-2 2.5-.5 5 0 2 1 2 3.5 .5 2-3 4.5-3.5 2.5-6 2.5-2.5 0-5-2.5-2-3-1.5-6.5 0-3.5-.5 1 0 4.5-3 7.5-3 3-9.5 5-6 2-13 2.5-6.5 .5-10-.5-4-1-5-4-1-3.5 1.5-7 2-3.5 7-6 5-2.5 10-3 5.5 0 8.5 2 3 2 3 4.5 0 2.5-3 7-3.5 4.5-9 8-6 4-11 5-5.5 1-7.5 0-2.5-1-3-2-.5-1 .5-3.5 1-2.5 3-4.5 2-2 6-2.5 3.5-1 5 1 1 2 1 3.5-.5 1-4.5 6.5-4.5 5.5-10.5 8.5-6 3-11 2.5-5-1-6.5-2.5-2-2-2.5-4 0-2.5 2.5-2.5 2 .5 4 2 2 1.5 2.5 6.5 1 5-1 8.5-2.5 3-7 5.5-5 2-7.5 1-2.5-.5-2-4 0-3.5 1.5-5.5 2-2 4.5-3 2-1 4 1 1.5 1.5 1.5 4 0 2.5-2 7.5-2.5 4.5-7 9.5-4.5 5-8 6-4 1-5 .5-1-.5-1-3 .5-2.5 2-4.5 2-1.5 4.5-1.5 2.5 .5 2.5 4.5 .5 3.5-1 7-1.5 3.5-5 6-3 2.5-7 2.5-4 .5-7.5-1-3.5-1.5-5-3.5-1.5-2 0-3.5 2-1.5 5.5-.5 3.5 1.5 6.5 4 2.5 2.5 3.5 6.5 1 3.5-2 10-2.5 6-6.5 9-4 3-7.5 1.5-3-1.5-2.5-5.5 0-4 1-6 1.5-2.5 4-3.5 2-1.5 4.5-.5 2.5 .5 3 3 1 2.5 .5 10-1 8-5 15-3.5 7-6 8.5-2 1.5-4.5 1-2.5-.5-4-2.5-1.5-2-1.5-5.5 0-4 2-7.5 1.5-3.5 5-5 3.5-1.5 5.5 .5 2 1.5 3 5 1.5 4 1.5 9 0 5-1.5 7.5-1.5 2.5-6 5-4.5 2.5-7 2-2.5-.5-2.5-1.5 0-1 2-2.5 2.5-1 5-.5 2.5 .5 5.5 4.5 3.5 4 3 10.5-.5 6-2 8.5-1 2.5-3 2.5-2 0-.5-2 1.5-2 2.5-2 1 0 4 4 2.5 4.5 5 4.5 2.5 0 15.5-10.5 13.5-10.5 16-11.5 2-1 3-.5 1 .5 2 16 1.5 15.5 4 23.5 3 7.5 7.5 15.5 4.5 7.5-2.5-7.5-6.5-15.5-7.5-29.5-1-14-2-10.5-1 3.5-3 .5-2-3-1-6.5 1-3.5-1-5-2-1.5-4.5-1.5-2 0 1.5-2 4-2 5-4 1-2.5-1.5-8-2.5-5 1-5.5 3.5-.5 4-2.5 1-2-.5-3.5-1-1.5 4-3 5-2 7-5.5 1.5-4 1-7-1-3 1-1.5 2 1.5 4.5 1 3 0 2.5-2.5-.5-2.5 3.5-3.5 3.5-.5 7.5-3 4-3 4.5-7 0-4 1-2 .5 2.5 3 2.5 2.5-.5 3.5-1.5 1.5-1.5 0-4.5-1.5-3-.5-1.5 1.5 2 5.5 2.5 4 1 7.5-.5 4-1.5 6.5-4.5 2-2.5 4-.5 1.5 2.5 2.5-1 1-3.5 2-.5 1 3 4.5 4 3.5 .5 8.5-1 4.5-1.5 5 .5 0 2 3 0 3.5-2.5 5 1 1.5 3.5 3.5 5 2.5 1 4.5 1 2-.5 5-2.5 2.5-2 1 0-2 2.5-1.5 4.5 .5 2.5 3.5 1.5 3-1 4.5 3.5 1.5 5 6 5 5-.5 3 3-2 3-.5 5 1.5 1.5 3.5 1 2.5-.5 1 2.5-1.5 3-.5 5 1 2.5 4 4 3 1.5 2 4.5-1 3.5 4.5 5 5.5 1 .5 5-5 4-4 6.5 1 2 3 2.5 2.5 1-.5 3-2.5 1.5-3.5 3.5-1.5 2.5 .5 5.5 2 3.5-.5 3.5-3 .5-4.5 2.5-2 1.5-4.5 1.5-2-.5-2.5-3-1-2-1-10 0-7.5 1.5-17.5 1.5-10 .5-13.5-1.5-3-4-5-2.5-1.5-9-2-7-1-11 .5-4 1.5-4 2.5 0 .5 8.5 0 8-1 12 .5 4 1.5 6.5 6 2.5 4.5 0 8.5-2 4.5-6.5 6.5-4.5 2-1 1 3-1 1-4-2-3-4-3.5-2.5-.5-.5 1 1.5 1.5 .5 4-1 3-3 2.5-2-.5-2.5-1.5-.5-1 1.5-2.5 1.5-1.5 2.5 0 .5 2-1 1.5-2 0-1.5-1 .5-.5 2-.5 1.5 .5 1.5-1 .5-1-2.5-2.5-2.5-1.5-5-1-2.5 .5-8 7.5-5.5 7-7 7.5-1.5 1-12.5-1-10.5-2-14.5-8-3.5-6-6-7-2.5-1-3.5-1.5-1.5 0-1 .5 1 .5-1.5 3.5-2 2.5-.5 4 2 1.5 3 1.5 1-.5 2-2.5 .5-2.5-1.5-3-2-.5-2.5 1.5 0 2.5 1.5 1.5 2-1 .5-1-1.5-.5-1-2.5 1-1.5-2-2.5-2.5-.5-5.5-.5-2.5 .5-6 4-3.5 3 0 4.5 3.5 1-5.5-3.5-8.5-4.5-10-8-1.5-3.5 3-7.5 4.5-4 10-6 6-2 13-2.5 7.5 0 15.5 1.5 7.5 1.5 8 2.5 .5 1.5-.5 2-1 .5-7.5-1.5-6.5-1.5-13-1.5-7 0-.5 0 6 0 14 2 8 2.5 14.5 20 6.5 18 15 26.5 8.5 8.5 7.5 10.5-1 2.5-7.5 8-7 5.5-11.5 4-5-1.5-9-6-4.5-4 5.5 8 9.5 11.5-2.5 10.5-11.5-1.5-16.5 0-5 1.5 9.5 4 14.5 2.5 24.5-1 10.5-3.5 11.5-3 1 0 .5 .5-.5 1-4 3.5-3.5 2.5-11 5.5-7.5 3.5-22-2-14.5-5.5-14.5-4.5 0 .5 11 9.5 11 9 16 9.5 4.5 .5 10.5-3.5 6.5-4.5 10.5-11 4-6 3.5-8-.5-1.5-3.5-2-3.5 0-9.5 2-6 2-13.5 0" />
        <path transform="translate(292 8) scale(0.9)" stroke="var(--call-far)" d="M-54 389q51-1 60-2.5 9.5-1.5 14-4 4.5-3 9.5-11 5-8 10.5-11.5 5.5-4 23-10 17.5-6 41.5-11.5 24-5.5 35-13 10.5-7 12-10 1-2.5-.5-5.5-1.5-3-15-14-13.5-11-18.5-18-5.5-7-8.5-13.5-3-6-4.5-14-1-8 .5-5 2 3 3.5 13.5 1 10.5 2.5 9.5 1.5-1 2.5 4 1 5 4.5 9.5 3.5 4 2-1.5-1.5-5 3.5-9.5 5-4 6-3.5 .5 .5-3.5 8-4 7-2 10 2.5 2.5 11.5 9.5 9 7 1 1.5-8-5.5-8.5-8-.5-2.5 13-9.5 14-7.5 6.5 0-7.5 7.5-8.5 10-.5 2.5 3 5.5 3.5 2.5 13.5 7.5 10 5 1.5-1-9-6-10-8.5-1-2.5-.5-4 .5-1 2-3 2-2 2.5 1.5 .5 4 10.5 9 10 4.5 5.5-2-4.5-6.5-3.5-10 .5-4 3.5-3.5 2.5 .5 8.5 5.5 5.5 4.5 6.5 4 .5-.5 0-5-1-4 0-7 1-2.5-.5-7-1-4.5-.5-5 1-.5 3.5 2.5 3 3 3 6 .5 2.5 5-2 4-5 2.5-9.5-1.5-4.5-.5-5.5 1-1 3.5-1 3 .5 1 .5-2 0-2-1 0-1 4-4.5 4-3-.5 8-4.5 11.5-4 17.5 1 6 11 16.5 10 10.5 13.5 19.5 3.5 9 3.5 12.5 .5 4 1.5 5.5 1.5 1.5 18.5 7 17 5.5 35 13 18 7.5 22.5 10.5 4 3.5 9 11.5 5 8 8.5 10 3.5 2 12.5 4 9.5 1.5 32.5 2 23 1 25 2 2 1 1 2-.5 1-7 3.5-6 3-15 5-9.5 2-17.5 2-8 .5-14.5-.5-7-1-11.5-3.5-4.5-2.5-11.5-12.5-7-10-13-15-6.5-5-24-12.5-17.5-7-33.5-11-16.5-4.5-20-7-4-2.5-5-11-1-8.5-.5-15.5 .5-7.5-10.5-19.5-11.5-12-13-17.5-1.5-6 .5-12 2-6 9.5-19 7.5-13 11-23.5 4-10.5 6.5-12.5 3-2 4.5-6 1-3.5 1.5-10 1-7-.5-14-1-7-2.5-8.5-1.5-2-4 1-2.5 2.5-2.5 3.5 0 1 2 1 2 0 11-4 9-4 12.5-7.5 3.5-3.5 4-6 .5-2.5-4.5-14.5-5-12.5-9-18.5-3.5-5.5-10-12.5-6.5-7.5-14-13-7.5-6-16-10.5-8.5-4-17.5-7-9-2.5-18.5-3.5-9-1-18 0-9 1-17.5 3.5-8 3-14.5 6.5-7 3.5-13.5 9.5-7 5.5-12.5 13.5-6 8-10 17.5-4 9-6 21.5-2 12.5-1 15 1 2.5 6 5.5 4.5 3 12 5 7.5 1.5 11.5 1.5 4 0-1.5-2.5-5.5-2-6.5-1.5-1 .5-1.5 4.5-.5 3.5 4 15 4 11.5 8 14.5 3.5 3.5 6.5 18.5 2.5 15 .5 5.5-2-9.5-2.5-25.5-1-16-4.5-25.5-3.5-9.5-2.5-14 .5-4.5-.5-12.5-1.5-7.5-.5-10.5 1.5-3 10.5-10 9-7.5 13-9.5 4.5-2.5 3.5-3-1-.5 8.5-2.5 9.5-2 24-.5 14 1.5 20.5 4 6.5 3 20 11.5 13 8.5 21 18 8.5 9.5 10.5 9 2.5-.5 4-2 1.5-2-5.5-13-6.5-11-13.5-17-7-5.5-6.5-6.5 .5-1-16-9.5-16.5-8.5-25-10.5-9-1.5-15.5-2-6 0-18 2-12 1.5-13 2-1 .5 0 1 1.5 .5 .5 1-.5 0-5 1.5-4 1-7.5 3.5-3.5 3-2.5 3.5 1.5 .5-2 2.5-3 1.5-5.5 5-2.5 3.5-5.5 9.5-3 5.5-2.5 7.5 0 2.5-1.5 3.5-1.5 1-2.5 9.5-.5 9-2-6.5-1-15 2.5-25 3-9.5 5.5-11.5 2.5-1.5-.5 8-3.5 10-4 18.5-1 8.5 1.5 7 2.5-2 2-3-1-1-1-6 .5-4.5 2-6 1.5-1.5 1.5-5.5 0-4 2-9 1.5-5.5 4.5-10.5 3.5-4.5 7-6 3.5-1.5-1.5 9-5 10-7 11.5-2 1.5-1 3.5 1 2.5 2 2.5 1-.5 4.5-3 3-3 1.5-4-2-1-2-2.5 0-1 2.5-2.5 2-1.5 8-12 6-10.5 9-12 3.5-1 5 0 1.5 1-2.5 7.5-4 6.5-5 10-1 3.5 4 1 4.5-2.5 9.5-12 5-9.5 7.5-10.5 2-1.5 4-1 2.5 0 3.5 2 1 1.5-2.5 8-3 6.5-5.5 7.5-2.5 1.5-1 2 1 1 9 .5 8 0 10-5 2.5-4.5 2.5-9.5-.5-4.5 2-5 2-.5 4.5 .5 2 1 3 3 1.5 2 2 9.5 0 8-1 9-1 .5 4 2.5 5.5 2 7 0 2-2 1-11-.5-9.5 4-6 4.5 4 7 9 2.5 5.5 3 9 1 3 0 4-1 1 3 6 4 4.5 6.5 6.5 2.5 2 4.5 2 2 0-3.5-15-5-15.5-2-12 3.5 4 7.5 10.5 3.5 7 7.5 20 4 12.5 2.5 16-1.5 3-4 4.5-2 1.5-8.5 1.5-7 0-14-4-7-4-12.5-5.5-5.5-1.5-19.5-.5-13.5 1.5-13.5 3.5 0 2 8.5 0 8.5-2 15-1.5 7 .5 18 5.5 11 5 11.5 6 1 1.5-.5 4-1.5 2.5-12 6-10.5 4-6.5 2.5 3.5-1-.5-4-3.5-3-9-3-5.5 .5-4 2.5 1.5 2 .5 4-1.5 1.5-3.5 0-2-1.5-2-3 .5-1 2.5-.5 2 0 2.5 1.5 0 1-1.5 .5-2 0-.5-1 2-.5 2.5-3 0-2.5-2.5-2-2.5 0-5 1.5-2 1-4 4.5-1.5 3.5-4 5.5-2.5 2-12.5 4.5-10 2-9 1 1-1-3-3.5-3.5-2-8-6.5-4.5-5-7-5-2.5-.5-6 1-4 1.5-3.5 4.5 1 3 4.5 2.5 3.5 0 3-2-.5-2.5-2.5-2.5-2.5 0-2.5 1-.5 1 2 2 2 1 2-.5 0-1-1.5-1-1.5 0-3-2-1-2 .5-2 2-.5 0-.5-2 .5-4.5 3.5-2.5 3.5 1.5 4.5 3.5 1 0-.5-4-1.5-7-5.5-3.5-4-3.5-6.5 0-2 1.5-5.5 1.5-3.5 6.5-6 4.5-2 13-1.5 8.5 .5 8 2 0 2-5.5 1-5.5-1-10.5-.5-5 .5-1.5 0 4-1 11.5 1 7 1.5 11 8 3.5 7 3 16-.5 9-2.5 13-2 3.5 7 7.5 8.5 3.5 11 6 2.5 2.5 .5 7.5-1.5 5-8 7.5-6.5 2.5-14.5-3.5-7.5-6-1.5-2.5 6 3 7 6 1.5 3 4.5 5.5 3 2.5-1.5 1-4-1-12.5 1-8.5 2-5.5 2 3-.5 9 1.5 6 2.5 13 0 7-2.5 14.5-1 8 1-5-1-12.5-1.5-20.5 0-8 1.5 10.5 2 18 1 9 2.5-9 1.5-18-.5-9-2.5-12-1-3.5 1 7.5 4.5 11 3.5 24.5 1 13-2.5 14.5-2 2 1-12.5 6-14 5-20.5 2-6-2.5-11-6-5-4-2.5 1.5 3 5.5 10.5 11 7.5 5.5 11.5 5.5 4 0 7-1 3.5-1.5 10.5-8.5 7.5-7 8-9 .5-2-4-3.5-4.5-1.5-15 0-10.5 1.5-18-.5" />
        <path className="lab-call-tie" pathLength="1" d="M222 330Q262 352 300 316 346 272 322 246 304 232 300 262 296 232 278 246 254 272 300 316 340 352 380 330" stroke="var(--call-gold)" strokeWidth="6" />
      </g>
    </svg>
  );
}

/** Um dedo de cada lado do vidro, no mesmo ponto. */
function PanePreview() {
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="pane-warm">
          <stop offset="0" stopColor="#fff3c4" />
          <stop offset="0.35" stopColor="#ffb45e" stopOpacity="0.85" />
          <stop offset="1" stopColor="#ff8a3c" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="600" height="380" fill="var(--pane-mist)" />
      <g fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="22">
        <path d="M78 250q40-150 92-138 46 16-4 88-34 48 20 42 60-10 128-58" stroke="var(--pane-clear)" />
        <path d="M530 96q-44-44-84-4-34 42 8 74 34 26 74-8M322 186q30-8 54-28" stroke="var(--pane-far)" />
      </g>
      <g opacity="0.55" fill="none" stroke="var(--pane-hand)" strokeLinecap="round" strokeLinejoin="round">
        <path d="M324 192 388 290" strokeWidth="38" />
        <path d="M408 262 418 292M440 260 444 292M470 270 468 298" strokeWidth="36" />
        <path d="M366 322 400 336" strokeWidth="34" />
        <path d="M422 318 444 346" strokeWidth="92" />
        <path d="M446 350 500 470" strokeWidth="84" />
      </g>
      <circle className="lab-pane-warm" cx="318" cy="184" r="86" fill="url(#pane-warm)" />
      <path d="M0 0H600V380H0ZM26 24V356H574V24Z" fill="var(--pane-frame)" fillRule="evenodd" />
    </svg>
  );
}

/** Um canta, a grama acende nota por nota, e o outro escuta. */
function CricketsPreview() {
  const blades = Array.from({ length: 24 }, (_, at) => [14 + at * 25, 52 + ((at * 37) % 46), ((at * 53) % 30) - 15] as const);
  const cricket = (
    <>
      <path d="M-2 4 30-40 46 30M-26 8-6-34 8 32" fill="none" stroke="#17130c" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M-52-2Q-20-34 40-20 64-10 66 4 30 26-20 22-46 18-52-2Z" />
      <path d="M-40-4Q0-34 62 2" fill="none" stroke="#17130c" strokeWidth="3" opacity="0.5" />
      <circle cx="-60" cy="-12" r="25" />
      <circle cx="-68" cy="-17" r="10" fill="#fffdf2" />
      <circle cx="-71" cy="-16" r="5.500" fill="#17130c" />
      <path d="M-82 0q8 10 18 5" fill="none" stroke="#17130c" strokeWidth="3" strokeLinecap="round" />
      <path d="M-68-34q-10-46-58-54M-58-36q6-50-26-76" fill="none" stroke="#17130c" strokeWidth="3.500" strokeLinecap="round" />
    </>
  );
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMax slice">
      <rect width="600" height="380" fill="var(--crickets-sky)" />
      <circle cx="452" cy="86" r="42" fill="var(--crickets-orb)" />
      <path d="M0 232q150-64 312-26t288-14V380H0z" fill="var(--crickets-hill)" />
      <path d="M0 286q190-24 330-6t270-10V380H0z" fill="var(--crickets-field)" />
      <g transform="translate(176 262) scale(-1.120 1.120)" fill="#b9d94a">{cricket}</g>
      <g transform="translate(446 268) scale(0.980)" fill="#f2a541">{cricket}</g>
      <g fill="none" strokeWidth="9" strokeLinecap="round">
        {blades.map(([x, tall, lean], at) => (
          <path key={x} className="lab-crickets-blade" style={{ "--at": (at * 7) % 24 } as CSSProperties} d={`M${x} 384q0-${tall} ${lean} -${tall * 1.5}`} stroke="var(--crickets-blade)" />
        ))}
      </g>
    </svg>
  );
}

/** O bicho se levanta da folha, e o buraco dele fica no papel. */
function PaperPreview() {
  const shape = "M-120 0C-152-48-168-100-144-112-128-60-96-28-20-32 48-40 64-80 60-136 88-104 120-108 148-140 152-88 172-52 160-16 124 0 104 8L108 56V124L76 128 72 64 56 56 52 124H24V60H-32L-36 124H-68V56H-88V124L-120 120Z";
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      <rect width="600" height="380" fill="#178a78" />
      <path d="M0 60H600M0 130H600M0 200H600M0 270H600M0 340H600M60 0V380M130 0V380M200 0V380M270 0V380M340 0V380M410 0V380M480 0V380M550 0V380" stroke="#fff" opacity="0.16" strokeWidth="2" />
      <path d="M108 84 452 48 520 346 72 356Z" fill="#0d5c50" opacity="0.5" />
      <path d="M100 72 444 40 512 336 64 344Z" fill="#fbf8f0" />
      <g transform="translate(262 212) scale(1 .62) skewX(-8)">
        <path d={shape} fill="#d8d0c0" stroke="#c5bba8" strokeWidth="5" strokeLinejoin="round" />
      </g>
      <g className="lab-paper-pop" fill="none" strokeLinejoin="round" strokeLinecap="round">
        <path d={shape} transform="translate(330 196) scale(1.12)" stroke="#fffdf6" strokeWidth="34" fill="#fffdf6" />
        <g transform="translate(330 196) scale(1.12)">
          <path d={shape} stroke="#f08a13" strokeWidth="9" />
          <path d="M-72-26q8 32-4 60M-26-26q8 34-4 62M22-26q8 30-6 58" stroke="#e5352b" strokeWidth="9" />
          <path d="M96-68h2M138-68h2" stroke="#1d1b22" strokeWidth="14" />
          <path d="M98-34q14 14 24 0 12 14 24 0" stroke="#1d1b22" strokeWidth="8" />
        </g>
      </g>
    </svg>
  );
}

function TablePreview() {
  const waves = (x: number, y: number, size: number, ink: string, wait: string) => (
    <g stroke={ink} fill="none">
      {[0, 1].map((at) => (
        <circle key={at} className="lab-table-wave" cx={x} cy={y} r={size} strokeWidth="5" style={{ animationDelay: `calc(${wait} - ${at * 0.98}s)` }} />
      ))}
    </g>
  );
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      <defs>
        {[["a", "#ffb42e"], ["b", "#ff5a36"], ["c", "#6fe9ff"]].map(([id, ink]) => (
          <radialGradient key={id} id={`table-${id}`}>
            <stop offset=".35" stopColor={ink} stopOpacity=".75" />
            <stop offset="1" stopColor={ink} stopOpacity="0" />
          </radialGradient>
        ))}
      </defs>
      <rect width="600" height="380" fill="#3a2417" />
      <path d="M0 96H600M0 190H600M0 286H600" stroke="#24150c" strokeWidth="4" />
      <path d="M0 40q150 18 300 2t300 8M0 142q180-20 330 0t270-6M0 236q120 16 320 0t280 8M0 336q200-18 380 0t220-4" stroke="#553621" strokeWidth="3" fill="none" />
      <circle cx="236" cy="168" r="210" fill="url(#table-a)" />
      <circle cx="96" cy="292" r="120" fill="url(#table-b)" />
      <circle cx="468" cy="236" r="170" fill="url(#table-c)" />
      {waves(236, 168, 120, "#ffd68a", "0s")}
      {waves(96, 292, 60, "#ff9a80", "-.5s")}
      {waves(468, 236, 90, "#b5f4ff", "-.25s")}
      <path d="M322 172H352" stroke="#2f7f86" strokeWidth="34" strokeLinecap="round" />
      <circle cx="236" cy="168" r="90" fill="#3a8a90" />
      <circle cx="236" cy="168" r="78" fill="#a9d4d3" />
      <circle cx="238" cy="172" r="69" fill="#4a2815" />
      <ellipse cx="214" cy="146" rx="22" ry="10" fill="#fff" opacity=".22" transform="rotate(-34 214 146)" />
      <circle cx="96" cy="292" r="36" fill="#c93a2b" stroke="#8d2318" strokeWidth="7" strokeDasharray="6 5" />
      <path d="M96 270l6 15 16 1-12 10 4 16-14-9-14 9 4-16-12-10 16-1z" fill="#f6dfb8" />
      <g transform="rotate(-24 468 236)" fill="#d8ab47">
        <path fillRule="evenodd" d="M414 202a34 34 0 1 0 .1 0zM402 226a10 10 0 1 1-.1 0z" />
        <path d="M440 226H548l8 10-8 12h-8l-8-9-10 16-10-14-10 11-10-11H440z" />
      </g>
    </svg>
  );
}

/** O facho varre o mar, e só existe o que ele toca. */
function BeaconPreview() {
  const rows = Array.from({ length: 13 }, (_, at) => 196 + at * at * 1.05 + at * 3);
  const sea = rows.map((y, at) => `M0 ${y}${Array.from({ length: 12 }, (_, step) => `q${25} ${(step + at) % 2 ? -4 - at * 0.6 : 4 + at * 0.6} 50 0`).join("")}`).join("");
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      <defs>
        <clipPath id="beacon-cone">
          <path className="lab-beacon-cone" d="M432 74L90 250Q230 330 420 268z" />
        </clipPath>
        <clipPath id="beacon-pool">
          <ellipse className="lab-beacon-pool" cx="250" cy="262" rx="190" ry="62" />
        </clipPath>
      </defs>
      <rect width="600" height="380" fill="var(--page)" />
      <path d={sea} stroke="#f4e8cf" strokeWidth="1.4" opacity=".28" fill="none" />
      <g clipPath="url(#beacon-cone)">
        <path d={Array.from({ length: 15 }, (_, at) => `M432 74L${40 + at * 30} ${330 - Math.abs(at - 7) * 3}`).join("")} stroke="#ffe7ae" strokeWidth="3.5" opacity=".7" />
      </g>
      <g clipPath="url(#beacon-pool)">
        <rect y="190" width="600" height="190" fill="#3c4a4c" />
        <path d={sea} stroke="#ffe7ae" strokeWidth="5" fill="none" />
        <path d="M168 268l22-62 14 26 12-58 34 94z" fill="#0d1826" stroke="#ffe7ae" strokeWidth="3" />
        <path d="M194 222l-10 40M216 190l8 72M222 206l14 56" stroke="#ffe7ae" strokeWidth="3" />
      </g>
      <path d="M420 78h24l9 118h-42z" fill="#0d1826" stroke="#f4e8cf" strokeWidth="3" />
      <path d="M417 104h30M415 132h34M413 160h38" stroke="#f4e8cf" strokeWidth="3" />
      <circle cx="432" cy="70" r="11" fill="#fff6dc" />
      <g className="lab-beacon-boat">
        <path d="M398 318q34 26 92 0l-12 34h-64z" fill="#0d1826" stroke="#f4e8cf" strokeWidth="3.5" strokeLinejoin="round" />
        <path d="M442 314V232q40 34 44 72z" fill="#0d1826" stroke="#f4e8cf" strokeWidth="3" strokeLinejoin="round" />
        <circle cx="404" cy="310" r="5" fill="#ff9d5c" />
      </g>
    </svg>
  );
}

function FirePreview() {
  const sparks = [[150, 262, 13, "#8fd6ff"], [226, 306, 16, "#ff9fd0"], [386, 300, 15, "#9df0b4"], [452, 254, 12, "#ffd86b"], [196, 226, 9, "#c8a6ff"]] as const;
  return (
    <svg viewBox="0 0 600 380" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="fire-glow">
          <stop offset="0" stopColor="#ff9a45" stopOpacity=".75" />
          <stop offset="1" stopColor="#ff7a35" stopOpacity="0" />
        </radialGradient>
        <filter id="fire-chalk" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="4" result="grain" />
          <feDisplacementMap in="SourceGraphic" in2="grain" scale="7" result="rough" />
          <feColorMatrix in="grain" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 -5 3.6" result="tooth" />
          <feComposite in="rough" in2="tooth" operator="in" />
        </filter>
      </defs>
      <rect width="600" height="380" fill="var(--page)" />
      <g filter="url(#fire-chalk)">
        <path d={Array.from({ length: 13 }, (_, at) => `M${at * 50 - 24} 224l${22 + (at % 3) * 4}-${92 + ((at * 37) % 70)} ${24 + (at % 2) * 5} ${92 + ((at * 37) % 70)}z`).join("")} fill="#2f5b5c" />
        <path d="M0 214Q300 196 600 214V380H0z" fill="#5b3c46" />
        {[[86, 60], [150, 96], [222, 52], [380, 56], [452, 98], [520, 58]].map(([x, y]) => (
          <path key={x} d={`M${x} ${y - 9}l2.500 6.500 6.500 2.500-6.500 2.500-2.500 6.500-2.500-6.500-6.500-2.500 6.500-2.500z`} fill="#fff3dc" />
        ))}
      </g>
      <ellipse cx="300" cy="262" rx="270" ry="130" fill="url(#fire-glow)" />
      <g filter="url(#fire-chalk)">
        <path d="M244 290l96-34M256 256l100 32M300 292V250" stroke="#70402a" strokeWidth="15" strokeLinecap="round" />
        <g className="lab-fire-flame">
          <path d="M302 92Q368 168 348 236 322 284 274 272 232 246 256 178 268 196 278 190 306 150 302 92Z" fill="#e8501f" />
          <path d="M306 150Q342 198 328 242 306 270 280 258 262 236 284 196 292 210 298 204 308 182 306 150Z" fill="#ffad33" />
          <path d="M304 206Q322 232 312 252 300 262 290 250 288 232 304 206Z" fill="#fff0b8" />
        </g>
        {sparks.map(([x, y, r, hue]) => (
          <g key={hue}>
            <circle cx={x} cy={y} r={r * 2.1} fill={hue} opacity=".28" />
            <path d={`M${x} ${y - r * 1.9}q${r * 1.25} ${r * 1.5} ${r} ${r * 2.1}a${r} ${r} 0 0 1-${r * 2} 0q0-${r * 0.7} ${r}-${r * 2.1}z`} fill={hue} />
            <circle cx={x} cy={y + r * 0.3} r={r * 0.5} fill="#fffbe8" />
          </g>
        ))}
      </g>
    </svg>
  );
}

export const PREVIEWS: Record<ExperimentId, ComponentType> = { paper: PaperPreview, beacon: BeaconPreview, fire: FirePreview, table: TablePreview, call: CallPreview, pane: PanePreview, crickets: CricketsPreview, pong: PongPreview, living: LivingPreview, vinyl: VinylPreview, fireflies: FirefliesPreview, window: WindowPreview, conductor: ConductorPreview, colour: ColourPreview, liquid: LiquidPreview, breath: BreathPreview, antipode: AntipodePreview, pond: PondPreview, typing: TypingPreview, blink: BlinkPreview, slit: SlitPreview, shadows: ShadowsPreview, band: BandPreview, whistle: WhistlePreview, safe: SafePreview, sky: SkyPreview, letters: LettersPreview, floor: FloorPreview, reply: ReplyPreview, booth: BoothPreview, body: BodyPreview, oneline: OnelinePreview, torch: TorchPreview, duet: DuetPreview, faces: FacesPreview, glass: GlassPreview, domino: DominoPreview, quiet: QuietPreview, kintsugi: KintsugiPreview, train: TrainPreview, cans: CansPreview, fold: FoldPreview };
