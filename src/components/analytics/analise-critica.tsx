import { Lightbulb, Target } from "lucide-react";
import { rotuloTipo } from "@/lib/analytics";
import type { AnaliseConteudo } from "@/lib/analytics";

export function AnaliseCritica({ analise }: { analise: AnaliseConteudo }) {
  if (analise.insights.length === 0) return null;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="rounded-xl border bg-card">
        <header className="flex items-center gap-2 px-5 py-4">
          <Lightbulb className="size-3.5 text-primary" />
          <h2 className="rotulo">Insights por tipo de conteúdo</h2>
        </header>
        <ul className="border-t">
          {analise.insights.map((texto, i) => (
            <li key={i} className="border-b px-5 py-3.5 text-sm last:border-b-0">
              {texto}
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl border bg-card">
        <header className="flex items-center gap-2 px-5 py-4">
          <Target className="size-3.5 text-primary" />
          <h2 className="rotulo">O que fazer com isso</h2>
        </header>

        {analise.recomendacoes.length > 0 ? (
          <ul className="border-t">
            {analise.recomendacoes.map((texto, i) => (
              <li key={i} className="border-b px-5 py-3.5 text-sm last:border-b-0">
                {texto}
              </li>
            ))}
          </ul>
        ) : (
          <p className="border-t px-5 py-4 text-sm text-muted-foreground">
            Sem recomendação clara ainda — precisa de mais posts para separar sinal de ruído.
          </p>
        )}

        <div className="overflow-x-auto border-t">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="px-5 py-2.5 font-medium">Tipo</th>
                <th className="px-2 py-2.5 text-right font-medium">Posts</th>
                <th className="px-2 py-2.5 text-right font-medium">Engajamento</th>
                <th className="px-5 py-2.5 text-right font-medium">Comentários/post</th>
              </tr>
            </thead>
            <tbody>
              {analise.porTipo.map((t) => (
                <tr key={t.tipo} className="border-t">
                  <td className="px-5 py-2 tabular-nums">{rotuloTipo(t.tipo)}</td>
                  <td className="px-2 py-2 text-right tabular-nums">
                    {t.posts}
                    {t.posts < analise.amostraMinima && (
                      <span className="ml-1 text-muted-foreground">*</span>
                    )}
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums">
                    {t.taxaEngajamento.toFixed(1).replace(".", ",")}%
                  </td>
                  <td className="px-5 py-2 text-right tabular-nums">
                    {t.mediaComentarios.toFixed(1).replace(".", ",")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {analise.porTipo.some((t) => t.posts < analise.amostraMinima) && (
            <p className="px-5 py-2 text-xs text-muted-foreground">
              * amostra pequena (menos de {analise.amostraMinima} posts) — fora dos insights ao lado.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
