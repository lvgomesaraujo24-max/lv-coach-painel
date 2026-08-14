"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, Loader2, Wand2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatarMetrica } from "@/lib/utils";
import { TAG_GATILHO } from "@/lib/types";
import type { HookCard } from "@/lib/types";

/**
 * Detalhe do gancho: métricas, base em evidências editável e o /script.
 *
 * As duas coisas vivem na mesma tela de propósito — a evidência é o insumo do
 * roteiro, e separá-las fazia a pessoa gerar sem preencher.
 */
export function HookDetailDialog({
  card,
  onClose,
}: {
  card: HookCard | null;
  onClose: () => void;
}) {
  const [evidencias, setEvidencias] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [roteiro, setRoteiro] = useState("");
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setEvidencias(card?.baseEmEvidencias ?? "");
    setRoteiro("");
    setErro(null);
    return () => abortRef.current?.abort();
  }, [card]);

  const sujo = card !== null && evidencias !== card.baseEmEvidencias;

  async function salvarEvidencias() {
    if (!card) return;
    setSalvando(true);
    try {
      const r = await fetch(`/api/hooks/${card.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ baseEmEvidencias: evidencias }),
      });
      if (!r.ok) throw new Error();
      card.baseEmEvidencias = evidencias;
    } catch {
      setErro("Não consegui salvar a base em evidências.");
    } finally {
      setSalvando(false);
    }
  }

  async function gerar() {
    if (!card) return;
    if (sujo) await salvarEvidencias();

    const controller = new AbortController();
    abortRef.current = controller;

    setRoteiro("");
    setErro(null);
    setGerando(true);

    try {
      const r = await fetch("/api/script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ card: { ...card, baseEmEvidencias: evidencias } }),
        signal: controller.signal,
      });

      if (!r.ok || !r.body) {
        const d = await r.json().catch(() => ({}));
        setErro(d.erro ?? "Falha ao gerar o roteiro.");
        return;
      }

      const reader = r.body.getReader();
      const decoder = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        setRoteiro((t) => t + decoder.decode(value, { stream: true }));
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        setErro("Conexão interrompida durante a geração.");
      }
    } finally {
      setGerando(false);
    }
  }

  async function copiar() {
    await navigator.clipboard.writeText(roteiro);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  }

  return (
    <Dialog open={card !== null} onOpenChange={(a) => !a && onClose()}>
      <DialogContent className="max-h-[88vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="pr-6 text-lg leading-snug">
            {card?.hookTemplatizado}
          </DialogTitle>
          <DialogDescription className="italic">
            “{card?.hookOriginal}”
          </DialogDescription>
        </DialogHeader>

        {card && (
          <>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full bg-secondary px-2.5 py-1 font-semibold">
                {card.pilar}
              </span>
              <span className="rounded-full bg-primary/12 px-2.5 py-1 font-semibold text-primary">
                {TAG_GATILHO[card.gatilho]}
              </span>
              {card.url && (
                <a
                  href={card.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-auto flex items-center gap-1 text-muted-foreground hover:text-foreground"
                >
                  {card.criador} <ExternalLink className="size-3" />
                </a>
              )}
            </div>

            <p className="text-sm text-muted-foreground">{card.porqueFunciona}</p>

            <dl className="grid grid-cols-4 gap-2 rounded-lg bg-secondary/60 px-3 py-3 text-center">
              {(
                [
                  ["Views", card.views],
                  ["Curtidas", card.likes],
                  ["Coment.", card.comentarios],
                  ["Saves", card.saves],
                ] as const
              ).map(([rotulo, valor]) => (
                <div key={rotulo}>
                  <dt className="rotulo">{rotulo}</dt>
                  <dd className="mt-0.5 text-sm font-semibold tabular-nums">
                    {formatarMetrica(valor)}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="space-y-1.5">
              <label htmlFor="ev" className="rotulo">
                Base em evidências
              </label>
              <Textarea
                id="ev"
                value={evidencias}
                onChange={(e) => setEvidencias(e.target.value)}
                placeholder="Referência anatômica ou cinesiológica, DOI, ressalva metodológica…"
                rows={3}
                className="resize-y bg-card text-sm"
              />
              <p className="text-xs text-muted-foreground">
                {sujo
                  ? "Será salvo automaticamente ao gerar o roteiro."
                  : "Vira a espinha dorsal do roteiro. Vazio, o roteiro indica no fim o que levantar."}
              </p>
            </div>

            <Button onClick={gerar} disabled={gerando} className="w-full">
              {gerando ? <Loader2 className="animate-spin" /> : <Wand2 />}
              {gerando ? "Escrevendo…" : roteiro ? "Gerar de novo" : "Usar este"}
            </Button>

            {erro && <p className="text-sm text-destructive">{erro}</p>}

            {(roteiro || gerando) && (
              <div className="space-y-2">
                <div className="max-h-80 overflow-y-auto rounded-lg bg-secondary/60 p-4">
                  <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">
                    {roteiro}
                    {gerando && (
                      <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-foreground align-text-bottom" />
                    )}
                  </pre>
                </div>
                <Button
                  onClick={copiar}
                  disabled={!roteiro || gerando}
                  variant="outline"
                  className="w-full"
                >
                  {copiado ? <Check /> : <Copy />}
                  {copiado ? "Copiado" : "Copiar tudo"}
                </Button>
              </div>
            )}

            {salvando && (
              <p className="text-xs text-muted-foreground">Salvando evidências…</p>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
