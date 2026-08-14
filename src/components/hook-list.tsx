"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { HookDetailDialog } from "@/components/hook-detail-dialog";
import { cn, formatarMetrica } from "@/lib/utils";
import { PILARES, TAG_GATILHO } from "@/lib/types";
import type { HookCard } from "@/lib/types";

/**
 * O número da direita é o alcance do Reel de origem — o sinal de que aquele
 * molde funcionou de verdade. Não é contagem de uso: cada gancho no cofre vem
 * de um Reel, então "38×" seria inventado enquanto não houver moldes repetidos.
 */
export function HookList({ cards }: { cards: HookCard[] }) {
  const [busca, setBusca] = useState("");
  const [pilar, setPilar] = useState<string>("todos");
  const [aberto, setAberto] = useState<HookCard | null>(null);

  const novosNaSemana = useMemo(() => {
    const corte = Date.now() - 7 * 86_400_000;
    return cards.filter((c) => new Date(c.criadoEm).getTime() >= corte).length;
  }, [cards]);

  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return cards.filter((c) => {
      if (pilar !== "todos" && c.pilar !== pilar) return false;
      if (!termo) return true;
      return (
        c.hookTemplatizado.toLowerCase().includes(termo) ||
        c.hookOriginal.toLowerCase().includes(termo) ||
        c.criador.toLowerCase().includes(termo)
      );
    });
  }, [cards, busca, pilar]);

  const contagem = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of cards) m.set(c.pilar, (m.get(c.pilar) ?? 0) + 1);
    return m;
  }, [cards]);

  if (cards.length === 0) {
    return (
      <div className="rounded-xl border border-dashed bg-card px-5 py-12 text-center">
        <p className="font-medium">O cofre está vazio</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Cole o link de um Reel acima para começar.
        </p>
      </div>
    );
  }

  return (
    <>
      <section className="rounded-xl border bg-card">
        <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <h2 className="text-lg font-bold tracking-tight">
            {cards.length} {cards.length === 1 ? "hook" : "hooks"}
            <span className="font-normal text-muted-foreground"> · buscável</span>
          </h2>

          {novosNaSemana > 0 && (
            <span className="rounded-full bg-primary/12 px-3 py-1 text-xs font-semibold text-primary">
              +{novosNaSemana} essa semana
            </span>
          )}
        </header>

        <div className="flex flex-wrap items-center gap-2 border-t px-5 py-3">
          <div className="relative min-w-52 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por molde, gancho ou criador…"
              className="h-9 border-0 bg-secondary pl-9"
              aria-label="Buscar no cofre"
            />
          </div>

          <div className="flex flex-wrap gap-1">
            <Pilula ativo={pilar === "todos"} onClick={() => setPilar("todos")}>
              Todos
            </Pilula>
            {PILARES.map((p) => {
              const n = contagem.get(p) ?? 0;
              if (n === 0) return null;
              return (
                <Pilula key={p} ativo={pilar === p} onClick={() => setPilar(p)}>
                  {p} · {n}
                </Pilula>
              );
            })}
          </div>
        </div>

        {visiveis.length === 0 ? (
          <p className="border-t px-5 py-8 text-center text-sm text-muted-foreground">
            Nada bate com “{busca}”.
          </p>
        ) : (
          <ul className="border-t">
            {visiveis.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setAberto(c)}
                  className="flex w-full items-center gap-4 border-b px-5 py-3.5 text-left transition-colors last:border-b-0 hover:bg-secondary/50"
                >
                  <span className="min-w-0 flex-1 truncate text-[15px]">
                    <span className="text-muted-foreground">“</span>
                    {c.hookTemplatizado}
                    <span className="text-muted-foreground">”</span>
                  </span>

                  <span className="shrink-0 text-sm font-bold tabular-nums text-primary">
                    {formatarMetrica(c.views)}
                  </span>

                  <span className="hidden w-32 shrink-0 text-right text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground sm:block">
                    {TAG_GATILHO[c.gatilho]}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <HookDetailDialog card={aberto} onClose={() => setAberto(null)} />
    </>
  );
}

function Pilula({
  ativo,
  onClick,
  children,
}: {
  ativo: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={ativo}
      className={cn(
        "rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
        ativo
          ? "bg-foreground text-background"
          : "bg-secondary text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}
