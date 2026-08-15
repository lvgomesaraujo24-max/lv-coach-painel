import type { Config } from "@netlify/functions";
import { varrer } from "../../src/lib/radar";

/**
 * Netlify Scheduled Function — diário 15:30 UTC (12:30 BRT), ver config abaixo.
 *
 * Chama a lógica direto (não a rota HTTP): ler os alertas no Gmail e
 * classificar artigos pode levar minutos, e uma rota do Next.js publicada
 * como function síncrona da Netlify é morta em poucos segundos independente
 * do `maxDuration` do código (isso é config de Vercel, não vale aqui).
 * Scheduled Functions têm até 15 minutos.
 */
export default async () => {
  try {
    const r = await varrer();

    console.log(
      `Radar diário: ${r.buscados} no Google Acadêmico · ${r.novos} novos · ${r.classificados} classificados.`,
    );
    for (const e of r.erros ?? []) console.error(`  termo falhou: ${e}`);

    return new Response("ok");
  } catch (erro) {
    console.error("Radar diário falhou:", erro);
    return new Response("falhou", { status: 500 });
  }
};

export const config: Config = {
  schedule: "30 15 * * *",
};
