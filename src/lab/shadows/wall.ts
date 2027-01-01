import { createSheet, rgbOf } from "../sheet";

/** Os papéis entre a vela e a parede, do mais perto da parede ao mais perto da vela. As duas mãos têm foco próprio. */
export const LAYERS = ["far", "mid", "cast", "left", "right", "front"] as const;
export type LayerId = (typeof LAYERS)[number];
export type Tone = { glow: string; wall: string; edge: string; shelf: string; rim: string };
/** A cor que cada papel deixa passar: cenário é papel fino, bicho é papel grosso. */
export type Papers = { far: string; mid: string; front: string; cast: string };
/** Como a luz projeta uma camada: o quanto ela entorta por unidade de altura, estica, anda e se desfaz na borda, em pixels. */
export type Throw = { shear: number; tall: number; shift: number; blur: number; strength: number };

const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 at; out vec4 ink;
uniform sampler2D relief, far, mid, crew, hands, front, glow;
uniform vec2 size; uniform float ground, px, time, rain, bake, lit, taps, sway;
/** O centro da luz na parede, o alcance dela e a força. */
uniform vec4 lamp;
uniform vec3 hot, warm, cold, shelf, rim, tFar, tMid, tCast, tFront;
/** Entorta, estica, anda e desfoca. */
uniform vec4 pFar, pMid, pCast, pLeft, pRight, pFront;
uniform vec2 sHands; uniform vec4 sPapers;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
float cloud(vec2 p) { float sum = 0.0, part = 0.5; for (int i = 0; i < 5; i++) { sum += noise(p) * part; p = p * 2.03 + 17.1; part *= 0.5; } return sum; }

/** O papel de parede em relevo: a trama de ogivas com uma gota no meio, gasta em alguns lugares. */
float print(vec2 p) {
  float cell = clamp(size.x / 12.0, 72.0, 120.0); float tall = cell * 1.5;
  vec2 q = vec2(p.x / cell, p.y / tall);
  float wave = 0.5 - 0.5 * cos(q.y * 6.2832);
  float a = abs(fract(q.x * 0.5 - wave * 0.5 + 0.5) - 0.5) * 2.0, b = abs(fract(q.x * 0.5 + wave * 0.5 + 0.5) - 0.5) * 2.0;
  float line = 1.0 - smoothstep(0.022, 0.05, min(a, b));
  vec2 g = vec2(fract(q.x * 0.5 + 0.5) - 0.5, 0.0) * 2.0; float odd = 0.0;
  if (abs(g.x) > 0.5) { g.x = g.x - sign(g.x); odd = 0.5; }
  vec2 d = vec2(g.x * cell, (fract(q.y + odd) - 0.5) * tall) / (cell * 0.2);
  d.y -= 0.1; float body = length(vec2(d.x * (1.0 + max(0.0, -d.y) * 0.75), d.y * (d.y < 0.0 ? 0.66 : 1.0)));
  return max(line, 1.0 - smoothstep(0.82, 1.0, body));
}
vec4 bakeAt(vec2 p) {
  float worn = smoothstep(0.34, 0.6, cloud(p / 210.0 + 3.0));
  float grain = cloud(p / 5.0) * 0.3 + cloud(p / 38.0) * 0.5;
  float paper = print(p) * worn;
  float crack = 1.0 - smoothstep(0.0, 0.016, abs(cloud(p / 150.0 + 40.0) - 0.5));
  float wood = cloud(vec2(p.x / 190.0, p.y / 4.5)) * 0.65 + noise(vec2(p.x / 60.0, p.y / 1.7)) * 0.35;
  return vec4(grain * 0.62 + paper * 0.3 - crack * (1.0 - worn) * 0.22, cloud(p / 120.0 + 9.0), wood, paper);
}
/** De um ponto da parede de volta ao papel que faz sombra nele. */
vec2 back(vec4 f, vec2 p) { float h = (ground - p.y) / f.y; return vec2(p.x - f.x * h - f.z, ground - h); }
vec4 pick(sampler2D image, vec2 p, float blur) {
  vec2 uv = p / size; vec2 unit = blur / size;
  float texels = blur * float(textureSize(image, 0).x) / size.x;
  if (texels < 0.9) return textureLod(image, uv, 0.0);
  float lod = log2(max(1.0, texels * (taps > 6.5 ? 0.62 : 0.9)));
  vec4 sum = textureLod(image, uv, lod) * 1.4; float whole = 1.4;
  int count = int(taps); float turn = hash(p) * 0.5;
  for (int i = 0; i < count; i++) {
    float angle = (float(i) + turn) * 6.2832 / taps;
    sum += textureLod(image, uv + vec2(cos(angle), sin(angle)) * unit * (i % 2 == 0 ? 0.95 : 0.6), lod); whole += 1.0;
  }
  return sum / whole;
}
/** O miolo fica escuro e só a borda amacia: é assim a sombra de uma luz pequena. */
float firm(float a, float wide) { return smoothstep(0.5 - wide, 0.5 + wide, a); }

void main() {
  vec2 p = vec2(at.x, 1.0 - at.y) * size;
  if (bake > 0.5) { ink = bakeAt(vec2(at.x, at.y) * size); return; }
  vec2 uv = p / size; vec2 step1 = 1.3 / size;
  vec4 skin = texture(relief, uv);
  float above = step(p.y, ground);
  vec2 toLamp = lamp.xy - p; float far1 = length(toLamp * vec2(0.9, 1.0)) / lamp.z;
  float fall = 1.0 / (1.0 + pow(far1, 2.3) * 1.25);
  // Luz rasante mostra o relevo; de frente ele some.
  vec2 slope = vec2(texture(relief, uv + vec2(step1.x, 0)).r - texture(relief, uv - vec2(step1.x, 0)).r, texture(relief, uv + vec2(0, step1.y)).r - texture(relief, uv - vec2(0, step1.y)).r);
  float graze = smoothstep(0.05, 1.1, far1);
  float bump = dot(slope, normalize(toLamp + 0.001)) * (0.5 + graze * 1.9);
  float heat = clamp(fall * (0.93 + (skin.g - 0.5) * 0.3) + bump * 0.42 - skin.a * 0.022, 0.0, 1.0);
  vec3 colour = heat > 0.55 ? mix(warm, hot, (heat - 0.55) / 0.45) : mix(cold, warm, heat / 0.55);
  // A prateleira onde os bichos pisam.
  float deep = (p.y - ground) / max(1.0, size.y - ground);
  float board = exp(-pow(abs(p.x - lamp.x) / (lamp.z * 1.15), 2.0)) * (1.0 - deep * 0.72);
  vec3 wood = mix(cold * 0.55, mix(shelf, rim, board * 0.55), 0.22 + board * 0.78) * (0.8 + skin.b * 0.42);
  wood += rim * board * (1.0 - smoothstep(0.0, 5.0 / (size.y - ground), deep)) * 0.5;
  colour = mix(wood, colour, above);
  // A junta da parede com a prateleira guarda um fio de sombra.
  colour *= 1.0 - 0.34 * exp(-abs(p.y - ground) / 5.0) * above;

  float h = max(0.0, ground - p.y) / ground;
  vec2 lean = vec2(sin(time * 0.7 + p.x * 0.004) + sin(time * 1.3 + p.x * 0.011) * 0.5, 0.0) * sway * h * h;
  vec2 q = p; if (above < 0.5) q.y = ground - (p.y - ground) * 1.6;
  float mirror = above + (1.0 - above) * 0.34 * (1.0 - smoothstep(0.0, 0.5, deep));
  float a = pick(far, back(pFar, q) + lean * 2.0, pFar.w).a * sPapers.x * mirror;
  colour *= mix(vec3(1), tFar, a);
  vec3 shine = textureLod(glow, back(pFar, q) / size, 0.0).rgb * mirror;
  colour += shine * (0.35 + 0.65 * lit) * (1.0 - min(colour, 1.0) * 0.86);
  a = pick(mid, back(pMid, q) + lean * 4.0, pMid.w).a * sPapers.y * mirror;
  colour *= mix(vec3(1), tMid, a);
  a = pick(crew, back(pCast, q), pCast.w).a * sPapers.z * mirror;
  colour *= mix(vec3(1), tCast, a);
  if (rain > 0.01) {
    vec2 r = vec2(p.x + p.y * 0.16, p.y); float drops = 0.0;
    for (int i = 0; i < 2; i++) {
      float s = 15.0 + float(i) * 11.0; float column = floor(r.x / s); float seed = hash(vec2(column, float(i) + 3.0));
      float fallen = fract(r.y / (250.0 + seed * 160.0) - time * (1.7 + seed * 0.9) + seed * 7.0);
      drops += (1.0 - smoothstep(0.35, 1.3, abs(fract(r.x / s) - 0.2 - seed * 0.6) * s)) * smoothstep(0.86, 0.97, fallen) * step(seed, 0.72);
    }
    colour *= 1.0 - drops * rain * 0.42 * above;
  }
  if (sHands.x > 0.003) colour *= mix(vec3(1), tCast, firm(pick(hands, back(pLeft, p), pLeft.w).r, 0.36) * sHands.x);
  if (sHands.y > 0.003) colour *= mix(vec3(1), tCast, firm(pick(hands, back(pRight, p), pRight.w).g, 0.36) * sHands.y);
  // O azul é o contorno que ensina a pose: um risco na parede, sem luz nem foco.
  colour *= 1.0 - texture(hands, uv).b * 0.46 * above;
  a = pick(front, back(pFront, p) + lean * 9.0, pFront.w).a * sPapers.w;
  colour *= mix(vec3(1), tFront, a);
  // Apagada a vela, sobra só um fundo frio com o que tem luz própria.
  vec3 dark = vec3(0.026, 0.019, 0.022) * (0.5 + fall) + shine * 0.5;
  colour = mix(dark, colour * lamp.w, lit);
  colour += (hash(p + fract(time)) - 0.5) / 190.0;
  ink = vec4(colour, 1.0);
}`;

export type Wall = ReturnType<typeof createWall>;
const UNITS = { relief: 0, far: 1, mid: 2, crew: 3, hands: 4, front: 5, glow: 6 } as const;
type Picture = Exclude<keyof typeof UNITS, "relief">;

/** A parede: um quadro só, em que a luz da vela passa por todos os papéis antes de chegar. */
export function createWall(canvas: HTMLCanvasElement) {
  const sheet = createSheet(canvas, FRAGMENT);
  const { gl } = sheet;
  const textures = Object.fromEntries(
    Object.entries(UNITS).map(([name, unit]) => {
      const texture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, name === "relief" || name === "glow" ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      gl.uniform1i(gl.getUniformLocation(gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram, name), unit);
      return [name, texture];
    }),
  ) as Record<keyof typeof UNITS, WebGLTexture>;
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  let box = { width: 1, height: 1, ratio: 1 };
  sheet.set({ bake: 0, taps: 8, sway: 1, time: 0, rain: 0 });

  /** O relevo da parede é calculado uma vez por tamanho e guardado. */
  const bake = () => {
    const [width, height] = [Math.min(2048, Math.round(box.width * Math.min(1, box.ratio))), Math.min(2048, Math.round(box.height * Math.min(1, box.ratio)))];
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textures.relief);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, textures.relief, 0);
    // A textura não pode ser lida enquanto é escrita.
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.viewport(0, 0, width, height);
    sheet.set({ bake: 1 });
    sheet.draw();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(frame);
    gl.bindTexture(gl.TEXTURE_2D, textures.relief);
    gl.viewport(0, 0, canvas.width, canvas.height);
    sheet.set({ bake: 0 });
  };
  return {
    size(width: number, height: number, ground: number, ratio: number) {
      box = { width, height, ratio };
      sheet.size(Math.round(width * ratio), Math.round(height * ratio));
      sheet.set({ size: [width, height], ground, px: ratio });
      bake();
    },
    /** Só as cores: não refaz nada. */
    paint(tone: Tone, papers: Papers) {
      sheet.set({ hot: rgbOf(tone.glow), warm: rgbOf(tone.wall), cold: rgbOf(tone.edge), shelf: rgbOf(tone.shelf), rim: rgbOf(tone.rim), tFar: rgbOf(papers.far), tMid: rgbOf(papers.mid), tCast: rgbOf(papers.cast), tFront: rgbOf(papers.front) });
    },
    /** Menos amostras na borda quando o aparelho é lento. */
    taps: (count: number) => sheet.set({ taps: count }),
    picture(name: Picture, image: HTMLCanvasElement) {
      gl.activeTexture(gl.TEXTURE0 + UNITS[name]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      if (name !== "glow") gl.generateMipmap(gl.TEXTURE_2D);
    },
    draw({ throws, lamp, time, rain, lit, sway }: { throws: Record<LayerId, Throw>; lamp: { x: number; y: number; reach: number; power: number }; time: number; rain: number; lit: number; sway: number }) {
      const of = ({ shear, tall, shift, blur }: Throw) => [shear, tall, shift, blur];
      sheet.set({
        lamp: [lamp.x, lamp.y, lamp.reach, lamp.power],
        time: time % 600,
        rain,
        lit,
        sway,
        pFar: of(throws.far),
        pMid: of(throws.mid),
        pCast: of(throws.cast),
        pLeft: of(throws.left),
        pRight: of(throws.right),
        pFront: of(throws.front),
        sHands: [throws.left.strength, throws.right.strength],
        sPapers: [throws.far.strength, throws.mid.strength, throws.cast.strength, throws.front.strength],
      });
      sheet.draw();
    },
    stop() {
      for (const texture of Object.values(textures)) gl.deleteTexture(texture);
      sheet.stop();
    },
  };
}
