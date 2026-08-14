// Varre combinações de (multiplicador de retenção × salvamentos mínimos) e
// mostra quantos heaters cada régua produziria com os dados reais do cofre.
// Uso: node scripts/calibrar-heater.mjs [dias]
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";

const dias = Number(process.argv[2] ?? 30);
const desde = new Date(Date.now() - dias * 86_400_000).toISOString();

const db = new DatabaseSync(join(process.cwd(), "data", "cofre.db"));
const posts = db
  .prepare(
    `SELECT publicado_em, views, saves, watch_time_ms, legenda
       FROM ig_posts
      WHERE publicado_em >= ? AND watch_time_ms IS NOT NULL
      ORDER BY publicado_em`,
  )
  .all(desde);

if (posts.length === 0) {
  console.log("Sem posts no período. Rode antes: node scripts/seed-ig.mjs");
  process.exit(0);
}

const mediana = (ns) => {
  const o = [...ns].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
};

const medWatch = mediana(posts.map((p) => p.watch_time_ms));
const semSaves = posts.filter((p) => p.saves === 0).length;

console.log(`Janela: ${dias} dias · ${posts.length} reels`);
console.log(`Mediana de retenção: ${(medWatch / 1000).toFixed(1)}s`);
console.log(`Reels com zero salvamentos: ${semSaves} de ${posts.length}`);
console.log(`Mediana de saves/views: ${mediana(posts.map((p) => p.saves / p.views)).toFixed(5)}`);
console.log();

const multiplicadores = [1.0, 1.1, 1.15, 1.2, 1.3, 1.5];
const minSaves = [0, 1, 2];

console.log("heaters por régua (linha = ×mediana de retenção, coluna = saves mín.)");
console.log("        " + minSaves.map((s) => `saves>=${s}`.padStart(10)).join(""));

for (const mult of multiplicadores) {
  const limiar = medWatch * mult;
  const linha = minSaves.map((min) => {
    const n = posts.filter((p) => p.watch_time_ms >= limiar && p.saves >= min).length;
    return String(n).padStart(10);
  });
  console.log(`${mult.toFixed(2)}×  ` + linha.join(""));
}

console.log();
console.log("Com 1,00× e saves>=1, os heaters seriam:");
for (const p of posts
  .filter((x) => x.watch_time_ms >= medWatch && x.saves >= 1)
  .sort((a, b) => b.watch_time_ms - a.watch_time_ms)) {
  const g = p.legenda.replace(/\s+/g, " ").slice(0, 58);
  console.log(
    `  ${(p.watch_time_ms / 1000).toFixed(1)}s · ${p.saves} saves · ${p.views} views — ${g}…`,
  );
}
