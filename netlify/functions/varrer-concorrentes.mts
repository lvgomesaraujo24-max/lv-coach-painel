import type { Config } from "@netlify/functions";

/**
 * Netlify Scheduled Function — domingo 09:00 UTC (06:00 BRT), ver netlify.toml.
 *
 * Só chama a própria rota da aplicação (mesmo caminho que o botão "Varrer
 * agora" usa), autenticando com CRON_SECRET em vez de cookie de sessão.
 */
export default async () => {
  const base = process.env.URL ?? "https://courageous-squirrel-01c524.netlify.app";
  const segredo = process.env.CRON_SECRET;

  if (!segredo) {
    console.error("CRON_SECRET não configurado — varredura de concorrentes abortada.");
    return new Response("CRON_SECRET ausente", { status: 500 });
  }

  const r = await fetch(`${base}/api/concorrentes/varrer`, {
    method: "POST",
    headers: { "x-cron-secret": segredo },
  });
  const d = await r.json();

  if (!r.ok) {
    console.error(`Varredura de concorrentes falhou (${r.status}):`, d.erro ?? d);
    return new Response("falhou", { status: 500 });
  }

  console.log(`Varredura de concorrentes: ${d.novos} reels novos.`);
  for (const res of d.resultados ?? []) {
    console.log(
      res.erro ? `  ${res.handle}: ERRO — ${res.erro}` : `  ${res.handle}: ${res.reelsNovos} novos`,
    );
  }

  return new Response("ok");
};

export const config: Config = {
  schedule: "0 9 * * 0",
};
