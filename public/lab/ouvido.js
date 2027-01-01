// Junta o som do microfone em pedaços de 1024 amostras e entrega para a página.
registerProcessor(
  "ouvido",
  class extends AudioWorkletProcessor {
    block = new Float32Array(1024);
    at = 0;
    process([[channel]]) {
      if (!channel) return true;
      for (let from = 0; from < channel.length; ) {
        const part = Math.min(channel.length - from, 1024 - this.at);
        this.block.set(channel.subarray(from, from + part), this.at);
        this.at += part;
        from += part;
        if (this.at === 1024) {
          this.port.postMessage(this.block.slice());
          this.at = 0;
        }
      }
      return true;
    }
  },
);
