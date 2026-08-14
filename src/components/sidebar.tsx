"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn, formatarMetrica } from "@/lib/utils";

/**
 * Navegação do painel. Itens sem página ainda ficam visíveis mas desabilitados —
 * mostrar o mapa inteiro e marcar o que não existe é mais honesto do que
 * esconder, e evita clique que não leva a lugar nenhum.
 */
const ITENS = [
  { href: "/visao-geral", rotulo: "Visão geral", pronto: true },
  { href: "/hooks", rotulo: "Hook Vault", pronto: true },
  { href: "/analytics", rotulo: "Analytics", pronto: true },
  { href: "/concorrentes", rotulo: "Concorrentes", pronto: true },
  { href: "/agendador", rotulo: "Agendador", pronto: true },
  { href: "/calendario", rotulo: "Calendário", pronto: true },
  { href: "/em-alta", rotulo: "Em alta", pronto: true },
];

export function Sidebar({
  handle,
  seguidores,
}: {
  handle: string;
  seguidores: number | null;
}) {
  const rota = usePathname();

  return (
    <aside className="w-60 shrink-0 border-r bg-card/60 px-4 py-6">
      <div className="mb-8 flex items-center gap-3 px-2">
        <div
          aria-hidden
          className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/15 text-base font-bold text-primary"
        >
          LV
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{handle}</p>
          <p className="rotulo mt-0.5">
            {seguidores !== null ? `${formatarMetrica(seguidores)} · 30d` : "30d"}
          </p>
        </div>
      </div>

      <nav className="space-y-0.5">
        {ITENS.map((item) => {
          const ativo = rota === item.href;

          if (!item.pronto) {
            return (
              <span
                key={item.href}
                aria-disabled="true"
                title="Ainda não construída"
                className="flex cursor-not-allowed items-center justify-between rounded-lg px-3 py-2.5 text-[13px] font-semibold uppercase tracking-[0.1em] text-muted-foreground/45"
              >
                {item.rotulo}
              </span>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={ativo ? "page" : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-[13px] font-semibold uppercase tracking-[0.1em] transition-colors",
                ativo
                  ? "bg-primary/12 text-primary"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground",
              )}
            >
              <span
                aria-hidden
                className={cn(
                  "size-1.5 rounded-full transition-colors",
                  ativo ? "bg-primary" : "bg-transparent",
                )}
              />
              {item.rotulo}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
