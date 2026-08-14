/**
 * Varredura dos concorrentes. Entrada do agendador.
 *
 * Chama a rota da aplicação em vez de repetir a lógica aqui — assim existe um
 * caminho só, e o que o agendador roda é exatamente o que o botão "Varrer
 * agora" roda. O servidor precisa estar de pé (`npm run start`).
 *
 * Uso:  node scripts/varrer-concorrentes.mjs [http://localhost:3000]
 */
const base = process.argv[2] ?? process.env.PAINEL_URL ?? "http://localhost:3000";

const carimbo = () => new Date().toISOString();

try {
  const r = await fetch(`${base}/api/concorrentes/varrer`, { method: "POST" });
  const d = await r.json();

  if (!r.ok) {
    console.error(`[${carimbo()}] falhou (${r.status}): ${d.erro ?? "sem detalhe"}`);
    process.exit(1);
  }

  console.log(`[${carimbo()}] ${d.novos} reels novos`);
  for (const res of d.resultados ?? []) {
    const linha = res.erro
      ? `  ${res.handle}: ERRO — ${res.erro}`
      : `  ${res.handle}: ${res.reelsNovos} novos de ${res.reelsVistos}`;
    console.log(linha);
  }

  process.exit(d.ok ? 0 : 2);
} catch (e) {
  console.error(`[${carimbo()}] não consegui falar com ${base}: ${e.message}`);
  console.error("O painel está rodando? (npm run start)");
  process.exit(1);
}
