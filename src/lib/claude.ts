import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { ClassificacaoSchema, PILARES, GATILHOS } from "./types";
import type { Classificacao, HookCard, ReelMetrics } from "./types";

const client = new Anthropic();

const MODELO = "claude-opus-5";

/** Voz da marca. Usada nas duas chamadas, para o roteiro sair no mesmo registro. */
const VOZ_LV_COACH = `
Você escreve para o LV COACH, canal de treinamento feminino baseado em evidências.

Registro:
- Autoridade profissional. Direto, sem rodeio, sem emoji decorativo.
- Embasado: toda afirmação sobre o corpo se apoia em anatomia, cinesiologia ou
  literatura científica. Se a evidência é fraca, isso é dito.
- Traduz. Nenhum termo técnico entra sem explicação em linguagem de sala de
  musculação. A leitora treina, mas não é profissional de educação física.
- Nunca promete resultado clínico, nunca sugere diagnóstico, nunca posiciona
  treino como tratamento de condição de saúde.
`.trim();

/**
 * Lê o reel raspado e devolve o gancho templatizado + a classificação.
 * Usa structured output: o schema Zod é o contrato, não há parse de texto solto.
 */
export async function classificarHook(reel: ReelMetrics): Promise<Classificacao> {
  const resposta = await client.messages.parse({
    model: MODELO,
    max_tokens: 4000,
    system: `${VOZ_LV_COACH}

Sua tarefa aqui é analítica, não criativa: extrair o gancho de um Reel de outro
criador e reduzi-lo a um molde reutilizável.

Regras do molde:
- Substitua o que é específico daquele vídeo por variáveis em COLCHETES
  MAIÚSCULOS: [EXERCÍCIO], [MÚSCULO], [MITO], [ERRO], [EQUIPAMENTO].
- Preserve a estrutura sintática e o ritmo do original — é isso que faz o gancho
  funcionar, não as palavras específicas.
- O molde tem que continuar soando como fala, não como título de artigo.

Pilares disponíveis: ${PILARES.join(" | ")}
Gatilhos disponíveis: ${GATILHOS.join(" | ")}

Como escolher o gatilho:
- Curiosidade: abre uma lacuna de informação que só fecha assistindo.
- Inimigo Comum: coloca criador e público do mesmo lado contra um terceiro
  (um mito, uma prática comum, alguém que "falou que").
- Quebra de Expectativa: afirma o contrário do que a audiência espera ouvir.`,
    messages: [
      {
        role: "user",
        content: `Analise este Reel.

Criador: ${reel.criador}
Views: ${reel.views ?? "não disponível"}
Curtidas: ${reel.likes ?? "não disponível"}
Comentários: ${reel.comentarios ?? "não disponível"}

Texto do vídeo (legenda/transcrição):
"""
${reel.transcricao || reel.legenda || "(sem texto disponível)"}
"""`,
      },
    ],
    output_config: { format: zodOutputFormat(ClassificacaoSchema) },
  });

  if (!resposta.parsed_output) {
    throw new Error("Claude não retornou uma classificação válida para este reel.");
  }

  return resposta.parsed_output;
}

/**
 * O /script. Recebe um card do cofre e devolve roteiro + legenda, em stream.
 *
 * Streaming porque roteiro completo passa fácil de 2.000 tokens e o usuário
 * fica olhando tela parada se a resposta vier de uma vez só.
 */
export function gerarScript(card: HookCard): ReadableStream<Uint8Array> {
  const stream = client.messages.stream({
    model: MODELO,
    max_tokens: 16000,
    system: `${VOZ_LV_COACH}

Você recebe um molde de gancho que já provou funcionar e adapta a trend para
aplicação prática em sala de musculação.

Adaptação:
- Aterre o gancho em execução real: como a aluna posiciona o corpo no Leg Press,
  como escolhe a carga, o que muda no ângulo do quadril. Não fique no abstrato.
- Se o campo "Base em Evidências" vier preenchido, ele é a espinha dorsal do
  roteiro — cite o mecanismo anatômico ou cinesiológico ali descrito.
- Se vier vazio, escreva o roteiro assim mesmo e sinalize no fim, em uma linha,
  qual referência precisa ser levantada antes de gravar.

Entregue exatamente estas quatro seções, nesta ordem, em markdown:

## Roteiro (30-45s)
Marcações de tempo, o que é falado e o que aparece na tela. Fala em português
de conversa, não de aula.

## Legenda
Pronta para colar. Primeira linha repete o gancho. Sem hashtag genérica.

## Primeiro comentário
Fonte e DOI quando houver, ou a ressalva de limitação do estudo.

## CTA
Direcionado ao preenchimento da aplicação de consultoria online. Uma frase que
qualifica — a aplicação não é para todo mundo — e o caminho para o link da bio.
Nunca prometa resultado; convide quem se reconheceu no problema.`,
    messages: [
      {
        role: "user",
        content: `Adapte este gancho.

MOLDE: ${card.hookTemplatizado}
GANCHO ORIGINAL: ${card.hookOriginal}
POR QUE FUNCIONA: ${card.porqueFunciona}
PILAR: ${card.pilar}
GATILHO: ${card.gatilho}

BASE EM EVIDÊNCIAS:
${card.baseEmEvidencias.trim() || "(ainda não preenchido)"}

Desempenho do original — ${card.criador}: ${card.views ?? "?"} views, ${card.likes ?? "?"} curtidas.`,
      },
    ],
  });

  const encoder = new TextEncoder();

  return new ReadableStream({
    async start(controller) {
      try {
        for await (const evento of stream) {
          if (
            evento.type === "content_block_delta" &&
            evento.delta.type === "text_delta"
          ) {
            controller.enqueue(encoder.encode(evento.delta.text));
          }
        }
        controller.close();
      } catch (erro) {
        // Os headers 200 já foram enviados quando o stream abriu, então não dá
        // mais para devolver um status de erro. Se `controller.error()` for
        // chamado aqui, o cliente vê a conexão morrer sem motivo — foi o que
        // aconteceu com a chave de API inválida. Escrever a causa no corpo é a
        // única forma de a pessoa ver o que quebrou.
        console.error("[gerarScript]", erro);
        controller.enqueue(encoder.encode(`\n\n---\n\n**Falhou:** ${causa(erro)}`));
        controller.close();
      }
    },
    cancel() {
      stream.abort();
    },
  });
}

/**
 * Legenda de publicação, a partir de gancho + ângulo + CTA.
 *
 * Uma legenda por plataforma: o que funciona no Instagram é longo demais para
 * o TikTok e não usa a mesma sintaxe do YouTube Shorts. Gerar uma só e colar
 * nas três é o jeito de ter três legendas medianas.
 */
export async function gerarLegendas(dados: {
  gancho: string;
  angulo: string;
  cta: string;
  plataformas: string[];
}): Promise<Record<string, string>> {
  const schema = z.object(
    Object.fromEntries(
      dados.plataformas.map((p) => [
        p,
        z.string().describe(`Legenda pronta para colar no ${p}.`),
      ]),
    ) as Record<string, z.ZodString>,
  );

  const resposta = await client.messages.parse({
    model: MODELO,
    max_tokens: 4000,
    system: `${VOZ_LV_COACH}

Você escreve a legenda de publicação. Regras por plataforma:

- instagram: até 4 linhas curtas. A primeira repete o gancho quase literal —
  é o que aparece antes do "mais". Sem hashtag genérica; no máximo duas, e
  específicas. Quebra de linha entre as ideias, não parágrafo corrido.
- tiktok: uma ou duas frases, no máximo 150 caracteres. Tom mais falado que o
  do Instagram. Sem emoji decorativo.
- youtube_shorts: primeira linha é título de busca — a pessoa chega por
  pesquisa, então use os termos que ela digitaria. Depois uma linha de contexto.

Em todas: a CTA entra no fim, em uma frase, sem promessa de resultado.`,
    messages: [
      {
        role: "user",
        content: `GANCHO: ${dados.gancho}

ÂNGULO: ${dados.angulo || "(não informado — derive do gancho)"}

CTA: ${dados.cta || "(não informado — convide para a aplicação de consultoria)"}

Escreva a legenda para: ${dados.plataformas.join(", ")}.`,
      },
    ],
    output_config: { format: zodOutputFormat(schema) },
  });

  if (!resposta.parsed_output) {
    throw new Error("Claude não devolveu as legendas.");
  }

  return resposta.parsed_output as Record<string, string>;
}

/** Taxonomia da alavanca psicológica, específica do nicho. */
export const TAGS_HEATER = [
  "#CorreçãoBiomecânica",
  "#MitoAnatômico",
  "#RotinaPrática",
  "#PermissãoTécnica",
  "#ComparaçãoDireta",
] as const;

const HeaterAnaliseSchema = z.object({
  analises: z.array(
    z.object({
      id: z.string().describe("O id do reel, copiado da entrada."),
      nota: z
        .string()
        .describe(
          "UMA frase explicando a alavanca exata que segurou a atenção e gerou o salvamento. Concreta, sem jargão de marketing.",
        ),
      tag: z.enum(TAGS_HEATER),
    }),
  ),
});

export interface HeaterAnalisado {
  id: string;
  nota: string;
  tag: string;
}

/**
 * Analisa os heaters e devolve, para cada um, a alavanca psicológica e a tag.
 *
 * O insumo é a legenda — não a transcrição do áudio, que o Instagram não
 * entrega. O prompt diz isso à Claude para ela não inventar o que foi falado.
 */
export async function analisarHeaters(
  heaters: { id: string; legenda: string; views: number; saves: number; watchTimeMs: number | null }[],
): Promise<HeaterAnalisado[]> {
  if (heaters.length === 0) return [];

  const resposta = await client.messages.parse({
    model: MODELO,
    max_tokens: 4000,
    system: `${VOZ_LV_COACH}

Você analisa os Reels que retiveram acima da mediana E foram salvos — o sinal
de que a pessoa quis guardar aquilo para consultar depois, não só assistir.

Para cada um, identifique a alavanca EXATA que causou isso. Não é "gerou
curiosidade": é o que especificamente a pessoa reconheceu em si mesma ou
precisou resolver.

Taxonomia:
- #CorreçãoBiomecânica: aponta um erro de execução que ela comete agora.
- #MitoAnatômico: derruba uma crença sobre como o corpo funciona.
- #RotinaPrática: entrega um procedimento que ela aplica no próximo treino.
- #PermissãoTécnica: autoriza algo que ela achava proibido, ou o contrário.
- #ComparaçãoDireta: coloca dois exercícios ou métodos lado a lado.

Restrição importante: você recebe a LEGENDA, não a transcrição do áudio — o
Instagram não expõe a fala. Analise o que está escrito. Não afirme o que foi
dito no vídeo nem descreva os 3 primeiros segundos como se você os tivesse
assistido.`,
    messages: [
      {
        role: "user",
        content: heaters
          .map(
            (h) =>
              `id: ${h.id}\nviews: ${h.views} · saves: ${h.saves} · retenção: ${
                h.watchTimeMs ? (h.watchTimeMs / 1000).toFixed(1) + "s" : "?"
              }\nlegenda: ${h.legenda.replace(/\s+/g, " ").slice(0, 400)}`,
          )
          .join("\n\n---\n\n"),
      },
    ],
    output_config: { format: zodOutputFormat(HeaterAnaliseSchema) },
  });

  if (!resposta.parsed_output) {
    throw new Error("Claude não devolveu as análises.");
  }

  return resposta.parsed_output.analises;
}

const ArtigoClassificacaoSchema = z.object({
  itens: z.array(
    z.object({
      pmid: z.string().describe("O PMID, copiado da entrada."),
      tag: z.enum(["hook", "sala", "anki", "pular"]),
      nota: z
        .string()
        .describe(
          "UMA frase dizendo o que o estudo entrega, em linguagem de sala de musculação. Se for 'pular', diga o motivo do descarte.",
        ),
      temaCruzado: z
        .string()
        .describe(
          "O tema da ementa que este artigo toca, copiado literalmente. Vazio se não houver ementa ou nenhum tema casar.",
        ),
    }),
  ),
});

/**
 * Classifica artigos do Google Acadêmico pelas quatro tags do radar.
 *
 * Recebe todos numa chamada só: o prompt de sistema é longo e mandá-lo uma vez
 * por artigo multiplicaria o custo sem melhorar a decisão.
 */
export async function classificarArtigos(
  artigos: { pmid: string; titulo: string; abstract: string }[],
  temasEstudo: string,
): Promise<{ pmid: string; tag: string; nota: string; temaCruzado: string }[]> {
  if (artigos.length === 0) return [];

  const resposta = await client.messages.parse({
    model: MODELO,
    max_tokens: 8000,
    system: `${VOZ_LV_COACH}

Você tria literatura científica para um canal de treinamento feminino. Leia o
abstract e escolha UMA tag:

- hook: o estudo contraria uma crença corrente de academia. É material de
  gancho porque a audiência acredita no contrário.
- sala: traz correção prática de execução, carga, volume, frequência ou ordem
  de exercício — algo que muda o que a aluna faz na próxima série.
- anki: foca em anatomia descritiva, origem e inserção, ação muscular,
  cinesiologia de fundo. Vira flashcard de estudo, não post.
- pular: não é aplicável à consultoria.

Descarte automático (marque 'pular' e diga qual falhou):
- Modelo animal (rato, camundongo) — população errada.
- Protocolo de estudo sem resultados — não há o que comunicar.
- Hipertrofia CARDÍACA — outro construto com o mesmo nome.
- Validação de instrumento — interessa a pesquisador, não a praticante.
- Reabilitação de doença fora do escopo (Parkinson, lesão medular, AVC).
  Condições de saúde da mulher — SOP, lipedema, assoalho pélvico, menopausa,
  pós-parto, osteoporose — NÃO entram nesse descarte: são núcleo do nicho.
- Desfecho só de laboratório (metabolômica, expressão gênica isolada) sem
  tradução para a sala.

Entre 'hook' e 'sala': se o valor está em derrubar a crença, é hook. Se está no
procedimento, é sala. Na dúvida, hook — o gancho é o gargalo do canal.

${
  temasEstudo.trim()
    ? `EMENTA DE ESTUDO. Se o artigo tocar um destes temas, copie o tema
literalmente em temaCruzado:\n\n${temasEstudo.trim().slice(0, 4000)}`
    : "Não há ementa cadastrada — deixe temaCruzado vazio em todos."
}`,
    messages: [
      {
        role: "user",
        content: artigos
          .map(
            (a) =>
              `pmid: ${a.pmid}\ntítulo: ${a.titulo}\nabstract: ${
                a.abstract ? a.abstract.slice(0, 1800) : "(sem abstract disponível)"
              }`,
          )
          .join("\n\n---\n\n"),
      },
    ],
    output_config: { format: zodOutputFormat(ArtigoClassificacaoSchema) },
  });

  if (!resposta.parsed_output) {
    throw new Error("Claude não devolveu a classificação dos artigos.");
  }

  return resposta.parsed_output.itens;
}

/** Traduz o erro do SDK para algo acionável, em vez de despejar o stack. */
function causa(erro: unknown): string {
  if (erro instanceof Anthropic.AuthenticationError) {
    return "a chave da Anthropic é inválida. Confira ANTHROPIC_API_KEY no .env.local.";
  }
  if (erro instanceof Anthropic.RateLimitError) {
    return "limite de requisições da Anthropic atingido. Tente de novo em alguns instantes.";
  }
  if (erro instanceof Anthropic.APIConnectionError) {
    return "não consegui alcançar a API da Anthropic. Verifique a conexão.";
  }
  if (erro instanceof Anthropic.APIError) {
    return `a API da Anthropic respondeu ${erro.status}: ${erro.message}`;
  }
  return erro instanceof Error ? erro.message : "erro desconhecido.";
}
