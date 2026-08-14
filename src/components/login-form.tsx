"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function LoginForm({ destino }: { destino: string }) {
  const router = useRouter();
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);

    try {
      const r = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ senha }),
      });

      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        setErro(d.erro ?? "Senha incorreta.");
        setSenha("");
        return;
      }

      router.push(destino);
      router.refresh();
    } catch {
      setErro("Não consegui falar com o servidor.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={entrar} className="mt-6 space-y-3">
      <Input
        type="password"
        value={senha}
        onChange={(e) => setSenha(e.target.value)}
        placeholder="Senha do painel"
        autoFocus
        autoComplete="current-password"
        className="bg-card"
      />
      <Button type="submit" disabled={!senha || enviando} className="w-full">
        {enviando ? <Loader2 className="animate-spin" /> : <LogIn />}
        Entrar
      </Button>
      {erro && <p className="text-sm text-destructive">{erro}</p>}
    </form>
  );
}
