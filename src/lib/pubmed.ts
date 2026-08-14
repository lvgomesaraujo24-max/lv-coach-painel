/**
 * Cliente do PubMed via E-utilities (NCBI).
 *
 * Pública e gratuita — não precisa de chave. O NCBI pede no máximo 3 requisições
 * por segundo sem chave, e este módulo faz 3 por varredura, então não chega
 * perto do limite.
 *
 * Três chamadas por termo:
 *   esearch  → lista de PMIDs
 *   esummary → metadados em JSON (título, revista, data, DOI)
 *   efetch   → XML, único lugar de onde sai o abstract
 */

const BASE = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils";
const FERRAMENTA = "lv-coach-painel";

export class PubMedError extends Error {}

export interface Artigo {
  pmid: string;
  titulo: string;
  abstract: string;
  revista: string;
  publicadoEm: string;
  doi: string;
  autores: string;
  termo: string;
}

/** Termos de busca do nicho. Editáveis pela tela; estes são o ponto de partida. */
export const TERMOS_PADRAO = [
  '("resistance training"[Title/Abstract]) AND (women[Title/Abstract] OR females[Title/Abstract]) AND (hypertrophy[Title/Abstract] OR "muscle thickness"[Title/Abstract])',
  '("gluteus maximus"[Title/Abstract] OR "gluteus medius"[Title/Abstract]) AND (EMG[Title/Abstract] OR "muscle activation"[Title/Abstract] OR "moment arm"[Title/Abstract])',
  '("leg press"[Title/Abstract] OR squat[Title/Abstract]) AND (biomechanics[Title/Abstract] OR kinematics[Title/Abstract] OR "joint moment"[Title/Abstract])',
  '("load progression"[Title/Abstract] OR "progressive overload"[Title/Abstract] OR "training volume"[Title/Abstract]) AND "resistance training"[Title/Abstract]',
  '("menstrual cycle"[Title/Abstract] OR menopause[Title/Abstract] OR "polycystic ovary"[Title/Abstract]) AND ("resistance training"[Title/Abstract] OR "strength training"[Title/Abstract])',
];

async function json(url: string) {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new PubMedError(`PubMed respondeu ${r.status} em ${url.split("?")[0]}`);
  return r.json();
}

/** Busca PMIDs publicados nos últimos `dias`, mais recentes primeiro. */
async function buscarPmids(termo: string, dias: number, max: number): Promise<string[]> {
  const url =
    `${BASE}/esearch.fcgi?db=pubmed&retmode=json&tool=${FERRAMENTA}` +
    `&term=${encodeURIComponent(termo)}` +
    `&datetype=edat&reldate=${dias}&sort=date&retmax=${max}`;

  const d = await json(url);
  return d?.esearchresult?.idlist ?? [];
}

/* eslint-disable @typescript-eslint/no-explicit-any */
async function metadados(pmids: string[]): Promise<Map<string, Partial<Artigo>>> {
  if (pmids.length === 0) return new Map();

  const d = await json(
    `${BASE}/esummary.fcgi?db=pubmed&retmode=json&tool=${FERRAMENTA}&id=${pmids.join(",")}`,
  );

  const mapa = new Map<string, Partial<Artigo>>();
  for (const pmid of pmids) {
    const r = d?.result?.[pmid];
    if (!r) continue;

    const doi =
      (r.articleids ?? []).find((a: any) => a.idtype === "doi")?.value ?? "";

    mapa.set(pmid, {
      titulo: String(r.title ?? "").replace(/<[^>]+>/g, ""),
      revista: String(r.fulljournalname ?? r.source ?? ""),
      publicadoEm: String(r.sortpubdate ?? r.pubdate ?? "").slice(0, 10),
      doi,
      autores: (r.authors ?? [])
        .slice(0, 3)
        .map((a: any) => a.name)
        .join(", "),
    });
  }
  return mapa;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/**
 * Abstracts via efetch. A resposta é XML e não vale trazer um parser inteiro
 * para extrair um campo: o `<AbstractText>` do PubMed é plano e previsível.
 * Se o formato mudar, o abstract vem vazio e o artigo aparece sem resumo —
 * degrada, não quebra.
 */
async function abstracts(pmids: string[]): Promise<Map<string, string>> {
  if (pmids.length === 0) return new Map();

  const r = await fetch(
    `${BASE}/efetch.fcgi?db=pubmed&retmode=xml&tool=${FERRAMENTA}&id=${pmids.join(",")}`,
    { cache: "no-store" },
  );
  if (!r.ok) throw new PubMedError(`efetch respondeu ${r.status}`);

  const xml = await r.text();
  const mapa = new Map<string, string>();

  // Um <PubmedArticle> por artigo; o PMID é a primeira tag de cada bloco.
  for (const bloco of xml.split("<PubmedArticle>").slice(1)) {
    const pmid = bloco.match(/<PMID[^>]*>(\d+)<\/PMID>/)?.[1];
    if (!pmid) continue;

    const partes = [...bloco.matchAll(/<AbstractText[^>]*>([\s\S]*?)<\/AbstractText>/g)]
      .map((m) => m[1])
      .join(" ");

    mapa.set(
      pmid,
      partes
        .replace(/<[^>]+>/g, "")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&amp;/g, "&")
        .replace(/&#x[0-9a-f]+;/gi, "")
        .replace(/\s+/g, " ")
        .trim(),
    );
  }

  return mapa;
}

/** Varre um termo e devolve os artigos completos. */
export async function buscar(
  termo: string,
  dias = 7,
  max = 10,
): Promise<Artigo[]> {
  const pmids = await buscarPmids(termo, dias, max);
  if (pmids.length === 0) return [];

  const [meta, resumos] = await Promise.all([metadados(pmids), abstracts(pmids)]);

  return pmids.map((pmid) => ({
    pmid,
    titulo: meta.get(pmid)?.titulo ?? "(sem título)",
    abstract: resumos.get(pmid) ?? "",
    revista: meta.get(pmid)?.revista ?? "",
    publicadoEm: meta.get(pmid)?.publicadoEm ?? "",
    doi: meta.get(pmid)?.doi ?? "",
    autores: meta.get(pmid)?.autores ?? "",
    termo,
  }));
}
