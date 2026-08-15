import { Bookmark } from "lucide-react";
import { formatarMetrica } from "@/lib/utils";
import type { InsightsCofre as Insights } from "@/lib/concorrentes";

/** O que o cofre revela sobre o seu gosto — tudo contado, nada gerado. */
export function InsightsCofre({ i }: { i: Insights }) {
  return (
    <section className="rounded-xl border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="flex items-center gap-2">
          <Bookmark className="size-3.5 text-primary" />
          <h2 className="rotulo">Seu cofre</h2>
        </div>
        <span className="text-xs tabular-nums text-muted-foreground">
          {i.salvos} de {i.total} reels
        </span>
      </header>

      {i.salvos === 0 ? (
        <p className="border-t px-5 py-6 text-sm text-muted-foreground">
          Nada salvo ainda. Use o botão “Salvar” nos reels que te interessarem —
          com alguns salvos aparece aqui o padrão do que você escolhe.
        </p>
      ) : (
        <>
          <div className="grid gap-px border-t bg-border sm:grid-cols-2">
            <div className="bg-card px-5 py-3.5">
              <p className="rotulo">Mediana de views · salvos</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-primary">
                {formatarMetrica(i.medianaViewsSalvos)}
              </p>
            </div>
            <div className="bg-card px-5 py-3.5">
              <p className="rotulo">Mediana de views · não salvos</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-muted-foreground">
                {formatarMetrica(i.medianaViewsIgnorados)}
              </p>
            </div>
          </div>

          {i.porCriador.length > 0 && (
            <div className="border-t px-5 py-3.5">
              <p className="rotulo">De quem você salva</p>
              <ul className="mt-2 space-y-1.5">
                {i.porCriador.map((c) => (
                  <li
                    key={c.handle}
                    className="grid grid-cols-[minmax(0,1fr)_2rem] items-center gap-3"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-sm">{c.handle}</span>
                      <span
                        className="h-1.5 rounded-full bg-primary"
                        style={{ width: `${(c.salvos / i.salvos) * 60}px` }}
                        aria-hidden
                      />
                    </div>
                    <span className="text-right text-sm tabular-nums">{c.salvos}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {i.porTag.length > 0 && (
            <div className="border-t px-5 py-3.5">
              <p className="rotulo">Temas que você salva</p>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {i.porTag.map((t) => (
                  <li
                    key={t.tag}
                    className="rounded-full bg-secondary px-2.5 py-1 text-xs"
                  >
                    {t.tag} <span className="tabular-nums text-muted-foreground">{t.salvos}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {i.observacoes.length > 0 && (
            <ul className="border-t">
              {i.observacoes.map((o, n) => (
                <li key={n} className="border-b px-5 py-3 text-sm last:border-b-0">
                  {o}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
