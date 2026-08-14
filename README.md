# Hook Vault — LV COACH

Cofre de ganchos. Você cola o link de um Reel; a aplicação raspa as métricas via
Apify, usa Claude para extrair o gancho e reduzi-lo a um molde reutilizável, e
guarda tudo num SQLite local. O botão **Usar Este** dispara o `/script`, que
adapta o molde para a sala de musculação e devolve roteiro, legenda, primeiro
comentário e CTA.

**Stack:** Next.js 15 (App Router) · Tailwind v4 · shadcn/ui · TypeScript · SQLite

---

## Antes de rodar — leia isto

Duas coisas da especificação original não são entregáveis como pedidas. Estão
implementadas do jeito que dá, com o limite explícito no código:

| Pedido | Situação |
|---|---|
| **Saves e compartilhamentos de reels de terceiros** | **Não existem publicamente.** O Instagram só expõe essas métricas ao dono da conta, via Graph API. Os campos gravam `null` e a UI mostra `—`. Nenhum scraper resolve — não é limitação do Apify. |
| **Áudio transcrito** | O `apify/instagram-scraper` devolve metadados e a URL do vídeo, mas **não transcreve fala**. Hoje a legenda é usada como texto-base. O ponto de extensão é `transcreverAudio()` em `src/lib/apify.ts` — plugue Whisper, Deepgram ou AssemblyAI ali. |

**Sobre raspagem:** o Apify opera a coleta e você contrata o serviço. Raspar
perfis de terceiros vai contra os termos do Instagram e o risco de bloqueio
recai sobre a conta que faz as requisições — não sobre este código. Decisão sua;
está registrada aqui para não virar surpresa.

---

## Setup

Três passos. Não há banco para provisionar nem conta de terceiro para conectar
além do Apify.

### 1. Dependências

```bash
npm install
```

Requer **Node 22.5+** — o cofre usa o módulo `node:sqlite`, embutido no runtime.
Sem pacote nativo, sem build tools no Windows.

### 2. Componentes shadcn/ui

O código importa de `@/components/ui/*`. Gere-os:

```bash
npx shadcn@latest add button card badge input textarea dialog
```

### 3. Chaves

```bash
cp .env.example .env.local
```

- `ANTHROPIC_API_KEY` — console.anthropic.com
- `APIFY_TOKEN` — Apify → Settings → Integrations

### Rodar

```bash
npm run dev
```

O arquivo `data/cofre.db` é criado sozinho no primeiro acesso.

---

## Arquitetura

```
Cola URL
   │
   ▼
POST /api/reels/ingest
   │  1. jaExiste()          → 409 se já está no cofre (não paga Apify de novo)
   │  2. rasparReel()        → Apify, métricas normalizadas
   │  3. classificarHook()   → Claude com structured output (schema Zod)
   │  4. salvarHook()        → SQLite
   ▼
page.tsx  →  listarHooks()  →  grid de cards
   │
   │  [Usar Este]
   ▼
POST /api/script  →  gerarScript()  →  stream text/plain  →  dialog
```

### Decisões que valem saber

**SQLite embutido, não serviço externo.** O cofre inteiro é `data/cofre.db` —
um arquivo comum, que dá para copiar, fazer backup ou abrir em qualquer cliente
SQLite. A primeira versão usava Notion e foi abandonada: exigia uma terceira
chave de API, 16 propriedades criadas à mão, o passo de compartilhar o database
com a integração (o erro de setup mais comum) e mapeamento por **nome** de
coluna — renomear "Views" no Notion quebrava o app em silêncio.

**Structured output, não parse de texto.** `classificarHook` usa
`client.messages.parse()` com `zodOutputFormat(ClassificacaoSchema)`. O schema
em `src/lib/types.ts` é o contrato: pilar e gatilho não podem sair fora do enum,
e não há regex tentando adivinhar JSON no meio de prosa.

**Streaming no `/script`.** Roteiro completo passa fácil de 2.000 tokens. Sem
stream a pessoa olha tela parada por meio minuto.

**Erro de stream vira texto, não conexão morta.** Quando o `/script` já enviou
os headers 200 e a chamada à Claude falha, não há mais status de erro para
devolver. Em vez de matar a conexão, a causa é escrita no corpo — quem lê vê
"a chave da Anthropic é inválida" em vez de uma tela vazia.

**Deduplicação antes da raspagem.** Cada ingestão custa uma execução de Apify
mais uma chamada de Claude. `jaExiste()` roda primeiro.

**A voz da marca vive em um lugar só.** `VOZ_LV_COACH` em `src/lib/claude.ts`
entra nas duas chamadas. Mudou o tom? Muda ali e vale para tudo.

**Trava clínica embutida no prompt.** A voz proíbe posicionar treino como
tratamento, sugerir diagnóstico ou prometer resultado clínico — necessário
porque o nicho encosta em SOP, lipedema e assoalho pélvico, e quem publica é
profissional de educação física, não médico.

---

## Custo por reel

| Etapa | Ordem de grandeza |
|---|---|
| Apify (1 post) | fração de centavo de dólar |
| Claude — classificação | ~1.500 tokens de entrada, ~400 de saída |
| Claude — `/script` | ~1.000 de entrada, ~1.500 de saída |
| SQLite | zero |

Modelo: `claude-opus-5` ($5/MTok entrada, $25/MTok saída). Se o volume subir e o
custo incomodar, `claude-sonnet-5` na classificação resolve bem — é uma tarefa
de extração, não de julgamento fino. Mantenha Opus no `/script`, que é onde a
qualidade da escrita aparece.

---

## Varredura de concorrentes (domingo 06:00)

O Next.js não tem agendador. `scripts/varrer-concorrentes.mjs` chama a mesma
rota que o botão "Varrer agora" — um caminho só, para os dois não divergirem.
O painel precisa estar de pé (`npm run start`).

Registrar no Agendador de Tarefas do Windows, em PowerShell **como
administrador** (ajuste o caminho do Node se necessário):

```powershell
$acao = New-ScheduledTaskAction -Execute "C:\Program Files\nodejs\node.exe" -Argument "scripts\varrer-concorrentes.mjs" -WorkingDirectory "C:\Users\larys\lv-coach-painel"
$gatilho = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At 06:00
Register-ScheduledTask -TaskName "LVCoach-VarrerConcorrentes" -Action $acao -Trigger $gatilho -Description "Raspa o top 5 de cada criador monitorado"
```

Testar sem esperar domingo:

```bash
node scripts/varrer-concorrentes.mjs
```

**Custo:** uma execução de Apify por criador, por varredura. Com 8 criadores são
8 execuções por semana. A deduplicação é por URL — reels já vistos atualizam as
métricas em vez de duplicar.

### O que o rastreador não faz

| Pedido | Por quê |
|---|---|
| Ler as contas que você já segue | O Instagram não expõe a lista de seguindo. Você cadastra os @ na tela. |
| Transcrever o áudio | O ator do Apify entrega metadados, não fala. Precisa de um provedor de speech-to-text. |
| Extrair o texto na tela | Exigiria OCR sobre frames do vídeo — outro pipeline inteiro. |

O gancho exibido vem da **primeira frase da legenda**, que na prática costuma
repetir o que é falado nos primeiros segundos. É aproximação, e a tela diz isso.

## Radar de evidências (Em Alta) — digest das 12h30

Busca no PubMed via E-utilities do NCBI — **pública e gratuita, sem chave**.
Cada artigo novo vai para a Claude, que lê o abstract e aplica uma tag:

| Tag | Quando |
|---|---|
| **Potencial de hook** | Contraria uma crença corrente de academia |
| **Aplicação em sala** | Correção prática de execução, carga, volume ou frequência |
| **Flashcard Anki** | Anatomia descritiva, origem/inserção, cinesiologia de fundo |
| **Pular** | Fora do escopo — com o motivo do descarte escrito |

O descarte automático mora no prompt: modelo animal, protocolo sem resultados,
hipertrofia **cardíaca**, validação de instrumento, reabilitação fora do nicho e
desfecho só de laboratório. **Condições de saúde da mulher — SOP, lipedema,
assoalho pélvico, menopausa, pós-parto — não entram nesse descarte**; são núcleo.

A deduplicação por PMID roda **antes** da Claude: reclassificar o mesmo artigo
toda manhã gastaria tokens para chegar na mesma tag.

### Ementa da Universidade Darkside

No ícone de engrenagem da página há um campo para colar os módulos do curso.
Esse material não é público — o cruzamento roda contra o que estiver ali. Quanto
mais específico (músculos, exercícios, nomes de módulos), melhor o casamento.

### Agendar para 12h30

```powershell
$acao = New-ScheduledTaskAction -Execute "C:\Program Files\nodejs\node.exe" -Argument "scripts\radar-diario.mjs" -WorkingDirectory "C:\Users\larys\lv-coach-painel"
$gatilho = New-ScheduledTaskTrigger -Daily -At 12:30
Register-ScheduledTask -TaskName "LVCoach-RadarDiario" -Action $acao -Trigger $gatilho -Description "Varre o PubMed e deixa o feed pronto para o bloco de estudos das 13h"
```

**Envio por e-mail não está implementado** — exigiria SMTP configurado. O digest
fica pronto em `/em-alta`; a tarefa das 12h30 garante que ele esteja atualizado
quando você sentar às 13h.

## Publicar no Netlify

O painel foi migrado de SQLite local para Postgres e ganhou senha. Os dois eram
pré-requisitos para sair do `localhost`: filesystem de function é efêmero (o
banco sumiria a cada cold start) e, sem autenticação, qualquer um com a URL
publicaria no seu Instagram.

### 1. Banco na Neon

Crie uma conta em [neon.tech](https://neon.tech) — o plano gratuito cobre este
uso com folga — e um projeto Postgres. Copie a connection string (começa com
`postgresql://`).

O driver usado é o `@neondatabase/serverless`, que fala **HTTP em vez de TCP**.
Isso importa: cada invocação de function é um processo novo, e um pool TCP
abriria uma conexão por invocação até estourar o limite do banco.

### 2. Levar seus dados atuais

```bash
node scripts/migrar-sqlite-para-postgres.mjs
```

Idempotente — tudo com `ON CONFLICT DO NOTHING`. Rodar duas vezes não duplica.
O `data/cofre.db` fica intacto; apague só depois de conferir o painel.

### 3. Variáveis no Netlify

Em **Site settings → Environment variables**:

| Variável | Origem |
|---|---|
| `DATABASE_URL` | connection string da Neon |
| `AUTH_SECRET` | `node -e "console.log(crypto.randomUUID()+crypto.randomUUID())"` |
| `PAINEL_SENHA` | a senha que você vai digitar |
| `ANTHROPIC_API_KEY` | console.anthropic.com |
| `APIFY_TOKEN` | Apify → Settings → Integrations |
| `WINDSOR_API_KEY` | Windsor.ai |
| `INSTAGRAM_ACCESS_TOKEN` | Meta for Developers, escopo `instagram_content_publish` |
| `INSTAGRAM_ACCOUNT_ID` | `17841400026905243` |

### 4. Deploy

Conecte o repositório no Netlify. O `netlify.toml` já traz o plugin do Next e as
duas tarefas agendadas:

```toml
[functions."varrer-concorrentes"]  schedule = "0 9 * * 0"    # domingo 06:00 BRT
[functions."radar-diario"]         schedule = "30 15 * * *"  # diário 12:30 BRT
```

Horários em UTC. O Brasil está em UTC−3 e não tem mais horário de verão, então a
conversão é fixa. **Esse é o principal ganho de hospedar:** os dois crons rodam
na nuvem, sem depender do seu PC estar ligado nem do Agendador do Windows.

### Como a autenticação funciona

Cookie assinado com HMAC-SHA256 via Web Crypto (o middleware roda em Edge
runtime e não tem `node:crypto`). O middleware **bloqueia tudo por padrão** —
só `/login` e `/api/auth` passam. Allowlist em vez de lista de rotas
protegidas: rota nova nasce fechada, e esquecer de proteger é justamente o erro
que exporia a publicação no Instagram.

O flag `Secure` do cookie segue `x-forwarded-proto`, não `NODE_ENV`. Amarrar ao
NODE_ENV quebra `npm run start` local: o build é de produção, o cookie sai
`Secure` e o navegador o descarta em `http://localhost` — login que nunca gruda,
sem mensagem de erro.

### Limite que permanece

Netlify Functions cortam em 10s (26s no máximo). A varredura dos concorrentes e
a publicação no Instagram — que espera o vídeo transcodificar por até 5 minutos
— passam disso. Rodando pelas tarefas agendadas não há problema (elas têm teto
próprio), mas os botões "Varrer agora" e "Publicar agora" podem estourar o
tempo em contas grandes. Se acontecer, o próximo passo é quebrar essas rotas em
lotes retomáveis.

## Próximos passos

- [ ] Plugar speech-to-text em `transcreverAudio()`
- [ ] Salvar o roteiro gerado junto do card, para não regerar
- [ ] Ingestão em lote (colar várias URLs de uma vez)
- [ ] Puxar as métricas da própria conta (@luizvcoach) para comparar o gancho
      do concorrente com o que funciona na sua audiência
- [ ] Autenticação — hoje qualquer um com a URL gasta seus créditos de API
