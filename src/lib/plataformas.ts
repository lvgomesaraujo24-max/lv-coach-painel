/**
 * Constantes e tipos de plataforma — compartilhados entre servidor e cliente.
 *
 * Vivem aqui, e não em `agendador.ts`, porque aquele módulo importa
 * `node:sqlite` e `node:crypto`. Um componente com "use client" que importasse
 * um valor de lá arrastaria o SQLite inteiro para o bundle do navegador, e o
 * build quebra com `UnhandledSchemeError: node:crypto`.
 *
 * Regra: se o cliente precisa, mora neste arquivo. Nada de I/O aqui.
 */

export const PLATAFORMAS = ["instagram", "tiktok", "youtube_shorts"] as const;
export type Plataforma = (typeof PLATAFORMAS)[number];

export const ROTULO_PLATAFORMA: Record<Plataforma, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube_shorts: "YT Shorts",
};

/**
 * Só o Instagram tem caminho de publicação por API.
 * TikTok exige app aprovado pela própria TikTok; YouTube Shorts exige OAuth do
 * YouTube Data API v3. Nenhuma das duas é chave que se gera num painel.
 */
export const PUBLICA_POR_API: Record<Plataforma, boolean> = {
  instagram: true,
  tiktok: false,
  youtube_shorts: false,
};

export type Status = "agendado" | "publicando" | "publicado" | "manual" | "erro";

/** Sigla que aparece no chip do calendário. */
export const SIGLA_PLATAFORMA: Record<Plataforma, string> = {
  instagram: "IG",
  tiktok: "TT",
  youtube_shorts: "YT",
};

export const FORMATOS = ["REEL", "CARROSSEL", "STORY"] as const;
export type Formato = (typeof FORMATOS)[number];

export interface Destino {
  id: string;
  plataforma: Plataforma;
  status: Status;
  publicadoEm: string | null;
  link: string | null;
  erro: string | null;
  /** Legenda daquela plataforma. Vazia = usa a do agendamento. */
  legenda: string;
}

export interface Agendamento {
  id: string;
  hookId: string | null;
  titulo: string;
  /** Legenda de fallback — a específica vive em cada destino. */
  legenda: string;
  roteiro: string;
  formato: Formato;
  videoUrl: string;
  quando: string;
  destinos: Destino[];
}

/** "REEL · IG+TT" — o rótulo do chip no calendário. */
export function etiqueta(a: Agendamento): string {
  const siglas = a.destinos.map((d) => SIGLA_PLATAFORMA[d.plataforma]).join("+");
  return siglas ? `${a.formato}·${siglas}` : a.formato;
}
