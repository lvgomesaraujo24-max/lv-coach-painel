import { sql, garantirSchema } from "./sql";

/**
 * Rastreador de concorrentes, em Postgres.
 *
 * O que a raspagem entrega e o que não entrega — verificado, não suposto:
 *   ✅ @ do criador, seguidores, top reels por views, legenda, thumbnail
 *   ❌ transcrição do áudio  — o ator do Apify não transcreve fala
 *   ❌ texto na tela         — exigiria OCR em frames de vídeo
 *
 * O gancho é extraído da legenda (primeira frase), que na prática costuma
 * repetir o que é falado nos 3 primeiros segundos. É aproximação, e a UI diz isso.
 */

export interface Criador {
  handle: string;
  seguidores: number | null;
  nome: string;
  varridoEm: string | null;
  /** Reels vistos pela primeira vez na última varredura. */
  novos: number;
  totalReels: number;
}

export interface ReelRival {
  url: string;
  handle: string;
  legenda: string;
  views: number;
  likes: number;
  comentarios: number;
  thumbnailUrl: string | null;
  publicadoEm: string | null;
  vistoEm: string;
  noCofre: boolean;
}

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function listarCriadores(): Promise<Criador[]> {
  await garantirSchema();
  const linhas = await sql()`
    SELECT c.handle, c.seguidores, c.nome, c.varrido_em,
           COUNT(r.url) AS total,
           COUNT(r.url) FILTER (
             WHERE c.varrido_em IS NOT NULL AND r.visto_em >= c.varrido_em
           ) AS novos
      FROM criadores c
      LEFT JOIN reels_rivais r ON r.handle = c.handle
     GROUP BY c.handle, c.seguidores, c.nome, c.varrido_em
     ORDER BY c.seguidores DESC NULLS LAST, c.handle ASC`;

  return linhas.map((l: any) => ({
    handle: l.handle,
    seguidores: l.seguidores,
    nome: l.nome,
    varridoEm: iso(l.varrido_em),
    novos: Number(l.novos ?? 0),
    totalReels: Number(l.total ?? 0),
  }));
}

export async function listarReels(handle?: string): Promise<ReelRival[]> {
  await garantirSchema();
  const db = sql();

  const linhas = handle
    ? await db`SELECT * FROM reels_rivais WHERE handle = ${handle} ORDER BY views DESC`
    : await db`SELECT * FROM reels_rivais ORDER BY views DESC LIMIT 60`;

  return linhas.map((l: any) => ({
    url: l.url,
    handle: l.handle,
    legenda: l.legenda,
    views: l.views,
    likes: l.likes,
    comentarios: l.comentarios,
    thumbnailUrl: l.thumbnail_url,
    publicadoEm: iso(l.publicado_em),
    vistoEm: iso(l.visto_em) as string,
    noCofre: l.no_cofre === true,
  }));
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const normalizar = (h: string) => `@${h.trim().replace(/^@/, "").toLowerCase()}`;

/** `criado: false` quando o handle já estava na lista — a rota vira isso em 200. */
export async function adicionarCriador(
  handle: string,
): Promise<{ handle: string; criado: boolean }> {
  const limpo = normalizar(handle);
  if (!/^@[\w.]{1,30}$/.test(limpo)) {
    throw new Error("Handle inválido. Use o formato @nome.da.conta.");
  }

  await garantirSchema();
  const r = await sql()`
    INSERT INTO criadores (handle) VALUES (${limpo})
    ON CONFLICT (handle) DO NOTHING
    RETURNING handle`;

  return { handle: limpo, criado: r.length > 0 };
}

export async function removerCriador(handle: string): Promise<boolean> {
  await garantirSchema();
  const r = await sql()`
    DELETE FROM criadores WHERE handle = ${normalizar(handle)} RETURNING handle`;
  return r.length > 0;
}

export async function marcarNoCofre(url: string): Promise<void> {
  await garantirSchema();
  await sql()`UPDATE reels_rivais SET no_cofre = true WHERE url = ${url}`;
}

/* ------------------------------------------------------------------ *
 * Varredura via Apify
 * ------------------------------------------------------------------ */

const ACTOR = "apify~instagram-scraper";
const RUN_SYNC = `https://api.apify.com/v2/acts/${ACTOR}/run-sync-get-dataset-items`;

export class VarreduraError extends Error {}

export interface ResultadoVarredura {
  handle: string;
  reelsNovos: number;
  reelsVistos: number;
  erro?: string;
}

/**
 * Seguidores e nome do perfil.
 *
 * Precisa de uma chamada própria com `resultsType: "details"`: a resposta de
 * `"posts"` não traz contagem de seguidores em campo nenhum (verificado contra
 * a API — nenhuma chave casando com /follow/). O `details` também devolve
 * `latestPosts`, mas só 12 itens e poucos vídeos, insuficiente para escolher
 * um top 5 por views — por isso as duas chamadas, e não uma.
 *
 * Falha aqui não derruba a varredura: reels valem mais que o número de
 * seguidores, então o erro vira `null` e a varredura segue.
 */
async function buscarPerfil(
  usuario: string,
  token: string,
): Promise<{ seguidores: number | null; nome: string }> {
  try {
    const r = await fetch(`${RUN_SYNC}?token=${token}&timeout=120`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        directUrls: [`https://www.instagram.com/${usuario}/`],
        resultsType: "details",
        resultsLimit: 1,
      }),
    });
    if (!r.ok) return { seguidores: null, nome: "" };

    const perfil = (await r.json())?.[0];
    const n = Number(perfil?.followersCount);
    return {
      seguidores: Number.isFinite(n) && n > 0 ? n : null,
      nome: String(perfil?.fullName ?? ""),
    };
  } catch {
    return { seguidores: null, nome: "" };
  }
}

/** Raspa os reels recentes de um perfil e guarda os top por views. */
export async function varrerCriador(
  handle: string,
  topN = 5,
): Promise<ResultadoVarredura> {
  const token = process.env.APIFY_TOKEN;
  if (!token) throw new VarreduraError("APIFY_TOKEN não configurado.");

  const usuario = handle.replace(/^@/, "");

  const resposta = await fetch(`${RUN_SYNC}?token=${token}&timeout=180`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      directUrls: [`https://www.instagram.com/${usuario}/`],
      resultsType: "posts",
      // Pega mais do que precisamos e ordenamos por views aqui: o ator devolve
      // por data, e o top 5 pedido é por alcance.
      resultsLimit: 24,
      addParentData: true,
    }),
  });

  if (!resposta.ok) {
    return { handle, reelsNovos: 0, reelsVistos: 0, erro: `Apify respondeu ${resposta.status}` };
  }

  /* eslint-disable @typescript-eslint/no-explicit-any */
  const itens = (await resposta.json()) as any[];
  if (!Array.isArray(itens) || itens.length === 0) {
    return { handle, reelsNovos: 0, reelsVistos: 0, erro: "Nenhum post retornado. Perfil privado?" };
  }
  if (itens[0]?.error) {
    return {
      handle, reelsNovos: 0, reelsVistos: 0,
      erro: String(itens[0].errorDescription ?? itens[0].error),
    };
  }

  const { seguidores, nome } = await buscarPerfil(usuario, token);

  const reels = itens
    .filter((i) => i?.type === "Video" || i?.productType === "clips" || i?.videoPlayCount != null)
    .map((i) => ({
      url: String(i.url ?? "").split("?")[0],
      views: Number(i.videoPlayCount ?? i.videoViewCount ?? 0),
      likes: Number(i.likesCount ?? 0),
      comentarios: Number(i.commentsCount ?? 0),
      legenda: String(i.caption ?? ""),
      thumb: i.displayUrl ?? null,
      data: i.timestamp ?? null,
    }))
    .filter((r) => r.url)
    .sort((a, b) => b.views - a.views)
    .slice(0, topN);
  /* eslint-enable @typescript-eslint/no-explicit-any */

  await garantirSchema();
  const db = sql();
  const agora = new Date().toISOString();
  const hoje = agora.slice(0, 10);
  let novos = 0;

  for (const r of reels) {
    const existe = await db`SELECT 1 FROM reels_rivais WHERE url = ${r.url} LIMIT 1`;
    if (existe.length === 0) novos++;

    await db`
      INSERT INTO reels_rivais (url, handle, legenda, views, likes, comentarios,
        thumbnail_url, publicado_em, visto_em)
      VALUES (${r.url}, ${handle}, ${r.legenda}, ${r.views}, ${r.likes},
        ${r.comentarios}, ${r.thumb}, ${r.data}, ${agora})
      ON CONFLICT (url) DO UPDATE SET
        views = EXCLUDED.views, likes = EXCLUDED.likes,
        comentarios = EXCLUDED.comentarios, legenda = EXCLUDED.legenda`;

    // Ponto do dia. O UPDATE no conflito é o que torna a varredura manual
    // repetível: rodar de novo hoje corrige o ponto de hoje, não cria outro.
    await db`
      INSERT INTO reels_rivais_historico (url, dia, views, likes, comentarios)
      VALUES (${r.url}, ${hoje}, ${r.views}, ${r.likes}, ${r.comentarios})
      ON CONFLICT (url, dia) DO UPDATE SET
        views = EXCLUDED.views, likes = EXCLUDED.likes,
        comentarios = EXCLUDED.comentarios`;
  }

  await db`
    UPDATE criadores
       SET seguidores = COALESCE(${seguidores}, seguidores),
           nome       = COALESCE(NULLIF(${nome}, ''), nome),
           varrido_em = ${agora}
     WHERE handle = ${handle}`;

  if (seguidores != null) {
    await db`
      INSERT INTO criadores_historico (handle, dia, seguidores)
      VALUES (${handle}, ${hoje}, ${seguidores})
      ON CONFLICT (handle, dia) DO UPDATE SET seguidores = EXCLUDED.seguidores`;
  }

  return { handle, reelsNovos: novos, reelsVistos: reels.length };
}

/** Varre todos os criadores cadastrados, em série para não estourar o Apify. */
export async function varrerTodos(topN = 5): Promise<ResultadoVarredura[]> {
  const criadores = await listarCriadores();
  const saida: ResultadoVarredura[] = [];

  for (const c of criadores) {
    try {
      saida.push(await varrerCriador(c.handle, topN));
    } catch (e) {
      saida.push({
        handle: c.handle,
        reelsNovos: 0,
        reelsVistos: 0,
        erro: e instanceof Error ? e.message : "erro desconhecido",
      });
    }
  }

  return saida;
}
