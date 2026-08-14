import { cn, formatarMetrica } from "@/lib/utils";
import type { Kpi } from "@/lib/analytics";

/** Sparkline em SVG puro — não vale uma dependência de gráficos para isto. */
function Sparkline({ serie, positivo }: { serie: number[]; positivo: boolean }) {
  if (serie.length < 2) return null;

  const L = 100;
  const A = 26;
  const max = Math.max(...serie);
  const min = Math.min(...serie);
  const amplitude = max - min || 1;

  const pontos = serie.map((v, i) => {
    const x = (i / (serie.length - 1)) * L;
    const y = A - ((v - min) / amplitude) * (A - 3) - 1.5;
    return [x, y] as const;
  });

  const linha = pontos.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`).join(" ");
  const area = `${linha} L${L} ${A} L0 ${A} Z`;
  const cor = positivo ? "var(--positive)" : "var(--negative)";
  const [ux, uy] = pontos[pontos.length - 1];

  return (
    <svg
      viewBox={`0 0 ${L} ${A}`}
      preserveAspectRatio="none"
      className="mt-3 h-7 w-full"
      aria-hidden
    >
      <path d={area} fill={cor} opacity="0.12" />
      <path d={linha} fill="none" stroke={cor} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <circle cx={ux} cy={uy} r="2" fill={cor} />
    </svg>
  );
}

export function KpiCard({ kpi }: { kpi: Kpi }) {
  const positivo = (kpi.delta ?? 0) >= 0;

  return (
    <div className="rounded-xl border bg-card px-5 py-4">
      <p className="rotulo">{kpi.rotulo}</p>

      {kpi.indisponivel ? (
        <>
          <p className="numero mt-2 text-muted-foreground/50">—</p>
          <p className="mt-1 text-xs text-muted-foreground">{kpi.indisponivel}</p>
        </>
      ) : (
        <>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="numero">{formatarMetrica(kpi.valor)}</span>
            {kpi.delta !== null && (
              <span
                className={cn(
                  "text-sm font-semibold tabular-nums",
                  positivo ? "text-positive" : "text-negative",
                )}
              >
                {positivo ? "+" : ""}
                {kpi.delta.toFixed(0)}%
              </span>
            )}
          </div>
          <Sparkline serie={kpi.serie} positivo={positivo} />
        </>
      )}
    </div>
  );
}
