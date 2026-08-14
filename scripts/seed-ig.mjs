// Snapshot real da conta @luizvcoach, puxado da Windsor.ai em 13/08/2026.
// Serve para o painel abrir com dado verdadeiro sem depender de WINDSOR_API_KEY.
// Rode com: node scripts/seed-ig.mjs
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const dir = join(process.cwd(), "data");
mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(join(dir, "cofre.db"));

db.exec(`
  CREATE TABLE IF NOT EXISTS ig_posts (
    id TEXT PRIMARY KEY, publicado_em TEXT NOT NULL, tipo TEXT NOT NULL,
    legenda TEXT NOT NULL DEFAULT '', permalink TEXT NOT NULL DEFAULT '',
    views INTEGER NOT NULL DEFAULT 0, saves INTEGER NOT NULL DEFAULT 0,
    shares INTEGER NOT NULL DEFAULT 0, comentarios INTEGER NOT NULL DEFAULT 0,
    interacoes INTEGER NOT NULL DEFAULT 0, watch_time_ms INTEGER,
    sincronizado_em TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS ig_diario (
    dia TEXT PRIMARY KEY, views INTEGER NOT NULL DEFAULT 0,
    likes INTEGER NOT NULL DEFAULT 0, saves INTEGER NOT NULL DEFAULT 0,
    shares INTEGER NOT NULL DEFAULT 0, comentarios INTEGER NOT NULL DEFAULT 0,
    contas_engajadas INTEGER NOT NULL DEFAULT 0,
    respostas_story INTEGER NOT NULL DEFAULT 0, sincronizado_em TEXT NOT NULL
  );
`);

// [data, views, saves, shares, interacoes, watchMs, legenda]
const posts = [
  ["2026-07-14T22:03:32Z",  760, 0, 0, 22,  5673, "Onde direcionar o halter no búlgaro? Isso tem tanta diferença assim?"],
  ["2026-07-15T23:03:50Z",  810, 0, 3, 50,  9765, "DESCOLAR O QUADRIL NA MESA FLEXORA, PODE? Esse é apenas mais um MITO propagado nas academias."],
  ["2026-07-16T18:47:38Z", 1111, 0, 0, 24,  5622, "O fim do chutinho de porco e a verdade sobre a amplitude no Leg Press."],
  ["2026-07-17T20:14:15Z",  705, 1, 0, 17,  4456, "Agachamento livre x agachamento na barra guiada: o que muda pro seu quadríceps."],
  ["2026-07-18T17:51:16Z", 1579, 3, 1, 44,  6429, "A ILUSÃO DO AUMENTO DE PESO. O mito de que a única forma de progredir é subir a carga."],
  ["2026-07-19T11:18:15Z", 1060, 0, 0, 45,  6396, "Você faz stiff ou levantamento terra romeno? Não é a mesma coisa."],
  ["2026-07-20T18:36:56Z", 2088, 2, 0, 38,  7534, "Quem foi o imbecil que falou que mulher não deve treinar bíceps e tríceps?"],
  ["2026-07-21T18:30:27Z", 1095, 2, 2, 56, 10324, "Cadência lenta gera mais hipertrofia? O que a literatura realmente mostra."],
  ["2026-07-22T21:29:19Z",  668, 0, 0, 33,  8513, "Pausa no fundo do agachamento: pra que serve de verdade."],
  ["2026-07-23T19:22:45Z",  828, 0, 2, 37,  9572, "Sua panturrilha não cresce por causa da genética? Calma."],
  ["2026-07-24T15:43:34Z",  680, 0, 1, 16,  7315, "Aquecimento específico: quantas séries antes da série valendo."],
  ["2026-07-28T18:30:40Z",  833, 0, 0, 27,  6595, "Elevação pélvica x agachamento: qual recruta mais glúteo máximo."],
  ["2026-07-29T19:38:59Z",  770, 1, 1, 31,  9103, "Treinar até a falha em todas as séries é necessário?"],
  ["2026-07-30T19:54:04Z",  759, 0, 1, 47, 11904, "O MITO DO AGACHAMENTO COMPLETO. Você já escutou muitas vezes na academia."],
  ["2026-07-31T23:04:32Z", 2156, 2, 2, 50,  8564, "Cardio em jejum queima músculo? MITO. O corpo não funciona em janelas isoladas."],
  ["2026-08-03T17:55:37Z", 1010, 0, 6, 71, 15975, "Fazer só Stiff está deixando o seu posterior de coxa pela metade — e a ciência explica."],
  ["2026-08-04T18:03:21Z",  747, 0, 0, 34,  8395, "Amplitude parcial no final da série: desperdício ou estímulo extra?"],
  ["2026-08-05T20:39:19Z", 2087, 2, 1, 30,  9519, "Descanso de 1 minuto entre séries está sabotando seu ganho de força."],
  ["2026-08-06T19:43:57Z",  965, 7, 0, 29,  8329, "Como montar a progressão de carga da sua semana em 3 passos."],
  ["2026-08-07T12:39:15Z",  759, 1, 2, 39,  4669, "Puxada aberta x puxada supinada: o que muda no dorsal."],
];

// [dia, views, likes, saves, shares, comentarios, contasEngajadas, respostasStory]
const diario = [
  ["2026-07-14",2015,41,1,1,3,27,0],   ["2026-07-15",2373,55,0,4,5,32,7],
  ["2026-07-16",2863,41,1,1,1,30,2],   ["2026-07-17",3595,73,0,1,0,41,10],
  ["2026-07-18",2586,80,0,4,1,34,1],   ["2026-07-19",3267,96,4,1,2,69,10],
  ["2026-07-20",3867,95,1,1,3,48,8],   ["2026-07-21",3612,84,4,2,3,49,3],
  ["2026-07-22",5963,220,6,24,5,178,3],["2026-07-23",4496,120,2,17,7,99,2],
  ["2026-07-24",3521,47,0,5,1,33,1],   ["2026-07-25",1861,40,0,2,1,19,0],
  ["2026-07-26",1226,21,0,3,0,17,2],   ["2026-07-27",1307,38,0,1,0,21,1],
  ["2026-07-28",3424,76,0,4,2,38,4],   ["2026-07-29",3300,63,0,1,3,28,3],
  ["2026-07-30",1626,76,0,1,4,51,0],   ["2026-07-31",3369,79,1,4,2,40,6],
  ["2026-08-01",2240,33,1,1,4,34,2],   ["2026-08-02", 929,31,0,4,0,27,5],
  ["2026-08-03",2298,104,0,1,5,64,4],  ["2026-08-04",4975,172,0,8,5,117,5],
  ["2026-08-05",4313,88,1,5,2,55,8],   ["2026-08-06",3264,59,7,3,3,47,2],
  ["2026-08-07",2220,68,5,3,0,44,5],   ["2026-08-08",2660,72,0,3,2,70,0],
  ["2026-08-09", 985,10,1,0,0,10,1],   ["2026-08-10",1010,29,0,0,0,18,0],
  ["2026-08-11",1141,23,1,1,0,18,0],   ["2026-08-12",1085,28,1,1,0,10,2],
];

const agora = new Date().toISOString();

const insPost = db.prepare(
  `INSERT INTO ig_posts (id, publicado_em, tipo, legenda, permalink, views, saves,
     shares, comentarios, interacoes, watch_time_ms, sincronizado_em)
   VALUES (?,?,'REELS',?,'',?,?,?,0,?,?,?)
   ON CONFLICT(id) DO UPDATE SET views=excluded.views, saves=excluded.saves,
     shares=excluded.shares, interacoes=excluded.interacoes,
     watch_time_ms=excluded.watch_time_ms, legenda=excluded.legenda,
     sincronizado_em=excluded.sincronizado_em`,
);

for (const [data, views, saves, shares, inter, watch, legenda] of posts) {
  insPost.run(`reel-${data.slice(0, 10)}`, data, legenda, views, saves, shares, inter, watch, agora);
}

const insDia = db.prepare(
  `INSERT INTO ig_diario (dia, views, likes, saves, shares, comentarios,
     contas_engajadas, respostas_story, sincronizado_em)
   VALUES (?,?,?,?,?,?,?,?,?)
   ON CONFLICT(dia) DO UPDATE SET views=excluded.views, likes=excluded.likes,
     saves=excluded.saves, shares=excluded.shares, comentarios=excluded.comentarios,
     contas_engajadas=excluded.contas_engajadas,
     respostas_story=excluded.respostas_story, sincronizado_em=excluded.sincronizado_em`,
);

for (const d of diario) insDia.run(...d, agora);

console.log(`Snapshot gravado: ${posts.length} reels, ${diario.length} dias.`);
