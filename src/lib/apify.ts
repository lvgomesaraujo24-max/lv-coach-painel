import type { ReelMetrics } from "./types";

const ACTOR = "apify~instagram-scraper";
const RUN_SYNC = `https://api.apify.com/v2/acts/${ACTOR}/run-sync-get-dataset-items`;

/** Campos que o ator retorna e que nos interessam. O resto é ignorado. */
interface ApifyItem {
  ownerUsername?: string;
  url?: string;
  videoPlayCount?: number;
  videoViewCount?: number;
  likesCount?: number;
  commentsCount?: number;
  caption?: string;
  displayUrl?: string;
  timestamp?: string;
  error?: string;
  errorDescription?: string;
}

export class ApifyError extends Error {}

/**
 * Raspa um Reel público via Apify e devolve as métricas normalizadas.
 *
 * Duas limitações que NÃO são contornáveis por código:
 *
 * 1. Salvamentos e compartilhamentos de posts de terceiros não são públicos.
 *    O Instagram só expõe essas métricas ao dono da conta, pela Graph API.
 *    Ambos voltam `null` — a UI mostra "—".
 *
 * 2. O ator não transcreve áudio. Ver `transcreverAudio` abaixo.
 */
export async function rasparReel(url: string): Promise<ReelMetrics> {
  const token = process.env.APIFY_TOKEN;
  if (!token) throw new ApifyError("APIFY_TOKEN não configurado.");

  const resposta = await fetch(`${RUN_SYNC}?token=${token}&timeout=120`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      directUrls: [url],
      resultsType: "posts",
      resultsLimit: 1,
      addParentData: false,
    }),
  });

  if (!resposta.ok) {
    const corpo = await resposta.text();
    throw new ApifyError(`Apify respondeu ${resposta.status}: ${corpo.slice(0, 400)}`);
  }

  const itens = (await resposta.json()) as ApifyItem[];
  const item = itens?.[0];

  if (!item) {
    throw new ApifyError("Apify não retornou nenhum item para essa URL.");
  }
  if (item.error) {
    throw new ApifyError(
      `Apify não conseguiu ler o post: ${item.errorDescription ?? item.error}. ` +
        "Perfis privados e posts removidos não são acessíveis.",
    );
  }

  const legenda = item.caption ?? "";

  return {
    criador: item.ownerUsername ? `@${item.ownerUsername}` : "desconhecido",
    url: item.url ?? url,
    views: item.videoPlayCount ?? item.videoViewCount ?? null,
    likes: item.likesCount ?? null,
    comentarios: item.commentsCount ?? null,
    saves: null,
    compartilhamentos: null,
    legenda,
    transcricao: await transcreverAudio(item, legenda),
    thumbnailUrl: item.displayUrl ?? null,
    publicadoEm: item.timestamp ?? null,
  };
}

/**
 * Ponto de extensão para transcrição de áudio.
 *
 * O `apify/instagram-scraper` devolve metadados e a URL do vídeo, mas NÃO
 * transcreve a fala. Transcrição real exige um provedor de speech-to-text:
 * baixar `item.videoUrl`, extrair o áudio e mandar para Whisper (OpenAI),
 * Deepgram, AssemblyAI ou equivalente.
 *
 * Até que um provedor seja plugado aqui, a legenda é usada como texto-base.
 * Para ganchos de Reels isso costuma cobrir bem, porque o gancho quase sempre
 * aparece na primeira linha da legenda além de ser falado — mas não é a mesma
 * coisa, e a UI marca a origem do texto.
 */
async function transcreverAudio(_item: ApifyItem, legenda: string): Promise<string> {
  return legenda;
}
