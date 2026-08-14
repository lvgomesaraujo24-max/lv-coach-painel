import { NextResponse } from "next/server";
import { publicarDestino, PublicacaoError } from "@/lib/agendador";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * POST /api/agendador/publicar
 * body: { destinoId: string, confirmar: true }
 *
 * Publica DE VERDADE, no perfil real. Por isso o `confirmar` explícito no
 * corpo: nenhum clique acidental, nenhum retry automático de outra rota e
 * nenhuma varredura em lote conseguem disparar isto sem dizer que quer.
 * Um destino por chamada — não existe "publicar tudo" nesta rota.
 */
export async function POST(req: Request) {
  try {
    const { destinoId, confirmar } = await req.json();

    if (typeof destinoId !== "string" || !destinoId) {
      return NextResponse.json({ erro: "Informe destinoId." }, { status: 400 });
    }
    if (confirmar !== true) {
      return NextResponse.json(
        {
          erro:
            "Publicação real exige confirmação explícita: envie confirmar: true.",
        },
        { status: 428 },
      );
    }

    const { link } = await publicarDestino(destinoId);
    return NextResponse.json({ ok: true, link });
  } catch (erro) {
    if (erro instanceof PublicacaoError) {
      return NextResponse.json({ erro: erro.message }, { status: 422 });
    }
    console.error("[agendador:publicar]", erro);
    const mensagem = erro instanceof Error ? erro.message : "Erro desconhecido.";
    return NextResponse.json({ erro: mensagem }, { status: 500 });
  }
}
