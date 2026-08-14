"use client";

import { useState } from "react";
import { Flame, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn, formatarMetrica } from "@/lib/utils";
import { gancho, segundos } from "@/lib/analytics";
import type { Analise, PostAnalisado } from "@/lib/analytics";

interface AnaliseIA {
  id: string;
  nota: string;
  tag: string;
}

/**
 * Monta a frase do estado vazio a partir do dado, não de suposição.
 * String única para o JSX não injetar espaço antes da vírgula.
 */
function diagnostico(a: Analise): string {
  const base = `${a.semSaves} dos ${a.posts.length} Reels ficaram com zero salvamentos`;
  if (a.quaseLa.length === 0) return `${base}.`;
  const quantos =
    a.quaseLa.length === 1
      ? "o seu post de maior retenção está"
      : `${a.quaseLa.length} dos seus posts de maior retenção estão`;
  return `${base}, e ${quantos} entre eles.`;
}

function Linha({
  post,
  tom,
  analise,
}: {
  post: PostAnalisado;
  tom: "heater" | "quase";
  analise?: AnaliseIA;
}) {
  const acima = (post.retencaoRelativa - 1) * 100;

  return (
    <li className="border-b px-5 py-3.5 last:border-b-0">
      <div className="flex items-center gap-4">
        <p className="min-w-0 flex-1 truncate text-[15px]">
          <span className="text-muted-foreground">“</span>
          {gancho(post.legenda)}
          <span className="text-muted-foreground">”</span>
        </p>

        <span className="shrink-0 text-sm font-semibold tabular-nums">
          {formatarMetrica(post.views)}
        </span>

        <span
          title={`Tempo médio assistido: ${segundos(post.watchTimeMs)}`}
          className={cn(
            "w-20 shrink-0 text-right text-sm font-semibold tabular-nums",
            tom === "heater" ? "text-positive" : "text-muted-foreground",
          )}
        >
          {acima >= 0 ? "+" : ""}
          {acima.toFixed(0)}%
        </span>

        <span className="w-16 shrink-0 text-right text-sm tabular-nums text-muted-foreground">
          {post.saves} sv
        </span>
      </div>

      {analise && (
        <div className="mt-2 flex flex-wrap items-start gap-2 pl-1">
          <span className="shrink-0 rounded-full bg-primary/12 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
            {analise.tag}
          </span>
          <p className="min-w-0 flex-1 text-sm text-muted-foreground">{analise.nota}</p>
        </div>
      )}
    </li>
  );
}

export function HeaterList({
  analise,
  janela,
  retencaoX,
  savesMin,
}: {
  analise: Analise;
  janela: number;
  retencaoX: number;
  savesMin: number;
}) {
  const [analises, setAnalises] = useState<AnaliseIA[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const temHeater = analise.heaters.length > 0;

  async function analisar() {
    setErro(null);
    setCarregando(true);
    try {
      const r = await fetch(
        `/api/analytics/heaters?janela=${janela}&retencao=${retencaoX}&saves=${savesMin}`,
        { method: "POST" },
      );
      const d = await r.json();
      if (!r.ok) return setErro(d.erro ?? "Falha na análise.");
      if (d.aviso) return setErro(d.aviso);
      setAnalises(d.analises ?? []);
    } catch {
      setErro("Não consegui falar com o servidor.");
    } finally {
      setCarregando(false);
    }
  }

  return (
    <section className="rounded-xl border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
        <h2 className="rotulo flex items-center gap-2">
          <Flame className="size-3.5 text-primary" />
          Top 5 heaters de intenção · últimos {janela} dias
        </h2>

        {temHeater && (
          <Button size="sm" variant="outline" onClick={analisar} disabled={carregando}>
            {carregando ? <Loader2 className="animate-spin" /> : <Sparkles />}
            {analises.length ? "Analisar de novo" : "Analisar alavancas"}
          </Button>
        )}
      </header>

      <p className="px-5 pb-3 text-xs text-muted-foreground">
        Retenção ≥ {segundos(analise.limiarWatchMs)} ({retencaoX.toFixed(2)}× a
        mediana) e ao menos {savesMin} salvamento{savesMin === 1 ? "" : "s"}.
      </p>

      {erro && (
        <p className="border-t bg-destructive/8 px-5 py-2.5 text-sm text-destructive">{erro}</p>
      )}

      {temHeater ? (
        <ul className="border-t">
          {analise.heaters.map((p) => (
            <Linha
              key={p.id}
              post={p}
              tom="heater"
              analise={analises.find((a) => a.id === p.id)}
            />
          ))}
        </ul>
      ) : (
        <div className="border-t px-5 py-4">
          <p className="text-sm font-medium">
            Nenhum heater nesta régua — e o motivo é útil.
          </p>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {diagnostico(analise)} Retenção e salvamento não estão andando
            juntos: prender atenção você já consegue, transformar isso em “vou
            guardar para consultar” ainda não. É esse o gargalo.
          </p>

          {analise.quaseLa.length > 0 && (
            <>
              <p className="rotulo mt-5">Passaram na retenção, faltou o salvamento</p>
              <ul className="mt-1 rounded-lg border">
                {analise.quaseLa.map((p) => (
                  <Linha key={p.id} post={p} tom="quase" />
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </section>
  );
}
