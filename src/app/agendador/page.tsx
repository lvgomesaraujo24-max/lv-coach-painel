import { listar } from "@/lib/agendador";
import { AgendadorView } from "@/components/agendador-view";
import type { Agendamento } from "@/lib/agendador";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function saudacao(): string {
  const h = new Date().getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

export default async function AgendadorPage() {
  let agendamentos: Agendamento[] = [];
  let erro: string | null = null;

  try {
    agendamentos = await listar();
  } catch (e) {
    erro = e instanceof Error ? e.message : "Falha ao abrir a fila.";
  }

  const pendentes = agendamentos.flatMap((a) =>
    a.destinos.filter((d) => d.status === "agendado" || d.status === "manual"),
  ).length;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">{saudacao()}, Luiz</h1>
        <p className="rotulo mt-1.5">
          {agendamentos.length} na fila · {pendentes} destinos pendentes
        </p>
      </header>

      {erro ? (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-5 py-4">
          <p className="font-medium text-destructive">Não consegui abrir a fila</p>
          <p className="mt-1 text-sm text-muted-foreground">{erro}</p>
        </div>
      ) : (
        <AgendadorView agendamentos={agendamentos} />
      )}

      <footer className="space-y-1 text-xs text-muted-foreground">
        <p>
          <strong className="text-foreground">Publicação real:</strong> só o
          Instagram tem API aberta para postar. Cada publicação exige confirmação
          na tela — não existe “publicar tudo”, e a rota recusa a chamada sem
          confirmação explícita.
        </p>
        <p>
          TikTok exige app aprovado pela própria TikTok; YouTube Shorts exige
          OAuth do YouTube Data API. Nenhuma das duas é uma chave que se gera no
          painel, então esses destinos entram na fila como manuais com a legenda
          pronta.
        </p>
      </footer>
    </div>
  );
}
