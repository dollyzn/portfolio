/* Copia o que sai da caixa em pedaços de 16 bits. Roda na linha do som, separada da tela. */
class Gravador extends AudioWorkletProcessor {
  constructor() {
    super();
    this.pack = new Int16Array(8192);
    this.at = 0;
    this.live = true;
    this.port.onmessage = () => {
      this.port.postMessage({ last: this.pack.slice(0, this.at) });
      this.live = false;
    };
  }
  process([input]) {
    if (!this.live) return false;
    const left = input[0];
    if (!left) return true;
    const right = input[1] ?? left;
    for (let index = 0; index < left.length; index++) {
      this.pack[this.at++] = Math.max(-1, Math.min(1, left[index])) * 32767;
      this.pack[this.at++] = Math.max(-1, Math.min(1, right[index])) * 32767;
      if (this.at === this.pack.length) {
        this.port.postMessage({ pack: this.pack }, [this.pack.buffer]);
        this.pack = new Int16Array(8192);
        this.at = 0;
      }
    }
    return true;
  }
}
registerProcessor("gravador", Gravador);
