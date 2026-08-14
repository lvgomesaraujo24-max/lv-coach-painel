import type { Config } from "@netlify/functions";
import { varrerTodos } from "../../src/lib/concorrentes";

/**
 * Netlify Scheduled Function — domingo 09:00 UTC (06:00 BRT), ver config abaixo.
 *
 * Chama a lógica direto (não a rota HTTP): a raspagem no Apify pode levar
 * minutos, e uma rota do Next.js publicada como function síncrona da Netlify
 * é morta em poucos segundos independente do `maxDuration` do código (isso é
 * config de Vercel, não vale aqui). Scheduled Functions têm até 15 minutos.
 */
export default async () => {
  try {
    const resultados = await varrerTodos();
    const novos = resultados.reduce((s, r) => s + r.reelsNovos, 0);

    console.log(`Varredura de concorrentes: ${novos} reels novos.`);
    for (const r of resultados) {
      console.log(
        r.erro ? `  ${r.handle}: ERRO — ${r.erro}` : `  ${r.handle}: ${r.reelsNovos} novos de ${r.reelsVistos}`,
      );
    }

    return new Response("ok");
  } catch (erro) {
    console.error("Varredura de concorrentes falhou:", erro);
    return new Response("falhou", { status: 500 });
  }
};

export const config: Config = {
  schedule: "0 9 * * 0",
};
