import { z } from "zod";

/** Pilares de conteúdo do canal. A ordem aqui é a ordem exibida nos selects. */
export const PILARES = [
  "Hipertrofia Feminina",
  "Biomecânica",
  "Progressão de Cargas",
  "Sala de Musculação",
  "Mitos de Treino",
] as const;

/** Gatilho psicológico que o gancho aciona. */
export const GATILHOS = [
  "Curiosidade",
  "Inimigo Comum",
  "Quebra de Expectativa",
] as const;

export const PilarSchema = z.enum(PILARES);
export const GatilhoSchema = z.enum(GATILHOS);

export type Pilar = z.infer<typeof PilarSchema>;
export type Gatilho = z.infer<typeof GatilhoSchema>;

/**
 * O que a IA gera a partir do reel raspado.
 * Este schema é passado direto ao Claude como structured output —
 * mudar um campo aqui muda o contrato da geração.
 */
export const ClassificacaoSchema = z.object({
  hookOriginal: z
    .string()
    .describe("A primeira frase falada ou escrita no reel, transcrita literalmente."),
  hookTemplatizado: z
    .string()
    .describe(
      'O molde reutilizável do gancho, com variáveis em colchetes. Ex: "O maior erro no [EXERCÍCIO] que ninguém te conta".',
    ),
  porqueFunciona: z
    .string()
    .describe(
      "Uma ou duas frases sobre o mecanismo psicológico do gancho. Sem jargão de marketing.",
    ),
  pilar: PilarSchema,
  gatilho: GatilhoSchema,
});

export type Classificacao = z.infer<typeof ClassificacaoSchema>;

/** Métricas cruas vindas do Apify. `null` = a plataforma não expõe o dado. */
export interface ReelMetrics {
  criador: string;
  url: string;
  views: number | null;
  likes: number | null;
  comentarios: number | null;
  /** Instagram só expõe salvamentos ao dono da conta — sempre null para terceiros. */
  saves: number | null;
  /** Idem: compartilhamentos de posts de terceiros não são públicos. */
  compartilhamentos: number | null;
  legenda: string;
  /** Ver lib/apify.ts → transcreverAudio. Hoje cai na legenda. */
  transcricao: string;
  thumbnailUrl: string | null;
  publicadoEm: string | null;
}

/** Um card do Hook Vault: métricas + classificação + campo editável. */
export interface HookCard extends ReelMetrics, Classificacao {
  id: string;
  /** Preenchido manualmente depois, com referência anatômica ou cinesiológica. */
  baseEmEvidencias: string;
  /** Quando entrou no cofre — base do contador "+N essa semana". */
  criadoEm: string;
}

/** Etiqueta curta do gatilho, para a lista. O nome cheio não cabe na linha. */
export const TAG_GATILHO: Record<Gatilho, string> = {
  Curiosidade: "CURIOSIDADE",
  "Inimigo Comum": "INIMIGO",
  "Quebra de Expectativa": "QUEBRA",
};
