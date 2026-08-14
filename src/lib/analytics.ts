import type { Dia, Post } from "./instagram";

/**
 * Régua do "Heater de Intenção".
 *
 * A definição original — Saves/Views ≥ 2,5× a mediana — não funciona nesta
 * conta: em 30 dias, 11 dos 20 Reels tiveram ZERO salvamentos, então a mediana
 * de Saves/Views é 0 e qualquer post com 1 save viraria heater.
 *
 * A régua atual usa retenção (tempo médio assistido, que tem variância em 100%
 * dos posts) como sinal denso, com salvamento ≥ 1 confirmando intenção de
 * consulta técnica. Os dois multiplicadores ficam aqui em cima de propósito:
 * são o botão que se gira quando o volume de salvamentos subir.
 */
/**
 * Calibrado contra os 19 reels de 30 dias (scripts/calibrar-heater.mjs):
 *
 *   ×mediana   saves≥0   saves≥1   saves≥2
 *     1,00        10         4         3
 *     1,15         4         1         1
 *     1,30         2         0         0   ← régua anterior, marcava nada
 *
 * 1,00× lê como "reteve acima da mediana E alguém salvou". Parece frouxo, mas
 * nesta conta é o corte que produz um Top 5 de verdade — e os quatro que passam
 * são todos pergunta técnica ou mito, que é o sinal de intenção procurado.
 *
 * Quando o volume de salvamentos subir, aperte. A tela deixa girar o dial sem
 * mexer em código; estes são só os valores iniciais.
 */
export const HEATER_RETENCAO_X = 1.0;
export const HEATER_SAVES_MIN = 1;

export function mediana(valores: number[]): number {
  if (valores.length === 0) return 0;
  const ord = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(ord.length / 2);
  return ord.length % 2 ? ord[meio] : (ord[meio - 1] + ord[meio]) / 2;
}

const soma = (ns: number[]) => ns.reduce((a, b) => a + b, 0);

/** Variação percentual. `null` quando a base é zero — não existe "+∞%". */
export function variacao(atual: number, anterior: number): number | null {
  if (anterior === 0) return null;
  return ((atual - anterior) / anterior) * 100;
}

export interface Kpi {
  rotulo: string;
  valor: number;
  delta: number | null;
  serie: number[];
  /** Quando presente, a UI mostra em vez do número — para métrica indisponível. */
  indisponivel?: string;
}

function fatiar(dias: Dia[], janela: number) {
  const ord = [...dias].sort((a, b) => a.dia.localeCompare(b.dia));
  return {
    atual: ord.slice(-janela),
    anterior: ord.slice(-janela * 2, -janela),
  };
}

export function kpis(dias: Dia[], janela: number): Kpi[] {
  const { atual, anterior } = fatiar(dias, janela);

  const montar = (
    rotulo: string,
    pegar: (d: Dia) => number,
  ): Kpi => {
    const serie = atual.map(pegar);
    return {
      rotulo,
      valor: soma(serie),
      delta: variacao(soma(serie), soma(anterior.map(pegar))),
      serie,
    };
  };

  return [
    montar(`Views IG · ${janela}d`, (d) => d.views),
    montar(`Saves · ${janela}d`, (d) => d.saves),
    montar(`Contas engajadas · ${janela}d`, (d) => d.contasEngajadas),
  ];
}

export interface PostAnalisado extends Post {
  /** Salvamentos por mil views — a escala em que o número é legível. */
  savesPorMil: number;
  sharesPorMil: number;
  /** Tempo assistido dividido pela mediana do período. 1,0 = na mediana. */
  retencaoRelativa: number;
  heater: boolean;
  /** Passou na retenção mas não teve salvamento — o "quase lá". */
  quaseLa: boolean;
}

export interface Analise {
  posts: PostAnalisado[];
  heaters: PostAnalisado[];
  quaseLa: PostAnalisado[];
  medianaWatchMs: number;
  limiarWatchMs: number;
  medianaSavesPorMil: number;
  /** Quantos posts do período tiveram zero salvamentos. */
  semSaves: number;
}

export interface Regua {
  retencaoX: number;
  savesMin: number;
}

export const REGUA_PADRAO: Regua = {
  retencaoX: HEATER_RETENCAO_X,
  savesMin: HEATER_SAVES_MIN,
};

export function analisar(posts: Post[], regua: Regua = REGUA_PADRAO): Analise {
  const comWatch = posts.filter((p) => p.watchTimeMs != null);
  const medianaWatchMs = mediana(comWatch.map((p) => p.watchTimeMs as number));
  const limiarWatchMs = medianaWatchMs * regua.retencaoX;

  const analisados: PostAnalisado[] = posts.map((p) => {
    const porMil = (n: number) => (p.views > 0 ? (n / p.views) * 1000 : 0);
    const retencaoRelativa =
      p.watchTimeMs != null && medianaWatchMs > 0
        ? p.watchTimeMs / medianaWatchMs
        : 0;

    const reteveBem = p.watchTimeMs != null && p.watchTimeMs >= limiarWatchMs;

    return {
      ...p,
      savesPorMil: porMil(p.saves),
      sharesPorMil: porMil(p.shares),
      retencaoRelativa,
      heater: reteveBem && p.saves >= regua.savesMin,
      quaseLa: reteveBem && p.saves < regua.savesMin,
    };
  });

  const porRetencao = (a: PostAnalisado, b: PostAnalisado) =>
    b.retencaoRelativa - a.retencaoRelativa;

  return {
    posts: analisados,
    heaters: analisados.filter((p) => p.heater).sort(porRetencao).slice(0, 5),
    quaseLa: analisados.filter((p) => p.quaseLa).sort(porRetencao).slice(0, 5),
    medianaWatchMs,
    limiarWatchMs,
    medianaSavesPorMil: mediana(analisados.map((p) => p.savesPorMil)),
    semSaves: analisados.filter((p) => p.saves === 0).length,
  };
}

/** Primeira frase da legenda — o gancho, na prática. */
export function gancho(legenda: string, limite = 72): string {
  const limpa = legenda.replace(/\s+/g, " ").trim();
  if (!limpa) return "(sem legenda)";
  const corte = limpa.split(/(?<=[.?!])\s/)[0] ?? limpa;
  return corte.length > limite ? `${corte.slice(0, limite).trim()}…` : corte;
}

export const segundos = (ms: number | null): string =>
  ms == null ? "—" : `${(ms / 1000).toFixed(1).replace(".", ",")} s`;
