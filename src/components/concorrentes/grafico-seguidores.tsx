import { formatarMetrica } from "@/lib/utils";
import type { PontoSerie } from "@/lib/concorrentes";

/**
 * Crescimento de seguidores de um criador.
 *
 * Deliberadamente não é um gráfico enquanto não houver o que desenhar. O
 * histórico só passou a ser gravado em 2026-08-15 e ganha um ponto por
 * varredura (uma por semana), então por várias semanas a série terá 1 a 3
 * pontos — uma linha aí é decoração, não informação. Até lá o que responde a
 * pergunta é o número e a variação; a linha entra a partir de 4 pontos, e
 * mesmo assim acompanhada dos valores em texto, para não depender da cor nem
 * de passar o mouse para ler.
 */
const MINIMO_PARA_LINHA = 4;

function Linha({ serie }: { serie: PontoSerie[] }) {
  const valores = serie.map((p) => p.valor);
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const amplitude = max - min || 1;

  // viewBox fixo com preserveAspectRatio="none": a linha estica na largura
  // disponível sem precisar medir o container no cliente.
  const pontos = serie
    .map((p, i) => {
      const x = (i / (serie.length - 1)) * 100;
      const y = 28 - ((p.valor - min) / amplitude) * 24;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");

  return (
    <svg
      viewBox="0 0 100 32"
      preserveAspectRatio="none"
      className="h-8 w-full text-primary"
      role="img"
      aria-label={`Seguidores de ${serie[0].dia} a ${serie.at(-1)!.dia}: de ${min} a ${max}`}
    >
      <polyline
        points={pontos}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function GraficoSeguidores({ serie }: { serie: PontoSerie[] }) {
  if (serie.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        Sem histórico de seguidores ainda — o primeiro ponto é gravado na próxima varredura.
      </p>
    );
  }

  const primeiro = serie[0];
  const ultimo = serie.at(-1)!;
  const delta = ultimo.valor - primeiro.valor;
  const dias = Math.max(
    1,
    Math.round(
      (new Date(ultimo.dia).getTime() - new Date(primeiro.dia).getTime()) / 86_400_000,
    ),
  );

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm">
          <span className="font-semibold tabular-nums">{formatarMetrica(ultimo.valor)}</span>{" "}
          <span className="text-muted-foreground">seguidores</span>
        </p>

        {serie.length < 2 ? (
          <p className="text-xs text-muted-foreground">
            1ª medição · variação a partir da próxima varredura
          </p>
        ) : (
          <p className="text-xs tabular-nums text-muted-foreground">
            <span className={delta > 0 ? "font-semibold text-primary" : "font-semibold"}>
              {delta > 0 ? "+" : ""}
              {formatarMetrica(delta)}
            </span>{" "}
            em {dias} {dias === 1 ? "dia" : "dias"}
          </p>
        )}
      </div>

      {serie.length >= MINIMO_PARA_LINHA && <Linha serie={serie} />}
    </div>
  );
}
