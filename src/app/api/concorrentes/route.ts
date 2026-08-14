import { NextResponse } from "next/server";
import { adicionarCriador, removerCriador, listarCriadores } from "@/lib/concorrentes";

export const runtime = "nodejs";

export async function GET() {
  try {
    return NextResponse.json({ criadores: await listarCriadores() });
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : "Erro desconhecido.";
    return NextResponse.json({ erro: mensagem }, { status: 500 });
  }
}

/** POST /api/concorrentes — body: { handle: string } */
export async function POST(req: Request) {
  try {
    const { handle } = await req.json();
    if (typeof handle !== "string") {
      return NextResponse.json({ erro: "handle precisa ser texto." }, { status: 400 });
    }
    const { handle: limpo, criado } = await adicionarCriador(handle);
    return NextResponse.json({ handle: limpo, criado }, { status: criado ? 201 : 200 });
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : "Erro desconhecido.";
    return NextResponse.json({ erro: mensagem }, { status: 400 });
  }
}

/** DELETE /api/concorrentes?handle=@fulano */
export async function DELETE(req: Request) {
  const handle = new URL(req.url).searchParams.get("handle");
  if (!handle) {
    return NextResponse.json({ erro: "Informe ?handle=" }, { status: 400 });
  }
  if (!(await removerCriador(handle))) {
    return NextResponse.json({ erro: "Criador não encontrado." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
