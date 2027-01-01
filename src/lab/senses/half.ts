/** O valor de cada meia precisão possível: são só 65.536. */
function table() {
  const bits = new Uint32Array(65_536);
  for (let half = 0; half < 65_536; half++) {
    const [sign, power, part] = [(half & 0x8000) << 16, (half >> 10) & 31, half & 1023];
    if (power === 31) bits[half] = sign | 0x7f800000 | (part << 13);
    else if (power) bits[half] = sign | ((power + 112) << 23) | (part << 13);
    else if (part) {
      const shift = Math.clz32(part) - 21;
      bits[half] = sign | ((113 - shift) << 23) | (((part << shift) & 1023) << 13);
    } else bits[half] = sign;
  }
  return bits;
}

/**
 * Remonta um modelo guardado com os pesos em meia precisão, que desce na metade do
 * tamanho. O começo do arquivo diz onde cada bloco de pesos estava; o resto é igual ao original.
 */
export function unpackHalf(packed: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> {
  const head = new DataView(packed.buffer, packed.byteOffset);
  const [size, count, rest] = [0, 4, 8].map((at) => head.getUint32(at, true));
  const values = table();
  const out = new Uint8Array(size);
  let from = 12 + count * 8;
  let half = from + rest + ((from + rest) % 2);
  let last = 0;
  const view = new DataView(out.buffer);
  for (let block = 0; block < count; block++) {
    const [start, long] = [head.getUint32(12 + block * 8, true), head.getUint32(16 + block * 8, true)];
    out.set(packed.subarray(from, from + start - last), last);
    from += start - last;
    for (let at = 0; at < long; at += 4, half += 2) view.setUint32(start + at, values[packed[half] | (packed[half + 1] << 8)], true);
    last = start + long;
  }
  out.set(packed.subarray(from, from + size - last), last);
  return out;
}
