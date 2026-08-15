import { neon } from "@neondatabase/serverless";

/**
 * Cliente Postgres para ambiente serverless.
 *
 * O driver da Neon fala HTTP, não TCP. Isso importa aqui: cada invocação de
 * function é um processo novo, e um pool TCP tradicional abriria uma conexão
 * por invocação até estourar o limite do banco. Com HTTP não há pool para
 * vazar.
 *
 * Substituiu o `node:sqlite`, que não sobrevive a serverless — o filesystem é
 * efêmero e o arquivo do banco sumiria a cada cold start.
 */

/**
 * O driver tipa o retorno como união de três formatos, porque `arrayMode` e
 * `fullResults` são configuráveis. Não usamos nenhuma das duas opções, então o
 * retorno real é sempre uma lista de linhas. Estreitar aqui, num ponto só,
 * evita espalhar cast por todos os módulos de dados.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Consulta = (
  strings: TemplateStringsArray,
  ...valores: unknown[]
) => Promise<Record<string, any>[]>;
/* eslint-enable @typescript-eslint/no-explicit-any */

let cliente: Consulta | null = null;

export function sql(): Consulta {
  if (cliente) return cliente;

  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL não configurada. Crie um banco na Neon (neon.tech, plano " +
        "gratuito serve) e cole a connection string no .env.local ou nas " +
        "variáveis de ambiente do Netlify.",
    );
  }

  cliente = neon(url) as unknown as Consulta;
  return cliente;
}

/**
 * Cria o schema se não existir.
 *
 * Idempotente de ponta a ponta: roda no primeiro acesso de cada deploy sem
 * precisar de uma etapa de migração separada. Para um painel de um usuário
 * isso vale mais do que uma ferramenta de migração — menos peça para manter.
 */
let pronto = false;

export async function garantirSchema() {
  if (pronto) return;
  const db = sql() as unknown as (
    strings: TemplateStringsArray,
    ...valores: unknown[]
  ) => Promise<unknown>;

  await db`
    CREATE TABLE IF NOT EXISTS hooks (
      id                 TEXT PRIMARY KEY,
      hook_original      TEXT NOT NULL,
      hook_templatizado  TEXT NOT NULL,
      porque_funciona    TEXT NOT NULL DEFAULT '',
      pilar              TEXT NOT NULL,
      gatilho            TEXT NOT NULL,
      base_evidencias    TEXT NOT NULL DEFAULT '',
      criador            TEXT NOT NULL DEFAULT '',
      url                TEXT NOT NULL UNIQUE,
      views              INTEGER,
      likes              INTEGER,
      comentarios        INTEGER,
      saves              INTEGER,
      compartilhamentos  INTEGER,
      legenda            TEXT NOT NULL DEFAULT '',
      transcricao        TEXT NOT NULL DEFAULT '',
      thumbnail_url      TEXT,
      publicado_em       TEXT,
      criado_em          TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;

  await db`
    CREATE TABLE IF NOT EXISTS ig_posts (
      id              TEXT PRIMARY KEY,
      publicado_em    TIMESTAMPTZ NOT NULL,
      tipo            TEXT NOT NULL,
      legenda         TEXT NOT NULL DEFAULT '',
      permalink       TEXT NOT NULL DEFAULT '',
      views           INTEGER NOT NULL DEFAULT 0,
      saves           INTEGER NOT NULL DEFAULT 0,
      shares          INTEGER NOT NULL DEFAULT 0,
      comentarios     INTEGER NOT NULL DEFAULT 0,
      interacoes      INTEGER NOT NULL DEFAULT 0,
      watch_time_ms   INTEGER,
      sincronizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;

  await db`
    CREATE TABLE IF NOT EXISTS ig_diario (
      dia               DATE PRIMARY KEY,
      views             INTEGER NOT NULL DEFAULT 0,
      likes             INTEGER NOT NULL DEFAULT 0,
      saves             INTEGER NOT NULL DEFAULT 0,
      shares            INTEGER NOT NULL DEFAULT 0,
      comentarios       INTEGER NOT NULL DEFAULT 0,
      contas_engajadas  INTEGER NOT NULL DEFAULT 0,
      respostas_story   INTEGER NOT NULL DEFAULT 0,
      sincronizado_em   TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;

  await db`
    CREATE TABLE IF NOT EXISTS criadores (
      handle         TEXT PRIMARY KEY,
      seguidores     INTEGER,
      nome           TEXT NOT NULL DEFAULT '',
      adicionado_em  TIMESTAMPTZ NOT NULL DEFAULT now(),
      varrido_em     TIMESTAMPTZ
    )`;

  await db`
    CREATE TABLE IF NOT EXISTS reels_rivais (
      url            TEXT PRIMARY KEY,
      handle         TEXT NOT NULL REFERENCES criadores(handle) ON DELETE CASCADE,
      legenda        TEXT NOT NULL DEFAULT '',
      views          INTEGER NOT NULL DEFAULT 0,
      likes          INTEGER NOT NULL DEFAULT 0,
      comentarios    INTEGER NOT NULL DEFAULT 0,
      thumbnail_url  TEXT,
      publicado_em   TIMESTAMPTZ,
      visto_em       TIMESTAMPTZ NOT NULL DEFAULT now(),
      no_cofre       BOOLEAN NOT NULL DEFAULT false
    )`;

  /**
   * Histórico das duas métricas que a varredura sobrescrevia.
   *
   * A chave é (entidade, dia), não um id serial: rodar a varredura duas vezes
   * no mesmo dia atualiza o ponto em vez de duplicar, e a série continua com
   * um ponto por dia. Sem isso não existe "cresceu quanto" nem "subiu quanto"
   * — só o valor de agora, que o próximo domingo apaga.
   */
  await db`
    CREATE TABLE IF NOT EXISTS criadores_historico (
      handle      TEXT NOT NULL REFERENCES criadores(handle) ON DELETE CASCADE,
      dia         DATE NOT NULL,
      seguidores  INTEGER,
      PRIMARY KEY (handle, dia)
    )`;

  await db`
    CREATE TABLE IF NOT EXISTS reels_rivais_historico (
      url          TEXT NOT NULL REFERENCES reels_rivais(url) ON DELETE CASCADE,
      dia          DATE NOT NULL,
      views        INTEGER NOT NULL DEFAULT 0,
      likes        INTEGER NOT NULL DEFAULT 0,
      comentarios  INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (url, dia)
    )`;

  // Anotação e tags manuais por reel (classificação sem LLM — a marcação é
  // sua, feita na própria lista).
  await db`ALTER TABLE reels_rivais ADD COLUMN IF NOT EXISTS nota TEXT NOT NULL DEFAULT ''`;
  await db`ALTER TABLE reels_rivais ADD COLUMN IF NOT EXISTS tags TEXT NOT NULL DEFAULT ''`;

  await db`
    CREATE TABLE IF NOT EXISTS agendamentos (
      id         TEXT PRIMARY KEY,
      hook_id    TEXT,
      titulo     TEXT NOT NULL,
      legenda    TEXT NOT NULL DEFAULT '',
      roteiro    TEXT NOT NULL DEFAULT '',
      formato    TEXT NOT NULL DEFAULT 'REEL',
      video_url  TEXT NOT NULL DEFAULT '',
      quando     TIMESTAMPTZ NOT NULL,
      criado_em  TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;

  await db`
    CREATE TABLE IF NOT EXISTS agendamento_destinos (
      id              TEXT PRIMARY KEY,
      agendamento_id  TEXT NOT NULL REFERENCES agendamentos(id) ON DELETE CASCADE,
      plataforma      TEXT NOT NULL,
      status          TEXT NOT NULL DEFAULT 'agendado',
      legenda         TEXT NOT NULL DEFAULT '',
      publicado_em    TIMESTAMPTZ,
      link            TEXT,
      erro            TEXT,
      UNIQUE (agendamento_id, plataforma)
    )`;

  await db`
    CREATE TABLE IF NOT EXISTS radar_artigos (
      pmid          TEXT PRIMARY KEY,
      titulo        TEXT NOT NULL,
      abstract      TEXT NOT NULL DEFAULT '',
      revista       TEXT NOT NULL DEFAULT '',
      publicado_em  TEXT NOT NULL DEFAULT '',
      doi           TEXT NOT NULL DEFAULT '',
      url           TEXT NOT NULL DEFAULT '',
      autores       TEXT NOT NULL DEFAULT '',
      tag           TEXT NOT NULL,
      nota          TEXT NOT NULL DEFAULT '',
      tema_cruzado  TEXT NOT NULL DEFAULT '',
      visto_em      TIMESTAMPTZ NOT NULL DEFAULT now(),
      lido          BOOLEAN NOT NULL DEFAULT false
    )`;

  // Coluna nova em cima de bancos já existentes (o CREATE TABLE acima só
  // roda numa tabela que ainda não existe).
  await db`ALTER TABLE radar_artigos ADD COLUMN IF NOT EXISTS url TEXT NOT NULL DEFAULT ''`;

  await db`
    CREATE TABLE IF NOT EXISTS radar_config (
      chave  TEXT PRIMARY KEY,
      valor  TEXT NOT NULL
    )`;

  await db`CREATE INDEX IF NOT EXISTS idx_hooks_views ON hooks(views DESC)`;
  await db`CREATE INDEX IF NOT EXISTS idx_posts_data ON ig_posts(publicado_em DESC)`;
  await db`CREATE INDEX IF NOT EXISTS idx_rivais_views ON reels_rivais(views DESC)`;
  await db`CREATE INDEX IF NOT EXISTS idx_ag_quando ON agendamentos(quando)`;
  await db`CREATE INDEX IF NOT EXISTS idx_radar_visto ON radar_artigos(visto_em DESC)`;
  await db`CREATE INDEX IF NOT EXISTS idx_hist_criador ON criadores_historico(handle, dia DESC)`;
  await db`CREATE INDEX IF NOT EXISTS idx_hist_reel ON reels_rivais_historico(url, dia DESC)`;

  pronto = true;
}
