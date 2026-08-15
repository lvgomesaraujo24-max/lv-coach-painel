import Link from "next/link";
import { Plus } from "lucide-react";
import { lerPosts, lerDiario, ultimaSincronizacao } from "@/lib/instagram";
import { analisar, analisarConteudo, kpis, REGUA_PADRAO } from "@/lib/analytics";
import { KpiCard } from "@/components/analytics/kpi-card";
import { HeaterList } from "@/components/analytics/heater-list";
import { ReguaControl } from "@/components/analytics/regua-control";
import { ConversionChart } from "@/components/analytics/conversion-chart";
import { JanelaTabs } from "@/components/analytics/janela-tabs";
import { AnaliseCritica } from "@/components/analytics/analise-critica";
import { Button } from "@/components/ui/button";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const JANELAS = [7, 30, 90] as const;

function saudacao(): string {
  const h = new Date().getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ janela?: string; retencao?: string; saves?: string }>;
}) {
  const { janela: bruta, retencao, saves } = await searchParams;
  const janela = JANELAS.includes(Number(bruta) as (typeof JANELAS)[number])
    ? Number(bruta)
    : 7;

  const retencaoX = Number.isFinite(Number(retencao)) && Number(retencao) > 0
    ? Number(retencao)
    : REGUA_PADRAO.retencaoX;
  const savesMin = Number.isFinite(Number(saves)) && Number(saves) >= 0
    ? Number(saves)
    : REGUA_PADRAO.savesMin;

  // Busca o dobro da janela: a metade antiga é a base de comparação.
  const desde = new Date(Date.now() - janela * 2 * 86_400_000)
    .toISOString()
    .slice(0, 10);

  const [dias, posts, sincronia] = await Promise.all([
    lerDiario(desde),
    lerPosts(desde),
    ultimaSincronizacao(),
  ]);

  const postsJanela = posts.filter((p) => p.publicadoEm.slice(0, 10) >= desde);
  const analise = analisar(postsJanela, { retencaoX, savesMin });
  const analiseConteudo = analisarConteudo(postsJanela);

  const semDados = dias.length === 0 && posts.length === 0;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {saudacao()}, Luiz
          </h1>
          <p className="rotulo mt-1.5">
            {analise.posts.length} reels no período ·{" "}
            {analise.heaters.length} heaters ·{" "}
            {analise.quaseLa.length} quase lá
          </p>
        </div>

        <Button asChild>
          <Link href="/hooks">
            <Plus />
            Novo reel
          </Link>
        </Button>
      </header>

      {semDados ? (
        <div className="rounded-xl border border-dashed bg-card px-5 py-10 text-center">
          <p className="font-medium">Sem dados do Instagram ainda</p>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">
            Rode <code className="rounded bg-secondary px-1.5 py-0.5">node scripts/seed-ig.mjs</code>{" "}
            para carregar o snapshot da conta, ou configure{" "}
            <code className="rounded bg-secondary px-1.5 py-0.5">WINDSOR_API_KEY</code>{" "}
            e chame <code className="rounded bg-secondary px-1.5 py-0.5">/api/analytics/refresh</code>.
          </p>
        </div>
      ) : (
        <>
          <JanelaTabs janelas={[...JANELAS]} atual={janela} />

          <div className="grid gap-4 sm:grid-cols-3">
            {kpis(dias, janela).map((k) => (
              <KpiCard key={k.rotulo} kpi={k} />
            ))}
          </div>

          <ReguaControl janela={janela} retencaoX={retencaoX} savesMin={savesMin} />

          <HeaterList
            analise={analise}
            janela={janela}
            retencaoX={retencaoX}
            savesMin={savesMin}
          />

          <ConversionChart posts={analise.posts} />

          <AnaliseCritica analise={analiseConteudo} />

          <footer className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-muted-foreground">
            <p>
              Retenção medida por tempo médio assistido — a curva por segundo não
              existe em API, só no app do Instagram. DMs por Reel e follows por
              Reel também não são expostos.
            </p>
            {sincronia && (
              <p className="tabular-nums">
                Sincronizado em {new Date(sincronia).toLocaleString("pt-BR")}
              </p>
            )}
          </footer>
        </>
      )}
    </div>
  );
}
