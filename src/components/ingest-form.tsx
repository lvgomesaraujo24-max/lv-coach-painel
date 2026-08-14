"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function IngestForm() {
  const [url, setUrl] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [, startTransition] = useTransition();
  const router = useRouter();

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);

    try {
      const resposta = await fetch("/api/reels/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });

      const dados = await resposta.json();

      if (!resposta.ok) {
        setErro(dados.erro ?? "Falha ao processar o reel.");
        return;
      }

      setUrl("");
      startTransition(() => router.refresh());
    } catch {
      setErro("Não consegui falar com o servidor.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-2">
      <div className="flex gap-2">
        <Input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://www.instagram.com/reel/..."
          disabled={enviando}
          required
          className="flex-1"
        />
        <Button type="submit" disabled={enviando || !url}>
          {enviando ? (
            <>
              <Loader2 className="animate-spin" />
              Processando
            </>
          ) : (
            <>
              <Plus />
              Adicionar
            </>
          )}
        </Button>
      </div>

      {enviando && (
        <p className="text-sm text-muted-foreground">
          Raspando o reel e classificando o gancho. Leva de 30 a 90 segundos.
        </p>
      )}

      {erro && <p className="text-sm text-destructive">{erro}</p>}
    </form>
  );
}
