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
  nota: string;
  tags: string[];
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
    nota: l.nota ?? "",
    tags: String(l.tags ?? "").split(",").filter(Boolean),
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
 * Anotação e tags manuais
 * ------------------------------------------------------------------ */

/**
 * Vocabulário fixo de tags.
 *
 * Lista fechada em vez de texto livre porque a graça da tag é agrupar: com
 * campo livre, "educativo" e "educacional" viram dois grupos e o relatório
 * perde o sentido. Guardadas como texto separado por vírgula — são poucas
 * por reel e a tabela toda cabe em dezenas de linhas, então um array do
 * Postgres com índice GIN seria peso sem ganho.
 */
export const TAGS = [
  "educativo",
  "humor",
  "bastidores",
  "antes-depois",
  "mito-verdade",
  "treino",
  "nutrição",
  "depoimento",
  "polêmica",
  "trend",
] as const;

export type Tag = (typeof TAGS)[number];

const limparTags = (tags: string[]): string =>
  [...new Set(tags.filter((t) => (TAGS as readonly string[]).includes(t)))].join(",");

export async function anotarReel(
  url: string,
  dados: { nota?: string; tags?: string[] },
): Promise<void> {
  await garantirSchema();
  const db = sql();

  if (dados.nota !== undefined) {
    await db`UPDATE reels_rivais SET nota = ${dados.nota.slice(0, 500)} WHERE url = ${url}`;
  }
  if (dados.tags !== undefined) {
    await db`UPDATE reels_rivais SET tags = ${limparTags(dados.tags)} WHERE url = ${url}`;
  }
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

/* ------------------------------------------------------------------ *
 * Leitura do histórico
 *
 * Tudo daqui para baixo depende das tabelas de histórico, que só passaram a
 * ser preenchidas em 2026-08-15. Antes disso cada varredura sobrescrevia o
 * valor anterior, então não existe série retroativa: as funções devolvem
 * lista vazia até acumularem duas varreduras, e a UI diz isso em vez de
 * desenhar um gráfico de um ponto só.
 * ------------------------------------------------------------------ */

export interface PontoSerie {
  dia: string;
  valor: number;
}

const soData = (v: unknown) => new Date(v as string).toISOString().slice(0, 10);

/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Séries de seguidores de todos os criadores, do mais antigo para o mais novo.
 *
 * Uma consulta só em vez de uma por criador: a tabela é minúscula (um ponto
 * por criador por semana) e a lista já vem toda montada para a página.
 */
export async function seriesSeguidores(): Promise<Record<string, PontoSerie[]>> {
  await garantirSchema();
  const linhas = await sql()`
    SELECT handle, dia, seguidores FROM criadores_historico
     WHERE seguidores IS NOT NULL
     ORDER BY handle ASC, dia ASC`;

  const saida: Record<string, PontoSerie[]> = {};
  for (const l of linhas as any[]) {
    (saida[l.handle] ??= []).push({ dia: soData(l.dia), valor: Number(l.seguidores) });
  }
  return saida;
}

export interface ReelEmAlta {
  url: string;
  handle: string;
  legenda: string;
  views: number;
  ganho: number;
  ganhoPct: number;
  dias: number;
}

/**
 * Reels que mais ganharam views entre a varredura mais recente e a anterior.
 *
 * Compara os dois pontos mais recentes *de cada reel*, não uma data global:
 * um reel adicionado semana passada e outro adicionado ontem têm históricos
 * de tamanhos diferentes, e ancorar numa data fixa descartaria o segundo.
 *
 * `ganhoPct` sobre uma base pequena é ruído (2 → 20 views são 900%), então a
 * ordenação é por ganho absoluto e o percentual fica só como contexto.
 */
export async function reelsEmAlta(limite = 10): Promise<ReelEmAlta[]> {
  await garantirSchema();
  const linhas = await sql()`
    WITH ordenado AS (
      SELECT url, dia, views,
             ROW_NUMBER() OVER (PARTITION BY url ORDER BY dia DESC) AS pos
        FROM reels_rivais_historico
    ),
    par AS (
      SELECT a.url,
             a.views       AS agora,
             b.views       AS antes,
             a.dia         AS dia_agora,
             b.dia         AS dia_antes
        FROM ordenado a
        JOIN ordenado b ON b.url = a.url AND b.pos = 2
       WHERE a.pos = 1
    )
    SELECT p.url, p.agora, p.antes, p.dia_agora, p.dia_antes,
           r.handle, r.legenda
      FROM par p
      JOIN reels_rivais r ON r.url = p.url
     WHERE p.agora > p.antes
     ORDER BY (p.agora - p.antes) DESC
     LIMIT ${limite}`;

  return linhas.map((l: any) => {
    const agora = Number(l.agora);
    const antes = Number(l.antes);
    const ms = new Date(l.dia_agora).getTime() - new Date(l.dia_antes).getTime();
    return {
      url: l.url,
      handle: l.handle,
      legenda: l.legenda,
      views: agora,
      ganho: agora - antes,
      ganhoPct: antes > 0 ? ((agora - antes) / antes) * 100 : 0,
      dias: Math.max(1, Math.round(ms / 86_400_000)),
    };
  });
}

/** Quantas varreduras distintas já foram registradas — a UI usa para saber se já dá para comparar. */
export async function diasComHistorico(): Promise<number> {
  await garantirSchema();
  const r = await sql()`SELECT COUNT(DISTINCT dia) AS n FROM reels_rivais_historico`;
  return Number(r[0]?.n ?? 0);
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/* ------------------------------------------------------------------ *
 * Comparativo e insights — funções puras
 *
 * Recebem os dados já lidos em vez de consultar o banco: assim a página faz
 * uma leitura só de cada lado e estas ficam testáveis sem Postgres.
 * ------------------------------------------------------------------ */

export interface LadoComparativo {
  medianaViews: number;
  medianaComentarios: number;
  /** Comentários por mil views — a taxa que dá para comparar entre os dois lados. */
  comentariosPorMil: number;
  amostra: number;
}

export interface Comparativo {
  voce: LadoComparativo;
  rivais: LadoComparativo;
  /** Sua mediana de views sobre a deles. 1 = empate, <1 = atrás. */
  razaoViews: number | null;
  amostraSuficiente: boolean;
}

const AMOSTRA_MINIMA = 3;

/**
 * Compara só views e comentários de propósito.
 *
 * São os dois únicos números que existem dos dois lados: dos seus posts a API
 * do Instagram dá saves, shares e tempo assistido, mas a raspagem dos rivais
 * não dá nenhum dos três (não são públicos). Comparar o que só um lado tem
 * daria um gráfico bonito e mentiroso.
 *
 * Mediana, não média: um viral isolado puxa a média e faz parecer que o
 * patamar mudou quando não mudou.
 */
export function compararComRivais(
  meusPosts: { views: number; comentarios: number }[],
  reelsRivais: { views: number; comentarios: number }[],
): Comparativo {
  const lado = (itens: { views: number; comentarios: number }[]): LadoComparativo => {
    const views = itens.map((i) => i.views).filter((v) => v > 0);
    const coment = itens.map((i) => i.comentarios);
    const mViews = mediana(views);
    return {
      medianaViews: mViews,
      medianaComentarios: mediana(coment),
      comentariosPorMil: mViews > 0 ? (mediana(coment) / mViews) * 1000 : 0,
      amostra: itens.length,
    };
  };

  const voce = lado(meusPosts);
  const rivais = lado(reelsRivais);

  return {
    voce,
    rivais,
    razaoViews: rivais.medianaViews > 0 ? voce.medianaViews / rivais.medianaViews : null,
    amostraSuficiente: voce.amostra >= AMOSTRA_MINIMA && rivais.amostra >= AMOSTRA_MINIMA,
  };
}

function mediana(valores: number[]): number {
  if (valores.length === 0) return 0;
  const ord = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(ord.length / 2);
  return ord.length % 2 ? ord[meio] : (ord[meio - 1] + ord[meio]) / 2;
}

export interface InsightsCofre {
  salvos: number;
  total: number;
  /** Criadores que você mais salva, do maior para o menor. */
  porCriador: { handle: string; salvos: number }[];
  porTag: { tag: string; salvos: number }[];
  medianaViewsSalvos: number;
  medianaViewsIgnorados: number;
  /** Frases prontas — só as que a amostra sustenta. */
  observacoes: string[];
}

/**
 * O que o seu cofre diz sobre o seu gosto.
 *
 * A comparação que interessa é salvos × ignorados: se a mediana dos salvos é
 * muito maior, você está salvando o que já viralizou (referência de formato);
 * se é parecida ou menor, está salvando por conteúdo, não por número.
 */
export function insightsCofre(reels: ReelRival[]): InsightsCofre {
  const salvos = reels.filter((r) => r.noCofre);
  const ignorados = reels.filter((r) => !r.noCofre);

  const contar = <T extends string>(itens: T[]) => {
    const m = new Map<T, number>();
    for (const i of itens) m.set(i, (m.get(i) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };

  const porCriador = contar(salvos.map((r) => r.handle)).map(([handle, s]) => ({
    handle,
    salvos: s,
  }));
  const porTag = contar(salvos.flatMap((r) => r.tags)).map(([tag, s]) => ({ tag, salvos: s }));

  const mSalvos = mediana(salvos.map((r) => r.views));
  const mIgnorados = mediana(ignorados.map((r) => r.views));

  const observacoes: string[] = [];

  if (salvos.length >= AMOSTRA_MINIMA) {
    if (porCriador.length > 0 && porCriador[0].salvos / salvos.length >= 0.5) {
      observacoes.push(
        `Metade ou mais do seu cofre vem de ${porCriador[0].handle} — vale olhar mais criadores para não copiar um só.`,
      );
    }
    if (porTag.length > 0) {
      observacoes.push(
        `O tema que você mais salva é "${porTag[0].tag}" (${porTag[0].salvos} de ${salvos.length}).`,
      );
    }
    if (mIgnorados > 0) {
      const razao = mSalvos / mIgnorados;
      if (razao >= 1.5) {
        observacoes.push(
          "Você salva sobretudo o que já estourou. Referência de formato é útil, mas o que ainda não viralizou mostra ideia antes de virar tendência.",
        );
      } else if (razao <= 0.7) {
        observacoes.push(
          "Você salva reels com menos views que a média — está escolhendo por conteúdo, não por número.",
        );
      }
    }
  }

  const semTag = salvos.filter((r) => r.tags.length === 0).length;
  if (semTag > 0 && salvos.length > 0) {
    observacoes.push(
      `${semTag} de ${salvos.length} salvos ainda estão sem tag — sem elas o agrupamento por tema fica incompleto.`,
    );
  }

  return {
    salvos: salvos.length,
    total: reels.length,
    porCriador,
    porTag,
    medianaViewsSalvos: mSalvos,
    medianaViewsIgnorados: mIgnorados,
    observacoes,
  };
}
