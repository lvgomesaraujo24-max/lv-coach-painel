import { NextResponse } from "next/server";
import { gerarScript } from "@/lib/claude";
import type { HookCard } from "@/lib/types";

export const maxDuration = 300;

/**
 * POST /api/script
 * body: { card: HookCard }
 *
 * Responde em text/plain com streaming — o roteiro aparece conforme sai.
 */
export async function POST(req: Request) {
  let card: HookCard;

  try {
    ({ card } = await req.json());
  } catch {
    return NextResponse.json({ erro: "Body inválido — esperado JSON." }, { status: 400 });
  }

  if (!card?.hookTemplatizado) {
    return NextResponse.json(
      { erro: "Card sem hook templatizado — nada para adaptar." },
      { status: 400 },
    );
  }

  try {
    return new Response(gerarScript(card), {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (erro) {
    console.error("[script]", erro);
    const mensagem = erro instanceof Error ? erro.message : "Erro desconhecido.";
    return NextResponse.json({ erro: mensagem }, { status: 500 });
  }
}
