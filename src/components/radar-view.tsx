"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, ExternalLink, Loader2, RefreshCw, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { COR_TAG, ROTULO_TAG } from "@/lib/radar-tipos";
import type { ArtigoClassificado } from "@/lib/radar-tipos";

export function RadarView({
  destaques,
  todos,
  temas,
  termos,
}: {
  destaques: ArtigoClassificado[];
  todos: ArtigoClassificado[];
  temas: string;
  termos: string;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const recarregar = () => startTransition(() => router.refresh());

  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [config, setConfig] = useState(false);
  const [txtTemas, setTxtTemas] = useState(temas);
  const [txtTermos, setTxtTermos] = useState(termos);
  const [aberto, setAberto] = useState<string | null>(null);
  const [verTudo, setVerTudo] = useState(false);

  async function varrer() {
    setErro(null); setAviso(null); setOcupado("varrer");
    try {
      const r = await fetch("/api/radar?acao=varrer", { method: "POST" });
      const d = await r.json();
      if (!r.ok) return setErro(d.erro ?? "Falha na varredura.");
      setAviso(
        `${d.buscados} artigos no Google Acadêmico · ${d.novos} novos · ${d.classificados} classificados` +
          (d.erros?.length ? ` · ${d.erros.length} termo(s) falharam` : ""),
      );
      recarregar();
    } finally {
      setOcupado(null);
    }
  }

  async function salvarConfig(acao: "temas" | "termos", valor: string) {
    setOcupado(acao);
    try {
      await fetch(`/api/radar?acao=${acao}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(acao === "temas" ? { temas: valor } : { termos: valor }),
      });
      recarregar();
    } finally {
      setOcupado(null);
    }
  }

  async function alternarLido(pmid: string, lido: boolean) {
    await fetch("/api/radar?acao=lido", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pmid, lido }),
    });
    recarregar();
  }

  const lista = verTudo ? todos : destaques;

  return (
    <div className="space-y-4">
      <section className="rounded-xl border bg-card">
        <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <h2 className="text-lg font-bold tracking-tight">
            Feed de hoje
            <span className="font-normal text-muted-foreground">
              {" "}· {termos.split("\n").filter(Boolean).length} termos
            </span>
          </h2>

          <div className="flex items-center gap-2">
            <span className="rounded-full bg-primary/12 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-primary">
              {destaques.filter((a) => a.tag === "hook").length} com potencial
            </span>
            <Button size="sm" variant="ghost" onClick={() => setConfig(!config)}>
              <Settings2 />
            </Button>
            <Button size="sm" variant="outline" onClick={varrer} disabled={ocupado !== null}>
              {ocupado === "varrer" ? <Loader2 className="animate-spin" /> : <RefreshCw />}
              Varrer Google Acadêmico
            </Button>
          </div>
        </header>

        {config && (
          <div className="space-y-4 border-t bg-secondary/30 px-5 py-4">
            <div className="space-y-1.5">
              <span className="rotulo">Ementa · Universidade Darkside</span>
              <Textarea
                value={txtTemas}
                onChange={(e) => setTxtTemas(e.target.value)}
                rows={5}
                placeholder="Cole aqui os módulos e temas do curso. Não tenho acesso a esse material — o cruzamento roda contra o que estiver neste campo. Quanto mais específico (músculos, exercícios, nomes de módulos), melhor o casamento."
                className="resize-y bg-card text-sm"
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() => salvarConfig("temas", txtTemas)}
                disabled={ocupado !== null || txtTemas === temas}
              >
                {ocupado === "temas" ? <Loader2 className="animate-spin" /> : <Check />}
                Salvar ementa
              </Button>
            </div>

            <div className="space-y-1.5">
              <span className="rotulo">Termos de busca · um por linha</span>
              <Textarea
                value={txtTermos}
                onChange={(e) => setTxtTermos(e.target.value)}
                rows={6}
                className="resize-y bg-card font-mono text-xs"
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() => salvarConfig("termos", txtTermos)}
                disabled={ocupado !== null || txtTermos === termos}
              >
                {ocupado === "termos" ? <Loader2 className="animate-spin" /> : <Check />}
                Salvar termos
              </Button>
            </div>
          </div>
        )}

        {erro && (
          <p className="border-t bg-destructive/8 px-5 py-2.5 text-sm text-destructive">{erro}</p>
        )}
        {aviso && (
          <p className="border-t bg-secondary/50 px-5 py-2.5 text-sm text-muted-foreground">
            {aviso}
          </p>
        )}

        {lista.length === 0 ? (
          <p className="border-t px-5 py-10 text-center text-sm text-muted-foreground">
            Nada no radar ainda. Clique em “Varrer Google Acadêmico”.
          </p>
        ) : (
          <ul className="border-t">
            {lista.map((a) => (
              <li key={a.pmid} className="border-b last:border-b-0">
                <div className="flex items-center gap-3 px-5 py-3.5">
                  <button
                    type="button"
                    onClick={() => setAberto(aberto === a.pmid ? null : a.pmid)}
                    className="flex min-w-0 flex-1 items-start gap-2 text-left"
                    aria-expanded={aberto === a.pmid}
                  >
                    <ChevronDown
                      className={cn(
                        "mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform",
                        aberto === a.pmid && "rotate-180",
                      )}
                    />
                    <span className={cn("text-[15px]", a.lido && "text-muted-foreground line-through")}>
                      {a.titulo}
                    </span>
                  </button>

                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.08em]",
                      COR_TAG[a.tag],
                    )}
                  >
                    {ROTULO_TAG[a.tag]}
                  </span>
                </div>

                {aberto === a.pmid && (
                  <div className="space-y-3 border-t bg-secondary/30 px-5 py-4">
                    <p className="text-sm">{a.nota}</p>

                    {a.temaCruzado && (
                      <p className="text-sm">
                        <span className="rotulo">Cruza com a ementa: </span>
                        <span className="font-medium">{a.temaCruzado}</span>
                      </p>
                    )}

                    <p className="text-xs text-muted-foreground">
                      {a.revista}
                      {a.publicadoEm && ` · ${a.publicadoEm}`}
                      {a.autores && ` · ${a.autores}`}
                    </p>

                    {a.abstract && (
                      <p className="max-h-40 overflow-y-auto rounded-lg bg-card p-3 text-xs leading-relaxed text-muted-foreground">
                        {a.abstract}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-3">
                      {a.doi && (
                        <a
                          href={`https://doi.org/${a.doi}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                        >
                          doi.org/{a.doi} <ExternalLink className="size-3" />
                        </a>
                      )}
                      {a.url && (
                        <a
                          href={a.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                        >
                          Ver artigo <ExternalLink className="size-3" />
                        </a>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="ml-auto h-7 text-xs"
                        onClick={() => alternarLido(a.pmid, !a.lido)}
                      >
                        <Check />
                        {a.lido ? "Marcar não lido" : "Marcar lido"}
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        {todos.length > destaques.length && (
          <button
            type="button"
            onClick={() => setVerTudo(!verTudo)}
            className="w-full border-t px-5 py-2.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            {verTudo ? "Ver só os top 5" : `Ver todos os ${todos.length}`}
          </button>
        )}
      </section>
    </div>
  );
}
