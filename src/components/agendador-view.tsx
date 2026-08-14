"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle, Check, Copy, ExternalLink, Loader2, Send, Sparkles, Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
// De ./plataformas, não de ./agendador: aquele importa node:sqlite e
// node:crypto, que não podem entrar no bundle do cliente.
import {
  PLATAFORMAS, ROTULO_PLATAFORMA, PUBLICA_POR_API, FORMATOS,
} from "@/lib/plataformas";
import type { Agendamento, Formato, Plataforma, Status } from "@/lib/plataformas";

const CORES: Record<Status, string> = {
  agendado: "text-muted-foreground",
  publicando: "text-primary",
  publicado: "text-positive",
  manual: "text-muted-foreground",
  erro: "text-destructive",
};

const TEXTO: Record<Status, string> = {
  agendado: "agendado",
  publicando: "publicando…",
  publicado: "publicado",
  manual: "manual",
  erro: "erro",
};

export function AgendadorView({ agendamentos }: { agendamentos: Agendamento[] }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const recarregar = () => startTransition(() => router.refresh());

  const [gancho, setGancho] = useState("");
  const [angulo, setAngulo] = useState("");
  const [cta, setCta] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [quando, setQuando] = useState("");
  const [roteiro, setRoteiro] = useState("");
  const [formato, setFormato] = useState<Formato>("REEL");
  const [escolhidas, setEscolhidas] = useState<Plataforma[]>(["instagram"]);
  const [legendas, setLegendas] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const [copiado, setCopiado] = useState<string | null>(null);

  function alternar(p: Plataforma) {
    setEscolhidas((atual) =>
      atual.includes(p) ? atual.filter((x) => x !== p) : [...atual, p],
    );
  }

  async function gerar() {
    setErro(null);
    setOcupado("legenda");
    try {
      const r = await fetch("/api/agendador/legenda", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gancho, angulo, cta, plataformas: escolhidas }),
      });
      const d = await r.json();
      if (!r.ok) return setErro(d.erro ?? "Falha ao gerar legenda.");
      setLegendas(d.legendas);
    } finally {
      setOcupado(null);
    }
  }

  async function salvar() {
    setErro(null);
    setOcupado("salvar");
    try {
      const r = await fetch("/api/agendador", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titulo: gancho,
          // Fallback + a legenda de cada plataforma, que é o que o calendário
          // mostra no painel lateral.
          legenda: legendas[escolhidas[0]] ?? "",
          legendas,
          roteiro,
          formato,
          videoUrl,
          quando,
          plataformas: escolhidas,
        }),
      });
      const d = await r.json();
      if (!r.ok) return setErro(d.erro ?? "Falha ao agendar.");
      setGancho(""); setAngulo(""); setCta(""); setVideoUrl(""); setQuando("");
      setRoteiro(""); setLegendas({});
      recarregar();
    } finally {
      setOcupado(null);
    }
  }

  async function publicar(destinoId: string) {
    setErro(null);
    setOcupado(destinoId);
    try {
      const r = await fetch("/api/agendador/publicar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ destinoId, confirmar: true }),
      });
      const d = await r.json();
      if (!r.ok) setErro(d.erro ?? "Falha ao publicar.");
      setConfirmando(null);
      recarregar();
    } finally {
      setOcupado(null);
    }
  }

  async function apagar(id: string) {
    setOcupado(id);
    try {
      await fetch(`/api/agendador?id=${id}`, { method: "DELETE" });
      recarregar();
    } finally {
      setOcupado(null);
    }
  }

  async function copiar(chave: string, texto: string) {
    await navigator.clipboard.writeText(texto);
    setCopiado(chave);
    setTimeout(() => setCopiado(null), 2000);
  }

  return (
    <div className="space-y-4">
      {/* ---- composição ---- */}
      <section className="rounded-xl border bg-card">
        <header className="px-5 py-4">
          <h2 className="text-lg font-bold tracking-tight">Agendar este reel</h2>
        </header>

        <div className="space-y-4 border-t px-5 py-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1.5">
              <span className="rotulo">Gancho</span>
              <Input
                value={gancho}
                onChange={(e) => setGancho(e.target.value)}
                placeholder="Descolar o quadril na mesa flexora, pode?"
                className="bg-secondary"
              />
            </label>
            <label className="space-y-1.5">
              <span className="rotulo">Ângulo</span>
              <Input
                value={angulo}
                onChange={(e) => setAngulo(e.target.value)}
                placeholder="O que muda no isquiotibial quando o quadril sai do banco"
                className="bg-secondary"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <label className="space-y-1.5">
              <span className="rotulo">CTA</span>
              <Input
                value={cta}
                onChange={(e) => setCta(e.target.value)}
                placeholder="Aplicação da consultoria no link da bio"
                className="bg-secondary"
              />
            </label>
            <div className="space-y-1.5">
              <span className="rotulo">Formato</span>
              <div className="flex gap-1">
                {FORMATOS.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFormato(f)}
                    aria-pressed={formato === f}
                    className={cn(
                      "rounded-lg px-3 py-2 text-xs font-semibold transition-colors",
                      formato === f
                        ? "bg-foreground text-background"
                        : "bg-secondary text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <label className="block space-y-1.5">
            <span className="rotulo">Roteiro</span>
            <Textarea
              value={roteiro}
              onChange={(e) => setRoteiro(e.target.value)}
              placeholder="Cole aqui o roteiro gerado no Hook Vault — é o que o calendário mostra no painel lateral."
              rows={4}
              className="resize-y bg-secondary text-sm"
            />
          </label>

          <div className="space-y-1.5">
            <span className="rotulo">Plataformas</span>
            <div className="flex flex-wrap gap-2">
              {PLATAFORMAS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => alternar(p)}
                  aria-pressed={escolhidas.includes(p)}
                  className={cn(
                    "rounded-lg px-3.5 py-2 text-xs font-semibold uppercase tracking-[0.1em] transition-colors",
                    escolhidas.includes(p)
                      ? "bg-primary/12 text-primary"
                      : "bg-secondary text-muted-foreground hover:text-foreground",
                  )}
                >
                  {ROTULO_PLATAFORMA[p]}
                  {!PUBLICA_POR_API[p] && " ·  manual"}
                </button>
              ))}
            </div>
            {escolhidas.some((p) => !PUBLICA_POR_API[p]) && (
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                TikTok e YouTube Shorts não têm publicação por API aberta. A
                legenda é gerada e o item entra na fila como manual — na hora,
                você copia e posta.
              </p>
            )}
          </div>

          <Button
            onClick={gerar}
            disabled={!gancho || escolhidas.length === 0 || ocupado !== null}
            variant="outline"
            className="w-full"
          >
            {ocupado === "legenda" ? <Loader2 className="animate-spin" /> : <Sparkles />}
            Gerar legendas
          </Button>

          {Object.entries(legendas).map(([p, texto]) => (
            <div key={p} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="rotulo">{ROTULO_PLATAFORMA[p as Plataforma]}</span>
                <button
                  type="button"
                  onClick={() => copiar(p, texto)}
                  className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                >
                  {copiado === p ? <Check className="size-3" /> : <Copy className="size-3" />}
                  {copiado === p ? "copiado" : "copiar"}
                </button>
              </div>
              <Textarea
                value={texto}
                onChange={(e) => setLegendas({ ...legendas, [p]: e.target.value })}
                rows={4}
                className="resize-y bg-secondary text-sm"
              />
            </div>
          ))}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1.5">
              <span className="rotulo">Data e hora</span>
              <Input
                type="datetime-local"
                value={quando}
                onChange={(e) => setQuando(e.target.value)}
                className="bg-secondary"
              />
            </label>
            <label className="space-y-1.5">
              <span className="rotulo">URL pública do vídeo</span>
              <Input
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://…/reel.mp4"
                className="bg-secondary"
              />
            </label>
          </div>
          <p className="text-xs text-muted-foreground">
            O Instagram baixa o arquivo do lado dele — precisa ser uma URL https
            pública. Caminho local ou localhost não funciona.
          </p>

          <Button
            onClick={salvar}
            disabled={!gancho || !quando || escolhidas.length === 0 || ocupado !== null}
            className="w-full"
          >
            {ocupado === "salvar" ? <Loader2 className="animate-spin" /> : <Send />}
            Agendar
          </Button>

          {erro && <p className="text-sm text-destructive">{erro}</p>}
        </div>
      </section>

      {/* ---- fila ---- */}
      <section className="rounded-xl border bg-card">
        <header className="px-5 py-4">
          <h2 className="rotulo">Fila · {agendamentos.length}</h2>
        </header>

        {agendamentos.length === 0 ? (
          <p className="border-t px-5 py-8 text-center text-sm text-muted-foreground">
            Nada agendado ainda.
          </p>
        ) : (
          <ul className="border-t">
            {agendamentos.map((a) => (
              <li key={a.id} className="border-b px-5 py-4 last:border-b-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{a.titulo}</p>
                    <p className="rotulo mt-1">
                      {new Date(a.quando).toLocaleString("pt-BR", {
                        weekday: "short", day: "2-digit", month: "short",
                        hour: "2-digit", minute: "2-digit",
                      })}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => apagar(a.id)}
                    disabled={ocupado === a.id}
                    aria-label="Remover agendamento"
                    className="shrink-0 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>

                <ul className="mt-3 space-y-1.5">
                  {a.destinos.map((d) => (
                    <li key={d.id} className="flex items-center gap-3 text-sm">
                      <span className="w-24 shrink-0 font-medium">
                        {ROTULO_PLATAFORMA[d.plataforma]}
                      </span>
                      <span className={cn("w-24 shrink-0 text-xs", CORES[d.status])}>
                        {TEXTO[d.status]}
                      </span>

                      {d.link && (
                        <a
                          href={d.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                        >
                          ver <ExternalLink className="size-3" />
                        </a>
                      )}
                      {d.erro && (
                        <span className="truncate text-xs text-destructive">{d.erro}</span>
                      )}

                      <span className="ml-auto shrink-0">
                        {PUBLICA_POR_API[d.plataforma] && d.status !== "publicado" ? (
                          confirmando === d.id ? (
                            <span className="flex items-center gap-2">
                              <span className="text-xs text-muted-foreground">
                                Publicar de verdade?
                              </span>
                              <Button
                                size="sm"
                                onClick={() => publicar(d.id)}
                                disabled={ocupado !== null}
                                className="h-7 px-2.5 text-xs"
                              >
                                {ocupado === d.id ? (
                                  <Loader2 className="animate-spin" />
                                ) : (
                                  "Confirmar"
                                )}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setConfirmando(null)}
                                className="h-7 px-2 text-xs"
                              >
                                Cancelar
                              </Button>
                            </span>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setConfirmando(d.id)}
                              className="h-7 px-2.5 text-xs"
                            >
                              Publicar agora
                            </Button>
                          )
                        ) : (
                          !PUBLICA_POR_API[d.plataforma] && (
                            <button
                              type="button"
                              onClick={() => copiar(d.id, a.legenda)}
                              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                            >
                              {copiado === d.id ? (
                                <Check className="size-3" />
                              ) : (
                                <Copy className="size-3" />
                              )}
                              copiar legenda
                            </button>
                          )
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
