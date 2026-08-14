"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Check, ChevronLeft, ChevronRight, Copy, ExternalLink, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  ROTULO_PLATAFORMA, SIGLA_PLATAFORMA, etiqueta,
} from "@/lib/plataformas";
import type { Agendamento, Status } from "@/lib/plataformas";

const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MESES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

const COR_STATUS: Record<Status, string> = {
  agendado: "bg-primary/12 text-primary",
  publicando: "bg-primary/25 text-primary",
  publicado: "bg-positive/15 text-positive",
  manual: "bg-secondary text-muted-foreground",
  erro: "bg-destructive/15 text-destructive",
};

/** Status que representa o item inteiro: o pior estado manda. */
function statusGeral(a: Agendamento): Status {
  const s = a.destinos.map((d) => d.status);
  if (s.includes("erro")) return "erro";
  if (s.includes("publicando")) return "publicando";
  if (s.every((x) => x === "publicado")) return "publicado";
  if (s.includes("agendado")) return "agendado";
  return "manual";
}

const horaDe = (iso: string) =>
  new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

export function CalendarioView({ agendamentos }: { agendamentos: Agendamento[] }) {
  const hoje = new Date();
  const [ano, setAno] = useState(hoje.getFullYear());
  const [mes, setMes] = useState(hoje.getMonth());
  const [aberto, setAberto] = useState<Agendamento | null>(null);

  /** Mapa "AAAA-MM-DD" → agendamentos, ordenados por hora dentro do dia. */
  const porDia = useMemo(() => {
    const m = new Map<string, Agendamento[]>();
    for (const a of agendamentos) {
      const chave = new Date(a.quando).toLocaleDateString("sv-SE"); // AAAA-MM-DD local
      m.set(chave, [...(m.get(chave) ?? []), a]);
    }
    for (const lista of m.values()) {
      lista.sort((x, y) => x.quando.localeCompare(y.quando));
    }
    return m;
  }, [agendamentos]);

  /** Células da grade: começa no domingo da semana do dia 1. */
  const celulas = useMemo(() => {
    const primeiro = new Date(ano, mes, 1);
    const inicio = new Date(primeiro);
    inicio.setDate(1 - primeiro.getDay());

    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(inicio);
      d.setDate(inicio.getDate() + i);
      return d;
    });
  }, [ano, mes]);

  const doMes = useMemo(
    () =>
      agendamentos.filter((a) => {
        const d = new Date(a.quando);
        return d.getFullYear() === ano && d.getMonth() === mes;
      }),
    [agendamentos, ano, mes],
  );

  const plataformasDoMes = new Set(
    doMes.flatMap((a) => a.destinos.map((d) => d.plataforma)),
  );

  function mover(passo: number) {
    const d = new Date(ano, mes + passo, 1);
    setAno(d.getFullYear());
    setMes(d.getMonth());
  }

  return (
    <div className="flex gap-4">
      <section className="min-w-0 flex-1 rounded-xl border bg-card">
        <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={() => mover(-1)} aria-label="Mês anterior">
              <ChevronLeft />
            </Button>
            <h2 className="min-w-44 text-center text-lg font-bold tracking-tight">
              {MESES[mes]} {ano}
            </h2>
            <Button variant="ghost" size="sm" onClick={() => mover(1)} aria-label="Próximo mês">
              <ChevronRight />
            </Button>
          </div>

          <p className="rotulo">
            {doMes.length} {doMes.length === 1 ? "item" : "itens"} ·{" "}
            {plataformasDoMes.size}{" "}
            {plataformasDoMes.size === 1 ? "plataforma" : "plataformas"}
          </p>
        </header>

        <div className="grid grid-cols-7 border-t">
          {DIAS.map((d) => (
            <div key={d} className="rotulo border-b px-2 py-2 text-center">
              {d}
            </div>
          ))}

          {celulas.map((data) => {
            const chave = data.toLocaleDateString("sv-SE");
            const itens = porDia.get(chave) ?? [];
            const outroMes = data.getMonth() !== mes;
            const ehHoje = chave === hoje.toLocaleDateString("sv-SE");

            return (
              <div
                key={chave}
                className={cn(
                  "min-h-24 border-b border-r p-1.5 last:border-r-0 [&:nth-child(7n+7)]:border-r-0",
                  outroMes && "bg-secondary/30",
                )}
              >
                <span
                  className={cn(
                    "inline-flex size-5 items-center justify-center rounded text-[11px] tabular-nums",
                    outroMes ? "text-muted-foreground/40" : "text-muted-foreground",
                    ehHoje && "bg-primary font-bold text-primary-foreground",
                  )}
                >
                  {data.getDate()}
                </span>

                <div className="mt-1 space-y-1">
                  {itens.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setAberto(a)}
                      title={`${horaDe(a.quando)} — ${a.titulo}`}
                      className={cn(
                        "block w-full truncate rounded px-1.5 py-1 text-left text-[10px] font-bold uppercase tracking-tight transition-opacity hover:opacity-80",
                        COR_STATUS[statusGeral(a)],
                      )}
                    >
                      {etiqueta(a)}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {aberto && <Painel agendamento={aberto} onFechar={() => setAberto(null)} />}
    </div>
  );
}

function Painel({
  agendamento: a,
  onFechar,
}: {
  agendamento: Agendamento;
  onFechar: () => void;
}) {
  const [copiado, setCopiado] = useState<string | null>(null);

  async function copiar(chave: string, texto: string) {
    await navigator.clipboard.writeText(texto);
    setCopiado(chave);
    setTimeout(() => setCopiado(null), 2000);
  }

  const quando = new Date(a.quando);

  return (
    <aside className="hidden w-96 shrink-0 self-start rounded-xl border bg-card lg:block">
      <header className="flex items-start justify-between gap-3 border-b px-5 py-4">
        <div className="min-w-0">
          <p className="rotulo">
            {quando.toLocaleDateString("pt-BR", {
              weekday: "long", day: "2-digit", month: "long",
            })}{" "}
            · {horaDe(a.quando)}
          </p>
          <h3 className="mt-1 text-[15px] font-semibold leading-snug">{a.titulo}</h3>
        </div>
        <button
          type="button"
          onClick={onFechar}
          aria-label="Fechar painel"
          className="shrink-0 text-muted-foreground hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </header>

      <div className="max-h-[70vh] space-y-4 overflow-y-auto px-5 py-4">
        <div className="flex flex-wrap gap-1.5">
          <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-bold">
            {a.formato}
          </span>
          {a.destinos.map((d) => (
            <span
              key={d.id}
              className={cn(
                "rounded-full px-2.5 py-1 text-[11px] font-bold",
                COR_STATUS[d.status],
              )}
            >
              {SIGLA_PLATAFORMA[d.plataforma]} · {d.status}
            </span>
          ))}
        </div>

        <Bloco
          titulo="Roteiro"
          texto={a.roteiro}
          vazio="Sem roteiro salvo. Gere pelo Hook Vault e cole aqui ao agendar."
          copiado={copiado === "roteiro"}
          onCopiar={() => copiar("roteiro", a.roteiro)}
        />

        {a.destinos.map((d) => (
          <Bloco
            key={d.id}
            titulo={`Legenda · ${ROTULO_PLATAFORMA[d.plataforma]}`}
            texto={d.legenda || a.legenda}
            vazio="Sem legenda para esta plataforma."
            copiado={copiado === d.id}
            onCopiar={() => copiar(d.id, d.legenda || a.legenda)}
            extra={
              d.link ? (
                <a
                  href={d.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                >
                  ver publicado <ExternalLink className="size-3" />
                </a>
              ) : d.erro ? (
                <span className="text-xs text-destructive">{d.erro}</span>
              ) : null
            }
          />
        ))}

        <Button asChild variant="outline" className="w-full">
          <Link href="/agendador">Abrir no agendador</Link>
        </Button>
      </div>
    </aside>
  );
}

function Bloco({
  titulo,
  texto,
  vazio,
  copiado,
  onCopiar,
  extra,
}: {
  titulo: string;
  texto: string;
  vazio: string;
  copiado: boolean;
  onCopiar: () => void;
  extra?: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="rotulo">{titulo}</span>
        {texto ? (
          <button
            type="button"
            onClick={onCopiar}
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            {copiado ? <Check className="size-3" /> : <Copy className="size-3" />}
            {copiado ? "copiado" : "copiar"}
          </button>
        ) : null}
      </div>

      {texto ? (
        <pre className="whitespace-pre-wrap rounded-lg bg-secondary/60 p-3 font-sans text-sm leading-relaxed">
          {texto}
        </pre>
      ) : (
        <p className="rounded-lg border border-dashed px-3 py-2.5 text-xs text-muted-foreground">
          {vazio}
        </p>
      )}

      {extra}
    </div>
  );
}
