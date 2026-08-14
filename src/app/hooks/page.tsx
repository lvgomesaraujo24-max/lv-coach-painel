import { listarHooks } from "@/lib/db";
import { IngestForm } from "@/components/ingest-form";
import { HookList } from "@/components/hook-list";
import type { HookCard } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function saudacao(): string {
  const h = new Date().getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

export default async function HookVaultPage() {
  let cards: HookCard[] = [];
  let erro: string | null = null;

  try {
    cards = await listarHooks();
  } catch (e) {
    erro = e instanceof Error ? e.message : "Falha ao abrir o cofre.";
  }

  const semEvidencia = cards.filter((c) => !c.baseEmEvidencias.trim()).length;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{saudacao()}, Luiz</h1>
          <p className="rotulo mt-1.5">
            {cards.length} ganchos no cofre
            {semEvidencia > 0 && ` · ${semEvidencia} sem evidência`}
          </p>
        </div>
      </header>

      <IngestForm />

      {erro ? (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-5 py-4">
          <p className="font-medium text-destructive">Não consegui abrir o cofre</p>
          <p className="mt-1 text-sm text-muted-foreground">{erro}</p>
          <p className="mt-2 text-sm text-muted-foreground">
            O banco fica em <code>data/cofre.db</code>. Confira permissão de
            escrita nessa pasta.
          </p>
        </div>
      ) : (
        <HookList cards={cards} />
      )}
    </div>
  );
}
