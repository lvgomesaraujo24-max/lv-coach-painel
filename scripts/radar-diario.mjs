/**
 * Varredura diária do radar. Entrada do agendador — rodar às 12h30 deixa o
 * feed pronto para o bloco de estudos das 13h.
 *
 * Chama a rota da aplicação, não a lógica direto: um caminho só, igual ao que
 * o botão "Varrer PubMed" usa. O painel precisa estar de pé (`npm run start`).
 *
 * Uso:  node scripts/radar-diario.mjs [http://localhost:3000]
 */
const base = process.argv[2] ?? process.env.PAINEL_URL ?? "http://localhost:3000";
const carimbo = () => new Date().toLocaleString("pt-BR");

try {
  const r = await fetch(`${base}/api/radar?acao=varrer`, { method: "POST" });
  const d = await r.json();

  if (!r.ok) {
    console.error(`[${carimbo()}] falhou (${r.status}): ${d.erro ?? "sem detalhe"}`);
    process.exit(1);
  }

  console.log(
    `[${carimbo()}] ${d.buscados} no PubMed · ${d.novos} novos · ${d.classificados} classificados`,
  );
  for (const e of d.erros ?? []) console.error(`  termo falhou: ${e}`);

  // Imprime os destaques para quem estiver lendo o log da tarefa agendada.
  const feed = await fetch(`${base}/em-alta`).then((x) => x.ok);
  console.log(feed ? `  feed pronto em ${base}/em-alta` : "  feed indisponível");

  process.exit((d.erros?.length ?? 0) > 0 ? 2 : 0);
} catch (e) {
  console.error(`[${carimbo()}] não consegui falar com ${base}: ${e.message}`);
  console.error("O painel está rodando? (npm run start)");
  process.exit(1);
}
