// A agulha: lê a gravação de um giro na posição em que o disco está, para a frente e para trás.
registerProcessor(
  "agulha",
  class extends AudioWorkletProcessor {
    sides = null;
    old = null;
    blend = 1;
    pos = 0;
    speed = 0;
    aim = 1;
    goal = null;
    long = 1;
    count = 0;
    tick = 0;
    constructor() {
      super();
      // Os estalos moram em lugares fixos do disco: voltam a cada giro.
      this.dust = Array.from({ length: 9 }, () => [Math.random(), 0.25 + Math.random() * 0.75]).sort((a, b) => a[0] - b[0]);
      this.port.onmessage = ({ data }) => {
        if (data.sides) {
          this.old = this.sides;
          this.sides = data.sides;
          this.long = data.long;
          this.blend = this.old ? 0 : 1;
        }
        if (data.pos !== undefined) this.pos = data.pos;
        if (data.aim !== undefined) this.aim = data.aim;
        if (data.goal !== undefined) this.goal = data.goal;
      };
    }
    read(side, pos) {
      const at = (pos - Math.floor(pos)) * side.length;
      const index = Math.floor(at);
      const part = at - index;
      const a = side[index % side.length];
      return a + (side[(index + 1) % side.length] - a) * part;
    }
    process(_, [[left, right]]) {
      const turn = 1 / (sampleRate * this.long);
      // Com a mão no disco, ele persegue o dedo. Solto, o motor leva de volta à velocidade dele.
      const [ease, pull] = this.goal === null ? [1 - Math.exp(-1 / (sampleRate * 0.16)), 0] : [1 - Math.exp(-1 / (sampleRate * 0.012)), this.long * 22];
      for (let at = 0; at < left.length; at++) {
        const wish = this.goal === null ? this.aim : Math.max(-9, Math.min(9, (this.goal - this.pos) * pull));
        this.speed += (wish - this.speed) * ease;
        const before = this.pos - Math.floor(this.pos);
        this.pos += this.speed * turn;
        const now = this.pos - Math.floor(this.pos);
        const fast = Math.abs(this.speed);
        for (const [where, loud] of this.dust) if ((before < where && now >= where) || (before > where && now <= where && before - now < 0.5)) this.tick = loud * 0.05;
        this.tick *= 0.86;
        const dirt = (this.tick * (Math.random() * 2 - 1) + (Math.random() * 2 - 1) * 0.0016) * Math.min(1, fast);
        let [l, r] = [dirt, dirt];
        if (this.sides) {
          // Parado não há som, e a partida não estala.
          const loud = Math.min(1, fast * 3.2);
          l += this.read(this.sides[0], this.pos) * loud * this.blend;
          r += this.read(this.sides[1], this.pos) * loud * this.blend;
          if (this.old) {
            l += this.read(this.old[0], this.pos) * loud * (1 - this.blend);
            r += this.read(this.old[1], this.pos) * loud * (1 - this.blend);
            this.blend += 1 / (sampleRate * 0.05);
            if (this.blend >= 1) [this.blend, this.old] = [1, null];
          }
        }
        left[at] = l;
        if (right) right[at] = r;
      }
      if ((this.count += left.length) >= 1024) {
        this.count = 0;
        this.port.postMessage([this.pos, this.speed, currentTime]);
      }
      return true;
    }
  },
);
