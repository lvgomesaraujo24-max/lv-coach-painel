import Link from "next/link";
import { ArrowRight, Flame, Key } from "lucide-react";
import { lerPosts, lerDiario } from "@/lib/instagram";
import { analisar, kpis, gancho as primeiraFrase } from "@/lib/analytics";
import { listarHooks } from "@/lib/db";
import { listar as listarAgenda } from "@/lib/agendador";
import { listarCriadores } from "@/lib/concorrentes";
import { destaques as destaquesRadar } from "@/lib/radar";
import { KpiCard } from "@/components/analytics/kpi-card";
import { ROTULO_TAG, COR_TAG } from "@/lib/radar-tipos";
import { etiqueta } from "@/lib/plataformas";
import { cn, formatarMetrica } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function saudacao(): string {
  const h = new Date().getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

/** Lê sem derrubar a página: um módulo quebrado não pode cegar os outros. */
async function tentar<T>(p: Promise<T>, padrao: T): Promise<T> {
  try {
    return await p;
  } catch {
    return padrao;
  }
}

export default async function VisaoGeralPage() {
  const janela = 7;
  const desde = new Date(Date.now() - janela * 2 * 86_400_000).toISOString().slice(0, 10);

  // Em paralelo: são seis consultas independentes e o painel é a primeira
  // tela que abre — em série, seriam seis idas ao banco enfileiradas.
  const [dias, posts, hooks, agenda, criadores, radar] = await Promise.all([
    tentar(lerDiario(desde), []),
    tentar(lerPosts(desde), []),
    tentar(listarHooks(), []),
    tentar(listarAgenda(), []),
    tentar(listarCriadores(), []),
    tentar(destaquesRadar(3), []),
  ]);

  const analise = analisar(posts.filter((p) => p.publicadoEm.slice(0, 10) >= desde));

  const agora = new Date();
  const proximos = agenda
    .filter((a) => new Date(a.quando) >= agora)
    .slice(0, 3);

  const semEvidencia = hooks.filter((h) => !h.baseEmEvidencias.trim()).length;
  const naFila = agenda.flatMap((a) =>
    a.destinos.filter((d) => d.status === "agendado" || d.status === "manual"),
  ).length;

  /**
   * Chaves ausentes bloqueiam funcionalidade inteira, então aparecem no topo.
   * Só o nome da variável — nunca o valor.
   */
  const faltando = [
    { chave: "ANTHROPIC_API_KEY", oque: "classificar ganchos, gerar roteiro e legenda, triar o radar" },
    { chave: "APIFY_TOKEN", oque: "raspar reels seus e dos concorrentes" },
    { chave: "INSTAGRAM_ACCESS_TOKEN", oque: "publicar pelo agendador" },
    { chave: "WINDSOR_API_KEY", oque: "atualizar as métricas do Analytics" },
  ].filter((v) => {
    const valor = process.env[v.chave];
    return !valor || valor.includes("placeholder") || valor.includes("troque");
  });

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{saudacao()}, Luiz</h1>
          <p className="rotulo mt-1.5">
            {naFila} destinos na fila · {hooks.length} ganchos no cofre ·{" "}
            {analise.heaters.length} heaters em 7 dias
          </p>
        </div>
        <Link
          href="/hooks"
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
        >
          + Novo reel
        </Link>
      </header>

      {faltando.length > 0 && (
        <section className="rounded-xl border border-primary/40 bg-primary/8 px-5 py-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Key className="size-4 text-primary" />
            {faltando.length} {faltando.length === 1 ? "chave pendente" : "chaves pendentes"}
          </h2>
          <ul className="mt-2 space-y-1">
            {faltando.map((v) => (
              <li key={v.chave} className="text-sm text-muted-foreground">
                <code className="rounded bg-card px-1.5 py-0.5 text-xs">{v.chave}</code>{" "}
                — sem ela não dá para {v.oque}.
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">
            Preencha em <code>.env.local</code> e reinicie o painel.
          </p>
        </section>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        {kpis(dias, janela).map((k) => (
          <KpiCard key={k.rotulo} kpi={k} />
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Cartao titulo="Próximo a sair" href="/calendario" verMais="Ver calendário">
          {proximos.length === 0 ? (
            <Vazio>Nada agendado.</Vazio>
          ) : (
            <ul className="space-y-2.5">
              {proximos.map((a) => (
                <li key={a.id} className="flex items-center gap-3">
                  <span className="shrink-0 rounded bg-primary/12 px-2 py-1 text-[10px] font-bold uppercase text-primary">
                    {etiqueta(a)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm">{a.titulo}</span>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {new Date(a.quando).toLocaleDateString("pt-BR", {
                      day: "2-digit", month: "short",
                    })}{" "}
                    {new Date(a.quando).toLocaleTimeString("pt-BR", {
                      hour: "2-digit", minute: "2-digit",
                    })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Cartao>

        <Cartao titulo="Heaters da semana" href="/analytics" verMais="Ver analytics">
          {analise.heaters.length === 0 ? (
            <Vazio>
              Nenhum heater em 7 dias. {analise.semSaves} de {analise.posts.length}{" "}
              reels sem salvamento — o gargalo está aí.
            </Vazio>
          ) : (
            <ul className="space-y-2.5">
              {analise.heaters.slice(0, 3).map((p) => (
                <li key={p.id} className="flex items-center gap-3">
                  <Flame className="size-3.5 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {primeiraFrase(p.legenda, 46)}
                  </span>
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-positive">
                    +{((p.retencaoRelativa - 1) * 100).toFixed(0)}%
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Cartao>

        <Cartao titulo="Radar de evidências" href="/em-alta" verMais="Ver feed">
          {radar.length === 0 ? (
            <Vazio>Nada varrido ainda.</Vazio>
          ) : (
            <ul className="space-y-2.5">
              {radar.map((a) => (
                <li key={a.pmid} className="flex items-start gap-3">
                  <span className="min-w-0 flex-1 truncate text-sm">{a.titulo}</span>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-tight",
                      COR_TAG[a.tag],
                    )}
                  >
                    {ROTULO_TAG[a.tag]}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Cartao>

        <Cartao titulo="Cofre e concorrentes" href="/hooks" verMais="Ver cofre">
          <dl className="grid grid-cols-2 gap-3">
            <Numero rotulo="Ganchos no cofre" valor={hooks.length} />
            <Numero
              rotulo="Sem evidência"
              valor={semEvidencia}
              alerta={semEvidencia > 0}
            />
            <Numero rotulo="Criadores monitorados" valor={criadores.length} />
            <Numero
              rotulo="Reels novos deles"
              valor={criadores.reduce((s, c) => s + c.novos, 0)}
            />
          </dl>
        </Cartao>
      </div>
    </div>
  );
}

function Cartao({
  titulo,
  href,
  verMais,
  children,
}: {
  titulo: string;
  href: string;
  verMais: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col rounded-xl border bg-card">
      <header className="flex items-center justify-between px-5 py-3.5">
        <h2 className="rotulo">{titulo}</h2>
        <Link
          href={href}
          className="flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          {verMais} <ArrowRight className="size-3" />
        </Link>
      </header>
      <div className="flex-1 border-t px-5 py-4">{children}</div>
    </section>
  );
}

const Vazio = ({ children }: { children: React.ReactNode }) => (
  <p className="text-sm text-muted-foreground">{children}</p>
);

function Numero({
  rotulo,
  valor,
  alerta,
}: {
  rotulo: string;
  valor: number;
  alerta?: boolean;
}) {
  return (
    <div>
      <dt className="rotulo">{rotulo}</dt>
      <dd
        className={cn(
          "mt-0.5 text-xl font-bold tabular-nums",
          alerta && "text-primary",
        )}
      >
        {formatarMetrica(valor)}
      </dd>
    </div>
  );
}
