import { NextResponse } from "next/server";
import { sincronizar, WindsorError } from "@/lib/instagram";

export const runtime = "nodejs";
export const maxDuration = 120;

/** POST /api/analytics/refresh — puxa da Windsor e regrava o snapshot local. */
export async function POST(req: Request) {
  const preset = new URL(req.url).searchParams.get("preset") ?? "last_90d";

  try {
    const r = await sincronizar(preset);
    return NextResponse.json({ ok: true, ...r });
  } catch (erro) {
    if (erro instanceof WindsorError) {
      return NextResponse.json({ erro: erro.message }, { status: 502 });
    }
    console.error("[analytics:refresh]", erro);
    const mensagem = erro instanceof Error ? erro.message : "Erro desconhecido.";
    return NextResponse.json({ erro: mensagem }, { status: 500 });
  }
}
