import { NextResponse } from "next/server";
import { lerPosts } from "@/lib/instagram";
import { analisar } from "@/lib/analytics";
import { analisarHeaters } from "@/lib/claude";

export const runtime = "nodejs";
export const maxDuration = 180;

/**
 * POST /api/analytics/heaters?janela=7&retencao=1.0&saves=1
 *
 * Recalcula os heaters com a régua informada e manda os cinco primeiros para a
 * Claude explicar a alavanca. Uma chamada só para os cinco — mandar um por vez
 * gastaria cinco vezes o prompt de sistema sem melhorar nada.
 */
export async function POST(req: Request) {
  const q = new URL(req.url).searchParams;
  const janela = Number(q.get("janela") ?? 7);
  const retencaoX = Number(q.get("retencao") ?? 1.0);
  const savesMin = Number(q.get("saves") ?? 1);

  if (!Number.isFinite(janela) || !Number.isFinite(retencaoX) || !Number.isFinite(savesMin)) {
    return NextResponse.json({ erro: "Parâmetros da régua inválidos." }, { status: 400 });
  }

  const desde = new Date(Date.now() - janela * 86_400_000).toISOString().slice(0, 10);

  try {
    const todos = await lerPosts(desde);
    const posts = todos.filter((p) => p.publicadoEm.slice(0, 10) >= desde);
    const { heaters } = analisar(posts, { retencaoX, savesMin });

    if (heaters.length === 0) {
      return NextResponse.json({
        analises: [],
        aviso: "Nenhum heater nesta régua — nada para analisar.",
      });
    }

    const analises = await analisarHeaters(
      heaters.map((h) => ({
        id: h.id,
        legenda: h.legenda,
        views: h.views,
        saves: h.saves,
        watchTimeMs: h.watchTimeMs,
      })),
    );

    return NextResponse.json({ analises });
  } catch (erro) {
    console.error("[analytics:heaters]", erro);
    const mensagem = erro instanceof Error ? erro.message : "Erro desconhecido.";
    return NextResponse.json({ erro: mensagem }, { status: 500 });
  }
}
