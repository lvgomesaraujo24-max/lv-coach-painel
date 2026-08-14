import { NextResponse } from "next/server";
import { rasparReel, ApifyError } from "@/lib/apify";
import { classificarHook } from "@/lib/claude";
import { salvarHook, jaExiste } from "@/lib/db";

export const runtime = "nodejs";
export const maxDuration = 120;

const URL_REEL = /^https?:\/\/(www\.)?instagram\.com\/(reel|reels|p)\/[\w-]+/i;

/**
 * POST /api/reels/ingest
 * body: { url: string }
 *
 * Apify → Claude → SQLite. Falha cedo e com mensagem específica: cada etapa
 * custa dinheiro, então não faz sentido seguir para a próxima com lixo.
 */
export async function POST(req: Request) {
  let url: string;

  try {
    ({ url } = await req.json());
  } catch {
    return NextResponse.json({ erro: "Body inválido — esperado JSON." }, { status: 400 });
  }

  if (typeof url !== "string" || !URL_REEL.test(url.trim())) {
    return NextResponse.json(
      { erro: "Cole um link de Reel ou post do Instagram (instagram.com/reel/...)." },
      { status: 400 },
    );
  }

  const limpa = url.trim().split("?")[0];

  try {
    if (await jaExiste(limpa)) {
      return NextResponse.json({ erro: "Esse reel já está no cofre." }, { status: 409 });
    }

    const reel = await rasparReel(limpa);
    const classificacao = await classificarHook(reel);
    const card = await salvarHook(reel, classificacao);

    return NextResponse.json({ card }, { status: 201 });
  } catch (erro) {
    if (erro instanceof ApifyError) {
      return NextResponse.json({ erro: erro.message }, { status: 502 });
    }
    console.error("[ingest]", erro);
    const mensagem = erro instanceof Error ? erro.message : "Erro desconhecido.";
    return NextResponse.json({ erro: mensagem }, { status: 500 });
  }
}
