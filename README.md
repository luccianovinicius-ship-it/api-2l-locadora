# API 2L Locadora — Jade no WhatsApp, rápida

**Problema de hoje:** a Jade ficava abrindo o WhatsApp Web no navegador e verificando de 1 em 1 minuto. Lento, travava e perdia mensagem.

**Solução:** API com webhook. Quando o cliente manda mensagem, o WhatsApp **avisa a API na hora** e a Jade responde em 1-2 segundos. Sem navegador aberto.

## O que tem aqui — só 3 arquivos

| Arquivo | Pra que serve |
|---|---|
| `server.js` | A API: recebe mensagem, manda resposta, lista conversas |
| `jade.js` | As respostas da Jade: valores, endereço, documentos, aeronave |
| `package.json` | Só diz "usa o Express" |

## Rotas (só 4)

- `GET /` — vê se está no ar
- `GET /conversas` — vê quem falou com a Jade
- `POST /enviar` — manda mensagem: `{ "telefone": "55929...", "mensagem": "Oi!" }`
- `POST /webhook` — o WhatsApp chama aqui quando chega mensagem

## Como colocar no ar — 5 passos, no Railway (que você já usa)

1. **Suba o Evolution API no Railway** (é o conector do WhatsApp, gratuito e open-source)
   - No Railway: New Project → Deploy from GitHub → `evolution-api/evolution-api`
   - Anote a URL e a chave `AUTHENTICATION_API_KEY`

2. **Crie a instância da 2L**
   - Na Evolution: criar instância com nome `2l-locadora`
   - Escaneie o QR Code **uma vez só** com o WhatsApp da loja `(92) 98609-9559`
   - Pronto — o número continua o mesmo, não precisa trocar de número

3. **Suba esta API no Railway**
   - New Project → Deploy from GitHub → esta pasta `api-2l-locadora`
   - Variáveis: `EVOLUTION_URL`, `EVOLUTION_API_KEY`, `INSTANCE_NAME=2l-locadora` e `API_TOKEN` (uma senha que você inventa — ela protege o `/enviar` e o `/conversas`, pra ninguém mandar mensagem como a loja nem ler as conversas sem a chave)

4. **Ligue o webhook na Evolution**
   - Webhook URL: `https://sua-api.railway.app/webhook`
   - Eventos: marcar só `messages.upsert`

5. **Teste**
   - Mande "Oi, quanto é o aluguel?" do seu celular pessoal para o número da loja
   - A Jade tem que responder em segundos

## Depois, quando quiser evoluir (sem pressa)

- Trocar as respostas fixas de `jade.js` pela IA de verdade (a Jade completa)
- Salvar conversas e clientes num banco (hoje fica só na memória)
- Cobrança automática: verificar Pix do PicPay e avisar quem não pagou
- Migrar para a API oficial da Meta, se quiser zero risco de bloqueio (aí precisa de número novo / verificação da Meta)

## Por que não a API oficial da Meta direto?

É mais estável, mas é burocrática: criar conta Business, verificar empresa, aprovar templates. A Evolution é o caminho **fácil e simples** pra começar hoje, com o mesmo número. Se crescer, a gente migra — a API da Jade não muda, só o conector.
