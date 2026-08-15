import { Scale } from "lucide-react";
import { formatarMetrica } from "@/lib/utils";
import type { Comparativo } from "@/lib/concorrentes";

const fmt1 = (n: number) => n.toFixed(1).replace(".", ",");

/**
 * Você × os criadores que você monitora.
 *
 * Duas barras por métrica em vez de números soltos: a pergunta aqui é
 * "estou perto ou longe", que se lê no comprimento relativo, não no valor
 * absoluto. Cada métrica tem sua própria escala (a maior das duas barras
 * enche a linha), porque views e comentários vivem em ordens de grandeza
 * diferentes e uma escala comum esmagaria a segunda contra o zero.
 */
function Par({
  rotulo,
  voce,
  rivais,
  formatar,
}: {
  rotulo: string;
  voce: number;
  rivais: number;
  formatar: (n: number) => string;
}) {
  const maximo = Math.max(voce, rivais, 1);

  return (
    <li className="border-b px-5 py-3.5 last:border-b-0">
      <p className="rotulo">{rotulo}</p>

      <div className="mt-2 space-y-1.5">
        <div className="grid grid-cols-[3.5rem_minmax(0,1fr)_4.5rem] items-center gap-3">
          <span className="text-xs text-muted-foreground">você</span>
          <div className="h-2.5 w-full rounded-full bg-secondary">
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${(voce / maximo) * 100}%` }}
            />
          </div>
          <span className="text-right text-sm font-semibold tabular-nums">
            {formatar(voce)}
          </span>
        </div>

        <div className="grid grid-cols-[3.5rem_minmax(0,1fr)_4.5rem] items-center gap-3">
          <span className="text-xs text-muted-foreground">rivais</span>
          <div className="h-2.5 w-full rounded-full bg-secondary">
            <div
              className="h-full rounded-full bg-foreground/35"
              style={{ width: `${(rivais / maximo) * 100}%` }}
            />
          </div>
          <span className="text-right text-sm tabular-nums text-muted-foreground">
            {formatar(rivais)}
          </span>
        </div>
      </div>
    </li>
  );
}

export function ComparativoRivais({ c }: { c: Comparativo }) {
  return (
    <section className="rounded-xl border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="flex items-center gap-2">
          <Scale className="size-3.5 text-primary" />
          <h2 className="rotulo">Você × rivais · medianas</h2>
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">
          {c.voce.amostra} seus · {c.rivais.amostra} deles
        </span>
      </header>

      {!c.amostraSuficiente ? (
        <p className="border-t px-5 py-6 text-sm text-muted-foreground">
          Amostra pequena demais para comparar — precisa de pelo menos 3 posts de
          cada lado. Adicione mais criadores ou espere a próxima sincronização.
        </p>
      ) : (
        <>
          <ul className="border-t">
            <Par
              rotulo="Views por post"
              voce={c.voce.medianaViews}
              rivais={c.rivais.medianaViews}
              formatar={formatarMetrica}
            />
            <Par
              rotulo="Comentários por post"
              voce={c.voce.medianaComentarios}
              rivais={c.rivais.medianaComentarios}
              formatar={formatarMetrica}
            />
            <Par
              rotulo="Comentários por mil views"
              voce={c.voce.comentariosPorMil}
              rivais={c.rivais.comentariosPorMil}
              formatar={fmt1}
            />
          </ul>

          {c.razaoViews !== null && (
            <p className="border-t px-5 py-3 text-sm">
              {c.razaoViews >= 1 ? (
                <>
                  Sua mediana de views está{" "}
                  <span className="font-semibold text-primary">
                    {fmt1(c.razaoViews)}× a deles
                  </span>
                  .
                </>
              ) : (
                <>
                  Sua mediana de views é{" "}
                  <span className="font-semibold">{fmt1(c.razaoViews * 100)}%</span> da
                  deles.
                  {c.voce.comentariosPorMil > c.rivais.comentariosPorMil && (
                    <> Mas seu público comenta mais por view — audiência menor e mais engajada.</>
                  )}
                </>
              )}
            </p>
          )}
        </>
      )}

      <p className="border-t px-5 py-2.5 text-xs text-muted-foreground">
        Só views e comentários entram aqui: são os únicos números que existem
        dos dois lados. Salvamentos, compartilhamentos e retenção a API só dá
        dos seus posts, não dos rivais.
      </p>
    </section>
  );
}
