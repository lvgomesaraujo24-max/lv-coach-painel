import { gancho } from "@/lib/analytics";
import type { PostAnalisado } from "@/lib/analytics";

const fmt = (n: number) => n.toFixed(1).replace(".", ",");

/**
 * Duas barras por Reel: salvamentos e compartilhamentos, ambos por mil views.
 *
 * Por mil, e não em porcentagem, porque nesta conta as taxas ficam na casa de
 * 0,1% — um eixo percentual renderiza tudo colado no zero e não se lê nada.
 *
 * O gráfico pedido originalmente era DMs/Views. O Instagram não expõe volume de
 * DM em métrica nenhuma, então essas duas são o que existe de verdade:
 * salvamento = valor de consulta, compartilhamento = valor social.
 */
export function ConversionChart({ posts }: { posts: PostAnalisado[] }) {
  const visiveis = [...posts]
    .sort((a, b) => b.savesPorMil - a.savesPorMil || b.sharesPorMil - a.sharesPorMil)
    .slice(0, 12);

  const maximo = Math.max(
    ...visiveis.flatMap((p) => [p.savesPorMil, p.sharesPorMil]),
    1,
  );

  return (
    <section className="rounded-xl border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <h2 className="rotulo">Conversão por Reel · por mil views</h2>
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-primary" aria-hidden />
            salvamentos
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-foreground/35" aria-hidden />
            compartilhamentos
          </span>
        </div>
      </header>

      <ul className="space-y-3 border-t px-5 py-4">
        {visiveis.map((p) => (
          <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
            <div className="min-w-0">
              <p className="truncate text-sm">{gancho(p.legenda, 58)}</p>

              <div className="mt-1.5 space-y-1">
                <div className="h-2 w-full rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${(p.savesPorMil / maximo) * 100}%` }}
                  />
                </div>
                <div className="h-2 w-full rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full bg-foreground/35"
                    style={{ width: `${(p.sharesPorMil / maximo) * 100}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="shrink-0 text-right tabular-nums">
              <p className="text-sm font-semibold text-primary">{fmt(p.savesPorMil)}</p>
              <p className="text-sm text-muted-foreground">{fmt(p.sharesPorMil)}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
