import Link from "next/link";
import { cn } from "@/lib/utils";

const MULTIPLICADORES = [1.0, 1.15, 1.3] as const;
const SAVES = [1, 2] as const;

/**
 * Dial da régua de heater. Links reais, não estado local: o valor precisa
 * sobreviver a um refresh e ser colável — a régua certa depende do volume de
 * salvamentos do mês, então isto vai ser mexido de novo.
 */
export function ReguaControl({
  janela,
  retencaoX,
  savesMin,
}: {
  janela: number;
  retencaoX: number;
  savesMin: number;
}) {
  const url = (r: number, s: number) =>
    `/analytics?janela=${janela}&retencao=${r}&saves=${s}`;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border bg-card px-5 py-3">
      <span className="rotulo">Régua do heater</span>

      <div className="flex items-center gap-1">
        <span className="text-xs text-muted-foreground">retenção</span>
        {MULTIPLICADORES.map((m) => (
          <Link
            key={m}
            href={url(m, savesMin)}
            aria-current={m === retencaoX ? "page" : undefined}
            className={cn(
              "rounded-md px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors",
              m === retencaoX
                ? "bg-primary/12 text-primary"
                : "bg-secondary text-muted-foreground hover:text-foreground",
            )}
          >
            {m.toFixed(2)}×
          </Link>
        ))}
      </div>

      <div className="flex items-center gap-1">
        <span className="text-xs text-muted-foreground">saves mín.</span>
        {SAVES.map((s) => (
          <Link
            key={s}
            href={url(retencaoX, s)}
            aria-current={s === savesMin ? "page" : undefined}
            className={cn(
              "rounded-md px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors",
              s === savesMin
                ? "bg-primary/12 text-primary"
                : "bg-secondary text-muted-foreground hover:text-foreground",
            )}
          >
            {s}
          </Link>
        ))}
      </div>
    </div>
  );
}
