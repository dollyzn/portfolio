export type Eye = { x: number; y: number; z: number };

/** Entre um olho e outro, em cm, na média dos adultos. É o que dá a distância. */
const APART = 6.3;
/** Metade da largura da imagem a um passo da câmera: uns 60 graus, o comum em notebook e celular. */
const HALF = Math.tan((30 * Math.PI) / 180);
/** Na cena, a tela tem 2 de altura. Em uma de notebook, isso dá uns 19 cm. */
const UNIT = 9.5;
/** De onde se olha quando ninguém olha. */
export const REST: Eye = { x: 0, y: 0, z: 5.2 };

const clamp = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value));

/** Sair muito para o lado mostraria o fim do cenário. */
export const within = ({ x, y, z }: Eye): Eye => ({ x: clamp(x, 3.4), y: clamp(y, 2.2), z: Math.min(9, Math.max(2.6, z)) });

/**
 * Onde está a cabeça em relação ao centro da tela, a partir dos dois olhos na
 * imagem (de 0 a 1). `aspect` é a altura da imagem dividida pela largura. A
 * câmera vê espelhado: o que está à esquerda na imagem está à direita da pessoa.
 */
export function eyeFrom(one: { x: number; y: number }, other: { x: number; y: number }, aspect: number): Eye {
  const gap = Math.max(0.01, Math.hypot(one.x - other.x, (one.y - other.y) * aspect));
  const away = APART / (gap * 2 * HALF);
  const side = (0.5 - (one.x + other.x) / 2) * 2 * HALF * away;
  const up = (0.5 - (one.y + other.y) / 2) * 2 * HALF * aspect * away;
  // A câmera fica em cima da tela, e o centro da cena, no meio dela.
  return within({ x: side / UNIT, y: up / UNIT + 1, z: away / UNIT });
}

/**
 * Segura o tremor do modelo sem deixar a cena atrasada: parada, suaviza muito;
 * em movimento, quase nada (o filtro "um euro").
 */
export function createSteady(calm = 1.1, eager = 0.9) {
  let value: number | undefined;
  let speed = 0;
  const blend = (cutoff: number, seconds: number) => 1 / (1 + 1 / (2 * Math.PI * cutoff * seconds));
  return (next: number, seconds: number) => {
    if (value === undefined || seconds <= 0) return (value ??= next);
    speed += (((next - value) / seconds) - speed) * blend(1, seconds);
    value += (next - value) * blend(calm + eager * Math.abs(speed), seconds);
    return value;
  };
}
