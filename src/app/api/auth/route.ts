import { NextResponse } from "next/server";
import { criarToken, senhaConfere, NOME_COOKIE, DURACAO_COOKIE_S } from "@/lib/auth";

export const runtime = "nodejs";

/** POST /api/auth — troca a senha por um cookie de sessão assinado. */
export async function POST(req: Request) {
  try {
    const { senha } = await req.json();

    if (typeof senha !== "string" || !(await senhaConfere(senha))) {
      // Atraso pequeno e fixo: desestimula força bruta sem virar um canal de
      // tempo que revele se a senha estava perto.
      await new Promise((r) => setTimeout(r, 400));
      return NextResponse.json({ erro: "Senha incorreta." }, { status: 401 });
    }

    /**
     * `Secure` conforme a conexão, não conforme o build.
     *
     * Usar NODE_ENV aqui quebra `npm run start` local: o build é de produção,
     * o cookie sai Secure e o navegador o descarta em http://localhost — login
     * que nunca gruda, sem mensagem de erro. Atrás da Netlify a conexão chega
     * como http com `x-forwarded-proto: https`, então é esse cabeçalho que
     * responde a pergunta certa.
     */
    const proto =
      req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol.replace(":", "");

    const resposta = NextResponse.json({ ok: true });
    resposta.cookies.set(NOME_COOKIE, await criarToken(), {
      httpOnly: true,
      sameSite: "lax",
      secure: proto === "https",
      path: "/",
      maxAge: DURACAO_COOKIE_S,
    });
    return resposta;
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : "Erro desconhecido.";
    // Config faltando é problema do operador, não do visitante — 500, e a
    // mensagem diz qual variável falta.
    return NextResponse.json({ erro: mensagem }, { status: 500 });
  }
}

/** DELETE /api/auth — sai. */
export async function DELETE() {
  const resposta = NextResponse.json({ ok: true });
  resposta.cookies.set(NOME_COOKIE, "", { path: "/", maxAge: 0 });
  return resposta;
}
