/**
 * Tipos e constantes do Radar — sem I/O, seguro para componentes de cliente.
 * (`radar.ts` importa node:sqlite e não pode entrar no bundle do navegador.)
 */

export const TAGS = ["hook", "sala", "anki", "pular"] as const;
export type Tag = (typeof TAGS)[number];

export const ROTULO_TAG: Record<Tag, string> = {
  hook: "POTENCIAL DE HOOK",
  sala: "APLICAÇÃO EM SALA",
  anki: "FLASHCARD ANKI",
  pular: "PULAR",
};

/** Cor do chip. `pular` fica apagado de propósito — é ruído identificado. */
export const COR_TAG: Record<Tag, string> = {
  hook: "bg-primary/12 text-primary",
  sala: "bg-positive/15 text-positive",
  anki: "bg-foreground/10 text-foreground",
  pular: "bg-secondary text-muted-foreground/60",
};

/** Ordem de prioridade no feed: hook primeiro, pular por último. */
export const PESO_TAG: Record<Tag, number> = {
  hook: 3,
  sala: 2,
  anki: 1,
  pular: 0,
};

export interface ArtigoClassificado {
  pmid: string;
  titulo: string;
  abstract: string;
  revista: string;
  publicadoEm: string;
  doi: string;
  /** Link direto ao artigo — obrigatório para fontes sem PMID (Google Acadêmico). */
  url: string;
  autores: string;
  tag: Tag;
  /** Uma linha: por que essa tag, em termos de sala de musculação. */
  nota: string;
  /** Tema da Universidade Darkside que o artigo toca, ou vazio. */
  temaCruzado: string;
  vistoEm: string;
  lido: boolean;
}
