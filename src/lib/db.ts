import { randomUUID } from "node:crypto";
import { sql, garantirSchema } from "./sql";
import type { Classificacao, HookCard, Pilar, Gatilho, ReelMetrics } from "./types";

/**
 * Cofre de ganchos, em Postgres.
 *
 * Era SQLite em arquivo local. Não sobrevive a serverless: o filesystem da
 * function é efêmero e o banco sumiria a cada cold start. Tudo aqui virou
 * assíncrono por causa disso — o driver da Neon fala HTTP.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
function paraCard(l: any): HookCard {
  return {
    id: l.id,
    criadoEm: new Date(l.criado_em).toISOString(),
    hookOriginal: l.hook_original,
    hookTemplatizado: l.hook_templatizado,
    porqueFunciona: l.porque_funciona,
    pilar: l.pilar as Pilar,
    gatilho: l.gatilho as Gatilho,
    baseEmEvidencias: l.base_evidencias,
    criador: l.criador,
    url: l.url,
    views: l.views,
    likes: l.likes,
    comentarios: l.comentarios,
    saves: l.saves,
    compartilhamentos: l.compartilhamentos,
    legenda: l.legenda,
    transcricao: l.transcricao,
    thumbnailUrl: l.thumbnail_url,
    publicadoEm: l.publicado_em,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export async function salvarHook(
  reel: ReelMetrics,
  c: Classificacao,
): Promise<HookCard> {
  await garantirSchema();
  const db = sql();
  const id = randomUUID();
  const criadoEm = new Date().toISOString();

  await db`
    INSERT INTO hooks (
      id, hook_original, hook_templatizado, porque_funciona, pilar, gatilho,
      base_evidencias, criador, url, views, likes, comentarios, saves,
      compartilhamentos, legenda, transcricao, thumbnail_url, publicado_em, criado_em
    ) VALUES (
      ${id}, ${c.hookOriginal}, ${c.hookTemplatizado}, ${c.porqueFunciona},
      ${c.pilar}, ${c.gatilho}, '', ${reel.criador}, ${reel.url}, ${reel.views},
      ${reel.likes}, ${reel.comentarios}, ${reel.saves}, ${reel.compartilhamentos},
      ${reel.legenda}, ${reel.transcricao}, ${reel.thumbnailUrl},
      ${reel.publicadoEm}, ${criadoEm}
    )`;

  return { ...reel, ...c, id, baseEmEvidencias: "", criadoEm };
}

export async function listarHooks(): Promise<HookCard[]> {
  await garantirSchema();
  const linhas = await sql()`
    SELECT * FROM hooks
     ORDER BY views DESC NULLS LAST, criado_em DESC`;
  return linhas.map(paraCard);
}

/** `false` quando o id não existe — a rota vira isso em 404. */
export async function atualizarEvidencias(
  id: string,
  texto: string,
): Promise<boolean> {
  await garantirSchema();
  const r = await sql()`
    UPDATE hooks SET base_evidencias = ${texto} WHERE id = ${id} RETURNING id`;
  return r.length > 0;
}

export async function removerHook(id: string): Promise<boolean> {
  await garantirSchema();
  const r = await sql()`DELETE FROM hooks WHERE id = ${id} RETURNING id`;
  return r.length > 0;
}

/** Evita repagar Apify + Claude por um reel que já está no cofre. */
export async function jaExiste(url: string): Promise<boolean> {
  await garantirSchema();
  const r = await sql()`SELECT 1 FROM hooks WHERE url = ${url} LIMIT 1`;
  return r.length > 0;
}
