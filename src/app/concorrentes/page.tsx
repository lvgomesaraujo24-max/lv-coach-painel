import { listarCriadores, listarReels } from "@/lib/concorrentes";
import { ConcorrentesView } from "@/components/concorrentes-view";
import type { Criador, ReelRival } from "@/lib/concorrentes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function saudacao(): string {
  const h = new Date().getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

export default async function ConcorrentesPage() {
  let criadores: Criador[] = [];
  let reels: ReelRival[] = [];
  let erro: string | null = null;

  try {
    criadores = await listarCriadores();
    reels = await listarReels();
  } catch (e) {
    erro = e instanceof Error ? e.message : "Falha ao abrir o rastreador.";
  }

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
        <ConcorrentesView criadores={criadores} reels={reels} />
      )}

      <footer className="space-y-1 text-xs text-muted-foreground">
        <p>
          O gancho vem da primeira frase da legenda. Transcrição do áudio e texto
          na tela não são entregues pelo scraper — a primeira exige um provedor
          de speech-to-text, a segunda exigiria OCR sobre os frames do vídeo.
        </p>
        <p>
          A varredura de domingo às 6h não roda sozinha: o Next.js não tem
          agendador. Veja no README como registrar{" "}
          <code className="rounded bg-secondary px-1 py-0.5">
            scripts/varrer-concorrentes.mjs
          </code>{" "}
          no Agendador de Tarefas do Windows.
        </p>
      </footer>
    </div>
  );
}
