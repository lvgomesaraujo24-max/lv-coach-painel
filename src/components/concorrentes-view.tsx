"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  BookmarkPlus, Check, ChevronDown, ExternalLink, Loader2, Pencil, Plus, RefreshCw, Search, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GraficoSeguidores } from "@/components/concorrentes/grafico-seguidores";
import { cn, formatarMetrica } from "@/lib/utils";
import { TAGS } from "@/lib/concorrentes";
import type { Criador, PontoSerie, ReelRival } from "@/lib/concorrentes";

/** Primeira frase da legenda — o gancho, na aproximação que temos. */
function gancho(legenda: string, limite = 80): string {
  const l = legenda.replace(/\s+/g, " ").trim();
  if (!l) return "(sem legenda)";
  const c = l.split(/(?<=[.?!])\s/)[0] ?? l;
  return c.length > limite ? `${c.slice(0, limite).trim()}…` : c;
}

const FAIXAS_VIEWS = [0, 1_000, 10_000, 100_000] as const;

/** Editor de nota e tags de um reel, aberto sob demanda. */
function Anotacao({
  reel,
  aoSalvar,
}: {
  reel: ReelRival;
  aoSalvar: (url: string, nota: string, tags: string[]) => Promise<void>;
}) {
  const [aberto, setAberto] = useState(false);
  const [nota, setNota] = useState(reel.nota);
  const [tags, setTags] = useState<string[]>(reel.tags);
  const [salvando, setSalvando] = useState(false);

  const alternar = (t: string) =>
    setTags((atual) => (atual.includes(t) ? atual.filter((x) => x !== t) : [...atual, t]));

  async function salvar() {
    setSalvando(true);
    try {
      await aoSalvar(reel.url, nota, tags);
      setAberto(false);
    } finally {
      setSalvando(false);
    }
  }

  if (!aberto) {
    return (
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="flex w-full items-center gap-2 text-left text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        <Pencil className="size-3 shrink-0" />
        {reel.nota || reel.tags.length > 0 ? (
          <span className="flex min-w-0 flex-wrap items-center gap-1.5">
            {reel.tags.map((t) => (
              <span key={t} className="rounded-full bg-secondary px-2 py-0.5">
                {t}
              </span>
            ))}
            {reel.nota && <span className="truncate italic">{reel.nota}</span>}
          </span>
        ) : (
          <span>anotar</span>
        )}
      </button>
    );
  }

  return (
    <div className="space-y-2 rounded-lg border bg-card p-3">
      <ul className="flex flex-wrap gap-1.5">
        {TAGS.map((t) => (
          <li key={t}>
            <button
              type="button"
              onClick={() => alternar(t)}
              aria-pressed={tags.includes(t)}
              className={cn(
                "rounded-full px-2.5 py-1 text-xs transition-colors",
                tags.includes(t)
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-muted-foreground hover:text-foreground",
              )}
            >
              {t}
            </button>
          </li>
        ))}
      </ul>

      <Input
        value={nota}
        onChange={(e) => setNota(e.target.value)}
        placeholder="o que funciona aqui? (ex.: gancho na primeira frase)"
        className="h-9 border-0 bg-secondary text-sm"
        maxLength={500}
        aria-label="Anotação"
      />

      <div className="flex gap-2">
        <Button size="sm" onClick={salvar} disabled={salvando}>
          {salvando ? <Loader2 className="animate-spin" /> : <Check />}
          Salvar
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setAberto(false)} disabled={salvando}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

export function ConcorrentesView({
  criadores,
  reels,
  series,
}: {
  criadores: Criador[];
  reels: ReelRival[];
  series: Record<string, PontoSerie[]>;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  const [novo, setNovo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  const [salvando, setSalvando] = useState<string | null>(null);

  // Filtros
  const [busca, setBusca] = useState("");
  const [viewsMin, setViewsMin] = useState(0);
  const [tagFiltro, setTagFiltro] = useState<string | null>(null);
  const [soCofre, setSoCofre] = useState(false);

  const recarregar = () => startTransition(() => router.refresh());

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return reels.filter((r) => {
      if (r.views < viewsMin) return false;
      if (soCofre && !r.noCofre) return false;
      if (tagFiltro && !r.tags.includes(tagFiltro)) return false;
      if (termo && !r.legenda.toLowerCase().includes(termo) && !r.nota.toLowerCase().includes(termo))
        return false;
      return true;
    });
  }, [reels, busca, viewsMin, tagFiltro, soCofre]);

  const filtrando = busca !== "" || viewsMin > 0 || tagFiltro !== null || soCofre;

  async function adicionar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setOcupado("add");
    try {
      const r = await fetch("/api/concorrentes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ handle: novo }),
      });
      const d = await r.json();
      if (!r.ok) return setErro(d.erro ?? "Falha ao adicionar.");
      setNovo("");
      recarregar();
    } finally {
      setOcupado(null);
    }
  }

  async function remover(handle: string) {
    setOcupado(handle);
    try {
      await fetch(`/api/concorrentes?handle=${encodeURIComponent(handle)}`, { method: "DELETE" });
      recarregar();
    } finally {
      setOcupado(null);
    }
  }

  async function varrer(handle?: string) {
    setErro(null);
    setOcupado(handle ?? "todos");
    try {
      const q = handle ? `?handle=${encodeURIComponent(handle)}` : "";
      const r = await fetch(`/api/concorrentes/varrer${q}`, { method: "POST" });
      const d = await r.json();
      if (!r.ok) return setErro(d.erro ?? "Falha na varredura.");
      const falhas = (d.resultados ?? []).filter((x: { erro?: string }) => x.erro);
      if (falhas.length) {
        setErro(
          falhas.map((f: { handle: string; erro: string }) => `${f.handle}: ${f.erro}`).join(" · "),
        );
      }
      recarregar();
    } finally {
      setOcupado(null);
    }
  }

  async function salvarNoCofre(url: string) {
    setErro(null);
    setSalvando(url);
    try {
      const r = await fetch("/api/concorrentes/salvar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const d = await r.json();
      if (!r.ok) setErro(d.erro ?? "Falha ao salvar no cofre.");
      recarregar();
    } finally {
      setSalvando(null);
    }
  }

  async function anotar(url: string, nota: string, tags: string[]) {
    setErro(null);
    const r = await fetch("/api/concorrentes/anotar", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, nota, tags }),
    });
    if (!r.ok) {
      const d = await r.json().catch(() => ({}));
      setErro(d.erro ?? "Falha ao anotar.");
      return;
    }
    recarregar();
  }

  return (
    <section className="rounded-xl border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <h2 className="text-lg font-bold tracking-tight">
          {criadores.length}{" "}
          {criadores.length === 1 ? "criador monitorado" : "criadores monitorados"}
        </h2>

        <div className="flex items-center gap-2">
          <span className="rounded-full bg-primary/12 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-primary">
            Dom 06:00
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => varrer()}
            disabled={ocupado !== null || criadores.length === 0}
          >
            {ocupado === "todos" ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            Varrer agora
          </Button>
        </div>
      </header>

      <form onSubmit={adicionar} className="flex gap-2 border-t px-5 py-3">
        <Input
          value={novo}
          onChange={(e) => setNovo(e.target.value)}
          placeholder="@conta.para.monitorar"
          className="h-9 flex-1 border-0 bg-secondary"
          aria-label="Adicionar criador"
        />
        <Button type="submit" size="sm" disabled={!novo || ocupado === "add"}>
          {ocupado === "add" ? <Loader2 className="animate-spin" /> : <Plus />}
          Adicionar
        </Button>
      </form>

      {erro && (
        <p className="border-t bg-destructive/8 px-5 py-2.5 text-sm text-destructive">{erro}</p>
      )}

      {reels.length > 0 && (
        <div className="space-y-2.5 border-t px-5 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="buscar na legenda ou na sua anotação"
              className="h-9 border-0 bg-secondary pl-8 text-sm"
              aria-label="Buscar reels"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {FAIXAS_VIEWS.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setViewsMin(v)}
                aria-pressed={viewsMin === v}
                className={cn(
                  "rounded-full px-2.5 py-1 text-xs transition-colors",
                  viewsMin === v
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-muted-foreground hover:text-foreground",
                )}
              >
                {v === 0 ? "todas" : `${formatarMetrica(v)}+`}
              </button>
            ))}

            <span className="mx-1 h-4 w-px bg-border" aria-hidden />

            <button
              type="button"
              onClick={() => setSoCofre((s) => !s)}
              aria-pressed={soCofre}
              className={cn(
                "rounded-full px-2.5 py-1 text-xs transition-colors",
                soCofre
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-muted-foreground hover:text-foreground",
              )}
            >
              no cofre
            </button>

            {TAGS.filter((t) => reels.some((r) => r.tags.includes(t))).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTagFiltro((a) => (a === t ? null : t))}
                aria-pressed={tagFiltro === t}
                className={cn(
                  "rounded-full px-2.5 py-1 text-xs transition-colors",
                  tagFiltro === t
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-muted-foreground hover:text-foreground",
                )}
              >
                {t}
              </button>
            ))}
          </div>

          {filtrando && (
            <p className="text-xs text-muted-foreground">
              {filtrados.length} de {reels.length} reels ·{" "}
              <button
                type="button"
                className="underline underline-offset-2 hover:text-foreground"
                onClick={() => {
                  setBusca("");
                  setViewsMin(0);
                  setTagFiltro(null);
                  setSoCofre(false);
                }}
              >
                limpar filtros
              </button>
            </p>
          )}
        </div>
      )}

      {criadores.length === 0 ? (
        <p className="border-t px-5 py-10 text-center text-sm text-muted-foreground">
          Nenhum criador ainda. Adicione os @ que você quer acompanhar — não
          consigo ler sua lista de seguindo pela API.
        </p>
      ) : (
        <ul className="border-t">
          {criadores.map((c) => {
            const meus = filtrados.filter((r) => r.handle === c.handle);
            const expandido = aberto === c.handle;
            const ocultos = filtrando && meus.length === 0;

            return (
              <li key={c.handle} className={cn("border-b last:border-b-0", ocultos && "opacity-45")}>
                <div className="flex items-center gap-3 px-5 py-3.5">
                  <button
                    type="button"
                    onClick={() => setAberto(expandido ? null : c.handle)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    aria-expanded={expandido}
                  >
                    <ChevronDown
                      className={cn(
                        "size-4 shrink-0 text-muted-foreground transition-transform",
                        expandido && "rotate-180",
                      )}
                    />
                    <span className="truncate text-[15px] font-medium">{c.handle}</span>
                  </button>

                  <span className="shrink-0 text-sm font-bold tabular-nums text-primary">
                    {c.seguidores !== null ? formatarMetrica(c.seguidores) : "—"}
                  </span>

                  <span className="w-24 shrink-0 text-right text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                    {filtrando
                      ? `${meus.length} filtr.`
                      : c.novos > 0
                        ? `${c.novos} novos`
                        : `${c.totalReels} reels`}
                  </span>

                  <button
                    type="button"
                    onClick={() => remover(c.handle)}
                    disabled={ocupado === c.handle}
                    aria-label={`Parar de monitorar ${c.handle}`}
                    className="shrink-0 text-muted-foreground transition-colors hover:text-destructive"
                  >
                    <X className="size-4" />
                  </button>
                </div>

                {expandido && (
                  <div className="space-y-3 border-t bg-secondary/30 px-5 py-3">
                    <GraficoSeguidores serie={series[c.handle] ?? []} />

                    {meus.length === 0 ? (
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm text-muted-foreground">
                          {filtrando
                            ? `Nenhum reel de ${c.handle} passa nos filtros.`
                            : `Nada raspado ainda para ${c.handle}.`}
                        </p>
                        {!filtrando && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => varrer(c.handle)}
                            disabled={ocupado !== null}
                          >
                            {ocupado === c.handle ? (
                              <Loader2 className="animate-spin" />
                            ) : (
                              <RefreshCw />
                            )}
                            Varrer
                          </Button>
                        )}
                      </div>
                    ) : (
                      <ul className="space-y-3">
                        {meus.map((r) => (
                          <li key={r.url} className="space-y-1.5">
                            <div className="flex items-center gap-3">
                              <p className="min-w-0 flex-1 truncate text-sm">
                                {gancho(r.legenda)}
                              </p>

                              <span className="shrink-0 text-sm font-semibold tabular-nums">
                                {formatarMetrica(r.views)}
                              </span>

                              <a
                                href={r.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="shrink-0 text-muted-foreground hover:text-foreground"
                                aria-label="Abrir no Instagram"
                              >
                                <ExternalLink className="size-3.5" />
                              </a>

                              {r.noCofre ? (
                                <span className="flex w-28 shrink-0 items-center justify-end gap-1 text-xs text-muted-foreground">
                                  <Check className="size-3.5" /> no cofre
                                </span>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="w-28 shrink-0 justify-end text-xs"
                                  onClick={() => salvarNoCofre(r.url)}
                                  disabled={salvando !== null}
                                >
                                  {salvando === r.url ? (
                                    <Loader2 className="animate-spin" />
                                  ) : (
                                    <BookmarkPlus />
                                  )}
                                  Salvar
                                </Button>
                              )}
                            </div>

                            <Anotacao reel={r} aoSalvar={anotar} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
