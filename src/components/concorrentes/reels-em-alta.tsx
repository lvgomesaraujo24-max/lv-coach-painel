import { ExternalLink, TrendingUp } from "lucide-react";
import { formatarMetrica } from "@/lib/utils";
import { gancho } from "@/lib/analytics";
import type { ReelEmAlta } from "@/lib/concorrentes";

/**
 * Reels que mais ganharam views entre as duas últimas varreduras.
 *
 * Ordenado por ganho absoluto, com o percentual só como contexto: um reel que
 * saiu de 2 para 20 views subiu 900% e não significa nada, enquanto +8 mil
 * views num reel grande é sinal de verdade.
 */
export function ReelsEmAlta({
  reels,
  varreduras,
}: {
  reels: ReelEmAlta[];
  varreduras: number;
}) {
  if (varreduras < 2) {
    return (
      <section className="rounded-xl border bg-card">
        <header className="flex items-center gap-2 px-5 py-4">
          <TrendingUp className="size-3.5 text-primary" />
          <h2 className="rotulo">Em alta</h2>
        </header>
        <p className="border-t px-5 py-6 text-sm text-muted-foreground">
          Precisa de duas varreduras para comparar. Você tem {varreduras}
          {varreduras === 1 ? " — a próxima já habilita esta lista." : "."}
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-xl border bg-card">
      <header className="flex items-center gap-2 px-5 py-4">
        <TrendingUp className="size-3.5 text-primary" />
        <h2 className="rotulo">Em alta · ganho desde a varredura anterior</h2>
      </header>

      {reels.length === 0 ? (
        <p className="border-t px-5 py-6 text-sm text-muted-foreground">
          Nenhum reel ganhou views entre as duas últimas varreduras.
        </p>
      ) : (
        <ul className="border-t">
          {reels.map((r) => (
            <li key={r.url} className="flex items-center gap-3 border-b px-5 py-3 last:border-b-0">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{gancho(r.legenda, 58)}</p>
                <p className="rotulo mt-0.5">{r.handle}</p>
              </div>

              <div className="shrink-0 text-right">
                <p className="text-sm font-semibold tabular-nums text-primary">
                  +{formatarMetrica(r.ganho)}
                </p>
                <p className="text-xs tabular-nums text-muted-foreground">
                  {formatarMetrica(r.views)} no total
                </p>
              </div>

              <a
                href={r.url}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 text-muted-foreground hover:text-foreground"
                aria-label="Abrir no Instagram"
              >
                <ExternalLink className="size-3.5" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
