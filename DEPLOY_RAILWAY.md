# Subir a API da 2L no Railway — passo a passo simples

Você já escolheu: **Railway + Evolution API**. São 2 serviços no Railway, no mesmo projeto.

## Antes de começar — o que você precisa ter em mãos
- [ ] Conta no Railway (a mesma do app da 2L)
- [ ] Conta no GitHub
- [ ] Celular com o WhatsApp da loja: (92) 98609-9559

---

## PARTE 1 — Evolution API (o WhatsApp)

É o serviço que conecta o número da loja ao WhatsApp.

1. No Railway, clique em **New Project**
2. Clique em **Deploy from GitHub** e escolha o repositório `evolution-api/evolution-api`
   - Se não aparecer, vá em github.com/evolution-api/evolution-api e clique em **Deploy on Railway**
3. Quando subir, clique no serviço e vá em **Variables**. Confira / crie:
   ```
   AUTHENTICATION_API_KEY = invente uma senha forte, ex: 2l-evolution-2026
   ```
   Anote essa chave. Você vai usar ela depois.
4. Clique em **Settings → Generate Domain**. Anote a URL, ex:
   ```
   https://evolution-2l.up.railway.app
   ```
5. Abra essa URL no navegador. Vai abrir o painel da Evolution.
6. Clique em **Create Instance**:
   - Instance Name: `2l-locadora`
   - Deixe o resto como está e crie
7. Clique na instância → **QR Code**. Escaneie **uma vez só** com o WhatsApp da loja (92) 98609-9559, igual você faz no WhatsApp Web.
8. Quando aparecer **Connected / Conectado**, pronto. Não precisa escanear de novo.

> Se desconectar um dia, é só abrir o QR de novo. O número continua o mesmo.

---

## PARTE 2 — API da Jade (esta pasta)

É a nossa API, que responde os clientes.

1. Suba esta pasta `api-2l-locadora` para o seu GitHub (repositório novo, ex: `api-2l-locadora`)
   - Arquivos que vão: `server.js`, `jade.js`, `package.json`, `railway.json`, `.env.example`
   - Não suba a pasta `node_modules` nem o arquivo `.env`
2. No Railway, no **mesmo projeto** da Evolution, clique em **New → GitHub Repo** e escolha `api-2l-locadora`
3. Clique no serviço novo → **Variables** e crie estas 4:
   ```
   EVOLUTION_URL = https://evolution-2l.up.railway.app
   EVOLUTION_API_KEY = a mesma chave da Parte 1
   INSTANCE_NAME = 2l-locadora
   API_TOKEN = invente_uma_senha_forte_aqui
   ```
   Use a URL real da sua Evolution, não a de exemplo. O `API_TOKEN` é a chave que protege o envio manual (`/enviar`) e a lista de conversas (`/conversas`): sem ela, ninguém consegue mandar mensagem como a loja nem ler as conversas. Guarde essa chave com você — para abrir `/conversas` no navegador, é só colocar `?token=SUA_CHAVE` no fim da URL.
4. Clique em **Settings → Generate Domain**. Anote a URL, ex:
   ```
   https://api-2l.up.railway.app
   ```
5. Teste no navegador: abra `https://api-2l.up.railway.app/`
   Tem que aparecer: `{"ok":true,"servico":"API 2L Locadora - Jade","status":"no ar"}`

---

## PARTE 3 — Ligar os dois (o webhook)

Agora o WhatsApp vai avisar a Jade na hora.

1. No painel da Evolution, abra a instância `2l-locadora`
2. Vá em **Webhook** (ou Settings → Webhook) e preencha:
   ```
   URL: https://api-2l.up.railway.app/webhook
   Events: marque só messages.upsert
   Enabled: ON
   ```
3. Salve.

---

## PARTE 4 — Teste final (2 minutos)

1. Do seu celular pessoal, mande para o número da loja (92) 98609-9559:
   ```
   Oi, quanto custa o aluguel?
   ```
2. A Jade tem que responder em 1 a 2 segundos com os valores: R$ 1.600/semana, caução R$ 9.000.
3. Teste também:
   - `Onde fica a loja?` → ela pergunta se você quer saber como funciona antes
   - `Tem aeronave pra alugar?` → ela diz que só aluga carro

Se respondeu rápido, está pronto. Pode desligar a verificação de 1 minuto no navegador — a API substitui ela.

---

## Se der erro — o que olhar primeiro

| Sintoma | O que conferir |
|---|---|
| Jade não responde nada | Webhook está com a URL certa? Instância está Connected? |
| Erro na API da Jade | Variables `EVOLUTION_URL` e `EVOLUTION_API_KEY` estão certas? |
| QR não conecta | Tenta de novo, ou desconecta o WhatsApp Web antigo antes |
| API fora do ar no Railway | Aba Deployments → Logs, vê a última mensagem de erro |

## O que falta você me passar pra eu subir por você

Se quiser que eu suba, me passa:
1. O link do repositório no GitHub (ou cria um vazio e me diz o nome)
2. A URL e a chave da Evolution depois que subir a Parte 1

O resto eu deixo pronto.
