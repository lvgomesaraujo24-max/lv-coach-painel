import { NextResponse } from "next/server";
import { listar, agendar, remover, PLATAFORMAS } from "@/lib/agendador";
import type { Plataforma } from "@/lib/agendador";

export const runtime = "nodejs";

export async function GET() {
  try {
    return NextResponse.json({ agendamentos: await listar() });
  } catch (erro) {
    // Sem try/catch aqui o Next devolve 500 com corpo vazio, e a mensagem que
    // diz qual variável falta ("DATABASE_URL não configurada…") se perde.
    const mensagem = erro instanceof Error ? erro.message : "Erro desconhecido.";
    return NextResponse.json({ erro: mensagem }, { status: 500 });
  }
}

/** POST /api/agendador — cria um agendamento com seus destinos. */
export async function POST(req: Request) {
  try {
    const corpo = await req.json();
    const {
      titulo, legenda, legendas, roteiro, formato,
      videoUrl, quando, plataformas, hookId,
    } = corpo;

    if (typeof titulo !== "string" || !titulo.trim()) {
      return NextResponse.json({ erro: "Informe um título." }, { status: 400 });
    }
    if (typeof quando !== "string" || Number.isNaN(Date.parse(quando))) {
      return NextResponse.json({ erro: "Data e hora inválidas." }, { status: 400 });
    }
    if (!Array.isArray(plataformas) || plataformas.length === 0) {
      return NextResponse.json({ erro: "Escolha ao menos uma plataforma." }, { status: 400 });
    }

    const invalida = plataformas.find(
      (p: string) => !PLATAFORMAS.includes(p as Plataforma),
    );
    if (invalida) {
      return NextResponse.json({ erro: `Plataforma desconhecida: ${invalida}` }, { status: 400 });
    }

    const id = await agendar({
      hookId: hookId ?? null,
      titulo: titulo.trim(),
      legenda: typeof legenda === "string" ? legenda : "",
      legendas:
        legendas && typeof legendas === "object"
          ? (legendas as Partial<Record<Plataforma, string>>)
          : undefined,
      roteiro: typeof roteiro === "string" ? roteiro : "",
      formato: typeof formato === "string" ? formato : "REEL",
      videoUrl: typeof videoUrl === "string" ? videoUrl.trim() : "",
      quando: new Date(quando).toISOString(),
      plataformas: plataformas as Plataforma[],
    });

    return NextResponse.json({ id }, { status: 201 });
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : "Erro desconhecido.";
    return NextResponse.json({ erro: mensagem }, { status: 400 });
  }
}

/** DELETE /api/agendador?id=... */
export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ erro: "Informe ?id=" }, { status: 400 });
  if (!(await remover(id))) {
    return NextResponse.json({ erro: "Agendamento não encontrado." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
