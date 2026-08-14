import Link from "next/link";
import { cn } from "@/lib/utils";

/** Seletor de período. Links reais, para o estado sobreviver a um refresh. */
export function JanelaTabs({
  janelas,
  atual,
}: {
  janelas: number[];
  atual: number;
}) {
  return (
    <div className="inline-flex gap-1 rounded-lg bg-secondary p-1">
      {janelas.map((j) => (
        <Link
          key={j}
          href={`/analytics?janela=${j}`}
          aria-current={j === atual ? "page" : undefined}
          className={cn(
            "rounded-md px-3.5 py-1.5 text-xs font-semibold tabular-nums transition-colors",
            j === atual
              ? "bg-card text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {j} dias
        </Link>
      ))}
    </div>
  );
}
