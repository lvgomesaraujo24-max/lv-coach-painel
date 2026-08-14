import { NextResponse } from "next/server";
import { rasparReel, ApifyError } from "@/lib/apify";
import { classificarHook } from "@/lib/claude";
import { salvarHook, jaExiste } from "@/lib/db";
import { marcarNoCofre } from "@/lib/concorrentes";

export const runtime = "nodejs";
export const maxDuration = 120;

/**
 * POST /api/concorrentes/salvar — body: { url: string }
 *
 * O "salvar no Hook Vault" da tela de concorrentes. Reaproveita o mesmo
 * pipeline da ingestão manual: raspa, classifica com a Claude, grava no cofre.
 * A raspagem é refeita de propósito — a listagem de perfil não traz tudo o que
 * a classificação usa.
 */
export async function POST(req: Request) {
  let url: string;

  try {
    ({ url } = await req.json());
  } catch {
    return NextResponse.json({ erro: "Body inválido." }, { status: 400 });
  }

  if (typeof url !== "string" || !url.includes("instagram.com/")) {
    return NextResponse.json({ erro: "URL de Reel inválida." }, { status: 400 });
  }

  const limpa = url.trim().split("?")[0];

  try {
    if (await jaExiste(limpa)) {
      await marcarNoCofre(limpa);
      return NextResponse.json({ erro: "Esse reel já está no cofre." }, { status: 409 });
    }

    const reel = await rasparReel(limpa);
    const classificacao = await classificarHook(reel);
    const card = await salvarHook(reel, classificacao);
    await marcarNoCofre(limpa);

    return NextResponse.json({ card }, { status: 201 });
  } catch (erro) {
    if (erro instanceof ApifyError) {
      return NextResponse.json({ erro: erro.message }, { status: 502 });
    }
    console.error("[concorrentes:salvar]", erro);
    const mensagem = erro instanceof Error ? erro.message : "Erro desconhecido.";
    return NextResponse.json({ erro: mensagem }, { status: 500 });
  }
}
