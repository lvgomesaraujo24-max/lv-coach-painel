import { sql, garantirSchema } from "./sql";
import { buscar, TERMOS_PADRAO } from "./scholar";
import { classificarArtigos } from "./claude";
import { PESO_TAG } from "./radar-tipos";
import type { ArtigoClassificado, Tag } from "./radar-tipos";

export * from "./radar-tipos";

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);

/* ------------------------------------------------------------------ *
 * Config: temas de estudo (Universidade Darkside) e termos de busca
 * ------------------------------------------------------------------ */

async function lerConfig(chave: string, padrao: string): Promise<string> {
  await garantirSchema();
  const r = await sql()`SELECT valor FROM radar_config WHERE chave = ${chave}`;
  return (r[0]?.valor as string) ?? padrao;
}

async function gravarConfig(chave: string, valor: string) {
  await garantirSchema();
  await sql()`
    INSERT INTO radar_config (chave, valor) VALUES (${chave}, ${valor})
    ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor`;
}

/**
 * Ementa da Universidade Darkside, colada por você.
 *
 * Não tenho acesso a esse material — é curso fechado. O cruzamento roda contra
 * o texto que estiver aqui: quanto mais específico (módulos, músculos,
 * exercícios), melhor a Claude aponta o tema que o artigo toca.
 */
export const temasEstudo = () => lerConfig("temas_estudo", "");
export const salvarTemas = (t: string) => gravarConfig("temas_estudo", t);

export async function termos(): Promise<string[]> {
  const bruto = await lerConfig("termos", "");
  if (!bruto.trim()) return TERMOS_PADRAO;
  return bruto.split("\n").map((t) => t.trim()).filter(Boolean);
}
export const salvarTermos = (t: string) => gravarConfig("termos", t);

/* ------------------------------------------------------------------ *
 * Leitura
 * ------------------------------------------------------------------ */

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function listar(incluirPular = false): Promise<ArtigoClassificado[]> {
  await garantirSchema();
  const db = sql();

  const linhas = incluirPular
    ? await db`SELECT * FROM radar_artigos ORDER BY visto_em DESC, publicado_em DESC`
    : await db`SELECT * FROM radar_artigos WHERE tag <> 'pular' ORDER BY visto_em DESC, publicado_em DESC`;

  return linhas.map((l: any) => ({
    pmid: l.pmid,
    titulo: l.titulo,
    abstract: l.abstract,
    revista: l.revista,
    publicadoEm: l.publicado_em,
    doi: l.doi,
    url: l.url,
    autores: l.autores,
    tag: l.tag as Tag,
    nota: l.nota,
    temaCruzado: l.tema_cruzado,
    vistoEm: iso(l.visto_em) as string,
    lido: l.lido === true,
  }));
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Top N por relevância: tag primeiro, depois recência. */
export async function destaques(n = 5): Promise<ArtigoClassificado[]> {
  const todos = await listar();
  return todos
    .sort(
      (a, b) =>
        PESO_TAG[b.tag] - PESO_TAG[a.tag] ||
        b.publicadoEm.localeCompare(a.publicadoEm),
    )
    .slice(0, n);
}

export async function marcarLido(pmid: string, lido: boolean): Promise<boolean> {
  await garantirSchema();
  const r = await sql()`
    UPDATE radar_artigos SET lido = ${lido} WHERE pmid = ${pmid} RETURNING pmid`;
  return r.length > 0;
}

export async function ultimaVarredura(): Promise<string | null> {
  await garantirSchema();
  const r = await sql()`SELECT MAX(visto_em) AS q FROM radar_artigos`;
  return r[0]?.q ? iso(r[0].q) : null;
}

/* ------------------------------------------------------------------ *
 * Varredura
 * ------------------------------------------------------------------ */

export interface ResultadoRadar {
  buscados: number;
  novos: number;
  classificados: number;
  erros: string[];
}

/**
 * Busca no Google Acadêmico, descarta o que já está no banco e classifica só o resto.
 *
 * A deduplicação vem antes da Claude de propósito: reclassificar o mesmo artigo
 * toda manhã gastaria tokens para chegar na mesma tag.
 */
export async function varrer(dias = 7, porTermo = 10): Promise<ResultadoRadar> {
  await garantirSchema();
  const db = sql();
  const erros: string[] = [];
  const brutos = [];

  for (const termo of await termos()) {
    try {
      brutos.push(...(await buscar(termo, dias, porTermo)));
    } catch (e) {
      erros.push(e instanceof Error ? e.message : "erro em um termo");
    }
  }

  // Um artigo pode voltar em mais de um termo.
  const unicos = [...new Map(brutos.map((a) => [a.pmid, a])).values()];

  const novos = [];
  for (const a of unicos) {
    const existe = await db`SELECT 1 FROM radar_artigos WHERE pmid = ${a.pmid} LIMIT 1`;
    if (existe.length === 0) novos.push(a);
  }

  if (novos.length === 0) {
    return { buscados: unicos.length, novos: 0, classificados: 0, erros };
  }

  const classificacoes = await classificarArtigos(
    novos.map((a) => ({ pmid: a.pmid, titulo: a.titulo, abstract: a.abstract })),
    await temasEstudo(),
  );

  const agora = new Date().toISOString();
  let gravados = 0;

  for (const a of novos) {
    const c = classificacoes.find((x) => x.pmid === a.pmid);
    if (!c) continue;

    await db`
      INSERT INTO radar_artigos (pmid, titulo, abstract, revista, publicado_em,
        doi, url, autores, tag, nota, tema_cruzado, visto_em)
      VALUES (${a.pmid}, ${a.titulo}, ${a.abstract}, ${a.revista},
        ${a.publicadoEm}, ${a.doi}, ${a.url}, ${a.autores}, ${c.tag}, ${c.nota},
        ${c.temaCruzado ?? ""}, ${agora})
      ON CONFLICT (pmid) DO NOTHING`;
    gravados++;
  }

  return { buscados: unicos.length, novos: novos.length, classificados: gravados, erros };
}
