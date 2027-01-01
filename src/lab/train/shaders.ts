/** Os três desenhos da janela: o mundo ao fundo, o que passa na frente dele e o vidro. */
const COMMON = /* glsl */ `
precision highp float;
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash2(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y * 97.0); }
float noise(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(i), hash(i + 1.0), f); }
float noise2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y); }
`;

export const PLAIN = /* glsl */ `
varying vec2 at;
void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

export const WORLD = /* glsl */ `
${COMMON}
varying vec2 at;
uniform float aspect, along, eye, sky, time, blur, pixel;
uniform vec3 high, low, glow, ink, fog, soil, lamp;
uniform vec2 moon;
uniform float sea, river, hills, lights, wires, dawn;
uniform vec2 tube;
const float REACH = 1.0;

vec3 heaven(vec2 p) {
  float up = clamp(p.y * 1.5, 0.0, 1.0);
  vec3 c = mix(low, high, pow(up, 0.62));
  c += glow * exp(-p.y * 7.0) * 0.55;
  vec2 to = p - moon;
  float far = length(to);
  vec3 halo = mix(lamp, glow, 0.55);
  c += halo * 0.34 * exp(-far * 8.0) + halo * 0.15 * exp(-far * 2.4);
  // Um crescente: o disco menos outro disco.
  float disc = smoothstep(0.0365, 0.034, far) * mix(1.0, smoothstep(0.030, 0.034, length(to - vec2(-0.014, 0.008))), dawn);
  c = mix(c, vec3(1.0, 0.96, 0.86) * (0.9 + 0.1 * noise2(to * 90.0)), disc);
  vec2 grid = p * 46.0;
  vec2 cell = floor(grid);
  float luck = hash2(cell + 3.0);
  vec2 spot = vec2(hash2(cell + 11.0), hash2(cell + 23.0)) * 0.7 + 0.15;
  float star = smoothstep(0.075, 0.0, length(fract(grid) - spot)) * step(0.72, luck);
  c += star * (0.45 + 0.55 * sin(time * (0.6 + luck) + luck * 40.0)) * smoothstep(0.05, 0.4, p.y) * (1.0 - dawn * 0.8) * 0.9;
  // Nuvens finas, paradas: estão longe demais para o trem.
  float cloud = noise2(vec2(p.x * 2.2 + time * 0.004, p.y * 9.0)) * 0.6 + noise2(vec2(p.x * 5.0, p.y * 21.0)) * 0.4;
  c = mix(c, mix(low, glow, 0.35), smoothstep(0.56, 0.95, cloud) * 0.34 * smoothstep(0.02, 0.22, p.y));
  return c;
}

void main() {
  vec2 p = vec2((at.x - 0.5) * aspect, at.y - sky) / REACH;
  vec3 c = heaven(vec2(p.x, max(p.y, 0.0)));
  // Três serras, cada uma no passo da distância dela.
  for (int i = 0; i < 3; i++) {
    float n = float(i);
    float away = i == 0 ? 7800.0 : i == 1 ? 2500.0 : 850.0;
    float s = along + p.x * away;
    float wave = i == 0 ? 2600.0 : i == 1 ? 900.0 : 330.0;
    float top = noise(s / wave + n * 7.3) * 0.64 + noise(s / wave * 2.7 + n * 3.1) * 0.26 + noise(s / wave * 7.1) * 0.1;
    float tall = (i == 0 ? 980.0 : i == 1 ? 190.0 : 42.0) * top * top * hills * (1.0 - sea * (i == 0 ? 0.35 : 1.0)) + 4.0;
    float edge = tall / away;
    float mask = smoothstep(edge + pixel, edge - pixel, p.y);
    vec3 body = mix(ink, fog, i == 0 ? 0.74 : i == 1 ? 0.46 : 0.2);
    body = mix(body, fog, smoothstep(edge, 0.0, p.y) * 0.36);
    c = mix(c, body, mask);
    // Casas acesas na encosta, longe.
    float block = away * 0.011;
    float house = floor(s / block);
    float luck = hash(house + n * 51.0);
    vec2 spot = vec2((house + 0.5) * block, 0.0);
    vec2 to = vec2((s - spot.x) / away, p.y - edge * (0.14 + 0.5 * hash(house + 9.0)));
    float lit = step(1.0 - lights * (i == 0 ? 0.18 : 0.5), luck) * mask;
    c += lamp * lit * (exp(-dot(to, to) * 420000.0) * 0.95 + exp(-dot(to, to) * 26000.0) * 0.16) * (0.75 + 0.25 * sin(time * 2.0 + luck * 90.0));
  }
  if (p.y < 0.0) {
    float deep = eye + river * 9.0;
    float away = deep / -p.y;
    float s = along + p.x * away;
    float water = max(sea * smoothstep(42.0, 46.0, away + noise(s / 9.0) * 5.0), river * smoothstep(122.0, 116.0, away));
    // O chão passa depressa demais perto da linha: ali ele é só um borrão.
    float calm = clamp(away / (6.0 + blur * 90.0), 0.0, 1.0);
    vec2 field = vec2(s / 26.0, away / 15.0);
    float plot = noise2(field) * 0.6 + noise2(field * vec2(3.1, 2.3)) * 0.4;
    float furrow = sin((away * 0.9 + noise2(vec2(s / 60.0, 0.0)) * 20.0) * 1.3) * 0.5 + 0.5;
    vec3 land = mix(ink, soil, 0.25 + plot * 0.6 * calm + furrow * 0.16 * (1.0 - lights) * smoothstep(20.0, 60.0, away));
    land = mix(land, fog, smoothstep(30.0, 900.0, away) * 0.62);
    vec3 shine = heaven(vec2(p.x, -p.y * 0.9 + 0.012)) * 0.62 + high * 0.1;
    float ripple = noise2(vec2(s * 0.16 + time * 0.6, log(away) * 42.0 - time * 1.2));
    float path = exp(-abs(p.x - moon.x) * (5.0 + away * 0.012)) ;
    shine += lamp * path * smoothstep(0.52, 0.86, ripple) * 0.95;
    shine *= 0.78 + ripple * 0.34;
    c = mix(land, shine, water);
    c = mix(c, fog, smoothstep(-0.035, 0.0, p.y) * 0.5);
  }
  // Os fios sobem e descem entre os postes: é o que os olhos seguem.
  if (wires > 0.01) {
    float away = 8.0;
    float span = fract((along + p.x * away) / 46.0);
    for (int i = 0; i < 3; i++) {
      float top = 6.95 - float(i / 2) * 0.62 + (i == 1 ? 0.24 : 0.0) - 3.6 * span * (1.0 - span) * (1.0 + float(i) * 0.08);
      float y = (top - eye) / away;
      c = mix(c, ink, smoothstep(0.0018 + pixel, 0.0016 - pixel * 0.4, abs(p.y - y)) * wires * 0.9);
    }
  }
  // O túnel: uma parede que entra pela direita e cobre tudo.
  float wall = along + p.x * 3.4;
  float inside = smoothstep(-0.05, 0.05, wall - tube.x) * smoothstep(0.05, -0.05, wall - tube.y);
  if (inside > 0.0) {
    float dim = 0.5 + 0.5 * noise2(vec2(wall * mix(1.6, 0.12, blur), p.y * 16.0));
    vec3 stone = mix(ink * 0.55, soil * 0.5, dim * 0.7) * (0.9 + 0.3 * smoothstep(-0.5, 0.1, p.y));
    stone += ink * 0.4 * smoothstep(0.012, 0.0, abs(p.y + 0.2)) + ink * 0.3 * smoothstep(0.01, 0.0, abs(p.y + 0.16));
    // As luzes do túnel viram riscos com a velocidade.
    float gap = fract(wall / 17.0) - 0.5;
    float streak = smoothstep(0.03 + blur * 0.16, 0.0, abs(gap)) ;
    stone += lamp * streak * (exp(-pow((p.y - 0.27) * 34.0, 2.0)) * 0.9 + exp(-abs(p.y - 0.27) * 6.0) * 0.16);
    float rim = smoothstep(0.55, 0.3, min(abs(wall - tube.x), abs(wall - tube.y)));
    stone = mix(stone, mix(ink, soil, 0.9), rim * 0.8);
    c = mix(c, stone, inside);
  }
  gl_FragColor = vec4(c, 1.0);
}
`;

export const THINGS_VERTEX = /* glsl */ `
attribute vec4 spot;
attribute vec4 cell;
attribute vec3 more;
uniform float aspect, along, eye, sky, river;
varying vec2 sheet, inner;
varying vec4 box;
varying float away, luck, smear, side;
uniform float blur, speed;
void main() {
  // spot: onde na linha, distância, largura, altura. more: altura do chão, sorte, espelho.
  away = spot.y;
  luck = more.y;
  float wide = spot.z;
  // O rastro de um quadro: o que está perto estica.
  smear = min(1.6, speed * 0.02 * blur / wide);
  float grow = 1.0 + smear;
  vec2 p = vec2((spot.x - along + (position.x) * wide * grow) / away, (more.x - eye + (position.y + 0.5) * spot.w) / away);
  side = p.x;
  inner = vec2((position.x * grow) + 0.5, uv.y);
  if (more.z > 0.5) inner.x = 1.0 - inner.x;
  box = cell;
  sheet = vec2(0.0);
  gl_Position = vec4(p.x / aspect * 2.0, (p.y + sky) * 2.0 - 1.0, 0.0, 1.0);
}
`;
export const THINGS = /* glsl */ `
${COMMON}
uniform sampler2D atlas;
uniform vec3 ink, fog, soil, lamp, cool;
uniform vec2 tube;
uniform float time, along, aspect, sky;
varying vec2 inner;
varying vec4 box;
varying float away, luck, smear, side;
vec4 take(float x) {
  vec2 on = vec2(x, inner.y);
  if (on.x < 0.0 || on.x > 1.0) return vec4(0.0);
  vec4 t = texture2D(atlas, box.xy + on * box.zw);
  return vec4(t.rgb * t.a, t.a);
}
void main() {
  vec4 t = take(inner.x);
  if (smear > 0.02) {
    t *= 0.2;
    float shake = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    for (int i = 1; i < 3; i++) { float d = smear * 0.24 * (float(i) + shake); t += (take(inner.x + d) + take(inner.x - d)) * 0.2; }
  }
  // Dentro do túnel só existe a parede.
  float wall = along + side * 3.4;
  if (t.a < 0.01 || (wall > tube.x && wall < tube.y)) discard;
  vec2 tone = t.rg / t.a;
  float mist = 1.0 - exp(-away / 430.0);
  vec3 c = mix(ink * (0.35 + tone.r * 1.5), soil, tone.r * 0.42);
  c = mix(c, fog, mist * 0.8);
  float light = smoothstep(0.02, 0.12, tone.g) * tone.g;
  vec3 bulb = mix(lamp, cool, step(0.86, fract(luck * 7.0)));
  c = mix(c, bulb * (0.72 + 0.5 * tone.g), light * (1.0 - mist * 0.35));
  gl_FragColor = vec4(c, t.a);
}
`;

export const GLASS = /* glsl */ `
${COMMON}
varying vec2 at;
uniform sampler2D world;
uniform vec2 size;
uniform vec4 frame; // esquerda, baixo, largura, altura da janela, em pixels
uniform float open, rain, speed, time, tunnel, sway, still;
uniform vec3 wallHigh, wallLow, metal, cloth, lamp;

// A gota, vista por dentro: para onde ela entorta a luz, e quanto dela há aqui.
vec3 beads(vec2 p, float scale, float amount, float seed) {
  vec2 grid = p * scale;
  vec2 cell = floor(grid);
  vec3 sum = vec3(0.0);
  float luck = hash2(cell + seed);
  float life = fract(time * 0.035 * (0.5 + luck) + hash2(cell + seed + 7.0));
  float born = smoothstep(0.0, 0.06, life) * smoothstep(1.0, 0.72, life);
  if (luck > amount) return sum;
  vec2 spot = vec2(hash2(cell + seed + 1.7), hash2(cell + seed + 4.1)) * 0.5 + 0.25;
  float round = (0.1 + 0.2 * hash2(cell + seed + 9.3)) * born;
  vec2 to = fract(grid) - spot;
  to.x *= 1.0 + 0.2 * sin(luck * 30.0);
  float far = length(to) / max(round, 0.001);
  return far < 1.0 ? vec3(to / max(round, 0.001) * far, smoothstep(1.0, 0.78, far)) : sum;
}
// As que correm: descem em linha com o trem parado, e quase deitadas com ele correndo.
vec3 streams(vec2 p, float scale, float amount, float seed) {
  float lean = mix(0.16, 1.24, smoothstep(0.0, 1.0, speed));
  mat2 turn = mat2(cos(lean), -sin(lean), sin(lean), cos(lean));
  vec2 q = turn * p * scale;
  float lane = floor(q.x);
  float luck = hash(lane + seed);
  if (luck > amount) return vec3(0.0);
  float pace = (0.25 + luck * 0.5) * (0.6 + speed * 1.5);
  float y = q.y * 0.3 + time * pace + hash(lane + seed + 5.0) * 9.0;
  // Ela para, junta água e dispara.
  y += sin(y * 6.28 + luck * 9.0) * 0.1;
  float run = floor(y);
  float part = fract(y);
  float x = fract(q.x) - 0.5 + sin(q.y * 1.7 + run) * 0.12 - (hash(run + lane * 3.0) - 0.5) * 0.3;
  float head = length(vec2(x * 1.0, (part - 0.12) / 0.3 )) / 0.17;
  vec3 drop = head < 1.0 ? vec3(vec2(x / 0.17, (part - 0.12) / 0.06) * 0.6 * head, smoothstep(1.0, 0.7, head)) : vec3(0.0);
  float tail = smoothstep(0.075, 0.03, abs(x)) * step(0.12, part) * (1.0 - part);
  drop.z = max(drop.z, tail * 0.75);
  drop.x += x * tail * 7.0;
  return vec3(drop.xy * turn, drop.z);
}

void main() {
  vec2 pixel = at * size;
  vec2 in_ = pixel - frame.xy;
  vec2 on = in_ / frame.zw;
  float round = 26.0;
  vec2 corner = abs(in_ - frame.zw * 0.5) - frame.zw * 0.5 + round;
  float edge = length(max(corner, 0.0)) + min(max(corner.x, corner.y), 0.0) - round;
  // A parede do vagão.
  vec3 wood = mix(wallLow, wallHigh, smoothstep(0.0, 1.0, at.y)) * (0.94 + 0.06 * sin(pixel.x * 0.42 + noise(pixel.x * 0.05) * 5.0));
  wood *= 1.0 - 0.34 * smoothstep(60.0, 0.0, edge) * smoothstep(0.0, 1.0, at.y + 0.2);
  wood += lamp * 0.05 * (1.0 - tunnel * 0.4) * smoothstep(0.5, 1.0, at.y);
  float rail = 11.0;
  vec3 c = wood;
  if (edge > 0.0 && edge < rail) {
    float across = edge / rail;
    c = metal * (0.55 + 0.6 * sin(across * 3.1416)) * (0.72 + 0.4 * on.y);
  }
  float slide = frame.w * (1.0 - open * 0.66);
  if (edge <= 0.0) {
    vec2 world_ = on;
    float glass = step(in_.y, slide);
    vec2 p = in_ / frame.w;
    vec3 drop = vec3(0.0);
    float wet = 0.0;
    if (glass > 0.5) {
      drop = beads(p, 17.0, rain * 0.82, 1.0) + beads(p + 0.31, 34.0, rain * 0.9, 20.0) * 0.8 + beads(p + 0.17, 62.0, rain * 0.75, 40.0) * 0.6;
      vec3 run = streams(p, 13.0, rain * 0.72, 3.0) + streams(p + 0.4, 22.0, rain * 0.6, 60.0);
      drop.xy = mix(drop.xy, run.xy, step(0.02, run.z));
      drop.z = max(drop.z, run.z);
      wet = rain * 2.6 + 0.35;
    }
    float clear = clamp(drop.z, 0.0, 1.0);
    vec2 bend = -drop.xy * clear * vec2(0.085 * frame.w / frame.z, 0.13);
    float lod = glass * wet * (1.0 - clear);
    c = textureLod(world, clamp(world_ + bend, 0.001, 0.999), lod).rgb;
    // Luz que se espalha no ar e no vidro molhado.
    c += max(textureLod(world, world_, 4.5).rgb - 0.2, 0.0) * (0.34 + glass * rain * 0.5);
    if (glass > 0.5) {
      c *= 1.0 - 0.1 * (1.0 - clear);
      c += clear * smoothstep(0.2, 0.9, dot(normalize(drop.xy + 0.001), vec2(-0.6, 0.8))) * (0.035 + c * 0.3);
      // O vagão se vê no vidro, mais ainda com o escuro do túnel lá fora.
      float mirror = 0.045 + tunnel * 0.2;
      vec2 m = on * vec2(frame.z / frame.w, 1.0);
      float lampA = exp(-pow(length((m - vec2(frame.z / frame.w * 0.27, 0.8)) * vec2(1.0, 2.6)) * 7.0, 2.0));
      float lampB = exp(-pow(length((m - vec2(frame.z / frame.w * 0.74, 0.8)) * vec2(1.0, 2.6)) * 7.0, 2.0));
      // Quem olha também aparece: cabeça e ombros, sem rosto.
      vec2 me = m - vec2(frame.z / frame.w * 0.5, 0.0);
      float head = smoothstep(0.125, 0.085, length((me - vec2(0.0, 0.43)) * vec2(1.16, 0.92)));
      float torso = smoothstep(0.0, 0.05, 0.31 - me.y - pow(abs(me.x) * 2.7, 3.2));
      float body = max(head, torso) * (0.45 + tunnel * 0.55);
      c += lamp * mirror * (lampA + lampB) * 2.0 * (1.0 - body) + lamp * mirror * 0.12 * (1.0 - body);
      c = mix(c, c * 0.72 + cloth * mirror * 0.34, body * 0.5);
    }
    // O trinco: a barra que se arrasta.
    float bar = abs(in_.y - slide);
    if (bar < 9.0) c = metal * (0.45 + 0.75 * sqrt(1.0 - bar / 9.0)) * (0.85 + 0.15 * on.y);
    float knob = max(abs(in_.x - frame.z * 0.5) - 44.0, abs(in_.y - slide + 12.0) - 9.0);
    if (knob < 0.0 && in_.y < slide) c = metal * (0.95 - 0.4 * smoothstep(-9.0, 0.0, knob));
    c *= 1.0 - 0.34 * smoothstep(-22.0, 0.0, edge);
    // As cortinas respiram com o vento que entra.
    float width = min(0.16, 74.0 / frame.z);
    for (int i = 0; i < 2; i++) {
      float side = i == 0 ? on.x : 1.0 - on.x;
      float drift = (1.0 - still) * sway * (1.0 - on.y) * (sin(time * 2.1 + on.y * 5.0 + float(i) * 2.0) * 0.5 + sin(time * 3.7 + on.y * 9.0) * 0.28 + 0.55) * (i == 0 ? 0.3 : 1.0);
      float hem = width * (0.82 + 0.22 * on.y * on.y + 0.16 * sin(on.y * 7.0 + float(i))) * (1.0 + drift * 1.7);
      float fold = sin(side / hem * 15.0 + sin(on.y * 4.0 + time * 0.7 * sway) * 1.2 + drift * 5.0);
      float cover = smoothstep(hem, hem - 1.6 / frame.z, side);
      vec3 stuff = cloth * (0.5 + 0.28 * fold + 0.24 * on.y) + lamp * 0.05 * on.y;
      c = mix(c * (1.0 - 0.3 * smoothstep(hem * 1.35, hem, side)), stuff, cover);
    }
  }
  c += (hash2(pixel + fract(time) * 61.0) - 0.5) * 0.014;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}
`;
