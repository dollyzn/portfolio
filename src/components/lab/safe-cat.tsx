/** Uma barra de ouro em perspectiva, com o canto de baixo em x e y. */
function Bar({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 0L16 -46H122L138 0z" fill="#e7a72c" />
      <path d="M16 -46L30 -60H134L122 -46z" fill="#ffe291" />
      <path d="M122 -46L134 -60L152 -14L138 0z" fill="#a8690f" />
      <path d="M34 -14H104L98 -33H40z" fill="none" stroke="#a8690f" strokeWidth="3" />
    </g>
  );
}

/** O que estava guardado: um gato preto dormindo em cima do ouro. */
export function SafeCat({ awake = false }: { awake?: boolean }) {
  return (
    <g data-awake={awake || undefined} className="lab-safe-cat">
      {[
        { y: 600, from: 190, count: 4 },
        { y: 548, from: 266, count: 3 },
      ].flatMap(({ y, from, count }) => Array.from({ length: count }, (_, at) => <Bar key={`${y}-${at}`} x={from + at * 152} y={y} />))}
      <g transform="translate(232 232)">
        <g className="lab-safe-breath">
          <path d="M118 262C88 158 190 84 330 88C462 92 548 170 526 262z" fill="#15110f" />
          <path d="M392 244C372 186 420 140 476 160" fill="none" stroke="#3a302b" strokeWidth="6" strokeLinecap="round" />
        </g>
        <path d="M520 240C566 262 520 286 420 280S250 292 214 268" fill="none" stroke="#15110f" strokeWidth="32" strokeLinecap="round" />
        <path d="M214 268C250 292 320 280 420 280" fill="none" stroke="#3a302b" strokeWidth="3" strokeLinecap="round" transform="translate(0 -17)" opacity="0.7" />
        <g className="lab-safe-head">
          <path d="M78 172L74 84L134 126zM168 126L226 80L230 168z" fill="#15110f" />
          <path d="M88 142L86 106L112 124zM190 124L214 104L216 140z" fill="#7a3f3a" />
          <ellipse cx="152" cy="190" rx="84" ry="66" fill="#15110f" />
          <g className="lab-safe-asleep" fill="none" stroke="#d9a441" strokeWidth="5" strokeLinecap="round">
            <path d="M100 184q16 15 32 0" />
            <path d="M172 184q16 15 32 0" />
          </g>
          <g className="lab-safe-awake">
            <ellipse cx="188" cy="184" rx="18" ry="17" fill="#ffc83d" />
            <ellipse cx="188" cy="184" rx="5" ry="15" fill="#15110f" />
            <path d="M100 184q16 15 32 0" fill="none" stroke="#d9a441" strokeWidth="5" strokeLinecap="round" />
          </g>
          <path d="M144 208h16l-8 9z" fill="#a4574f" />
          <path d="M152 217q-9 13 -20 6M152 217q9 13 20 6" fill="none" stroke="#3a302b" strokeWidth="4" strokeLinecap="round" />
          <path d="M96 212L48 204M96 222L50 228M208 212L256 204M208 222L254 228" stroke="#8d7f76" strokeWidth="2.500" strokeLinecap="round" />
        </g>
      </g>
      {[0, 1, 2].map((at) => (
        <text key={at} x={322 - at * 26} y={268 - at * 44} fontSize={30 + at * 12} className="lab-safe-snore" style={{ animationDelay: `${at * 0.9}s` }}>
          z
        </text>
      ))}
    </g>
  );
}
