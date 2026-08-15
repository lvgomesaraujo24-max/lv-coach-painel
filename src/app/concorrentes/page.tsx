import {
  compararComRivais,
  diasComHistorico,
  insightsCofre,
  listarCriadores,
  listarReels,
  reelsEmAlta,
  seriesSeguidores,
} from "@/lib/concorrentes";
import { lerPosts } from "@/lib/instagram";
import { ConcorrentesView } from "@/components/concorrentes-view";
import { ComparativoRivais } from "@/components/concorrentes/comparativo-rivais";
import { ReelsEmAlta } from "@/components/concorrentes/reels-em-alta";
import { InsightsCofre } from "@/components/concorrentes/insights-cofre";
import type { Criador, PontoSerie, ReelEmAlta, ReelRival } from "@/lib/concorrentes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Janela do comparativo: 90 dias dos seus posts contra o que está rastreado. */
const JANELA_DIAS = 90;

function saudacao(): string {
  const h = new Date().getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

export default async function ConcorrentesPage() {
  let criadores: Criador[] = [];
  let reels: ReelRival[] = [];
  let series: Record<string, PontoSerie[]> = {};
  let emAlta: ReelEmAlta[] = [];
  let varreduras = 0;
  let meusPosts: { views: number; comentarios: number }[] = [];
  let erro: string | null = null;

  try {
    const desde = new Date(Date.now() - JANELA_DIAS * 86_400_000).toISOString().slice(0, 10);

    [criadores, reels, series, emAlta, varreduras, meusPosts] = await Promise.all([
      listarCriadores(),
      listarReels(),
      seriesSeguidores(),
      reelsEmAlta(),
      diasComHistorico(),
      lerPosts(desde),
    ]);
  } catch (e) {
    erro = e instanceof Error ? e.message : "Falha ao abrir o rastreador.";
  }

  const comparativo = compararComRivais(meusPosts, reels);
  const cofre = insightsCofre(reels);

  const ultima = criadores
    .map((c) => c.varridoEm)
    .filter((v): v is string => v !== null)
    .sort()
    .at(-1);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">{saudacao()}, Luiz</h1>
        <p className="rotulo mt-1.5">
          {reels.length} reels rastreados
          {ultima && ` · última varredura ${new Date(ultima).toLocaleDateString("pt-BR")}`}
        </p>
      </header>

      {erro ? (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-5 py-4">
          <p className="font-medium text-destructive">Não consegui abrir o rastreador</p>
          <p className="mt-1 text-sm text-muted-foreground">{erro}</p>
        </div>
      ) : (
        <>
          <ConcorrentesView criadores={criadores} reels={reels} series={series} />

          {reels.length > 0 && (
            <>
              <div className="grid gap-6 lg:grid-cols-2">
                <ComparativoRivais c={comparativo} />
                <ReelsEmAlta reels={emAlta} varreduras={varreduras} />
              </div>

              <InsightsCofre i={cofre} />
            </>
          )}
        </>
      )}

      <footer className="space-y-1 text-xs text-muted-foreground">
        <p>
          O gancho vem da primeira frase da legenda. Transcrição do áudio e texto
          na tela não são entregues pelo scraper — a primeira exige um provedor
          de speech-to-text, a segunda exigiria OCR sobre os frames do vídeo.
        </p>
        <p>
          Histórico de seguidores e de views é gravado desde 15/08/2026, um ponto
          por varredura. O gráfico de crescimento e a lista “em alta” só têm o que
          mostrar depois de duas varreduras — antes disso não existe com o que
          comparar.
        </p>
      </footer>
    </div>
  );
}
