/**
 * No toque a câmera não gira: o que ficar fora da tela, ninguém acerta. Puxa
 * uma coisa para dentro da vista, sem tirar do lugar quando já cabe.
 *
 * `edge` é a metade da largura visível a um metro de distância, `half` a
 * metade da largura da coisa.
 */
export const within = (x: number, z: number, half: number, edge: number) => Math.sign(x) * Math.min(Math.abs(x), Math.max(0, Math.abs(z) * edge * 0.96 - half));
