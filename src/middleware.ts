import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { NOME_COOKIE, tokenValido, cronConfere } from "@/lib/auth";

/**
 * Porteiro do painel.
 *
 * Bloqueia TUDO por padrão — páginas e rotas de API. Uma allowlist de exceções
 * é mais segura que uma lista de rotas protegidas: rota nova nasce fechada, e
 * esquecer de proteger é justamente o erro que expõe a publicação no Instagram.
 */
const LIVRES = ["/login", "/api/auth"];

/** Só estas rotas aceitam o segredo de cron — nada além disso passa sem cookie. */
const ROTAS_CRON = ["/api/concorrentes/varrer", "/api/radar"];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (LIVRES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }

  if (
    ROTAS_CRON.includes(pathname) &&
    cronConfere(req.headers.get("x-cron-secret"))
  ) {
    return NextResponse.next();
  }

  if (await tokenValido(req.cookies.get(NOME_COOKIE)?.value)) {
    return NextResponse.next();
  }

  // API responde 401; navegação vai para o login guardando o destino.
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
  }

  const login = new URL("/login", req.url);
  login.searchParams.set("de", pathname);
  return NextResponse.redirect(login);
}

export const config = {
  // Deixa passar só os assets do Next e o favicon.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
