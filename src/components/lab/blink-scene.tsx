import { memo } from "react";
import type { Light, Scene, Season } from "@/lab/blink/story";

type Branch = { d: string; wide: number };
/** Uma árvore pelada, sempre a mesma. */
const TREE = (() => {
  const branches: Branch[] = [];
  let seed = 11;
  const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const grow = (x: number, y: number, angle: number, long: number, wide: number) => {
    const bend = angle + (roll() - 0.5) * 0.3;
    const [ex, ey] = [x + Math.sin(bend) * long, y - Math.cos(bend) * long];
    branches.push({ d: `M${x.toFixed(1)} ${y.toFixed(1)}Q${(x + Math.sin(angle) * long * 0.6).toFixed(1)} ${(y - Math.cos(angle) * long * 0.6).toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`, wide });
    if (wide < 0.9) return;
    for (const side of [-1, 1]) grow(ex, ey, bend + side * (0.28 + roll() * 0.42), long * (0.66 + roll() * 0.16), wide * 0.62);
  };
  grow(0, 0, 0.05, 74, 9);
  return branches;
})();
/** As pontas dos galhos, onde nascem folhas e flores e onde a neve para. */
const TIPS = TREE.filter(({ wide }) => wide < 2.4).map(({ d, wide }, at) => {
  const [x, y] = d.split(" ").slice(-2).map(Number);
  return { x, y, r: (wide < 1.5 ? 7 : 11) + ((at * 7) % 6) };
});

function Tree({ x, y, size, bird, season }: { x: number; y: number; size: number; bird?: boolean; season?: Season }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`} stroke="var(--b-wall)" strokeLinecap="round" fill="none">
      {TREE.map(({ d, wide }) => (
        <path key={d} d={d} strokeWidth={wide} />
      ))}
      {season && <path d={TIPS.map(({ x, y, r }, at) => (season === "gold" && at % 3 ? "" : season === "snow" ? `M${x - r * 0.8} ${y}q${r * 0.8}-${r * 0.9} ${r * 1.6} 0z` : `M${x - r} ${y}a${r} ${r * 0.9} 0 1 0 ${r * 2} 0a${r} ${r * 0.9} 0 1 0-${r * 2} 0`)).join("")} fill="var(--b-crown)" stroke="none" />}
      {season === "gold" && <path d={TIPS.map((_, at) => `M${-70 + ((at * 37) % 150)} ${4 + ((at * 5) % 9)}q5-5 10 0-5 4-10 0`).join("")} fill="var(--b-crown)" stroke="none" />}
      {bird && <path d="M50-156q7-11 15-5l9 1-8 4q-1 9-10 10l-12 7 4-9z" fill="var(--b-roof)" stroke="none" />}
    </g>
  );
}

const PERSON = "M-6.5-57a6.5 7.5 0 1 1 13 0a6.5 7.5 0 1 1-13 0zM-3-51h6q8 1 9 11l3 26h-4l-3-15 1.5 19H5l-1 10H1L0-10-1 0h-3l-1-10h-4.5l1.5-19-3 15h-4l3-26q1-10 9-11z";

/** O outro: alto demais, com os braços compridos demais e a cabeça um pouco caída. Os pés ficam no zero. */
function Other({ x, y, size, eyes, wave, straw }: { x: number; y: number; size: number; eyes?: boolean; wave?: boolean; straw?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`} fill="var(--b-other)">
      <path d="M-4-112q-9-3-8-15t11-12q10 2 9 14-1 11-8 13l1 6q12 1 15 10 3 16 4 36l4 34q1 9-2 10-3-1-3-9l-7-33-5-22q0 30 4 54l2 34h-8l-5-38-6 38h-8l2-36q3-26 2-52l-6 26-5 33q-1 8-4 8-3-2-1-11l4-35q1-22 5-36 3-8 13-9z" />
      {/* O braço que responde: comprido demais, e ainda assim um aceno. */}
      {wave && <path d="M8-88Q28-104 27-128L25-149" stroke="var(--b-other)" strokeWidth="5" strokeLinecap="round" fill="none" />}
      {wave && <path d="M25-148l-7-9M25-149l-2-12M25-149l4-11M25-148l9-7" stroke="var(--b-other)" strokeWidth="2.2" strokeLinecap="round" />}
      {/* De dia: o pau que o segura, o chapéu e a palha que sai das mangas. */}
      {straw && (
        <g>
          <path d="M0 6V-118M-44-86H46" stroke="var(--b-wall)" strokeWidth="5" strokeLinecap="round" />
          <path d="M-40-91Q0-102 42-91L40-77Q0-84-38-77z" fill="var(--b-cloth)" />
          <path d="M-14-92h30l6 58h-42z" fill="var(--b-cloth)" />
          <path d="M-40-90l-12-5M-40-86l-14 1M-40-81l-11 7M42-90l13-5M42-86l14 1M42-81l11 7M-16-36l-5 12M-6-34l-2 14M6-34l2 14M18-36l6 11M-7-102l-8 6M7-102l8 6" stroke="var(--b-straw)" strokeWidth="2.4" strokeLinecap="round" />
          <ellipse cx="0" cy="-118" rx="12" ry="14" fill="var(--b-straw)" />
          <path d="M-6-122l4 4m0-4l-4 4M3-122l4 4m0-4l-4 4M-5-111q5 4 10 0" stroke="var(--b-roof)" strokeWidth="1.5" fill="none" />
          <path d="M-25-127q25-9 50 0l-11-4-4-17H-10l-4 17z" fill="var(--b-gilt)" />
        </g>
      )}
      {eyes && !straw && <path d="M-6.500-125.500a1 .8 0 1 0 2 0a1 .8 0 1 0-2 0zM.5-126.500a1 .8 0 1 0 2 0a1 .8 0 1 0-2 0z" fill="var(--b-stare)" />}
    </g>
  );
}

/** A casa, com a porta no zero. Uma unidade vale um ponto quando `near` é 1. */
function House({ lit, someone, inside }: { lit: Light[]; someone?: "left" | "door"; inside: boolean }) {
  const pane = (light: Light, x: number, y: number, w: number, h: number) => {
    const on = lit.includes(light);
    return (
      <g key={light}>
        {on && <circle cx={x + w / 2} cy={y + h / 2} r={w * 3.4} fill="url(#b-halo)" className="lab-blink-lamp" />}
        <rect x={x} y={y} width={w} height={h} fill={on ? "var(--b-light)" : "var(--b-pane)"} />
        {light === "left" && someone === "left" && <path d="M-39-67.5a5.5 5.5 0 0 1 3 10c5 1 7 5 7.5 13.5h-21c.5-8.5 2.5-12.5 7.5-13.5a5.5 5.5 0 0 1 3-10z" fill="var(--b-roof)" />}
        <path d={`M${x + w / 2} ${y}v${h}M${x} ${y + h / 2}h${w}`} stroke="var(--b-wall)" strokeWidth="1.8" />
        <rect x={x - 1} y={y - 1} width={w + 2} height={h + 2} fill="none" stroke="var(--b-roof)" strokeWidth="2" />
      </g>
    );
  };
  const open = lit.includes("door");
  return (
    <g>
      <path d="M36-196h15v60H36z" fill="var(--b-roof)" />
      <path d="M70-78l66 18V0H70z" fill="var(--b-wall-far)" />
      <path d="M64-80l76 21v7L64-73z" fill="var(--b-roof)" />
      <path d="M-70 0v-112L0-180l70 68V0z" fill="var(--b-wall)" />
      <path d="M-88-98 0-186l88 88-7 6L0-172l-81 80z" fill="var(--b-roof)" />
      {pane("attic", -11, -140, 22, 25)}
      {pane("left", -53, -80, 28, 36)}
      {pane("right", 25, -80, 28, 36)}
      {open ? (
        <g>
          <ellipse cx="0" cy="-26" rx="90" ry="80" fill="url(#b-halo)" className="lab-blink-lamp" />
          <path d="M-15-60h30V0h-30z" fill="var(--b-light)" />
          {inside && (
            <g>
              {/* O corredor: o assoalho, o casaco no gancho e o relógio. */}
              <path d="M-15 0l9-10H6l9 10z" fill="var(--b-floor)" />
              <path d="M-15-60l9 8h12l9-8zM-6-52V-10l-9 10v-60zM6-52V-10l9 10v-60z" fill="var(--b-deep)" opacity="0.34" />
              <path d="M-11.5-41c1.8-1.6 3-1.6 4.2 0l1.3 5 .4 15-7.4 3-.3-17z" fill="var(--b-wall)" />
              <path d="M-3.5-38.5h7l0 18h-7z" fill="var(--b-deep)" opacity="0.55" />
              <circle cx="0" cy="-34" r="2.3" fill="var(--b-light)" />
              <path d="M0-35.6V-34h1.1" stroke="var(--b-wall)" strokeWidth="0.5" fill="none" />
            </g>
          )}
          {someone === "door" && <path d={PERSON} transform="scale(0.72)" fill="var(--b-roof)" />}
          <path d="M-15-60l-13 4V4l13-4z" fill="var(--b-roof)" />
          <path d="M-15 0h30l46 74h-122z" fill="url(#b-spill)" />
        </g>
      ) : (
        <g>
          <path d="M-15-60h30V0h-30z" fill="var(--b-roof)" />
          <circle cx="9" cy="-28" r="1.6" fill="var(--b-pane)" />
        </g>
      )}
      <path d="M-20 0h40v4h-40z" fill="var(--b-roof)" />
    </g>
  );
}

function Mist({ rows }: { rows: [number, number, number][] }) {
  return rows.map(([y, tall, late], at) => <ellipse key={y} cx="800" cy={y} rx="1500" ry={tall} fill="url(#b-mist)" className="lab-blink-mist" style={{ "--late": `${late}s`, "--way": at % 2 ? -1 : 1 } as React.CSSProperties} />);
}

/** Onde o outro para, do mais longe ao mais perto: sempre no pedaço que o celular também mostra. */
const STANDS = [
  { x: 954, y: 668, size: 0.42 },
  { x: 668, y: 716, size: 0.95 },
  { x: 936, y: 828, size: 2.1 },
  { x: 676, y: 1010, size: 4.6 },
] as const;

function Field({ near, lit, bird, posts, someone, other, wave, straw, dawn, season }: Extract<Scene, { place: "field" }>) {
  const base = 588 + (near - 0.62) * 50;
  const ground = 560 + near * 6;
  return (
    <>
      <rect width="1600" height="1000" fill="url(#b-sky)" />
      {dawn && <Sun x={1130} y={[0, 590, 500, 372][dawn] + near * 6} r={dawn === 3 ? 62 : 54} />}
      <path d={`M0 ${ground - 34}Q300 ${ground - 74} 640 ${ground - 36}T1220 ${ground - 52} 1600 ${ground - 30}V1000H0z`} fill="var(--b-far)" />
      <Mist rows={[[ground - 24, 62, 0]]} />
      <path d={`M0 ${ground}Q420 ${ground - 18} 800 ${ground + 4}T1600 ${ground - 6}V1000H0z`} fill="url(#b-ground)" />
      <path d={`M${800 - 13 * near} ${base}C${770 - near * 20} ${base + 120} 640 860 520 1000H1080C960 860 ${830 + near * 20} ${base + 120} ${800 + 13 * near} ${base}z`} fill="var(--b-road)" opacity="0.55" />
      <Tree x={800 + 400 * near} y={base - 6 * near} size={near * 0.72} season={season} />
      <g transform={`translate(800 ${base}) scale(${near})`}>
        <House lit={lit} someone={someone} inside={near > 4} />
      </g>
      <Tree x={800 - 215 * near} y={base + 18 * near} size={near * 0.95} bird={bird} season={season} />
      {posts &&
        [0, 1, 2, 3].map((post) => {
          const far = near * (0.7 + post * 0.62);
          const y = base + 14 + post * post * 17 * near;
          return [-1, 1].map((side) => <path key={`${post}${side}`} d={`M${800 + side * (46 + post * 44) * near} ${y}v${-26 * far}h${4.4 * far}v${26 * far}z`} fill="var(--b-wall)" />);
        })}
      {other !== undefined && <Other {...(straw ? { x: 655, y: 760, size: 1.7 } : STANDS[other])} eyes={other > 1} wave={wave} straw={straw} />}
      {season === "snow" && <Flakes />}
      {dawn === 3 && <path d="M560 250q14-16 26 0 14-14 28 0M640 300q11-13 21 0 11-11 22 0M470 320q10-12 19 0 10-10 20 0" stroke="var(--b-roof)" strokeWidth="5" strokeLinecap="round" fill="none" />}
      <Mist rows={[[ground + 50 + near * 20, 58, -9], [800, 120, -17]]} />
    </>
  );
}

/** O sol atrás da neblina: um disco claro, sem raio nenhum. */
const Sun = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <g>
    <circle cx={x} cy={y} r={r * 7} fill="url(#b-halo)" />
    <circle cx={x} cy={y} r={r} fill="var(--b-sun)" />
  </g>
);
/** A neve, parada no ar: aqui nada se move enquanto alguém olha. */
const Flakes = () => <path d={Array.from({ length: 150 }, (_, at) => `M${(at * 613) % 1600} ${(at * 389) % 960}h.1`).join("")} stroke="#f6f4ef" strokeWidth="7" strokeLinecap="round" opacity="0.85" />;

const BOOKS = (() => {
  let seed = 77;
  const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tones = ["gilt", "cloth", "wall", "table", "frame", "wall-far"];
  return [0, 1, 2, 3].map((shelf) => {
    const row: { x: number; wide: number; tall: number; tone: string; lean?: number }[] = [];
    for (let x = 6; x < 250; ) {
      const wide = Math.round(12 + roll() * 16);
      // Uma falha em cada prateleira: alguém levou um livro.
      if (roll() < 0.12) x += 26;
      else row.push({ x, wide, tall: Math.round(62 + roll() * 28), tone: tones[Math.floor(roll() * tones.length)], lean: roll() < 0.08 ? -9 : undefined });
      x += wide + 2;
    }
    return shelf === 1 ? row.filter(({ x }) => x < 150) : row;
  });
})();

/** O campo visto da janela, ou dentro do quadro. */
function View({ house, visitor, other, wave, dawn, season }: { house?: boolean; visitor?: "far" | "near"; other?: boolean; wave?: boolean } & Pick<Scene, "dawn" | "season">) {
  return (
    <>
      <rect x="-130" y="-170" width="260" height="340" fill="url(#b-sky)" />
      {dawn && <Sun x={70} y={[0, 30, 0, -50][dawn]} r={15} />}
      <path d="M-130 46Q-40 26 40 42T130 36V170H-130z" fill="var(--b-far)" />
      <path d="M-130 74Q0 62 130 76V170H-130z" fill="url(#b-ground)" />
      <path d="M-5 72Q-14 110-60 170H60Q14 110 5 72z" fill="var(--b-road)" opacity="0.6" />
      <g transform="translate(-84 80) scale(0.5)" stroke="var(--b-wall)" fill="none" strokeLinecap="round">
        {TREE.map(({ d, wide }) => (
          <path key={d} d={d} strokeWidth={wide} />
        ))}
      </g>
      {house && (
        <g transform="translate(0 74) scale(0.42)">
          <House lit={["right"]} inside={false} />
        </g>
      )}
      <ellipse cx="0" cy="78" rx="240" ry="34" fill="url(#b-mist)" />
      {other && <Other x={wave ? 34 : 50} y={170} size={2.2} eyes wave={wave} />}
      {season === "snow" && <path d={Array.from({ length: 30 }, (_, at) => `M${((at * 61) % 250) - 125} ${((at * 97) % 320) - 160}h.1`).join("")} stroke="#f6f4ef" strokeWidth="5" strokeLinecap="round" />}
      {visitor === "far" && <path d={PERSON} transform="translate(26 92) scale(0.5)" fill="var(--b-roof)" />}
      {visitor === "near" && (
        <g>
          <circle cx="78" cy="96" r="150" fill="url(#b-halo)" className="lab-blink-lamp" />
          <path d={PERSON} transform="translate(44 168) scale(2.3)" fill="var(--b-roof)" />
          <path d="M62 84l16-7" stroke="var(--b-roof)" strokeWidth="6" strokeLinecap="round" />
          <path d="M78 78v10m-8 0h16l3 24H67z" stroke="var(--b-roof)" strokeWidth="2.5" fill="var(--b-light)" />
        </g>
      )}
    </>
  );
}

function Room({ out, cup, lamp, picture, visitor, other, wave, guest, dawn, season }: Extract<Scene, { place: "room" }>) {
  const seated = guest || other === "tea";
  return (
    <>
      <rect width="1600" height="1000" fill={lamp ? "url(#b-wall-lit)" : "var(--b-room)"} />
      <path d="M0 706h1600v294H0z" fill={lamp ? "var(--b-floor)" : "var(--b-room-floor)"} />
      <path d="M0 694h1600v12H0z" fill="var(--b-deep)" opacity="0.5" />
      {Array.from({ length: 15 }, (_, at) => (
        <path key={at} d={`M${800 + (at - 7) * 92} 706L${800 + (at - 7) * 230} 1000`} stroke="var(--b-deep)" strokeWidth="2" opacity="0.3" />
      ))}
      {/* A estante e a porta: só aparecem em tela larga. */}
      <path d="M92 706V214h316v492z" fill="var(--b-chair)" />
      {[0, 1, 2, 3].map((shelf) => (
        <g key={shelf} transform={`translate(108 ${232 + shelf * 116})`}>
          <path d="M0 0h284v100H0z" fill="var(--b-deep)" />
          {BOOKS[shelf].map(({ x, wide, tall, tone, lean }) => (
            <rect key={x} x={x} y={100 - tall} width={wide} height={tall} fill={`var(--b-${tone})`} transform={lean ? `rotate(${lean} ${x} 100)` : undefined} />
          ))}
        </g>
      ))}
      <path d="M1218 706V246h226v460z" fill="var(--b-frame)" />
      <path d="M1234 706V262h194v444z" fill="var(--b-table)" />
      <path d="M1256 290h150v160h-150zM1256 480h150v190h-150z" fill="none" stroke="var(--b-deep)" strokeWidth="4" opacity="0.5" />
      <circle cx="1412" cy="474" r="7" fill="var(--b-gilt)" />
      <path d="M1130 330h54" stroke="var(--b-gilt)" strokeWidth="6" strokeLinecap="round" />
      {out && <path d="M1157 334q26 8 32 40l12 196q-44 16-88 0l12-196q6-32 32-40z" fill="var(--b-wall)" />}
      <g transform="translate(822 330)">
        <View visitor={visitor} other={other === "window"} wave={wave} dawn={dawn} season={season} />
        <path d="M0-170v340M-130-20h260" stroke="var(--b-frame)" strokeWidth="9" />
        <rect x="-136" y="-176" width="272" height="352" fill="none" stroke="var(--b-frame)" strokeWidth="16" />
        <path d="M-158 178h316v16h-316z" fill="var(--b-frame)" />
        <path d="M-196-190h52q10 170-14 372h-52q20-190 14-372zM196-190h-52q-10 170 14 372h52q-20-190-14-372z" fill="var(--b-cloth)" />
        <path d="M-210-196h420" stroke="var(--b-deep)" strokeWidth="7" strokeLinecap="round" />
      </g>
      <g transform="translate(608 226)">
        <path d="M0-92v18" stroke="var(--b-deep)" strokeWidth="2" />
        <clipPath id="b-picture">
          <rect x="-40" y="-56" width="80" height="112" />
        </clipPath>
        <g clipPath="url(#b-picture)">
          {picture === "room" ? (
            <g>
              <rect x="-40" y="-56" width="80" height="112" fill="var(--b-light)" opacity="0.55" />
              <path d="M-40 26h80v30h-80z" fill="var(--b-floor)" />
              <path d="M-12-34h36v44h-36z" fill="var(--b-far)" stroke="var(--b-frame)" strokeWidth="3" />
              <path d="M-24 22h50v4h-3v20h-3V26h-36v20h-3V26h-5z" fill="var(--b-deep)" />
              <path d="M-34 44v-28h3v14h12v14h-3v-10h-9v10z" fill="var(--b-deep)" />
            </g>
          ) : (
            <g transform="scale(0.42) translate(0 -10)">
              <View house={picture === "house"} />
            </g>
          )}
        </g>
        <rect x="-44" y="-60" width="88" height="120" fill="none" stroke="var(--b-gilt)" strokeWidth="9" />
      </g>
      <g transform="translate(1016 706)">
        <circle cx="0" cy="-330" r="30" fill="none" stroke="var(--b-gilt)" strokeWidth="6" />
        <path d="M-20-306h40v96l-20 16-20-16z" fill="none" stroke="var(--b-gilt)" strokeWidth="6" />
        <path d={visitor === "near" ? "M0-330V-350M0-330H14" : out ? "M0-330V-350M0-330L-12-323" : "M0-330V-350M0-330L-14-332"} stroke="var(--b-gilt)" strokeWidth="4" strokeLinecap="round" />
        <g className="lab-blink-pendulum" style={{ transformOrigin: "0px -300px" }}>
          <path d="M0-300v72" stroke="var(--b-gilt)" strokeWidth="3" />
          <circle cx="0" cy="-226" r="9" fill="var(--b-gilt)" />
        </g>
      </g>
      {other === "corner" && <Other x={668} y={744} size={3.5} eyes />}
      {/* Quem foi convidado senta do outro lado da mesa. */}
      {seated && (
        <g>
          <clipPath id="b-seat">
            <path d="M0 0H1600V770H0z" />
          </clipPath>
          <path d="M640 520h14v250h-14zM758 520h14v250h-14zM640 540h132v20H640z" fill="var(--b-chair)" />
          <g clipPath="url(#b-seat)">
            {other === "tea" ? <Other x={706} y={846} size={3.3} eyes /> : <path d={PERSON} transform="translate(706 836) scale(6.2)" fill="var(--b-roof)" />}
          </g>
          <path d="M630 764h152v16H630zM640 780h14v128h-14zM758 780h14v128h-14z" fill="var(--b-chair)" />
        </g>
      )}
      {!out && <path d="M752 640v-128q0-10 10-10h72q10 0 10 10v128h-12v-54h-68v54zM764 520h68v44h-68z" fillRule="evenodd" fill="var(--b-chair)" />}
      <path d="M600 640h420v18H600z" fill="var(--b-table)" />
      <path d="M618 658h384v22H618zM628 680h16v176h-16zM976 680h16v176h-16z" fill="var(--b-deep)" />
      <g transform="translate(930 640)">
        {lamp && <circle cx="0" cy="-64" r="330" fill="url(#b-halo)" className="lab-blink-lamp" />}
        <path d="M-22 0h44l-6-10h-32zM-7-10h14v-22H-7z" fill="var(--b-gilt)" />
        <path d="M-15-32h30q12 22-2 48-4 8-4 26h-18q0-18-4-26-14-26-2-48z" transform="matrix(1 0 0 -1 0 -64)" fill={lamp ? "var(--b-light)" : "var(--b-pane)"} opacity={lamp ? 1 : 0.6} />
        {lamp && <path d="M0-72q8 12 0 20-8-8 0-20z" fill="#fff6dc" className="lab-blink-lamp" />}
      </g>
      {cup && (
        <g transform={`translate(${seated ? 830 : 742} 640)`}>
          <path d="M-20-26h40q0 24-14 26h-12q-14-2-14-26zM20-22q14 0 12 9-2 8-15 7" fill="var(--b-cup)" stroke="var(--b-cup)" strokeWidth="3" />
          <path d="M-7-34q-7-10 0-20t0-20M7-36q-7-10 0-20t0-20" stroke="var(--b-cup)" strokeWidth="2.5" strokeLinecap="round" fill="none" opacity="0.5" className="lab-blink-steam" />
        </g>
      )}
      {seated && <path d="M640 614h40q0 24-14 26h-12q-14-2-14-26zM680 618q14 0 12 9-2 8-15 7" fill="var(--b-cup)" stroke="var(--b-cup)" strokeWidth="3" />}
      {out && !seated && <path d="M664 902l10-250q0-12 12-11l64 9q11 2 11 13l-2 92 74 8v14l-6 118h-13l-3-104-62-8-3 126h-14l2-128-52-6-6 127zM688 664l-3 78 58 6 2-77z" fillRule="evenodd" fill="var(--b-chair)" />}
      {!lamp && <rect width="1600" height="1000" fill="var(--b-deep)" opacity={other ? 0.5 : 0.32} />}
    </>
  );
}

/** Uma cena inteira. Trocar de cena é trocar tudo de uma vez, com os olhos fechados. */
export const BlinkScene = memo(function BlinkScene({ scene }: { scene: Scene }) {
  return (
    <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" data-dawn={scene.dawn} data-season={scene.season}>
      <defs>
        <linearGradient id="b-sky" x2="0" y2="1">
          <stop stopColor="var(--b-sky-high)" />
          <stop offset="0.62" stopColor="var(--b-sky-low)" />
        </linearGradient>
        <linearGradient id="b-ground" x2="0" y2="1">
          <stop stopColor="var(--b-mid)" />
          <stop offset="1" stopColor="var(--b-ground)" />
        </linearGradient>
        <radialGradient id="b-halo">
          <stop stopColor="var(--b-light)" stopOpacity="0.62" />
          <stop offset="0.4" stopColor="var(--b-light)" stopOpacity="0.2" />
          <stop offset="1" stopColor="var(--b-light)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="b-spill" x2="0" y2="1">
          <stop stopColor="var(--b-light)" stopOpacity="0.7" />
          <stop offset="1" stopColor="var(--b-light)" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="b-mist">
          <stop stopColor="var(--b-mist)" stopOpacity="0.8" />
          <stop offset="0.55" stopColor="var(--b-mist)" stopOpacity="0.36" />
          <stop offset="1" stopColor="var(--b-mist)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="b-wall-lit" cx="0.58" cy="0.56" r="0.62">
          <stop stopColor="var(--b-wall-near)" />
          <stop offset="1" stopColor="var(--b-room)" />
        </radialGradient>
      </defs>
      {scene.place === "field" ? <Field {...scene} /> : <Room {...scene} />}
    </svg>
  );
});
