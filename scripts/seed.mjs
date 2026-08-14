// Semeia o cofre com um gancho real, para verificar o caminho de escrita/leitura
// sem gastar Apify nem Claude. Rode com: node scripts/seed.mjs
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const dir = join(process.cwd(), "data");
mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(join(dir, "cofre.db"));

db.exec(`
  CREATE TABLE IF NOT EXISTS hooks (
    id TEXT PRIMARY KEY, hook_original TEXT NOT NULL, hook_templatizado TEXT NOT NULL,
    porque_funciona TEXT NOT NULL, pilar TEXT NOT NULL, gatilho TEXT NOT NULL,
    base_evidencias TEXT NOT NULL DEFAULT '', criador TEXT NOT NULL, url TEXT NOT NULL UNIQUE,
    views INTEGER, likes INTEGER, comentarios INTEGER, saves INTEGER, compartilhamentos INTEGER,
    legenda TEXT NOT NULL DEFAULT '', transcricao TEXT NOT NULL DEFAULT '',
    thumbnail_url TEXT, publicado_em TEXT, criado_em TEXT NOT NULL
  );
`);

const exemplos = [
  {
    hook: "Descolar o quadril na mesa flexora, pode?",
    template: "[GESTO ESPECÍFICO] no [EQUIPAMENTO], pode?",
    porque: "Nomeia um gesto que ela reconhece em si mesma naquele segundo, e só responde depois.",
    pilar: "Mitos de Treino",
    gatilho: "Quebra de Expectativa",
    url: "https://www.instagram.com/reel/seed-mesa-flexora",
    views: 1787, likes: 120, coment: 8,
  },
  {
    hook: "Existe uma dúvida muito grande: onde direcionar o halter para o búlgaro?",
    template: "Existe uma dúvida muito grande: [DÚVIDA REAL]? Mas afinal, isso muda alguma coisa?",
    porque: "Valida a dúvida antes de responder. Ninguém se sente burro por ter perguntado.",
    pilar: "Biomecânica",
    gatilho: "Curiosidade",
    url: "https://www.instagram.com/reel/seed-bulgaro",
    views: 1833, likes: 143, coment: 12,
  },
  {
    hook: "Quem foi o imbecil que falou que mulher não deve treinar bíceps e tríceps?",
    template: "Quem foi que falou que mulher não deve [PRÁTICA NEGADA]?",
    porque: "Indignação em nome dela, contra um terceiro sem rosto. Fica do lado dela, não contra.",
    pilar: "Hipertrofia Feminina",
    gatilho: "Inimigo Comum",
    url: "https://www.instagram.com/reel/seed-biceps",
    views: 1460, likes: 98, coment: 21,
  },
];

const insert = db.prepare(
  `INSERT OR IGNORE INTO hooks (id, hook_original, hook_templatizado, porque_funciona,
     pilar, gatilho, base_evidencias, criador, url, views, likes, comentarios, saves,
     compartilhamentos, legenda, transcricao, thumbnail_url, publicado_em, criado_em)
   VALUES (?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, NULL, NULL, '', '', NULL, ?, ?)`,
);

for (const e of exemplos) {
  insert.run(
    randomUUID(), e.hook, e.template, e.porque, e.pilar, e.gatilho,
    "@luizvcoach", e.url, e.views, e.likes, e.coment,
    "2026-08-01T12:00:00.000Z", new Date().toISOString(),
  );
}

const total = db.prepare("SELECT COUNT(*) AS n FROM hooks").get();
console.log(`Cofre semeado. Total de ganchos: ${total.n}`);
