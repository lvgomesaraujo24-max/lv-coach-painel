import { destaques, listar, temasEstudo, termos, ultimaVarredura } from "@/lib/radar";
import { RadarView } from "@/components/radar-view";
import type { ArtigoClassificado } from "@/lib/radar-tipos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function saudacao(): string {
  const h = new Date().getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

export default async function EmAltaPage() {
  let top: ArtigoClassificado[] = [];
  let todos: ArtigoClassificado[] = [];
  let temas = "";
  let listaTermos: string[] = [];
  let ultima: string | null = null;
  let erro: string | null = null;

  try {
    [top, todos, temas, listaTermos, ultima] = await Promise.all([
      destaques(5),
      listar(),
      temasEstudo(),
      termos(),
      ultimaVarredura(),
    ]);
  } catch (e) {
    erro = e instanceof Error ? e.message : "Falha ao abrir o radar.";
  }

  const comPotencial = todos.filter((a) => a.tag === "hook").length;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">{saudacao()}, Luiz</h1>
        <p className="rotulo mt-1.5">
          {todos.length} artigos no radar · {comPotencial} com potencial de hook
          {ultima && ` · varrido ${new Date(ultima).toLocaleDateString("pt-BR")}`}
        </p>
      </header>

      {erro ? (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-5 py-4">
          <p className="font-medium text-destructive">Não consegui abrir o radar</p>
          <p className="mt-1 text-sm text-muted-foreground">{erro}</p>
        </div>
      ) : (
        <RadarView
          destaques={top}
          todos={todos}
          temas={temas}
          termos={listaTermos.join("\n")}
        />
      )}

      <footer className="space-y-1 text-xs text-muted-foreground">
        <p>
          Fonte: PubMed (E-utilities do NCBI). Cite o DOI ao publicar — está no
          detalhe de cada artigo.
        </p>
        <p>
          <strong className="text-foreground">Digest das 12h30:</strong> o Next.js
          não tem agendador. Registre{" "}
          <code className="rounded bg-secondary px-1 py-0.5">
            scripts/radar-diario.mjs
          </code>{" "}
          no Agendador de Tarefas — ele varre e deixa o feed pronto para o seu
          bloco das 13h. Envio por e-mail exigiria SMTP configurado; hoje o
          digest fica aqui.
        </p>
      </footer>
    </div>
  );
}
