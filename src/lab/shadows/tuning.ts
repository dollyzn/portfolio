/**
 * Tudo que se ajusta no Teatro depois de testar com mãos de verdade. Nenhum outro arquivo
 * guarda número de tolerância ou de suavização. Com `?diagnostico=1`, os principais
 * aparecem na tela com um controle para mexer na hora.
 */
export const TUNING = {
  pose: {
    /** De 0 a 1: o quanto a mão precisa parecer a pose. Menor aceita mais, maior troca menos por engano. */
    need: 0.62,
    /** Já sendo o bicho, basta isto para continuar sendo: abrir e fechar os dedos não pode desfazê-lo. */
    keep: 0.3,
    /** Quanto a pose nova precisa ganhar da segunda colocada. */
    margin: 0.12,
    /** Segundos segurando a pose até virar bicho. */
    hold: 0.6,
    /** Segundos que uma leitura diferente precisa insistir para valer. Abaixo disto é engano da câmera. */
    doubt: 0.18,
    /** Segundos com a pose desfeita até o bicho se soltar. */
    release: 0.38,
    /** Duas mãos fazem um bicho só quando estão a até tantos palmos uma da outra. */
    together: 3.6,
    /** Inclinação, em graus, em que a mão aberta deixa de ser pássaro e passa a ser cachorro. No meio, nenhum dos dois. */
    upright: 38,
    lying: 60,
    /** Segundos de uma pose desconhecida até os dedos brotarem. */
    sprout: 0.9,
  },
  finger: {
    /** Da junta à ponta, em linha reta, dividido pelo comprimento do dedo: dobrado e esticado. */
    bent: 0.72,
    straight: 0.97,
    /** Do pulso à ponta, dividido pelo pulso à base: dobrado e esticado. */
    near: 1.15,
    far: 1.72,
  },
  steady: {
    /** Filtro dos dedos: com a mão parada, menor treme menos; `quick` devolve a pressa quando ela se mexe. */
    fingers: { still: 1.5, quick: 2.2 },
    place: { still: 1.9, quick: 3.2 },
    /** Segundos sem ver a mão até a sombra sumir. */
    lost: 0.5,
    /** Largura dos dedos medida na imagem: de quanto em quanto ela muda por leitura. */
    width: 0.06,
  },
  depth: {
    /** Palmos da mão em relação à largura da imagem: longe da luz e perto dela. */
    far: 0.1,
    near: 0.34,
    /** Quanto a sombra cresce de um extremo ao outro. */
    small: 0.82,
    large: 1.75,
    /** A borda da sombra, em partes da altura da tela: nítida longe da vela, macia perto dela. */
    crisp: 0.0018,
    soft: 0.021,
  },
  flame: {
    /** O balanço da chama. Nada aqui pisca: a luz muda no máximo uns 5% e devagar. */
    sway: 1,
    breath: 0.035,
  },
};
export type Tuning = typeof TUNING;
