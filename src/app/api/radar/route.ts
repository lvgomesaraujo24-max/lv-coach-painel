import { NextResponse } from "next/server";
import {
  varrer, marcarLido, salvarTemas, salvarTermos, temasEstudo, termos,
} from "@/lib/radar";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET() {
  const [temas, lista] = await Promise.all([temasEstudo(), termos()]);
  return NextResponse.json({ temas, termos: lista.join("\n") });
}

/** POST /api/radar?acao=varrer — busca no Google Acadêmico e classifica o que for novo. */
export async function POST(req: Request) {
  const acao = new URL(req.url).searchParams.get("acao") ?? "varrer";

  try {
    if (acao === "varrer") {
      const dias = Number(new URL(req.url).searchParams.get("dias") ?? 7);
      return NextResponse.json(await varrer(Number.isFinite(dias) ? dias : 7));
    }

    const corpo = await req.json();

    if (acao === "temas") {
      if (typeof corpo.temas !== "string") {
        return NextResponse.json({ erro: "temas precisa ser texto." }, { status: 400 });
      }
      await salvarTemas(corpo.temas);
      return NextResponse.json({ ok: true });
    }

    if (acao === "termos") {
      if (typeof corpo.termos !== "string") {
        return NextResponse.json({ erro: "termos precisa ser texto." }, { status: 400 });
      }
      await salvarTermos(corpo.termos);
      return NextResponse.json({ ok: true });
    }

    if (acao === "lido") {
      if (typeof corpo.pmid !== "string") {
        return NextResponse.json({ erro: "pmid precisa ser texto." }, { status: 400 });
      }
      if (!(await marcarLido(corpo.pmid, corpo.lido !== false))) {
        return NextResponse.json({ erro: "Artigo não encontrado." }, { status: 404 });
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ erro: `Ação desconhecida: ${acao}` }, { status: 400 });
  } catch (erro) {
    console.error("[radar]", erro);
    const mensagem = erro instanceof Error ? erro.message : "Erro desconhecido.";
    return NextResponse.json({ erro: mensagem }, { status: 500 });
  }
}
