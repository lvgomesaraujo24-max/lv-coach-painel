import type { Config } from "@netlify/functions";

/**
 * Netlify Scheduled Function — diário 15:30 UTC (12:30 BRT), ver netlify.toml.
 *
 * Só chama a própria rota da aplicação (mesmo caminho que o botão "Varrer
 * PubMed" usa), autenticando com CRON_SECRET em vez de cookie de sessão.
 */
export default async () => {
  const base = process.env.URL ?? "https://courageous-squirrel-01c524.netlify.app";
  const segredo = process.env.CRON_SECRET;

  if (!segredo) {
    console.error("CRON_SECRET não configurado — radar diário abortado.");
    return new Response("CRON_SECRET ausente", { status: 500 });
  }

  const r = await fetch(`${base}/api/radar?acao=varrer`, {
    method: "POST",
    headers: { "x-cron-secret": segredo },
  });
  const d = await r.json();

  if (!r.ok) {
    console.error(`Radar diário falhou (${r.status}):`, d.erro ?? d);
    return new Response("falhou", { status: 500 });
  }

  console.log(
    `Radar diário: ${d.buscados} no PubMed · ${d.novos} novos · ${d.classificados} classificados.`,
  );
  for (const e of d.erros ?? []) console.error(`  termo falhou: ${e}`);

  return new Response("ok");
};

export const config: Config = {
  schedule: "30 15 * * *",
};
