import { NextResponse } from "next/server";
import { varrerTodos, varrerCriador, VarreduraError } from "@/lib/concorrentes";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * POST /api/concorrentes/varrer[?handle=@fulano]
 *
 * Sem `handle`, varre todos. É o mesmo endpoint que o agendador de domingo
 * chama — não existe uma rota "de cron" separada, para não haver dois
 * caminhos que possam divergir.
 */
export async function POST(req: Request) {
  const handle = new URL(req.url).searchParams.get("handle");

  try {
    const resultados = handle
      ? [await varrerCriador(handle)]
      : await varrerTodos();

    const novos = resultados.reduce((s, r) => s + r.reelsNovos, 0);
    const falhas = resultados.filter((r) => r.erro);

    return NextResponse.json({
      ok: falhas.length === 0,
      novos,
      resultados,
    });
  } catch (erro) {
    if (erro instanceof VarreduraError) {
      return NextResponse.json({ erro: erro.message }, { status: 502 });
    }
    console.error("[concorrentes:varrer]", erro);
    const mensagem = erro instanceof Error ? erro.message : "Erro desconhecido.";
    return NextResponse.json({ erro: mensagem }, { status: 500 });
  }
}
