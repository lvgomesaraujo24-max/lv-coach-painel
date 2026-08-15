/**
 * Fonte do radar: alertas do Google Acadêmico, lidos via Gmail API.
 *
 * Substituiu o PubMed em 2026-08: o PubMed só cobre literatura indexada, mas
 * o Acadêmico já estava configurado com os alertas certos (treino de força,
 * mulher, quadril) e cobre mais — ao custo de ruído extra, que a Claude
 * filtra na classificação (é para isso que a tag "pular" existe).
 *
 * Sem SDK do Google: só fetch + REST, para não trazer uma dependência inteira
 * por três chamadas HTTP.
 */

export class ScholarError extends Error {}

export interface Artigo {
  /** Sintético — Acadêmico não tem PMID. Hash estável da URL do artigo. */
  pmid: string;
  titulo: string;
  abstract: string;
  revista: string;
  publicadoEm: string;
  doi: string;
  url: string;
  autores: string;
  termo: string;
}

/**
 * Assuntos de alerta do Acadêmico a considerar — cada linha é um trecho do
 * campo "Assunto" do e-mail (ex.: `subject:"squat"` casa com qualquer alerta
 * cujo assunto contenha "squat"). Editável pela tela de Configurações do radar,
 * igual ao antigo TERMOS_PADRAO do PubMed.
 *
 * Ficaram de fora de propósito 4 alertas genéricos demais (biomechanics,
 * biomecanica, "biomechanics resonance", "heterogeneous hypertrophy") — eles
 * colidem com cardiologia, engenharia e biologia fora do nicho, e não valem
 * o token gasto classificando ruído puro.
 */
export const TERMOS_PADRAO = [
  "training volume",
  "squat",
  "gluteus maximus",
  "resistance training\" AND women",
  "resistance training\" OR \"strength training",
  "EMG",
  "menstrual cycle",
  "hypertrophy OR \"muscle thickness",
  "women OR females",
  "lipedema",
  "treinamento de força",
  "training resistance",
];

const REMETENTE = "scholaralerts-noreply@google.com";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const GMAIL_BASE = "https://gmail.googleapis.com/gmail/v1/users/me";

let tokenCache: { valor: string; expiraEm: number } | null = null;

async function obterAccessToken(): Promise<string> {
  if (tokenCache && Date.now() < tokenCache.expiraEm) return tokenCache.valor;

  const clientId = process.env.GMAIL_CLIENT_ID;
  const clientSecret = process.env.GMAIL_CLIENT_SECRET;
  const refreshToken = process.env.GMAIL_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    throw new ScholarError(
      "GMAIL_CLIENT_ID / GMAIL_CLIENT_SECRET / GMAIL_REFRESH_TOKEN não configurados. " +
        "Sem eles não dá para ler os alertas do Google Acadêmico no Gmail.",
    );
  }

  const r = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!r.ok) {
    throw new ScholarError(`Renovação do token Gmail falhou (${r.status}): ${(await r.text()).slice(0, 300)}`);
  }

  const d = await r.json();
  tokenCache = { valor: d.access_token, expiraEm: Date.now() + (d.expires_in - 60) * 1000 };
  return tokenCache.valor;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
async function gmailGet(caminho: string): Promise<any> {
  const token = await obterAccessToken();
  const r = await fetch(`${GMAIL_BASE}${caminho}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!r.ok) {
    throw new ScholarError(`Gmail respondeu ${r.status} em ${caminho.split("?")[0]}`);
  }
  return r.json();
}

/** IDs de mensagem do remetente do Acadêmico, com o assunto e período pedidos. */
async function listarMensagens(termo: string, dias: number): Promise<string[]> {
  const q = `from:${REMETENTE} subject:"${termo}" newer_than:${dias}d`;
  const d = await gmailGet(`/messages?q=${encodeURIComponent(q)}&maxResults=20`);
  return (d.messages ?? []).map((m: any) => m.id);
}

const base64urlDecode = (s: string) =>
  Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf-8");

/** Acha a primeira parte text/plain na árvore de partes do MIME (recursivo). */
function acharTextoPlano(payload: any): string | null {
  if (payload?.mimeType === "text/plain" && payload.body?.data) {
    return base64urlDecode(payload.body.data);
  }
  for (const parte of payload?.parts ?? []) {
    const achado = acharTextoPlano(parte);
    if (achado) return achado;
  }
  return null;
}

/** Fallback grosseiro: tira tags HTML se não existir parte text/plain. */
function acharTextoHtml(payload: any): string | null {
  if (payload?.mimeType === "text/html" && payload.body?.data) {
    return base64urlDecode(payload.body.data).replace(/<[^>]+>/g, " ");
  }
  for (const parte of payload?.parts ?? []) {
    const achado = acharTextoHtml(parte);
    if (achado) return achado;
  }
  return null;
}

async function obterCorpo(messageId: string): Promise<string> {
  const d = await gmailGet(`/messages/${messageId}?format=full`);
  return acharTextoPlano(d.payload) ?? acharTextoHtml(d.payload) ?? "";
}
/* eslint-enable @typescript-eslint/no-explicit-any */

interface Entrada {
  titulo: string;
  url: string;
  autores: string;
  revista: string;
  ano: string;
  abstract: string;
}

/**
 * Cada resultado do e-mail vira um bloco começando em "### ". O link do
 * Acadêmico é um redirecionador — a URL real do artigo mora no parâmetro
 * `url=` dele. A segunda linha do bloco é "Autores - Revista, Ano" (ou
 * variações mais curtas: sem revista, ou sem ano nenhum).
 */
function parseCorpo(corpo: string): Entrada[] {
  const blocos = corpo.split(/\n(?=###\s)/);
  const entradas: Entrada[] = [];

  for (const bloco of blocos) {
    const m = bloco.match(/^###\s*(?:\[(?:PDF|HTML|CITATION)\]\s*)?\[([^\]]+)\]\(([^)\s]+)\)/);
    if (!m) continue;

    const titulo = m[1].replace(/\*/g, "").trim();
    const linkRedirecionado = m[2];
    const urlReal = linkRedirecionado.match(/[?&]url=([^&]+)/)?.[1];
    const url = urlReal ? decodeURIComponent(urlReal) : linkRedirecionado;
    if (!titulo || !url) continue;

    const linhas = bloco
      .slice(m[0].length)
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);

    const linhaCreditos = linhas[0] ?? "";
    let autores = linhaCreditos;
    let revista = "";
    let ano = "";

    const partes = linhaCreditos.split(" - ");
    if (partes.length >= 2) {
      autores = partes[0].trim();
      const resto = partes.slice(1).join(" - ").trim();
      ano = resto.match(/(\d{4})\s*$/)?.[1] ?? "";
      revista = resto.replace(/,?\s*\d{4}\s*$/, "").trim();
    } else if (/^\d{4}$/.test(linhaCreditos)) {
      ano = linhaCreditos;
      autores = "";
    }

    const abstract = linhas
      .slice(1)
      .filter((l) => !l.startsWith("|") && !l.startsWith("###"))
      .join(" ")
      .replace(/\*/g, "")
      .trim();

    entradas.push({ titulo, url, autores, revista, ano, abstract });
  }

  return entradas;
}

async function hashUrl(url: string): Promise<string> {
  const dados = new TextEncoder().encode(url);
  const buffer = await crypto.subtle.digest("SHA-256", dados);
  return [...new Uint8Array(buffer)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 24);
}

/** Mesma assinatura do antigo pubmed.ts — troca de fonte sem mexer no radar.ts. */
export async function buscar(termo: string, dias = 7, max = 10): Promise<Artigo[]> {
  const ids = (await listarMensagens(termo, dias)).slice(0, Math.ceil(max / 5) || 1);
  const artigos: Artigo[] = [];

  for (const id of ids) {
    const corpo = await obterCorpo(id);
    for (const e of parseCorpo(corpo)) {
      artigos.push({
        pmid: `scholar:${await hashUrl(e.url)}`,
        titulo: e.titulo,
        abstract: e.abstract,
        revista: e.revista,
        publicadoEm: e.ano ? `${e.ano}-01-01` : "",
        doi: "",
        url: e.url,
        autores: e.autores,
        termo,
      });
      if (artigos.length >= max) return artigos;
    }
  }

  return artigos;
}
