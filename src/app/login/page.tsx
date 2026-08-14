import { LoginForm } from "@/components/login-form";

export const metadata = { title: "Entrar — Painel LV COACH" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ de?: string }>;
}) {
  const { de } = await searchParams;

  return (
    <main className="grid min-h-screen place-items-center px-6">
      <div className="w-full max-w-sm">
        <p className="rotulo">LV COACH</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">Painel de conteúdo</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          O painel publica no seu Instagram e gasta seus créditos de API. Por
          isso ele fica atrás de senha.
        </p>
        <LoginForm destino={de ?? "/visao-geral"} />
      </div>
    </main>
  );
}
