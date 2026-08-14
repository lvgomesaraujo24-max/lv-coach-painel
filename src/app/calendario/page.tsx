import { listar } from "@/lib/agendador";
import { CalendarioView } from "@/components/calendario-view";
import type { Agendamento } from "@/lib/plataformas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function saudacao(): string {
  const h = new Date().getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

export default async function CalendarioPage() {
  let agendamentos: Agendamento[] = [];
  let erro: string | null = null;

  try {
    agendamentos = await listar();
  } catch (e) {
    erro = e instanceof Error ? e.message : "Falha ao abrir o calendário.";
  }

  const futuros = agendamentos.filter((a) => new Date(a.quando) > new Date()).length;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">{saudacao()}, Luiz</h1>
        <p className="rotulo mt-1.5">
          {agendamentos.length} agendados · {futuros} ainda por sair
        </p>
      </header>

      {erro ? (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-5 py-4">
          <p className="font-medium text-destructive">Não consegui abrir o calendário</p>
          <p className="mt-1 text-sm text-muted-foreground">{erro}</p>
        </div>
      ) : (
        <CalendarioView agendamentos={agendamentos} />
      )}

      <p className="text-xs text-muted-foreground">
        O painel lateral aparece em telas largas. O chip de cada slot usa a cor
        do pior estado entre as plataformas daquele item — se uma falhou, o item
        inteiro aparece em vermelho.
      </p>
    </div>
  );
}
