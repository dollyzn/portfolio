/** Uma folha de luz: um retângulo do tamanho da tela pintado por um shader, ponto a ponto. */
const VERTEX = `#version 300 es
in vec2 corner; out vec2 at; void main() { at = corner * 0.5 + 0.5; gl_Position = vec4(corner, 0.0, 1.0); }`;

export type Uniform = number | readonly number[] | Float32Array;

export function createSheet(canvas: HTMLCanvasElement, fragment: string) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
  if (!gl) throw new Error("webgl2");
  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader) ?? "shader");
    gl.attachShader(program, shader);
  }
  gl.bindAttribLocation(program, 0, "corner");
  gl.linkProgram(program);
  gl.useProgram(program);
  const corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const places = new Map<string, WebGLUniformLocation | null>();
  const place = (name: string) => {
    if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
    return places.get(name)!;
  };
  return {
    gl,
    size(width: number, height: number) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    },
    set(values: Record<string, Uniform>) {
      for (const [name, value] of Object.entries(values)) {
        if (typeof value === "number") gl.uniform1f(place(name), value);
        else if (value.length === 2) gl.uniform2fv(place(name), value as Float32Array);
        else if (value.length === 3) gl.uniform3fv(place(name), value as Float32Array);
        else if (value.length === 4) gl.uniform4fv(place(name), value as Float32Array);
        else gl.uniform1fv(place(name), value as Float32Array);
      }
    },
    /** Uma tabela de valores de 0 a 255 que o shader lê como imagem. */
    table(name: string, unit: number, width: number, height: number, smooth = true) {
      const texture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, side === gl.TEXTURE_WRAP_T ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      for (const way of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, way, smooth ? gl.LINEAR : gl.NEAREST);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, width, height, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(width * height));
      gl.uniform1i(place(name), unit);
      return {
        row(at: number, data: Uint8Array) {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, at, width, 1, gl.RED, gl.UNSIGNED_BYTE, data);
        },
      };
    },
    draw: () => gl.drawArrays(gl.TRIANGLES, 0, 3),
    stop: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
  };
}
export type Sheet = ReturnType<typeof createSheet>;

/** `#rrggbb` em três números de 0 a 1. */
export const rgbOf = (hex: string): [number, number, number] => {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
};
