import { NextResponse } from "next/server";
import { atualizarEvidencias, removerHook } from "@/lib/db";

export const runtime = "nodejs";

/**
 * PATCH /api/hooks/:id
 * body: { baseEmEvidencias: string }
 */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  try {
    const { baseEmEvidencias } = await req.json();

    if (typeof baseEmEvidencias !== "string") {
      return NextResponse.json(
        { erro: "baseEmEvidencias precisa ser texto." },
        { status: 400 },
      );
    }

    if (!(await atualizarEvidencias(id, baseEmEvidencias))) {
      return NextResponse.json({ erro: "Hook não encontrado." }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (erro) {
    console.error("[hooks:patch]", erro);
    const mensagem = erro instanceof Error ? erro.message : "Erro desconhecido.";
    return NextResponse.json({ erro: mensagem }, { status: 500 });
  }
}

/** DELETE /api/hooks/:id — tira um gancho do cofre. */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  try {
    if (!(await removerHook(id))) {
      return NextResponse.json({ erro: "Hook não encontrado." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (erro) {
    console.error("[hooks:delete]", erro);
    const mensagem = erro instanceof Error ? erro.message : "Erro desconhecido.";
    return NextResponse.json({ erro: mensagem }, { status: 500 });
  }
}
