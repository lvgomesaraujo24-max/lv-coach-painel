/**
 * Move o conteúdo de data/cofre.db (SQLite) para o Postgres da Neon.
 *
 * Roda uma vez, na virada. É idempotente: tudo usa ON CONFLICT DO NOTHING,
 * então rodar duas vezes não duplica nem sobrescreve o que já foi para lá.
 *
 * Uso:  node scripts/migrar-sqlite-para-postgres.mjs
 * Requer DATABASE_URL no ambiente ou no .env.local.
 */
import { DatabaseSync } from "node:sqlite";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { neon } from "@neondatabase/serverless";

// .env.local não é lido fora do Next — carrega na mão.
if (!process.env.DATABASE_URL && existsSync(".env.local")) {
  for (const linha of readFileSync(".env.local", "utf8").split("\n")) {
    const m = linha.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
  }
}

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL não definida. Crie o banco na Neon e cole a string no .env.local.");
  process.exit(1);
}

const arquivo = join(process.cwd(), "data", "cofre.db");
if (!existsSync(arquivo)) {
  console.log("Não há data/cofre.db — nada a migrar.");
  process.exit(0);
}

const lite = new DatabaseSync(arquivo);
const pg = neon(process.env.DATABASE_URL);

/** Tabelas que existem no SQLite; as ausentes são puladas em silêncio. */
const existe = (t) =>
  lite.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name=?`).get(t) !== undefined;

const ler = (t) => (existe(t) ? lite.prepare(`SELECT * FROM ${t}`).all() : []);

const nulo = (v) => (v === undefined ? null : v);
const bool = (v) => v === 1 || v === true;
const data = (v) => (v ? new Date(v).toISOString() : null);

let total = 0;
const conta = (nome, n) => {
  console.log(`  ${nome.padEnd(22)} ${n}`);
  total += n;
};

console.log("Migrando data/cofre.db → Postgres\n");

// ---- hooks -------------------------------------------------------------
let n = 0;
for (const h of ler("hooks")) {
  await pg`
    INSERT INTO hooks (id, hook_original, hook_templatizado, porque_funciona,
      pilar, gatilho, base_evidencias, criador, url, views, likes, comentarios,
      saves, compartilhamentos, legenda, transcricao, thumbnail_url,
      publicado_em, criado_em)
    VALUES (${h.id}, ${h.hook_original}, ${h.hook_templatizado},
      ${h.porque_funciona}, ${h.pilar}, ${h.gatilho}, ${h.base_evidencias},
      ${h.criador}, ${h.url}, ${nulo(h.views)}, ${nulo(h.likes)},
      ${nulo(h.comentarios)}, ${nulo(h.saves)}, ${nulo(h.compartilhamentos)},
      ${h.legenda ?? ""}, ${h.transcricao ?? ""}, ${nulo(h.thumbnail_url)},
      ${nulo(h.publicado_em)}, ${data(h.criado_em) ?? new Date().toISOString()})
    ON CONFLICT (id) DO NOTHING`;
  n++;
}
conta("ganchos", n);

// ---- métricas do Instagram --------------------------------------------
n = 0;
for (const p of ler("ig_posts")) {
  await pg`
    INSERT INTO ig_posts (id, publicado_em, tipo, legenda, permalink, views,
      saves, shares, comentarios, interacoes, watch_time_ms, sincronizado_em)
    VALUES (${p.id}, ${data(p.publicado_em)}, ${p.tipo}, ${p.legenda ?? ""},
      ${p.permalink ?? ""}, ${p.views}, ${p.saves}, ${p.shares},
      ${p.comentarios}, ${p.interacoes}, ${nulo(p.watch_time_ms)},
      ${data(p.sincronizado_em) ?? new Date().toISOString()})
    ON CONFLICT (id) DO NOTHING`;
  n++;
}
conta("posts do IG", n);

n = 0;
for (const d of ler("ig_diario")) {
  await pg`
    INSERT INTO ig_diario (dia, views, likes, saves, shares, comentarios,
      contas_engajadas, respostas_story, sincronizado_em)
    VALUES (${d.dia}, ${d.views}, ${d.likes}, ${d.saves}, ${d.shares},
      ${d.comentarios}, ${d.contas_engajadas}, ${d.respostas_story},
      ${data(d.sincronizado_em) ?? new Date().toISOString()})
    ON CONFLICT (dia) DO NOTHING`;
  n++;
}
conta("dias de métrica", n);

// ---- concorrentes ------------------------------------------------------
n = 0;
for (const c of ler("criadores")) {
  await pg`
    INSERT INTO criadores (handle, seguidores, nome, adicionado_em, varrido_em)
    VALUES (${c.handle}, ${nulo(c.seguidores)}, ${c.nome ?? ""},
      ${data(c.adicionado_em) ?? new Date().toISOString()}, ${data(c.varrido_em)})
    ON CONFLICT (handle) DO NOTHING`;
  n++;
}
conta("criadores", n);

n = 0;
for (const r of ler("reels_rivais")) {
  await pg`
    INSERT INTO reels_rivais (url, handle, legenda, views, likes, comentarios,
      thumbnail_url, publicado_em, visto_em, no_cofre)
    VALUES (${r.url}, ${r.handle}, ${r.legenda ?? ""}, ${r.views}, ${r.likes},
      ${r.comentarios}, ${nulo(r.thumbnail_url)}, ${data(r.publicado_em)},
      ${data(r.visto_em) ?? new Date().toISOString()}, ${bool(r.no_cofre)})
    ON CONFLICT (url) DO NOTHING`;
  n++;
}
conta("reels de rivais", n);

// ---- agendamentos ------------------------------------------------------
n = 0;
for (const a of ler("agendamentos")) {
  await pg`
    INSERT INTO agendamentos (id, hook_id, titulo, legenda, roteiro, formato,
      video_url, quando, criado_em)
    VALUES (${a.id}, ${nulo(a.hook_id)}, ${a.titulo}, ${a.legenda ?? ""},
      ${a.roteiro ?? ""}, ${a.formato ?? "REEL"}, ${a.video_url ?? ""},
      ${data(a.quando)}, ${data(a.criado_em) ?? new Date().toISOString()})
    ON CONFLICT (id) DO NOTHING`;
  n++;
}
conta("agendamentos", n);

n = 0;
for (const d of ler("agendamento_destinos")) {
  await pg`
    INSERT INTO agendamento_destinos (id, agendamento_id, plataforma, status,
      legenda, publicado_em, link, erro)
    VALUES (${d.id}, ${d.agendamento_id}, ${d.plataforma}, ${d.status},
      ${d.legenda ?? ""}, ${data(d.publicado_em)}, ${nulo(d.link)}, ${nulo(d.erro)})
    ON CONFLICT (id) DO NOTHING`;
  n++;
}
conta("destinos", n);

// ---- radar -------------------------------------------------------------
n = 0;
for (const a of ler("radar_artigos")) {
  await pg`
    INSERT INTO radar_artigos (pmid, titulo, abstract, revista, publicado_em,
      doi, autores, tag, nota, tema_cruzado, visto_em, lido)
    VALUES (${a.pmid}, ${a.titulo}, ${a.abstract ?? ""}, ${a.revista ?? ""},
      ${a.publicado_em ?? ""}, ${a.doi ?? ""}, ${a.autores ?? ""}, ${a.tag},
      ${a.nota ?? ""}, ${a.tema_cruzado ?? ""},
      ${data(a.visto_em) ?? new Date().toISOString()}, ${bool(a.lido)})
    ON CONFLICT (pmid) DO NOTHING`;
  n++;
}
conta("artigos do radar", n);

n = 0;
for (const c of ler("radar_config")) {
  await pg`
    INSERT INTO radar_config (chave, valor) VALUES (${c.chave}, ${c.valor})
    ON CONFLICT (chave) DO NOTHING`;
  n++;
}
conta("config do radar", n);

console.log(`\n${total} registros migrados.`);
console.log("O arquivo data/cofre.db continua intacto — apague só depois de conferir o painel.");
