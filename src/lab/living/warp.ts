/** Quantos objetos podem estar vivos ao mesmo tempo. */
export const MOST = 4;

/** Um objeto vivo dobra a própria imagem: centro e tamanho em pontos da tela, giro em radianos. */
export type Bend = { x: number; y: number; s: number; a: number; squash: number; lean: number; jaw: number; mouth: number };
/** De que parte da imagem a tela é feita: canto e tamanho, em partes dela. */
export type Crop = { x: number; y: number; w: number; h: number };

const VERTEX = `#version 300 es
in vec2 spot; out vec2 at;
void main(){ at = vec2(spot.x, 1. - spot.y); gl_Position = vec4(spot * 2. - 1., 0., 1.); }`;
/** Para cada ponto da tela, de onde na imagem ele veio. Longe do objeto, nada se mexe. */
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 at; out vec4 colour;
uniform sampler2D image; uniform vec2 size; uniform vec4 crop; uniform int count;
uniform vec4 place[${MOST}]; uniform vec4 pose[${MOST}];
void main(){
  vec2 p = at * size;
  for (int i = 0; i < count; i++) {
    float s = place[i].z, c = cos(place[i].w), n = sin(place[i].w);
    vec2 d = (p - place[i].xy) / s;
    vec2 q = vec2(c * d.x + n * d.y, -n * d.x + c * d.y);
    vec2 m = vec2(q.x * .62, (q.y - .2) * .56);
    float near = exp(-pow(dot(m, m), 2.));
    if (near < .004) continue;
    float squash = pose[i].x, lean = pose[i].y, jaw = pose[i].z, mouth = pose[i].w;
    float foot = 1.9;
    vec2 move = vec2(-q.x * squash * .8, (q.y - foot) * squash);
    move.x += lean * (foot - q.y);
    // O queixo: só o que está abaixo da boca desce, e a pele estica até lá.
    move.y += jaw * .3 * smoothstep(-.1, .28, q.y - mouth) * exp(-q.x * q.x * .9);
    q -= move * near;
    p = place[i].xy + s * vec2(c * q.x - n * q.y, n * q.x + c * q.y);
  }
  vec2 from = crop.xy + clamp(p / size, 0., 1.) * crop.zw;
  colour = vec4(texture(image, from).rgb, 1.);
}`;

/** A mesma dobra, ponto a ponto e no sentido contrário: para onde na tela foi um lugar da imagem. Serve para desenhar a malha. */
export function bendAt(x: number, y: number, bends: readonly Bend[]) {
  for (const { x: cx, y: cy, s, a, squash, lean, jaw, mouth } of bends) {
    const [c, n] = [Math.cos(a), Math.sin(a)];
    const [dx, dy] = [(x - cx) / s, (y - cy) / s];
    const [qx, qy] = [c * dx + n * dy, -n * dx + c * dy];
    const near = Math.exp(-(((qx * 0.62) ** 2 + ((qy - 0.2) * 0.56) ** 2) ** 2));
    const chin = Math.min(1, Math.max(0, (qy - mouth + 0.1) / 0.38));
    const mx = (-qx * squash * 0.8 + lean * (1.9 - qy)) * near;
    const my = ((qy - 1.9) * squash + jaw * 0.3 * chin * chin * (3 - 2 * chin) * Math.exp(-qx * qx * 0.9)) * near;
    [x, y] = [cx + s * (c * (qx + mx) - n * (qy + my)), cy + s * (n * (qx + mx) + c * (qy + my))];
  }
  return { x, y };
}

/** Dobra a imagem na placa de vídeo. Vazio quando o aparelho não tem como: aí ela fica parada. */
export function createWarp() {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const spot = gl.getAttribLocation(program, "spot");
  gl.enableVertexAttribArray(spot);
  gl.vertexAttribPointer(spot, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [name, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]] as const) gl.texParameteri(gl.TEXTURE_2D, name, value);
  const at = Object.fromEntries(["size", "crop", "count", "place", "pose"].map((name) => [name, gl.getUniformLocation(program, name)]));
  return {
    canvas,
    load(source: TexImageSource) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    },
    /** `scale` leva as medidas da tela para os pontos do quadro. */
    draw(width: number, height: number, scale: number, crop: Crop, bends: readonly Bend[]) {
      const [wide, high] = [Math.round(width * scale), Math.round(height * scale)];
      if (canvas.width !== wide || canvas.height !== high) Object.assign(canvas, { width: wide, height: high });
      gl.viewport(0, 0, wide, high);
      gl.uniform2f(at.size, width, height);
      gl.uniform4f(at.crop, crop.x, crop.y, crop.w, crop.h);
      gl.uniform1i(at.count, bends.length);
      if (bends.length) {
        gl.uniform4fv(at.place, bends.flatMap(({ x, y, s, a }) => [x, y, s, a]));
        gl.uniform4fv(at.pose, bends.flatMap(({ squash, lean, jaw, mouth }) => [squash, lean, jaw, mouth]));
      }
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    stop() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
