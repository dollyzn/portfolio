"use client";

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useSense } from "@/components/lab/use-sense";
import { useStill } from "@/components/lab/use-tone";
import { EXPERIMENTS, type ExperimentId } from "@/lab/experiments";
import { advance, boxOf, holds, type Box } from "@/lab/letters/physics";
import { createLoop, onSize } from "@/lab/loop";
import { createSpeaker } from "@/lab/audio/speaker";
import { hearTilt, openTilt } from "@/lab/senses/tilt";
import { trailStore } from "@/lab/trail";
import { whenSettled } from "@/lib/morph";

/** O que cada experimento deixa: largura, altura e o desenho, em um quadro de 100 por 100. */
const THINGS: Record<ExperimentId, readonly [number, number, ReactNode]> = {
  letters: [84, 84, <g key="a"><path d="M8 92 36 8h28l28 84H68l-5-17H37l-5 17z" fill="#ffcf24" stroke="#1b1402" strokeWidth="4" strokeLinejoin="round" /><circle cx="40" cy="42" r="12" fill="#fff" stroke="#1b1402" strokeWidth="3" /><circle cx="62" cy="42" r="12" fill="#fff" stroke="#1b1402" strokeWidth="3" /><circle cx="43" cy="45" r="5" fill="#1b1402" /><circle cx="65" cy="45" r="5" fill="#1b1402" /></g>],
  window: [104, 78, <g key="b"><path d="M4 58h92L78 88H22z" fill="#f26b4e" /><path d="M50 8v50H14z" fill="#fff4e3" /><path d="M54 18v40h30z" fill="#fbc48c" /><path d="M4 58h92l-6 10H10z" fill="#a8301a" /></g>],
  shadows: [46, 104, <g key="c"><path d="M50 2q17 20 0 34Q33 22 50 2z" fill="#ffb020" /><path d="M50 16q7 9 0 17-7-8 0-17z" fill="#fff3c9" /><path d="M49 34h3v10h-3z" fill="#2a1406" /><path d="M32 44h36v50H32z" fill="#f4e5c8" /><path d="M32 44h12v24q-6 6-12 0z" fill="#fffaf0" /><path d="M20 92h60v7H20z" fill="#8a5a1c" /></g>],
  liquid: [86, 74, <g key="d"><path d="M10 62C2 32 30 10 54 14s44 24 36 50-70 30-80-2z" fill="#8d95a8" /><path d="M20 54c-3-20 16-34 34-31-20 5-28 17-29 33z" fill="#fff" /><path d="M42 82c20 4 38-4 42-22-10 10-24 14-42 22z" fill="#c9b8ff" /></g>],
  whistle: [108, 66, <g key="e" transform="translate(-4 -14) scale(0.52)"><path d="M150 104Q104 46 44 40q46 30 66 68zM112 106Q70 98 20 74q34 30 58 36-32 6-62 24 52 2 100-18zM196 108q-24-20-62-12-24 4-32 14 44 26 94-2z" fill="#2a37b8" /><path d="M194 110q-18 14-32 8 12-10 32-8z" fill="#ff5327" /></g>],
  sky: [104, 70, <g key="f"><circle cx="50" cy="50" r="27" fill="#f5c55f" /><path d="M24 44q26 8 52-2M23 54q28 10 54 0" stroke="#d99a32" strokeWidth="4" fill="none" /><path d="M24 58C4 72 0 78 6 80c14 4 80-28 88-44 2-6-6-6-20-2" fill="none" stroke="#0f5fc4" strokeWidth="6" strokeLinecap="round" /></g>],
  blink: [98, 58, <g key="g"><path d="M4 50Q50 2 96 50 50 98 4 50z" fill="#f3efe4" stroke="#3b4148" strokeWidth="5" /><circle cx="50" cy="50" r="22" fill="#e09a2b" /><circle cx="50" cy="50" r="10" fill="#1c2024" /><circle cx="57" cy="43" r="5" fill="#fff" /></g>],
  band: [84, 84, <g key="h"><circle cx="50" cy="50" r="44" fill="#ff3d8b" /><circle cx="35" cy="38" r="6" fill="#111" /><circle cx="65" cy="38" r="6" fill="#111" /><ellipse cx="50" cy="66" rx="17" ry="18" fill="#111" /><path d="M38 76q12-9 24 0-12 14-24 0z" fill="#ffd400" /></g>],
  typing: [74, 74, <g key="i"><circle cx="50" cy="52" r="45" fill="#0f1210" /><circle cx="50" cy="48" r="42" fill="none" stroke="#c9c2ae" strokeWidth="6" /><path d="M36 66V32h7l15 21V32h7v34h-7L43 45v21z" fill="#c6ff3a" /></g>],
  antipode: [86, 86, <g key="j"><circle cx="50" cy="50" r="44" fill="#1c3fd6" /><path d="M30 14q18-2 22 10t-10 16-6 16-20-2-8-22 22-18zM60 52q16-6 24 4t-8 24-18 2-6-20 8-10z" fill="#eaf0ff" /><path d="M50 2v96" stroke="#ff4a1c" strokeWidth="4" strokeDasharray="7 6" /></g>],
  pond: [108, 56, <g key="k"><path d="M4 50Q34 14 70 42q16-18 28-18-8 14-8 26t8 26q-14 0-28-18Q34 86 4 50z" fill="#fffaf0" /><path d="M24 34q14-10 24 0t-4 20-22-4-2-14zM60 40q12 0 14 10T60 64q-8-10 0-24z" fill="#e2391b" /><circle cx="16" cy="47" r="3" fill="#111" /></g>],
  conductor: [116, 34, <g key="l"><path d="M34 47 98 50l-64 5z" fill="#fff" stroke="#d8cbb2" strokeWidth="1.5" /><path d="M4 50q2-14 16-12t18 12-16 13S6 62 4 50z" fill="#8e1b22" /><path d="M12 45q4-4 10-3" stroke="#e58a8f" strokeWidth="3" fill="none" strokeLinecap="round" /></g>],
  slit: [58, 98, <g key="m"><path d="M26 10h48q0 26-20 40 20 14 20 40H26q0-26 20-40Q26 36 26 10z" fill="#fff6c2" stroke="#26231a" strokeWidth="4" /><path d="M34 28h32q-4 12-16 20-12-8-16-20zM32 88q4-16 18-22 14 6 18 22z" fill="#e8b500" /><path d="M18 2h64v10H18zM18 88h64v10H18z" fill="#26231a" /></g>],
  safe: [92, 76, <g key="n"><path d="M10 8l24 20q16-6 32 0L90 8q6 26 0 46Q80 92 50 92T10 54Q4 34 10 8z" fill="#17181a" /><ellipse cx="33" cy="52" rx="10" ry="11" fill="#e9c75a" /><ellipse cx="67" cy="52" rx="10" ry="11" fill="#e9c75a" /><path d="M31 43h4v18h-4zM65 43h4v18h-4z" fill="#17181a" /><path d="M45 68h10l-5 6z" fill="#d88" /></g>],
  breath: [66, 108, <g key="o"><path d="M50 44q8 30-4 54" stroke="#6b8f4e" strokeWidth="5" fill="none" strokeLinecap="round" />{Array.from({ length: 16 }, (_, at) => { const [x, y] = [Math.cos((at / 8) * Math.PI), Math.sin((at / 8) * Math.PI)]; return <g key={at}><path d={`M50 34L${(50 + x * 26).toFixed(1)} ${(34 + y * 26).toFixed(1)}`} stroke="#c8d3c0" strokeWidth="2" /><circle cx={(50 + x * 28).toFixed(1)} cy={(34 + y * 28).toFixed(1)} r="5" fill="#fff" stroke="#c8d3c0" strokeWidth="1" /></g>; })}<circle cx="50" cy="34" r="6" fill="#8a6b3a" /></g>],
  colour: [88, 88, <g key="p">{["#e4572e", "#f3a712", "#3a7d5d", "#2e5eaa"].map((ink, at) => <path key={ink} d="M40 14h22q4 0 4 4v72q0 6-6 6H42q-6 0-6-6V18q0-4 4-4z" fill={ink} transform={`rotate(${at * 21 - 36} 51 88)`} />)}<circle cx="51" cy="86" r="4" fill="#fff" /></g>],
  floor: [80, 80, <g key="q"><circle cx="50" cy="52" r="40" fill="#fff1d0" stroke="#7a2415" strokeWidth="3" /><path d="M12 40q38 12 76 0M10 58q40 14 80 0M18 76q32 10 64 0M34 16q-12 36 0 73M66 16q12 36 0 73M50 12v80" fill="none" stroke="#c9713f" strokeWidth="2.500" /><path d="M46 4h8v10h-8z" fill="#7a2415" /></g>],
  reply: [104, 58, <g key="r" strokeLinecap="round" fill="none"><path d="M6 66H16C28 66 26 36 38 36H50" stroke="#24123a" strokeWidth="9" /><path d="M50 36C62 36 60 60 72 60C84 60 82 30 94 30" stroke="#cf3f12" strokeWidth="9" /><circle cx="6" cy="66" r="4" fill="#24123a" stroke="#24123a" strokeWidth="6" /><circle cx="94" cy="30" r="4" fill="#cf3f12" stroke="#cf3f12" strokeWidth="6" /></g>],
  booth: [84, 84, <g key="s"><circle cx="50" cy="50" r="46" fill="#2b1710" /><g fill="none" strokeWidth="6" strokeLinecap="round"><circle cx="50" cy="50" r="38" stroke="#e8a92c" strokeDasharray="10 20" /><circle cx="50" cy="50" r="28" stroke="#d9593a" strokeDasharray="18 11" /><circle cx="50" cy="50" r="19" stroke="#6fa9bd" strokeDasharray="8 12" /></g><circle cx="50" cy="50" r="10" fill="#fff6e3" /><circle cx="50" cy="50" r="2.5" fill="#2b1710" /></g>],
  body: [70, 100, <g key="s" strokeLinecap="round" strokeLinejoin="round">{[["#ffc94d", 12], ["#ff8a1f", 6], ["#e8420c", 0]].map(([ink, x]) => <g key={ink} transform={`translate(${x} 0)`} stroke={ink as string} fill={ink as string}><circle cx="44" cy="13" r="7" stroke="none" /><path d="M35 30L20 22 12 6M53 30l15 4 8-16" strokeWidth="7" fill="none" /><path d="M36 30h16l-4 18 3 12H37l3-12z" strokeWidth="6" /><path d="M40 60L28 76l6 18M48 60l14 14-2 20" strokeWidth="9" fill="none" /></g>)}</g>],
  oneline: [78, 92, <g key="s"><path d="M6 2h88v96H6z" fill="#f7f4ea" /><path d="M6 22h88M6 40h88M6 58h88M6 76h88" stroke="#d5e0ea" /><path d="M18.1 51.9 18.5 55.9 18.8 59.9 19.1 63.8 20.1 67.7 21.4 71.5 23.0 75.1 24.8 78.7 26.9 82.1 29.2 85.4 31.9 88.3 34.9 91.0 38.2 93.3 41.4 95.6 45.0 97.4 48.9 98.5 52.8 98.7 56.8 98.2 60.6 97.0 63.8 94.6 66.3 91.5 68.5 88.1 70.2 84.5 71.4 80.7 72.3 76.8 73.2 72.9 74.0 69.0 74.6 65.1 75.0 61.1 75.1 57.1 75.5 53.1 75.9 49.1 76.3 45.1 77.0 41.2 77.4 37.2 77.3 33.2 74.9 30.3 73.6 26.7 75.9 23.7 79.7 24.1 81.3 27.6 79.3 30.8 75.4 30.7 73.9 27.3 76.0 23.9 73.6 21.3 71.8 17.8 73.2 14.2 76.8 12.8 80.3 14.5 81.3 18.3 79.3 21.6 75.4 22.2 72.4 19.8 73.3 16.1 73.0 13.0 71.4 9.7 74.4 7.7 76.8 10.5 74.3 13.2 71.7 10.9 71.7 7.2 67.8 7.5 64.8 5.0 64.8 1.1 67.7 -1.4 71.5 -0.8 73.5 2.6 72.3 6.2 68.7 7.6 66.6 4.9 66.4 1.7 63.0 3.5 59.5 1.9 58.8 -1.9 61.5 -4.7 65.3 -4.0 67.0 -0.6 65.2 2.8 61.6 2.5 59.1 -0.6 56.1 0.1 52.4 -0.0 51.9 -3.7 55.4 -4.9 57.2 -1.7 54.4 -0.2 51.6 -3.0 49.5 -0.7 46.3 1.6 42.5 1.0 40.3 -2.2 41.0 -6.0 44.2 -8.2 48.0 -7.4 50.1 -4.1 49.2 -0.3 45.8 1.0 42.0 -0.3 39.5 2.5 35.8 3.2 33.7 0.1 35.6 -3.2 39.3 -2.7 40.5 0.9 37.6 3.3 33.7 3.7 31.9 7.1 28.4 8.4 25.8 5.6 27.4 2.2 31.1 2.3 32.6 5.8 29.6 7.9 28.3 10.3 28.1 14.1 25.2 16.7 21.3 16.5 18.7 13.5 19.1 9.6 22.1 7.2 25.9 7.5 28.4 10.6 27.8 14.4 24.6 16.8 21.6 19.2 23.0 22.8 20.4 25.5 17.3 23.5 18.6 20.0 22.2 20.6 21.4 23.9 18.2 26.3 21.1 28.4 22.1 32.1 19.7 35.1 15.9 34.8 14.0 31.4 15.7 28.0 19.5 27.4 21.7 30.3 20.8 34.2 19.7 38.1 18.6 41.9 20.1 41.5 22.6 38.3 25.1 35.2 27.9 32.4 31.2 30.2 35.0 28.9 39.0 28.5 43.0 28.6 47.0 29.0 47.4 32.5 46.3 36.3 45.0 40.1 41.5 39.9 37.5 39.8 33.7 40.9 36.8 42.6 40.8 42.9 43.0 41.6 39.1 41.9 38.5 41.3 42.1 41.9 46.0 41.1 49.8 39.7 53.5 38.3 56.6 35.9 59.2 32.8 62.0 30.0 65.9 29.5 69.9 29.9 73.7 31.1 76.0 34.2 74.8 37.9 72.5 41.1 69.1 43.2 65.1 43.2 63.7 41.0 67.6 40.4 70.8 41.8 66.9 41.6 67.4 42.2 63.6 41.7 59.6 41.7 56.2 42.7 56.8 46.6 57.5 50.6 58.0 54.5 60.4 57.4 63.0 59.8 60.5 62.8 56.8 64.4 52.9 63.9 49.2 62.4 48.0 60.3 50.6 63.1 54.4 64.4 56.1 67.6 57.5 70.7 61.4 69.9 65.2 70.8 61.9 71.6 58.1 72.8 54.2 73.4 50.2 72.7 46.3 71.9 42.4 72.4 44.5 75.3 47.7 77.7 51.2 79.7 55.1 80.6 58.9 79.6 62.0 77.2 64.6 74.1 64.6 74.0 62.1 77.1 58.9 79.5" fill="none" stroke="#1d3fbb" strokeWidth="1.800" strokeLinejoin="round" /></g>],
  fold: [84, 66, <g key="s"><g fill="#dd4f24" stroke="#7d2a10" strokeWidth="1" strokeLinejoin="round"><path d="M50.0 78.0L50.0 78.0L73.6 20.6L87.1 53.1z" /><path d="M87.1 53.1L73.6 20.6L50.0 78.0L50.0 78.0z" /><path d="M12.9 53.1L26.4 20.6L50.0 78.0z" /><path d="M26.4 20.6L12.9 53.1L50.0 78.0z" /><path d="M50.0 63.1L26.4 39.6L73.6 39.6z" /><path d="M26.4 39.6L50.0 63.1L73.6 39.6z" /><path d="M12.9 53.1L26.4 39.6L73.6 39.6L87.1 53.1L50.0 78.0z" /><path d="M26.4 39.6L12.9 53.1L50.0 78.0L87.1 53.1L73.6 39.6z" /></g><g fill="#1d1712"><circle cx="38" cy="53" r="3.400" /><circle cx="62" cy="53" r="3.400" /><circle cx="50" cy="74" r="2.800" /></g></g>],
  torch: [70, 92, <g key="t"><path d="M28 30C22 52 24 66 40 72h18c14-4 20-16 18-32l16-8-18-4C70 12 54 6 42 14 34 18 30 24 28 30z" fill="#8a5a2b" /><path d="M30 44C22 52 10 58 2 60q12 8 34 4z" fill="#5f3c1a" /><path d="M36 42q20-8 28 8-10 16-28 12z" fill="#a97338" /><circle cx="62" cy="27" r="4" fill="#ffdf9a" /><path d="M46 72v12M56 72v12" stroke="#5f3c1a" strokeWidth="4" /><path d="M24 84h54v12H24z" fill="#d3a24a" /></g>],
  duet: [84, 62, <g key="d"><rect x="8" y="19" width="84" height="62" rx="7" fill="#0c4b3b" /><path d="M14 50h72" stroke="#ffaac4" strokeWidth="2" /><path d="M14 24h10.800v21H14zM26.400 24h10.800v21H26.400zM38.800 24h10.800v21H38.800zM51.200 24H62v21H51.200zM63.600 24h10.800v21H63.600zM76 24h10v21H76z" fill="#ffe08a" /><path d="M14 55h16.800v21H14zM32.400 55h16.800v21H32.400zM50.800 55h16.800v21H50.800zM69.200 55H86v21H69.200z" fill="#fff6ee" /></g>],
  faces: [78, 88, <g key="f"><path d="M30 24C20 10 16 6 20 2M70 24C80 10 84 6 80 2" stroke="#8350f2" strokeWidth="9" strokeLinecap="round" fill="none" /><circle cx="20" cy="3" r="7" fill="#ff5f7e" /><circle cx="80" cy="3" r="7" fill="#ff5f7e" /><path d="M50 14c26 0 38 15 38 36 0 27-14 44-38 44S12 77 12 50c0-21 12-36 38-36Z" fill="#8350f2" /><path d="M26 30l18-2M56 28l18 2" stroke="#2c0f63" strokeWidth="6" strokeLinecap="round" /><circle cx="36" cy="44" r="9" fill="#fff" /><circle cx="64" cy="44" r="9" fill="#fff" /><circle cx="38" cy="45" r="4.500" fill="#140a22" /><circle cx="62" cy="45" r="4.500" fill="#140a22" /><ellipse cx="50" cy="72" rx="14" ry="12" fill="#33051a" /><ellipse cx="50" cy="79" rx="8" ry="4.500" fill="#ff7d8f" /></g>],
  glass: [78, 88, <g key="n"><rect x="11" y="6" width="78" height="88" rx="7" fill="#f4f1ea" /><rect x="18" y="13" width="64" height="74" rx="3" fill="#33406e" /><circle cx="34" cy="62" r="9" fill="#ffb347" opacity="0.8" /><circle cx="62" cy="68" r="11" fill="#ff5d6c" opacity="0.7" /><circle cx="68" cy="36" r="7" fill="#5ad1ff" opacity="0.8" /><rect x="18" y="13" width="64" height="74" rx="3" fill="#c3cbe0" opacity="0.72" /><path d="M39 36v11M61 36v11M34 58q16 17 32 0M62 62v14" stroke="#33406e" strokeWidth="5.500" strokeLinecap="round" fill="none" /></g>],
  domino: [84, 78, <g key="n"><rect x="14" y="26" width="26" height="50" rx="5" fill="#d9c8a0" transform="rotate(-26 27 51)" /><g transform="translate(46 18)"><rect width="34" height="66" rx="6" fill="#fff4dc" /><path d="M6 33h22" stroke="#241512" strokeWidth="2.5" strokeLinecap="round" /><circle cx="10" cy="10" r="3.2" fill="#241512" /><circle cx="17" cy="16.500" r="3.2" fill="#241512" /><circle cx="24" cy="23" r="3.2" fill="#241512" /><circle cx="10" cy="43" r="3.2" fill="#241512" /><circle cx="24" cy="56" r="3.2" fill="#241512" /></g></g>],
  quiet: [104, 76, <g key="n" transform="translate(48 88)"><path d="M-20 -30L-62 2L-50 8L-12 -14Z" fill="#16302c" /><path d="M-24 -22C-26 -44 -8 -58 12 -60C30 -62 40 -50 36 -38C34 -18 20 -6 2 -6C-12 -6 -22 -12 -24 -22Z" fill="#eda92a" /><path d="M-26 -18C-30 -42 -14 -58 8 -58C2 -44 -2 -28 -26 -18Z" fill="#16302c" /><path d="M2 -56C6 -72 22 -78 34 -72C42 -68 44 -60 42 -54C32 -46 14 -46 2 -56Z" fill="#fbf4e2" /><path d="M4 -62C10 -78 28 -80 38 -70C28 -72 14 -70 4 -62ZM0 -56C12 -66 30 -66 44 -60C34 -52 16 -50 0 -56ZM42 -63L62 -60L42 -58Z" fill="#16302c" /><path d="M-4 -8L-5 2M6 -8L6 2" stroke="#16302c" strokeWidth="2.500" strokeLinecap="round" /></g>],
  kintsugi: [72, 92, <g key="k"><path d="M38 6h24c0 12-4 14-2 22 16 8 26 20 26 36 0 18-14 30-36 30S14 82 14 64c0-16 10-28 26-36 2-8-2-10-2-22Z" fill="#15383f" /><path d="M38 6h24c0 12-4 14-2 22 16 8 26 20 26 36q-9 8-15-2-8 12-17-4-9 14-18 2-10 8-22 2c2-14 12-24 26-32 2-8-2-10-2-22Z" fill="#7fb4a6" /><path d="M41 28l12 17-10 15 16 12-5 22M53 45l28 4M43 60L15 70" fill="none" stroke="#f2b632" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></g>],
  train: [96, 74, <g key="t"><rect x="4" y="12" width="92" height="76" rx="12" fill="#8f5230" /><rect x="13" y="21" width="74" height="58" rx="7" fill="#1c3566" /><circle cx="68" cy="36" r="7" fill="#ffe7b0" /><path d="M13 62q14-14 28-4t24-6 22 4v16q0 7-7 7H20q-7 0-7-7Z" fill="#03050d" /><path d="M22 66h4v5h-4zM34 65h4v5h-4zM58 64h4v5h-4zM70 66h4v5h-4z" fill="#ffb95e" /><path d="M13 42h74" stroke="#e9cf9d" strokeWidth="5" /><path d="M13 28q0-7 7-7h6q2 28-5 58h-1q-7 0-7-7Z" fill="#8e2430" /></g>],
  fireflies: [96, 60, <g key="v"><ellipse cx="22" cy="56" rx="22" ry="17" fill="#dcff5c" opacity="0.5" /><path d="M8 54Q34 22 68 42L62 60Q34 72 8 54Z" fill="#17110b" /><path d="M14 52Q38 30 64 44" stroke="#d8b65a" strokeWidth="2.5" fill="none" /><ellipse cx="18" cy="58" rx="12" ry="8" fill="#dcff5c" /><ellipse cx="70" cy="50" rx="13" ry="11" fill="#e9d9a0" /><circle cx="70" cy="50" r="5.5" fill="#c4452c" /><circle cx="84" cy="52" r="7" fill="#17110b" /><path d="M88 47q8-12 11-9M89 51q8-4 10 0" stroke="#17110b" strokeWidth="2.5" fill="none" strokeLinecap="round" /></g>],
  vinyl: [88, 88, <g key="v"><circle cx="50" cy="50" r="46" fill="#24122b" /><circle cx="50" cy="50" r="43" fill="#fff8e6" /><g fill="none" strokeLinecap="round"><circle cx="50" cy="50" r="36" stroke="#e3342f" strokeWidth="5" strokeDasharray="0 9.4" /><path d="M50 22Q62 30 70 30 70 42 78 50 70 60 70 70 58 70 50 78 40 70 30 70 30 58 22 50 30 40 30 30 42 30 50 22Z" stroke="#2346e0" strokeWidth="6" strokeLinejoin="round" /></g><circle cx="50" cy="50" r="13" fill="#ff5a36" /><circle cx="50" cy="50" r="3" fill="#24122b" /></g>],
  living: [92, 88, <g key="l"><path d="M70 36q24-4 22 16T68 74" fill="none" stroke="#a92d1d" strokeWidth="8" strokeLinecap="round" /><path d="M14 18H74C74 62 73 80 70 86Q67 92 58 92H30Q21 92 18 86C15 80 14 62 14 18Z" fill="#dc4a34" /><ellipse cx="44" cy="18" rx="30" ry="6" fill="#3a1a10" stroke="#f6836c" strokeWidth="3" /><circle cx="33" cy="45" r="10" fill="#fffaf0" stroke="#5a150c" strokeWidth="2" /><circle cx="56" cy="45" r="10" fill="#fffaf0" stroke="#5a150c" strokeWidth="2" /><circle cx="35" cy="46" r="4.500" fill="#12080a" /><circle cx="54" cy="46" r="4.500" fill="#12080a" /><path d="M32 64q12 6 24 0-2 15-12 15T32 64Z" fill="#3a0a12" stroke="#5a150c" strokeWidth="2" /></g>],
  pong: [84, 92, <g key="o"><path d="M44 58 32 90q-3 7 4 8h6q6 0 7-6l6-32z" fill="#c98b4a" /><circle cx="50" cy="38" r="31" fill="#1c2730" /><circle cx="50" cy="38" r="27" fill="#d9472f" /><path d="M27 52q22 16 44 4" fill="none" stroke="#1c2730" strokeWidth="4" /><circle cx="84" cy="70" r="9" fill="#fff8e8" stroke="#1c2730" strokeWidth="2.500" /></g>],
  call: [92, 84, <g key="c"><path d="M8 12h76v60H46L30 88V72H8z" fill="#ffd6c9" stroke="#951c33" strokeWidth="4" strokeLinejoin="round" /><path d="M20 58q-2-32 16-34 20 0 18 24-2 14-14 12-12-4-8-16 4-8 10-2M42 38q-8-2-8 4M50 54q14 10 24-8" fill="none" stroke="#951c33" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /><circle cx="72" cy="32" r="5" fill="#d9730d" /></g>],
  pane: [86, 92, <g key="p"><path d="M6 6h74v82H6z" fill="#8a4f35" /><path d="M14 14h58v66H14z" fill="#dfe9ee" /><path d="M25 42q5-15 14-4 9-12 14 2 3 14-14 27-17-12-14-25z" fill="none" stroke="#54869c" strokeWidth="6" strokeLinejoin="round" /><circle cx="53" cy="36" r="11" fill="#ffb45e" opacity="0.8" /><circle cx="53" cy="36" r="5" fill="#fff3c4" /></g>],
  paper: [100, 84, <g key="p" strokeLinejoin="round" strokeLinecap="round" fill="none"><path d="M20 50C12 38 8 25 14 22 18 35 26 43 45 42 62 40 66 30 65 16 72 24 80 23 87 15 88 28 93 37 90 46 81 50 76 52V80H66V66H56V80H46V66H36V80H26V64Z" stroke="#fffdf6" strokeWidth="13" fill="#fffdf6" /><path d="M20 50C12 38 8 25 14 22 18 35 26 43 45 42 62 40 66 30 65 16 72 24 80 23 87 15 88 28 93 37 90 46 81 50 76 52V80H66V66H56V80H46V66H36V80H26V64Z" stroke="#f08a13" strokeWidth="4" /><path d="M74 33h.5M84 33h.5" stroke="#1d1b22" strokeWidth="5" /><path d="M36 46v14M48 46v14" stroke="#e5352b" strokeWidth="4" /></g>],
  beacon: [62, 100, <g key="t"><path d="M20 34H42L48 92H14z" fill="#f4e8cf" /><path d="M18.600 48L43.400 48L44.800 62L17.200 62zM15.800 76L46.200 76L47.600 90L14.400 90z" fill="#16283f" /><path d="M17 34h28v-5H17z" fill="#16283f" /><path d="M22 29V15h18v14z" fill="#ffe7ae" /><path d="M31 3L43 15H19z" fill="#c2411c" /><path d="M6 97q7-7 14 0t14 0 14 0 10-2" stroke="#16283f" strokeWidth="4" fill="none" strokeLinecap="round" /></g>],
  fire: [92, 78, <g key="f"><path d="M12 66L78 48M14 48L80 66" stroke="#4a2415" strokeWidth="14" strokeLinecap="round" /><path d="M12 66L78 48M14 48L80 66" stroke="#9a5a34" strokeWidth="6" strokeLinecap="round" /><path d="M46 2Q72 30 64 50 46 64 28 50 20 36 34 22 36 32 42 30 48 18 46 2Z" fill="#e8501f" /><path d="M46 24Q60 40 54 52 46 58 38 52 34 42 46 24Z" fill="#ffcf5c" /></g>],
  table: [100, 84, <g key="t" fill="none" strokeLinecap="round"><path d="M70 44H88" stroke="#2f7f86" strokeWidth="13" /><circle cx="44" cy="44" r="33" fill="#3a8a90" /><circle cx="44" cy="44" r="28" fill="#a9d4d3" /><circle cx="45" cy="45" r="24.5" fill="#4a2815" /><path d="M45 33a12 12 0 1 0 12 12M45 23a22 22 0 1 0 22 22" stroke="#ffb42e" strokeWidth="2.5" /></g>],
  crickets: [104, 70, <g key="g"><path d="M48 40 66 10 78 60M34 42 46 14 54 62" fill="none" stroke="#2c2413" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /><path d="M20 36Q40 16 80 24 98 32 98 40 74 54 42 52 24 50 20 36Z" fill="#b9d94a" /><path d="M28 34Q56 18 92 38" fill="none" stroke="#2c2413" strokeWidth="2.5" opacity="0.5" /><circle cx="18" cy="32" r="15" fill="#b9d94a" /><circle cx="13" cy="29" r="6" fill="#fffdf2" /><circle cx="11" cy="30" r="3.500" fill="#2c2413" /><path d="M14 18Q10 4 2 4M20 17Q24 4 16-2" fill="none" stroke="#2c2413" strokeWidth="2.5" strokeLinecap="round" /></g>],
  cans: [104, 62, <g key="c"><path d="M34 56Q52 74 68 52" fill="none" stroke="#fffdf2" strokeWidth="3.5" /><g transform="rotate(-14 22 52)"><path d="M4 32h32v42H4z" fill="#b9c3c9" /><path d="M4 39h32v28H4z" fill="#e5392b" /><circle cx="20" cy="53" r="8" fill="#fff4dc" /><ellipse cx="20" cy="32" rx="16" ry="5" fill="#3a3540" stroke="#eef3f4" strokeWidth="2.5" /></g><g transform="rotate(12 80 46)"><path d="M66 28h28v38H66z" fill="#b9c3c9" /><path d="M66 34h28v26H66z" fill="#ffc21f" /><circle cx="80" cy="47" r="7" fill="#2f8d46" /><ellipse cx="80" cy="28" rx="14" ry="4.500" fill="#3a3540" stroke="#eef3f4" strokeWidth="2.5" /></g></g>],
};
const NOTES = [0, 2, 4, 7, 9, 12, 14, 16];

/** A caixa que só aparece para quem mexeu em bastante coisa. Dá para sacudir, jogar e esvaziar. */
const PULL = 2200;
/** Quanto o tranco do aparelho pesa a mais do que a inclinação dele. */
const JOLT = 1.7;
/** Acima desta força, em m/s², a sacudida joga as coisas para o alto, uma vez a cada tantos segundos. */
const HARD = 7;
const BEAT = 0.16;
/** Da tampa começar a abrir até as coisas pularem, e o tempo de fechar tudo, em ms. */
const HOP = 780;
const SHUT = 950;
/** No iPhone o movimento só chega depois de um sim; nos outros celulares, chega sozinho. */
const canAsk = () => typeof DeviceMotionEvent !== "undefined" && "requestPermission" in DeviceMotionEvent;

export default function Keepsakes({ used, titles, quick }: { used: readonly ExperimentId[]; titles: Record<ExperimentId, string>; /** Já aberta, sem apresentação: quem volta de um experimento está olhando para outro lugar. */ quick: boolean }) {
  const t = useTranslations("lab.gallery.box");
  const host = useRef<HTMLDivElement>(null);
  const still = useStill();
  const box = useRef<HTMLElement>(null);
  const [phase, setPhase] = useState<"shut" | "open" | "closing">(quick || still ? "open" : "shut");
  const [seen, setSeen] = useState(false);
  const [phone] = useState(() => matchMedia("(pointer: coarse)").matches);
  const asking = useRef(false);
  const motion = useSense((opening) => (asking.current ? openTilt : hearTilt)(opening));
  const felt = useRef(motion.read);
  useEffect(() => void (felt.current = motion.read));
  const [last, setLast] = useState<ExperimentId | null>(null);
  const world = useRef<{ press(x: number, y: number): void; move(x: number, y: number): void; release(): ExperimentId | null; shake(): void; hop(): void } | null>(null);
  const whole = used.length === EXPERIMENTS.length;
  const key = used.join();

  useEffect(() => {
    const node = host.current!;
    const ids = key.split(",") as ExperimentId[];
    const speaker = createSpeaker(0.5);
    let [width, height, fit] = [1, 1, 1];
    let boxes: (Box & { id: ExperimentId; node: HTMLElement; note: number })[] = [];
    let struck = 0;
    let tossed = 0;
    let settled = false;
    const ring = (note: number, loud: number) => {
      const sound = speaker.now;
      if (!sound || sound.audio.currentTime - struck < 0.04) return;
      const at = (struck = sound.audio.currentTime);
      const gain = sound.audio.createGain();
      gain.gain.setValueAtTime(loud, at);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
      const voice = sound.audio.createOscillator();
      voice.type = "triangle";
      voice.frequency.value = 262 * 2 ** (NOTES[note % NOTES.length] / 12);
      voice.connect(gain).connect(sound.out);
      voice.start(at);
      voice.stop(at + 0.5);
    };
    const step = (seconds: number) => advance(boxes, { left: 0, right: width, floor: height }, PULL, seconds, (box, speed) => ring((box as (typeof boxes)[number]).note, Math.min(0.3, speed / 3200)));
    const place = () => boxes.forEach(({ x, y, hw, hh, angle, node: thing }) => (thing.style.transform = `translate(${x - hw}px, ${y - hh}px) rotate(${angle}rad)`));
    const unsize = onSize(node, (w, h) => {
      const before = width;
      [width, height] = [w, h];
      fit = Math.min(1, Math.max(0.6, w / 900));
      if (boxes.length) boxes.forEach((box) => (box.x *= w / before));
      else
        boxes = ids.map((id, at) => {
          const [wide, tall] = THINGS[id];
          const thing = node.children[at] as HTMLElement;
          return { ...boxOf(w * (0.08 + (0.84 * ((at * 7) % ids.length)) / ids.length), -20 - at * 46, (wide * fit) / 2, (tall * fit) / 2), angle: ((at * 13) % 7) / 7 - 0.5, bounce: 0.25, grip: 0.5, id, node: thing, note: at };
        });
      boxes.forEach(({ hw, hh, node: thing }) => Object.assign(thing.style, { width: `${hw * 2}px`, height: `${hh * 2}px`, visibility: "visible" }));
      // Tudo já está assentado quando a tampa abre: as coisas moram na caixa, não caem do nada.
      if (!settled) for (let at = 0; at < 260; at++) step(1 / 60);
      settled = true;
      place();
    });
    let grab: { box: (typeof boxes)[number]; dx: number; dy: number; far: number } | null = null;
    const mouse = { x: 0, y: 0 };
    const loop = createLoop({
      step(seconds) {
        if (!seconds) return;
        if (grab) {
          const { box, dx, dy } = grab;
          box.vx = (mouse.x - dx - box.x) * 16;
          box.vy = (mouse.y - dy - box.y) * 16;
          box.spin *= 0.9;
        }
        // O celular na mão é a caixa: inclinar empurra para um lado, e um tranco joga tudo para o outro.
        const tilt = felt.current();
        for (const box of boxes) {
          box.ax = tilt ? (tilt.gravity.x + (tilt.felt.x - tilt.gravity.x) * JOLT) * PULL : 0;
          // Deitado na mesa não há peso para baixo na tela: fica um pouco, para nada flutuar.
          box.ay = tilt ? (Math.max(0.5, tilt.gravity.y) + (tilt.felt.y - tilt.gravity.y) * JOLT - 1) * PULL : 0;
        }
        tossed -= seconds;
        if (tilt && tilt.shake > HARD && tossed <= 0) {
          tossed = BEAT;
          const kick = Math.min(1, tilt.shake / 18);
          for (const box of boxes) {
            // Troca a velocidade em vez de somar: sacudir sem parar não manda nada embora.
            box.vy = Math.min(box.vy, -kick * (420 + Math.random() * 520));
            box.vx += (Math.random() - 0.5) * kick * 900;
            box.spin += (Math.random() - 0.5) * kick * 9;
          }
          navigator.vibrate?.(8);
        }
        step(seconds);
        // Quem foi jogado para fora por cima volta a cair dentro.
        for (const box of boxes) if (box.y > height + 200) Object.assign(box, { y: -100, vy: 0 });
        place();
      },
    });
    world.current = {
      press(x, y) {
        speaker.wake();
        Object.assign(mouse, { x, y });
        const box = [...boxes].reverse().find((one) => holds(one, x, y, 8));
        grab = box ? { box, dx: x - box.x, dy: y - box.y, far: 0 } : null;
      },
      move(x, y) {
        if (grab) grab.far += Math.hypot(x - mouse.x, y - mouse.y);
        Object.assign(mouse, { x, y });
      },
      release() {
        const held = grab;
        grab = null;
        if (!held) return null;
        if (held.far < 8) Object.assign(held.box, { vy: -620, spin: 3 });
        return held.box.id;
      },
      hop() {
        for (const box of boxes) Object.assign(box, { vy: -240 - Math.random() * 260, spin: (Math.random() - 0.5) * 5 });
      },
      shake() {
        speaker.wake();
        for (const box of boxes) Object.assign(box, { vx: box.vx + (Math.random() - 0.5) * 900, vy: -400 - Math.random() * 500, spin: (Math.random() - 0.5) * 12 });
      },
    };
    return () => {
      loop.stop();
      unsize();
      speaker.stop();
      world.current = null;
    };
  }, [key, still]);

  useEffect(() => {
    const watch = new IntersectionObserver(([{ isIntersecting }]) => setSeen(isIntersecting));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  // A tela acaba de abrir, a caixa se desdobra, a tampa abre e só então as coisas pulam.
  useEffect(() => {
    if (phase !== "shut") return;
    let gone = false;
    void whenSettled().then(() => !gone && setPhase("open"));
    return () => void (gone = true);
  }, [phase]);
  useEffect(() => {
    if (phase !== "open" || quick || still) return;
    const hop = setTimeout(() => world.current?.hop(), HOP);
    return () => clearTimeout(hop);
  }, [phase, quick, still]);
  const listen = useEffectEvent(() => motion.start());
  const rest = useEffectEvent(() => motion.stop());
  useEffect(() => {
    if (!seen || !phone) return;
    if (!document.hidden) listen();
    const back = () => !document.hidden && listen();
    document.addEventListener("visibilitychange", back);
    return () => {
      document.removeEventListener("visibilitychange", back);
      rest();
    };
  }, [seen, phone]);
  const shake = () => {
    world.current?.shake();
    if (!phone || !canAsk() || motion.state === "on") return;
    asking.current = true;
    motion.start();
    asking.current = false;
  };
  const word = motion.state === "on" ? "feel" : motion.state === "denied" ? "still" : phone && motion.state === "missing" && canAsk() ? "allow" : null;
  const empty = () => {
    if (still) return trailStore.clear();
    setPhase("closing");
    setTimeout(trailStore.clear, SHUT);
  };

  const at = ({ clientX, clientY, currentTarget }: React.PointerEvent) => {
    const { left, top } = currentTarget.getBoundingClientRect();
    return [clientX - left, clientY - top] as const;
  };
  return (
    <section ref={box} aria-labelledby="achados" data-phase={phase} data-quick={quick || undefined} inert={phase === "closing"} className="lab-box">
      <div className="min-h-0 overflow-hidden">
      <div className="lab-box-case mt-10 overflow-hidden rounded-[1.75rem] border border-line bg-surface">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 px-5 pt-5 sm:px-6">
        <div>
          <h2 id="achados" className="text-2xl">
            {t("title")}
          </h2>
          <p className="mt-1 max-w-[34rem] text-soft">{t(whole ? "whole" : "text")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={shake} className="button button-quiet min-h-11 px-4.5 text-[0.9375rem]">
            {t("shake")}
          </button>
          <button type="button" onClick={empty} className="button min-h-11 px-4.5 text-[0.9375rem] hover:bg-raised">
            {t("empty")}
          </button>
        </div>
      </div>
      <div
        ref={host}
        role="img"
        aria-label={t("scene", { list: used.map((id) => titles[id]).join(", ") })}
        className="lab-box-pit relative h-64 touch-pan-y overflow-hidden"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          world.current?.press(...at(event));
        }}
        onPointerMove={(event) => world.current?.move(...at(event))}
        onPointerUp={() => setLast(world.current?.release() ?? null)}
        onPointerCancel={() => world.current?.release()}
      >
        {used.map((id) => (
          <svg key={id} viewBox={`${50 - (50 * THINGS[id][0]) / Math.max(THINGS[id][0], THINGS[id][1])} ${50 - (50 * THINGS[id][1]) / Math.max(THINGS[id][0], THINGS[id][1])} ${(100 * THINGS[id][0]) / Math.max(THINGS[id][0], THINGS[id][1])} ${(100 * THINGS[id][1]) / Math.max(THINGS[id][0], THINGS[id][1])}`} className="invisible absolute left-0 top-0 cursor-grab overflow-visible">
            {THINGS[id][2]}
          </svg>
        ))}
        <i aria-hidden className="lab-box-flap" />
        <i aria-hidden className="lab-box-flap" />
      </div>
      <div className="flex flex-wrap justify-between gap-x-6 gap-y-1 px-5 py-3 text-[0.9375rem] text-soft sm:px-6">
        <p role="status" className="tabular-nums">
          {last ? t("from", { title: titles[last] }) : t("count", { count: used.length, total: EXPERIMENTS.length })}
        </p>
        {word && <p>{t(word)}</p>}
      </div>
      </div>
      </div>
    </section>
  );
}
