import { NextResponse } from "next/server";
import { anotarReel } from "@/lib/concorrentes";

export const runtime = "nodejs";

/** PATCH /api/concorrentes/anotar — grava nota e/ou tags de um reel. */
export async function PATCH(req: Request) {
  try {
    const { url, nota, tags } = await req.json();

    if (typeof url !== "string" || !url) {
      return NextResponse.json({ erro: "url é obrigatória." }, { status: 400 });
    }
    if (nota !== undefined && typeof nota !== "string") {
      return NextResponse.json({ erro: "nota deve ser texto." }, { status: 400 });
    }
    if (tags !== undefined && !Array.isArray(tags)) {
      return NextResponse.json({ erro: "tags deve ser uma lista." }, { status: 400 });
    }

    await anotarReel(url, { nota, tags });
    return NextResponse.json({ ok: true });
  } catch (erro) {
    return NextResponse.json(
      { erro: erro instanceof Error ? erro.message : "Erro desconhecido." },
      { status: 500 },
    );
  }
}
