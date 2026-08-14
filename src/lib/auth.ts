/**
 * Autenticação do painel.
 *
 * Um usuário só, então nada de provedor de identidade: senha em variável de
 * ambiente e um cookie assinado. O que NÃO pode faltar é a assinatura — sem
 * ela, qualquer um forja o cookie e o painel publica no Instagram de quem
 * souber o endereço.
 *
 * Web Crypto em vez de node:crypto porque isto roda no middleware, que é Edge
 * runtime e não tem os módulos do Node.
 */

const COOKIE = "lv_sessao";
const DURACAO_S = 60 * 60 * 24 * 30; // 30 dias

function segredo(): string {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) {
    throw new Error(
      "AUTH_SECRET ausente ou curto demais (mínimo 32 caracteres). " +
        "Gere um com: node -e \"console.log(crypto.randomUUID()+crypto.randomUUID())\"",
    );
  }
  return s;
}

const enc = new TextEncoder();

async function chave(): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    enc.encode(segredo()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

const base64url = (b: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

/** Token = "expiraEm.assinatura". Não carrega dado, só validade. */
export async function criarToken(): Promise<string> {
  const expira = Date.now() + DURACAO_S * 1000;
  const corpo = String(expira);
  const assinatura = await crypto.subtle.sign("HMAC", await chave(), enc.encode(corpo));
  return `${corpo}.${base64url(assinatura)}`;
}

export async function tokenValido(token: string | undefined): Promise<boolean> {
  if (!token) return false;

  const [corpo, assinatura] = token.split(".");
  if (!corpo || !assinatura) return false;

  const expira = Number(corpo);
  if (!Number.isFinite(expira) || Date.now() > expira) return false;

  // Recalcula e compara em vez de decodificar: comparar strings de base64url
  // gerado pelo mesmo caminho evita depender de comparação de bytes crua.
  const esperado = base64url(
    await crypto.subtle.sign("HMAC", await chave(), enc.encode(corpo)),
  );

  // Comparação de tempo constante — evita descobrir a assinatura byte a byte.
  if (esperado.length !== assinatura.length) return false;
  let diferenca = 0;
  for (let i = 0; i < esperado.length; i++) {
    diferenca |= esperado.charCodeAt(i) ^ assinatura.charCodeAt(i);
  }
  return diferenca === 0;
}

export async function senhaConfere(tentativa: string): Promise<boolean> {
  const esperada = process.env.PAINEL_SENHA;
  if (!esperada) {
    throw new Error(
      "PAINEL_SENHA não configurada. Sem ela o painel ficaria aberto na internet.",
    );
  }
  if (tentativa.length !== esperada.length) return false;

  let diferenca = 0;
  for (let i = 0; i < esperada.length; i++) {
    diferenca |= esperada.charCodeAt(i) ^ tentativa.charCodeAt(i);
  }
  return diferenca === 0;
}

/** Usado pelas Netlify Scheduled Functions para chamar rotas internas sem cookie de sessão. */
export function cronConfere(tentativa: string | null): boolean {
  const esperado = process.env.CRON_SECRET;
  if (!esperado || !tentativa) return false;
  if (tentativa.length !== esperado.length) return false;

  let diferenca = 0;
  for (let i = 0; i < esperado.length; i++) {
    diferenca |= esperado.charCodeAt(i) ^ tentativa.charCodeAt(i);
  }
  return diferenca === 0;
}

export const NOME_COOKIE = COOKIE;
export const DURACAO_COOKIE_S = DURACAO_S;
