import { randomUUID } from "node:crypto";
import { sql, garantirSchema } from "./sql";
import { PUBLICA_POR_API, ROTULO_PLATAFORMA } from "./plataformas";
import type { Agendamento, Destino, Plataforma, Status } from "./plataformas";

// Reexporta para quem já importava daqui. Os valores moram em ./plataformas,
// que é seguro para componentes de cliente.
export * from "./plataformas";

/**
 * Fila de publicação, em Postgres.
 *
 * Publicação real, por plataforma — verificado, não suposto:
 *   ✅ Instagram — Graph API (/media + /media_publish). Único caminho aberto.
 *   ❌ TikTok    — Content Posting API exige app aprovado pela TikTok.
 *   ❌ YT Shorts — upload exige YouTube Data API v3 com OAuth próprio.
 *
 * Para as duas fechadas o agendador gera a legenda e marca como `manual`.
 * Fingir que posta e falhar em silêncio seria pior do que dizer que é manual.
 */

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function listar(): Promise<Agendamento[]> {
  await garantirSchema();
  const db = sql();

  const [ags, dests] = await Promise.all([
    db`SELECT * FROM agendamentos ORDER BY quando ASC`,
    db`SELECT * FROM agendamento_destinos`,
  ]);

  return ags.map((a: any) => ({
    id: a.id,
    hookId: a.hook_id,
    titulo: a.titulo,
    legenda: a.legenda,
    roteiro: a.roteiro ?? "",
    formato: (a.formato ?? "REEL") as Agendamento["formato"],
    videoUrl: a.video_url,
    quando: iso(a.quando) as string,
    destinos: dests
      .filter((d: any) => d.agendamento_id === a.id)
      .map((d: any): Destino => ({
        id: d.id,
        plataforma: d.plataforma as Plataforma,
        status: d.status as Status,
        publicadoEm: iso(d.publicado_em),
        link: d.link,
        erro: d.erro,
        legenda: d.legenda ?? "",
      })),
  }));
}

export async function buscarDestino(destinoId: string) {
  await garantirSchema();
  const db = sql();

  const [d] = await db`SELECT * FROM agendamento_destinos WHERE id = ${destinoId}`;
  if (!d) return null;

  const [a] = await db`SELECT * FROM agendamentos WHERE id = ${(d as any).agendamento_id}`;

  return {
    destinoId: (d as any).id,
    plataforma: (d as any).plataforma as Plataforma,
    status: (d as any).status as Status,
    // A legenda da plataforma manda; a do agendamento é o fallback.
    legenda: ((d as any).legenda as string) || ((a as any).legenda as string),
    videoUrl: (a as any).video_url as string,
    titulo: (a as any).titulo as string,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export async function agendar(dados: {
  hookId?: string | null;
  titulo: string;
  legenda: string;
  legendas?: Partial<Record<Plataforma, string>>;
  roteiro?: string;
  formato?: string;
  videoUrl: string;
  quando: string;
  plataformas: Plataforma[];
}): Promise<string> {
  if (dados.plataformas.length === 0) {
    throw new Error("Escolha ao menos uma plataforma.");
  }

  await garantirSchema();
  const db = sql();
  const id = randomUUID();

  await db`
    INSERT INTO agendamentos
      (id, hook_id, titulo, legenda, roteiro, formato, video_url, quando)
    VALUES (${id}, ${dados.hookId ?? null}, ${dados.titulo}, ${dados.legenda},
      ${dados.roteiro ?? ""}, ${dados.formato ?? "REEL"}, ${dados.videoUrl},
      ${dados.quando})`;

  for (const p of dados.plataformas) {
    // Plataforma sem API entra já como `manual` — não fica esperando um robô
    // que nunca vai passar.
    await db`
      INSERT INTO agendamento_destinos (id, agendamento_id, plataforma, status, legenda)
      VALUES (${randomUUID()}, ${id}, ${p},
        ${PUBLICA_POR_API[p] ? "agendado" : "manual"},
        ${dados.legendas?.[p] ?? ""})`;
  }

  return id;
}

export async function remover(id: string): Promise<boolean> {
  await garantirSchema();
  const r = await sql()`DELETE FROM agendamentos WHERE id = ${id} RETURNING id`;
  return r.length > 0;
}

async function marcar(
  destinoId: string,
  campos: { status: Status; publicadoEm?: string | null; link?: string | null; erro?: string | null },
) {
  await sql()`
    UPDATE agendamento_destinos
       SET status = ${campos.status},
           publicado_em = ${campos.publicadoEm ?? null},
           link = ${campos.link ?? null},
           erro = ${campos.erro ?? null}
     WHERE id = ${destinoId}`;
}

/** Destinos com hora vencida, ainda pendentes e publicáveis por API. */
export async function vencidos(): Promise<{ id: string }[]> {
  await garantirSchema();
  const r = await sql()`
    SELECT d.id FROM agendamento_destinos d
      JOIN agendamentos a ON a.id = d.agendamento_id
     WHERE d.status = 'agendado' AND a.quando <= now()
     ORDER BY a.quando ASC`;
  return r as { id: string }[];
}

/* ------------------------------------------------------------------ *
 * Publicação no Instagram — Graph API
 * ------------------------------------------------------------------ */

const GRAPH = "https://graph.facebook.com/v21.0";

export class PublicacaoError extends Error {}

/**
 * Publica um Reel no Instagram.
 *
 * Dois passos obrigatórios: criar o contêiner, esperar terminar de processar, e
 * só então publicar. Publicar antes de ficar FINISHED devolve erro.
 *
 * `videoUrl` precisa ser publicamente acessível — o Facebook baixa o arquivo do
 * lado dele. Caminho local ou localhost não funciona.
 */
export async function publicarNoInstagram(
  videoUrl: string,
  legenda: string,
): Promise<{ link: string; id: string }> {
  const token = process.env.INSTAGRAM_ACCESS_TOKEN;
  const contaId = process.env.INSTAGRAM_ACCOUNT_ID;

  if (!token || !contaId) {
    throw new PublicacaoError(
      "INSTAGRAM_ACCESS_TOKEN e INSTAGRAM_ACCOUNT_ID não configurados.",
    );
  }
  if (!/^https:\/\//i.test(videoUrl)) {
    throw new PublicacaoError(
      "A URL do vídeo precisa ser https pública — o Instagram baixa o arquivo do lado dele.",
    );
  }

  const criar = await fetch(`${GRAPH}/${contaId}/media`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      media_type: "REELS",
      video_url: videoUrl,
      caption: legenda,
      access_token: token,
    }),
  });

  const criado = await criar.json();
  if (!criar.ok || !criado.id) {
    throw new PublicacaoError(
      `Instagram recusou o contêiner: ${criado?.error?.message ?? criar.status}`,
    );
  }

  const prazo = Date.now() + 5 * 60_000;
  for (;;) {
    if (Date.now() > prazo) {
      throw new PublicacaoError("O Instagram não terminou de processar o vídeo em 5 minutos.");
    }
    await new Promise((r) => setTimeout(r, 5_000));

    const st = await fetch(
      `${GRAPH}/${criado.id}?fields=status_code,status&access_token=${token}`,
    );
    const status = await st.json();

    if (status.status_code === "FINISHED") break;
    if (status.status_code === "ERROR") {
      throw new PublicacaoError(`Processamento falhou: ${status.status ?? "sem detalhe"}`);
    }
  }

  const pub = await fetch(`${GRAPH}/${contaId}/media_publish`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ creation_id: criado.id, access_token: token }),
  });

  const publicado = await pub.json();
  if (!pub.ok || !publicado.id) {
    throw new PublicacaoError(
      `Publicação recusada: ${publicado?.error?.message ?? pub.status}`,
    );
  }

  const link = await fetch(
    `${GRAPH}/${publicado.id}?fields=permalink&access_token=${token}`,
  )
    .then((r) => r.json())
    .then((d) => d.permalink ?? "")
    .catch(() => "");

  return { link, id: publicado.id };
}

/** Publica um destino da fila e registra o desfecho. */
export async function publicarDestino(destinoId: string) {
  const d = await buscarDestino(destinoId);
  if (!d) throw new PublicacaoError("Destino não encontrado.");

  if (!PUBLICA_POR_API[d.plataforma]) {
    throw new PublicacaoError(
      `${ROTULO_PLATAFORMA[d.plataforma]} não tem publicação por API. Poste manualmente com a legenda gerada.`,
    );
  }
  if (d.status === "publicado") {
    throw new PublicacaoError("Esse destino já foi publicado.");
  }

  await marcar(destinoId, { status: "publicando" });

  try {
    const { link } = await publicarNoInstagram(d.videoUrl, d.legenda);
    await marcar(destinoId, {
      status: "publicado",
      publicadoEm: new Date().toISOString(),
      link,
    });
    return { link };
  } catch (e) {
    const erro = e instanceof Error ? e.message : "erro desconhecido";
    await marcar(destinoId, { status: "erro", erro });
    throw e;
  }
}
