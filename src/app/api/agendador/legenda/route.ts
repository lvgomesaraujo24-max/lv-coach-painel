import { NextResponse } from "next/server";
import { gerarLegendas } from "@/lib/claude";
import { PLATAFORMAS } from "@/lib/agendador";
import type { Plataforma } from "@/lib/agendador";

export const runtime = "nodejs";
export const maxDuration = 120;

/**
 * POST /api/agendador/legenda
 * body: { gancho, angulo?, cta?, plataformas: Plataforma[] }
 *
 * Uma legenda por plataforma. Não publica nada — só escreve.
 */
export async function POST(req: Request) {
  try {
    const { gancho, angulo, cta, plataformas } = await req.json();

    if (typeof gancho !== "string" || !gancho.trim()) {
      return NextResponse.json({ erro: "Informe o gancho." }, { status: 400 });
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

    const legendas = await gerarLegendas({
      gancho: gancho.trim(),
      angulo: typeof angulo === "string" ? angulo.trim() : "",
      cta: typeof cta === "string" ? cta.trim() : "",
      plataformas,
    });

    return NextResponse.json({ legendas });
  } catch (erro) {
    console.error("[agendador:legenda]", erro);
    const mensagem = erro instanceof Error ? erro.message : "Erro desconhecido.";
    return NextResponse.json({ erro: mensagem }, { status: 500 });
  }
}
