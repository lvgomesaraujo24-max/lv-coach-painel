import { sql, garantirSchema } from "./sql";

/**
 * Métricas do próprio perfil (@luizvcoach), via Windsor.ai.
 *
 * O que a API do Instagram REALMENTE entrega — verificado contra a conta,
 * não copiado da documentação:
 *
 *   ✅ views, saves, shares, comentários por post
 *   ✅ avg_watch_time (ms) — o proxy de retenção que existe
 *   ❌ curva de retenção por segundo — não existe em API nenhuma, só no app
 *   ❌ volume de DM — não é métrica exposta; `replies` é resposta de story
 *   ❌ follows por Reel — o campo existe mas volta 0 em 100% dos Reels
 *
 * Não invente esses três no front. Se aparecerem um dia, entram aqui.
 */

export interface Post {
  id: string;
  publicadoEm: string;
  tipo: string;
  legenda: string;
  permalink: string;
  views: number;
  saves: number;
  shares: number;
  comentarios: number;
  interacoes: number;
  /** Tempo médio assistido em ms. `null` = post que não é Reel. */
  watchTimeMs: number | null;
}

export interface Dia {
  dia: string;
  views: number;
  likes: number;
  saves: number;
  shares: number;
  comentarios: number;
  contasEngajadas: number;
  respostasStory: number;
}

const iso = (v: unknown) => new Date(v as string).toISOString();

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function lerPosts(desde: string): Promise<Post[]> {
  await garantirSchema();
  const linhas = await sql()`
    SELECT * FROM ig_posts WHERE publicado_em >= ${desde}
     ORDER BY publicado_em DESC`;

  return linhas.map((l: any) => ({
    id: l.id,
    publicadoEm: iso(l.publicado_em),
    tipo: l.tipo,
    legenda: l.legenda,
    permalink: l.permalink,
    views: l.views,
    saves: l.saves,
    shares: l.shares,
    comentarios: l.comentarios,
    interacoes: l.interacoes,
    watchTimeMs: l.watch_time_ms,
  }));
}

export async function lerDiario(desde: string): Promise<Dia[]> {
  await garantirSchema();
  const linhas = await sql()`
    SELECT * FROM ig_diario WHERE dia >= ${desde} ORDER BY dia ASC`;

  return linhas.map((l: any) => ({
    dia: iso(l.dia).slice(0, 10),
    views: l.views,
    likes: l.likes,
    saves: l.saves,
    shares: l.shares,
    comentarios: l.comentarios,
    contasEngajadas: l.contas_engajadas,
    respostasStory: l.respostas_story,
  }));
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export async function ultimaSincronizacao(): Promise<string | null> {
  await garantirSchema();
  const r = await sql()`SELECT MAX(sincronizado_em) AS q FROM ig_posts`;
  return r[0]?.q ? iso(r[0].q) : null;
}

export async function gravarPosts(posts: Post[]): Promise<number> {
  if (posts.length === 0) return 0;
  await garantirSchema();
  const db = sql();
  const agora = new Date().toISOString();

  for (const p of posts) {
    await db`
      INSERT INTO ig_posts (id, publicado_em, tipo, legenda, permalink, views,
        saves, shares, comentarios, interacoes, watch_time_ms, sincronizado_em)
      VALUES (${p.id}, ${p.publicadoEm}, ${p.tipo}, ${p.legenda}, ${p.permalink},
        ${p.views}, ${p.saves}, ${p.shares}, ${p.comentarios}, ${p.interacoes},
        ${p.watchTimeMs}, ${agora})
      ON CONFLICT (id) DO UPDATE SET
        views = EXCLUDED.views, saves = EXCLUDED.saves, shares = EXCLUDED.shares,
        comentarios = EXCLUDED.comentarios, interacoes = EXCLUDED.interacoes,
        watch_time_ms = EXCLUDED.watch_time_ms, legenda = EXCLUDED.legenda,
        sincronizado_em = EXCLUDED.sincronizado_em`;
  }
  return posts.length;
}

export async function gravarDiario(dias: Dia[]): Promise<number> {
  if (dias.length === 0) return 0;
  await garantirSchema();
  const db = sql();
  const agora = new Date().toISOString();

  for (const d of dias) {
    await db`
      INSERT INTO ig_diario (dia, views, likes, saves, shares, comentarios,
        contas_engajadas, respostas_story, sincronizado_em)
      VALUES (${d.dia}, ${d.views}, ${d.likes}, ${d.saves}, ${d.shares},
        ${d.comentarios}, ${d.contasEngajadas}, ${d.respostasStory}, ${agora})
      ON CONFLICT (dia) DO UPDATE SET
        views = EXCLUDED.views, likes = EXCLUDED.likes, saves = EXCLUDED.saves,
        shares = EXCLUDED.shares, comentarios = EXCLUDED.comentarios,
        contas_engajadas = EXCLUDED.contas_engajadas,
        respostas_story = EXCLUDED.respostas_story,
        sincronizado_em = EXCLUDED.sincronizado_em`;
  }
  return dias.length;
}

/* ------------------------------------------------------------------ *
 * Sincronização com a Windsor
 * ------------------------------------------------------------------ */

const WINDSOR = "https://connectors.windsor.ai/instagram";

export class WindsorError extends Error {}

/* eslint-disable @typescript-eslint/no-explicit-any */
async function buscar(campos: string[], preset: string): Promise<any[]> {
  const chave = process.env.WINDSOR_API_KEY;
  if (!chave) {
    throw new WindsorError(
      "WINDSOR_API_KEY não configurada. Sem ela, a página mostra o último " +
        "snapshot já gravado.",
    );
  }

  const url =
    `${WINDSOR}?api_key=${encodeURIComponent(chave)}` +
    `&date_preset=${preset}&fields=${campos.join(",")}`;

  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) {
    throw new WindsorError(`Windsor respondeu ${r.status}: ${(await r.text()).slice(0, 300)}`);
  }

  const json = await r.json();
  return json?.data ?? json?.result ?? [];
}

const num = (v: unknown): number => (typeof v === "number" ? v : Number(v) || 0);

export async function sincronizar(preset = "last_90d") {
  const brutos = await buscar(
    ["media_id", "timestamp", "media_type", "media_caption", "media_permalink",
     "media_views", "media_saved", "media_shares", "media_comments_count",
     "media_reel_total_interactions", "media_reel_avg_watch_time"],
    preset,
  );

  const posts: Post[] = brutos.map((b: any) => ({
    id: String(b.media_id ?? b.media_permalink ?? b.timestamp),
    publicadoEm: String(b.timestamp ?? ""),
    tipo: String(b.media_type ?? "REELS"),
    legenda: String(b.media_caption ?? ""),
    permalink: String(b.media_permalink ?? ""),
    views: num(b.media_views),
    saves: num(b.media_saved),
    shares: num(b.media_shares),
    comentarios: num(b.media_comments_count),
    interacoes: num(b.media_reel_total_interactions),
    watchTimeMs: b.media_reel_avg_watch_time != null ? num(b.media_reel_avg_watch_time) : null,
  }));

  const brutosDia = await buscar(
    ["date", "views", "likes", "saves", "shares", "comments",
     "accounts_engaged", "replies"],
    preset,
  );

  const dias: Dia[] = brutosDia.map((b: any) => ({
    dia: String(b.date ?? "").slice(0, 10),
    views: num(b.views),
    likes: num(b.likes),
    saves: num(b.saves),
    shares: num(b.shares),
    comentarios: num(b.comments),
    contasEngajadas: num(b.accounts_engaged),
    respostasStory: num(b.replies),
  }));

  return { posts: await gravarPosts(posts), dias: await gravarDiario(dias) };
}
/* eslint-enable @typescript-eslint/no-explicit-any */
