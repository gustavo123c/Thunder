import type { RunWorkoutType } from './workout-generator';

/**
 * Plain-language explanation of each session type, for beginners. The single place to
 * add or edit them: the plan screen and the workout sheet read from here.
 */
export type SessionGuide = {
  /** What it is, in one or two sentences. */
  what: string;
  /** How to do it, step by step. */
  how: readonly string[];
  /** What it is good for. */
  why: string;
  /** One tip for beginners. */
  tip: string;
};

export const SESSION_GUIDE: Record<RunWorkoutType, SessionGuide> = {
  easy: {
    what: 'Uma corrida tranquila, num ritmo em que você consegue conversar frases inteiras. É a base de quase todo plano.',
    how: [
      'Comece caminhando 3 a 5 minutos.',
      'Passe para um trote leve e mantenha o mesmo ritmo até o fim do tempo.',
      'Se a respiração apertar a ponto de não conseguir falar, diminua ou caminhe um pouco.',
    ],
    why: 'Fortalece coração, pulmões, músculos e tendões com pouco desgaste. É o que permite treinar mais sem se machucar.',
    tip: 'Devagar demais não existe aqui. Se parecer fácil, está certo.',
  },
  recovery: {
    what: 'Uma corrida bem leve e curta, mais lenta que a rodagem, feita no dia seguinte a um treino puxado.',
    how: [
      'Trote no ritmo mais confortável possível, quase caminhando.',
      'Mantenha o tempo curto, como o plano indica.',
      'Pode alternar com caminhada sempre que quiser.',
    ],
    why: 'Ativa a circulação e ajuda o corpo a se recuperar, sem somar cansaço.',
    tip: 'Se algo doer ou o corpo estiver muito cansado, trocar por uma caminhada também vale.',
  },
  long: {
    what: 'A corrida mais longa da semana, em ritmo leve. O objetivo é o tempo em movimento, não a velocidade.',
    how: [
      'Comece mais devagar do que a sua rodagem.',
      'Mantenha um ritmo em que ainda dá para conversar durante todo o percurso.',
      'Leve água se passar de uma hora e faça pausas curtas para beber, se precisar.',
    ],
    why: 'Ensina o corpo a correr por mais tempo: melhora a resistência e o uso de energia.',
    tip: 'Termine com a sensação de que ainda daria para correr um pouco mais.',
  },
  progressive: {
    what: 'Uma corrida que começa leve e vai ficando um pouco mais rápida em cada parte.',
    how: [
      'Primeira parte: ritmo leve, de conversa.',
      'Parte do meio: acelere um pouco, falando frases curtas.',
      'Parte final: o ritmo mais forte do treino, ainda sob controle.',
      'Termine com alguns minutos de trote ou caminhada.',
    ],
    why: 'Treina o controle do ritmo e ensina a terminar forte sem se esgotar no começo.',
    tip: 'Se a parte final ficar difícil demais, você acelerou cedo: na próxima, segure mais no início.',
  },
  intervals: {
    what: 'Trechos curtos e rápidos (os "tiros") com pausas de recuperação entre eles.',
    how: [
      'Aqueça com trote leve e alguns educativos.',
      'Corra cada tiro forte: só dá para dizer uma ou duas palavras.',
      'Na recuperação, caminhe ou trote bem devagar até a respiração acalmar.',
      'Repita o número de vezes indicado e termine com o desaquecimento.',
    ],
    why: 'Deixa você mais rápido e melhora a capacidade do coração e dos pulmões.',
    tip: 'Comece os primeiros tiros um pouco mais devagar. O último deve sair igual ao primeiro.',
  },
  fartlek: {
    what: 'Fartlek quer dizer "brincadeira de velocidade" em sueco: você alterna trechos mais fortes e mais leves sem parar de correr.',
    how: [
      'Aqueça com trote leve.',
      'Alterne: alguns minutos mais forte, depois alguns minutos leve, como o treino indica.',
      'Use o relógio ou referências do caminho, como postes e esquinas.',
      'Termine com trote leve ou caminhada.',
    ],
    why: 'Melhora a velocidade e o fôlego de um jeito mais livre e divertido que os tiros.',
    tip: 'O trecho "forte" não é um sprint: é um ritmo que você aguentaria por vários minutos.',
  },
  tempo: {
    what: 'Um treino no ritmo "confortavelmente forte", também chamado de limiar ou tempo run: dá para falar só poucas palavras.',
    how: [
      'Aqueça com trote leve.',
      'Corra os blocos de limiar num ritmo firme e constante.',
      'Se houver pausas, trote leve entre os blocos.',
      'Termine com o desaquecimento.',
    ],
    why: 'Ensina o corpo a sustentar um ritmo mais rápido por mais tempo, o que ajuda muito em provas de 5 a 21 km.',
    tip: 'Se você não consegue manter o ritmo até o fim de um bloco, começou rápido demais.',
  },
  hills: {
    what: 'Subidas curtas e fortes numa ladeira, com descida devagar para recuperar.',
    how: [
      'Escolha uma ladeira moderada e aqueça antes.',
      'Suba forte pelo tempo indicado, com passadas curtas e o tronco levemente à frente.',
      'Desça caminhando ou trotando devagar.',
      'Repita o número de vezes indicado.',
    ],
    why: 'Fortalece pernas, panturrilhas e glúteos e melhora a passada, com menos impacto que um tiro no plano.',
    tip: 'Olhe para a frente, não para o chão, e use os braços para ajudar na subida.',
  },
};
