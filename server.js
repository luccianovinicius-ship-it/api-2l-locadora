// API 2L Locadora - simples de propósito
// 1 arquivo, 4 rotas. Sem banco, sem complicação.
// Como funciona: WhatsApp (Evolution API) -> avisa aqui na hora -> Jade responde na hora
// Nada de abrir navegador e ficar verificando de 1 em 1 minuto.

const express = require("express");
const { responder } = require("./jade.js");
const { acharNaoSei } = require("./playbook.js");
const { responderComIA, decodificarComandoDono } = require("./llm.js");
const { limparComandoDono, identificarCliente, decidirAcaoDono } = require("./dono.js");
const { transcreverAudioMensagem, extrairAudio } = require("./audio.js");
const { dividirEmMensagens, esperar } = require("./mensagens.js");

const app = express();
// 15mb: o app manda foto de documento/vistoria em base64 nas rotas /app.
app.use(express.json({ limit: "15mb" }));

const PORT = process.env.PORT || 3000;
const EVOLUTION_URL = process.env.EVOLUTION_URL || "";
const EVOLUTION_API_KEY = process.env.EVOLUTION_API_KEY || "";
const INSTANCE_NAME = process.env.INSTANCE_NAME || "2l-locadora";
const API_TOKEN = process.env.API_TOKEN || "";
// WhatsApp pessoal do dono (LUCCIANO), para a Jade pedir confirmação.
// Formato: 55 + DDD + número. (92) 9165-5661 => 559291655661. Confirmado pelo dono 11/12/2026.
const DONO_TELEFONE = process.env.LUCCIANO_WHATSAPP || "559291655661";

// Trava simples: se API_TOKEN estiver configurado, /enviar e /conversas
// só abrem com ele (header x-api-token ou ?token=). O /webhook fica
// aberto porque é a Evolution que chama. Sem token configurado, fica
// aberto como antes (só para testar local).
function exigirToken(req, res, next) {
  if (!API_TOKEN) return next();
  const token = req.headers["x-api-token"] || req.query.token || req.body?.token;
  if (token === API_TOKEN) return next();
  return res.status(401).json({ erro: "Falta a chave (API_TOKEN)" });
}
// Nas rotas do app, só header: token em URL vaza em log e histórico.
function exigirTokenApp(req, res, next) {
  if (!API_TOKEN) return next();
  if (req.headers["x-api-token"] === API_TOKEN) return next();
  return res.status(401).json({ erro: "Falta a chave (x-api-token)" });
}

// Envia em várias mensagens curtas, como gente no WhatsApp,
// em vez de um textão numa só. Uma ideia por mensagem, com pausa curta.
async function enviarEmPartes(telefone, texto) {
  const partes = dividirEmMensagens(texto);
  for (let i = 0; i < partes.length; i++) {
    const resp = await fetch(`${EVOLUTION_URL}/message/sendText/${INSTANCE_NAME}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: EVOLUTION_API_KEY },
      body: JSON.stringify({ number: String(telefone), text: partes[i] }),
    });
    // Sem checar o status, falha da Evolution virava "enviado" mentiroso
    // (contrato marcado como enviado sem ter saído). Agora lança e quem
    // chamou decide: fila de envio no app, log no webhook.
    if (!resp.ok) throw new Error(`Evolution recusou o envio (HTTP ${resp.status})`);
    if (i < partes.length - 1) await esperar(1500 + Math.floor(Math.random() * 1500)); // 1,5 a 3s entre mensagens, como quem digita
  }
  return partes.length;
}

// Envia o PDF do contrato como documento no WhatsApp da loja (Evolution).
async function enviarDocumentoWhatsapp(telefone, documentoUrl, nomeArquivo) {
  const resp = await fetch(`${EVOLUTION_URL}/message/sendMedia/${INSTANCE_NAME}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: EVOLUTION_API_KEY },
    body: JSON.stringify({
      number: String(telefone), mediatype: "document",
      mimetype: "application/pdf", media: documentoUrl, fileName: nomeArquivo,
    }),
  });
  if (!resp.ok) throw new Error(`Evolution recusou o documento (HTTP ${resp.status})`);
  return true;
}

// REVISÃO CRÍTICA 11/12/2026 — por que ela se apresentava de novo:
// 1) A memória era só na RAM do servidor. Cada restart/redeploy do Railway apagava tudo.
// 2) O arquivo conversas.json NÃO resolve: o disco do Railway é efêmero, o redeploy apaga ele também.
// 3) Logo, "ehPrimeira" calculado só da memória local é mentiroso.
// CORREÇÃO DEFINITIVA: a fonte da verdade é o próprio WhatsApp, via Evolution API.
// Antes de responder, a API pergunta à Evolution se a loja JÁ mandou mensagem para
// aquele número. Se sim, não é primeira vez — não se apresenta, e o histórico real
// é reconstruído a partir dessas mensagens. Se a consulta falhar, o padrão seguro é
// NÃO se apresentar (errar para o lado de não apresentar é inofensivo; apresentar de
// novo para quem já conversa é o que entrega que é IA).

async function buscarHistoricoEvolution(telefone) {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    const r = await fetch(`${EVOLUTION_URL}/chat/findMessages/${INSTANCE_NAME}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: EVOLUTION_API_KEY },
      body: JSON.stringify({ where: { key: { remoteJid: `${telefone}@s.whatsapp.net` } }, limit: 20 }),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!r.ok) return null;
    const data = await r.json();
    const lista = Array.isArray(data) ? data : (data.messages || data.data || []);
    if (!Array.isArray(lista) || lista.length === 0) return [];
    return lista.map((m) => {
      const texto = m.message?.conversation || m.message?.extendedTextMessage?.text || "";
      return { de: m.key?.fromMe ? "jade" : "cliente", texto, hora: new Date((m.messageTimestamp || 0) * 1000).toISOString() };
    }).filter((m) => m.texto);
  } catch (e) {
    console.log("Não consegui consultar histórico na Evolution, assumindo conversa existente:", e.message);
    return null; // falha = assume que já conversou (padrão seguro)
  }
}

// Acha o telefone de um cliente pelo nome nas conversas do WhatsApp da loja.
// Necessário porque a memória local (conversas) zera a cada redeploy: sem
// isso, "pro Wanzer: não dá desconto" depois de um restart não encontrava o
// cliente e a decisão do dono não chegava a ninguém (14/12/2026).
async function buscarClientePorNomeEvolution(nomeProcurado) {
  const alvoNome = (nomeProcurado || "").toLowerCase();
  if (alvoNome.length < 3 || alvoNome === "lucciano") return null;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    const r = await fetch(`${EVOLUTION_URL}/chat/findChats/${INSTANCE_NAME}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: EVOLUTION_API_KEY },
      body: JSON.stringify({}),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!r.ok) { console.log("findChats falhou:", r.status); return null; }
    const data = await r.json();
    const lista = Array.isArray(data) ? data : (data.chats || data.data || []);
    if (!Array.isArray(lista)) return null;
    const achados = [];
    for (const chat of lista) {
      const jid = chat.id || chat.remoteJid || chat.key?.remoteJid || "";
      if (!jid.endsWith("@s.whatsapp.net")) continue; // só conversa individual
      const telefone = jid.replace("@s.whatsapp.net", "");
      if (telefone === DONO_TELEFONE) continue;
      const nome = chat.name || chat.pushName || chat.contact?.name || "";
      if (nome.toLowerCase().includes(alvoNome)) achados.push({ telefone, nome });
    }
    if (achados.length === 1) {
      console.log(`Cliente "${nomeProcurado}" resolvido via Evolution: ${achados[0].nome} (${achados[0].telefone}).`);
      return achados[0];
    }
    console.log(`findChats: ${achados.length} conversa(s) para "${nomeProcurado}" — sem match único, não adivinho.`);
    return null;
  } catch (e) {
    console.log("Erro ao buscar cliente pelo nome na Evolution:", e.message);
    return null;
  }
}

// Rede de segurança final: se não for primeira vez, remove qualquer apresentação
// que a IA ou as regras tenham colocado na resposta, antes de enviar.
function removerApresentacao(texto) {
  return texto
    .split("\n")
    .filter((linha) => !/aqui (é|e) a jade|sou a jade|meu nome (é|e) jade|jade, da 2l/i.test(linha))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// Última pendência aguardando o dono — para repassar a resposta dele ao cliente.
let ultimaPendencia = null;
// Contexto que o dono explicou ("ele quer adquirir um BYD") fica guardado
// aqui, ligado ao cliente, até ele dar a decisão. Contexto NUNCA é enviado
// ao cliente (erro de 14/12/2026 23:07); ele só alimenta a interpretação.
let contextoDono = { telefoneCliente: null, linhas: [] };

// Quando a Jade precisa da confirmação do dono, ela manda um WhatsApp para o
// número pessoal dele perguntando, em vez de só deixar anotado.
// Regra do dono (11/12/2026): toda vez que precisar de confirmação, perguntar no WhatsApp dele.
async function avisarDono(mensagem) {
  try {
    await fetch(`${EVOLUTION_URL}/message/sendText/${INSTANCE_NAME}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: EVOLUTION_API_KEY },
      body: JSON.stringify({ number: DONO_TELEFONE, text: mensagem }),
    });
    console.log("Jade avisou o dono no WhatsApp pessoal.");
  } catch (e) {
    console.log("Não consegui avisar o dono no WhatsApp:", e.message);
  }
}

// Memória simples das conversas (depois vira banco, se precisar)
const fs = require("fs");
const ARQUIVO_CONVERSAS = "./conversas.json";
let conversas = {};
try { if (fs.existsSync(ARQUIVO_CONVERSAS)) conversas = JSON.parse(fs.readFileSync(ARQUIVO_CONVERSAS, "utf8")); } catch (e) { console.log("Não consegui carregar conversas salvas, começando do zero."); }
function salvarConversas() { try { fs.writeFileSync(ARQUIVO_CONVERSAS, JSON.stringify(conversas)); } catch (e) {} }

// 1. Saúde - pra saber se a API está no ar E se as mensagens estão chegando.
// Monitoramento (14/12/2026): depois da queda silenciosa do evolution-api
// (perdeu o banco às 07:40 e ninguém viu até 21:44), o /saude mostra o
// último webhook recebido e o estado da instância do WhatsApp, para o
// monitor detectar "no ar, mas surda" em minutos, não em horas.
let ultimoWebhookEm = null;

async function estadoEvolution() {
  if (!EVOLUTION_URL || !EVOLUTION_API_KEY) return { conectado: false, estado: "sem-configuracao" };
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const r = await fetch(`${EVOLUTION_URL}/instance/connectionState/${INSTANCE_NAME}`, {
      headers: { apikey: EVOLUTION_API_KEY },
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!r.ok) return { conectado: false, estado: `http-${r.status}` };
    const data = await r.json();
    const estado = data.instance?.state || data.state || "desconhecido";
    return { conectado: estado === "open", estado };
  } catch (e) {
    return { conectado: false, estado: "erro", erro: e.message };
  }
}

app.get("/", (req, res) => res.json({ ok: true, servico: "API 2L Locadora - Jade", status: "no ar" }));
app.get("/saude", async (req, res) => {
  const evolution = await estadoEvolution();
  res.json({
    ok: true,
    hora: new Date().toISOString(),
    ultimoWebhook: ultimoWebhookEm,
    evolution,
    transcricao: {
      groq: Boolean(process.env.GROQ_API_KEY),
      openai: Boolean(process.env.OPENAI_API_KEY),
    },
    ia: { claude: Boolean(process.env.ANTHROPIC_API_KEY) },
  });
});

// 2. Enviar mensagem para um cliente - POST /enviar { telefone, mensagem }
// Telefone no formato: 5592986099559 (55 + DDD + número, sem + e sem espaços)
app.post("/enviar", exigirToken, async (req, res) => {
  const { telefone, mensagem } = req.body || {};
  if (!telefone || !mensagem) return res.status(400).json({ erro: "Falta telefone ou mensagem" });

  try {
    const n = await enviarEmPartes(telefone, mensagem);
    res.json({ ok: true, enviado: true, mensagens: n });
  } catch (e) {
    res.status(500).json({ ok: false, erro: "Não consegui falar com o WhatsApp: " + e.message });
  }
});

// 3. Webhook - é aqui que o WhatsApp avisa NA HORA que chegou mensagem
// Na Evolution API, configure o webhook para: https://sua-api.railway.app/webhook
app.post("/webhook", async (req, res) => {
  ultimoWebhookEm = new Date().toISOString();
  // Responde rápido pro WhatsApp não ficar esperando
  res.json({ ok: true });

  try {
    const body = req.body || {};
    // Só nos interessa mensagem nova que chegou
    if (body.event !== "messages.upsert") return;

    const msg = body.data || {};
    if (msg.key?.fromMe) return; // ignora o que a própria loja mandou
    if ((msg.key?.remoteJid || "").endsWith("@g.us")) return; // ignora grupos

    const telefone = (msg.key?.remoteJid || "").replace("@s.whatsapp.net", "");
    const nome = msg.pushName || "amigo";
    // Texto — ou transcrição, se for áudio. A Jade entende mensagem de voz:
    // baixa o áudio, transcreve com Whisper e responde ao texto transcrito.
    let texto = msg.message?.conversation || msg.message?.extendedTextMessage?.text || "";
    if (!texto) {
      const transcricao = await transcreverAudioMensagem(msg);
      if (transcricao) {
        texto = transcricao;
      } else if (extrairAudio(msg)) {
        // Era áudio, mas não deu para ouvir: pede texto, sem inventar resposta
        await enviarEmPartes(telefone, "Não consegui ouvir seu áudio agora, pode mandar em texto? 😊");
        return;
      }
    }
    if (!texto || !telefone) return;
    // Mensagem do DONO: não é cliente, não vende nada para ele.
    // CORREÇÃO 11/12/2026 — o dono manda COMANDOS para a Jade executar
    // ("diz pra ele que...", "fala que...", "pode fechar"). A Jade precisa
    // INTERPRETAR o comando e responder ao cliente com as próprias palavras.
    // Antes ela copiava a mensagem do dono, palavra por palavra, e mandava
    // para o cliente — o cliente recebia a instrução interna. Nunca mais:
    // 1) acha PARA QUAL cliente é o comando (pendência ou nome citado);
    // 2) decodifica a instrução com a IA (Claude); 3) manda a resposta
    // decodificada ao cliente. Sem IA, usa a limpeza simples; se nem isso
    // der (ex.: só "sim"), pede a frase completa ao dono, sem inventar.
    if (telefone === DONO_TELEFONE) {
      console.log(`[DONO] ${nome}: ${texto}`);
      const citado = identificarCliente(texto, conversas);
      let alvo = null; // { telefoneCliente, pergunta, nomeCliente, historico }
      if (citado && (!ultimaPendencia || citado.telefone !== ultimaPendencia.telefoneCliente)) {
        const conv = conversas[citado.telefone] || {};
        const ultimaPergunta = [...(conv.mensagens || [])].reverse().find((m) => m.de === "cliente");
        alvo = { telefoneCliente: citado.telefone, pergunta: ultimaPergunta ? ultimaPergunta.texto : "", nomeCliente: citado.nome, historico: conv.mensagens || [] };
      } else if (ultimaPendencia) {
        const conv = conversas[ultimaPendencia.telefoneCliente] || {};
        alvo = { telefoneCliente: ultimaPendencia.telefoneCliente, pergunta: ultimaPendencia.pergunta, nomeCliente: conv.nome || "amigo", historico: conv.mensagens || [] };
        // A pendência só é resolvida quando a resposta é ENVIADA ao cliente.
        // Antes ela era apagada aqui e a decisão seguinte do dono se perdia
        // em silêncio (14/12/2026 23:07: "Não dá para dar desconto" sumiu).
      }
      // Dono perguntando para a Jade: responde a ele, sem tocar no cliente.
      if (alvo && alvo.pergunta && texto.trim().endsWith("?") && !/^(diz|fala|manda|responde|avisa|pergunta)\b/i.test(texto.trim())) {
        await avisarDono(`Ele perguntou: "${alvo.pergunta}"`);
        console.log("Dono perguntou; respondi a ele com a pergunta do cliente. Pendência mantida.");
        return;
      }
      if (!alvo) {
        // Memória local pode estar vazia (redeploy): tenta resolver o nome
        // citado ("pro Wanzer...", "do Wanzer") nas conversas do WhatsApp.
        const mencao = texto.match(/\b(?:pro|pra|para o|para a|do|da|ao|à)\s+([A-Za-zÀ-ÿ]{3,})/i);
        if (mencao) {
          const achado = await buscarClientePorNomeEvolution(mencao[1]);
          if (achado) {
            const historico = (await buscarHistoricoEvolution(achado.telefone)) || [];
            conversas[achado.telefone] = conversas[achado.telefone] || { nome: achado.nome, telefone: achado.telefone, mensagens: historico };
            const ultimaPergunta = [...historico].reverse().find((m) => m.de === "cliente");
            alvo = { telefoneCliente: achado.telefone, pergunta: ultimaPergunta ? ultimaPergunta.texto : "", nomeCliente: achado.nome, historico };
          }
        }
      }
      if (!alvo) {
        // Sem pendência e sem cliente identificado: guarda como contexto e
        // confirma para o dono que entendeu, sem mandar nada a ninguém.
        if (contextoDono.telefoneCliente !== null) contextoDono = { telefoneCliente: null, linhas: [] };
        contextoDono.linhas.push(texto);
        if (/^(diz|fala|manda|responde|avisa|pergunta|pode|libera|confirma)\b/i.test(texto.trim())) {
          await avisarDono("Entendi! Pra qual cliente você quer que eu mande isso? Me diz o nome dele que eu interpreto e mando certinho.");
        } else {
          await avisarDono(`Entendi, anotado aqui: "${texto}". Não mandei nada pra cliente nenhum.`);
        }
        console.log("Mensagem do dono guardada como contexto (sem cliente alvo).");
        return;
      }
      // Instrução completa = contexto já explicado + mensagem de agora.
      const linhasContexto = contextoDono.telefoneCliente === alvo.telefoneCliente ? contextoDono.linhas : [];
      const instrucao = linhasContexto.length
        ? `Contexto que o dono explicou antes:\n${linhasContexto.map((l) => `- ${l}`).join("\n")}\n\nMensagem do dono agora: ${texto}`
        : texto;
      let decode = { tipo: "falha" };
      try {
        decode = await decodificarComandoDono(instrucao, alvo.nomeCliente, alvo.pergunta, alvo.historico);
      } catch (e) { console.log("Decodificação do comando falhou:", e.message); }
      const acao = decidirAcaoDono(decode, texto);
      if (acao.acao === "contexto") {
        // O dono só explicou a situação. Guarda, confirma que entendeu e
        // NÃO manda nada ao cliente. A pendência continua aberta.
        if (contextoDono.telefoneCliente !== alvo.telefoneCliente) contextoDono = { telefoneCliente: alvo.telefoneCliente, linhas: [] };
        contextoDono.linhas.push(texto);
        await avisarDono(`Entendi, anotado aqui: "${texto}". Não mandei nada pro cliente ainda — quando você decidir, eu interpreto e respondo pra ele do meu jeito.`);
        console.log(`Contexto do dono guardado para ${alvo.telefoneCliente}; nada enviado ao cliente. Pendência mantida.`);
        return;
      }
      const final = removerApresentacao(acao.texto);
      console.log(`Comando do dono interpretado para o cliente ${alvo.telefoneCliente}: "${final.slice(0, 150)}"`);
      await enviarEmPartes(alvo.telefoneCliente, final);
      console.log(`Comando do dono enviado ao cliente ${alvo.telefoneCliente}`);
      if (ultimaPendencia && ultimaPendencia.telefoneCliente === alvo.telefoneCliente) ultimaPendencia = null;
      contextoDono = { telefoneCliente: null, linhas: [] };
      await avisarDono(`Mandei pro ${alvo.nomeCliente} do meu jeito: "${final.slice(0, 200)}"`);
      return;
    }
    console.log(`[${new Date().toLocaleString("pt-BR")}] ${nome} (${telefone}): ${texto}`);

    // Guarda na memória
    conversas[telefone] = conversas[telefone] || { nome, telefone, mensagens: [] };
    // Fonte da verdade: o WhatsApp. Se a loja já mandou mensagem para esse número,
    // não é primeira vez, mesmo que a memória local esteja vazia (restart/redeploy).
    const historicoReal = await buscarHistoricoEvolution(telefone);
    let ehPrimeira;
    if (historicoReal === null) {
      ehPrimeira = false; // consulta falhou: padrão seguro, não se apresenta
    } else if (historicoReal.length > 0) {
      ehPrimeira = !historicoReal.some((m) => m.de === "jade");
      // Reconstrói o histórico real para a IA não perder o contexto após restart
      conversas[telefone].mensagens = historicoReal;
    } else {
      ehPrimeira = !conversas[telefone].mensagens.some((m) => m.de === "jade");
    }
    conversas[telefone].mensagens.push({ de: "cliente", texto, hora: new Date().toISOString() });

    // Jade responde - primeiro tenta a IA de verdade (processa a mensagem,
    // entende contexto, varia a forma de falar). Sem chave, cai para as regras.
    // O usuário autorizou até 30 segundos para responder, para ficar mais humano:
    // espera um pouco antes de responder, como quem leu, pensou e digitou.
    let resposta = null;
    let usouIA = false;
    try {
      resposta = await responderComIA(texto, nome.split(" ")[0], ehPrimeira, conversas[telefone].mensagens);
      usouIA = !!resposta;
    } catch (e) {
      console.log("LLM indisponível, usando regras:", e.message);
    }
    if (!resposta) resposta = responder(texto, nome.split(" ")[0], ehPrimeira, conversas[telefone].mensagens);
    console.log(`Resposta para ${telefone} via: ${usouIA ? "IA (Claude/OpenAI — ver log acima)" : "REGRAS (fallback, IA falhou ou sem chave)"}`);
    // Rede de segurança: se não for primeira vez, garante que nenhuma apresentação escape
    if (!ehPrimeira) resposta = removerApresentacao(resposta);
    // Pausa humana antes da primeira mensagem: 4 a 10 segundos
    await esperar(4000 + Math.floor(Math.random() * 6000));
    conversas[telefone].mensagens.push({ de: "jade", texto: resposta, hora: new Date().toISOString() });
    salvarConversas();
    // Playbook: se a Jade disse que vai conversar com o superior,
    // anota a pendência para ele responder depois.
    // Aviso ao dono dispara por QUALQUER sinal de que precisa verificar, não só pela frase exata:
    // "vou conversar com meu superior", "vou verificar", "vou confirmar", "vou checar",
    // ou quando a pergunta é de um assunto que a Jade não sabe (playbook). Antes, só a frase
    // exata disparava — por isso ela disse "vou verificar" ao cliente e o dono não recebeu nada.
    const precisaDono = resposta.includes("conversar com meu superior")
      || /vou (verificar|confirmar|checar|ver|falar com|consultar)/i.test(resposta)
      || resposta.includes("superior")
      || !!acharNaoSei(texto);
    if (precisaDono) {
      conversas[telefone].pendencias = conversas[telefone].pendencias || [];
      conversas[telefone].pendencias.push({ pergunta: texto, hora: new Date().toISOString() });
      console.log(`PENDÊNCIA para LUCCIANO - ${telefone}: ${texto}`);
      ultimaPendencia = { telefoneCliente: telefone, pergunta: texto, hora: new Date().toISOString() };
      await avisarDono(`Oi, aqui é a Jade da 2L 😊 Preciso da sua confirmação:\n\nCliente ${nome} (${telefone}) perguntou: "${texto}"\n\nMe responde aqui o que eu digo pra ele?`);
    }

    // Envia a resposta de volta pelo WhatsApp, em várias mensagens curtas
    const n = await enviarEmPartes(telefone, resposta);
    console.log(`Jade respondeu para ${telefone} em ${n} mensagem(ns)`);
  } catch (e) {
    console.log("Erro no webhook:", e.message);
  }
});

// 4. Ver conversas - GET /conversas (pra você acompanhar no celular)
app.get("/conversas", exigirToken, (req, res) => res.json(Object.values(conversas)));

// 5. App 2L (iPhone): /app/saude, /app/clientes, /app/cobrancas, /app/vistorias
// O módulo do app é OPCIONAL: ele só existe onde o backend do App 2L foi
// publicado (aprovação do dono). Sem o arquivo, a Jade do WhatsApp sobe
// normalmente — foi a ausência dele que crashou o deploy de 14/12/2026.
try {
  const { criarRotasApp } = require("./app-api.js");
  app.use("/app", criarRotasApp({
    exigirToken: exigirTokenApp, evolutionUrl: EVOLUTION_URL, evolutionKey: EVOLUTION_API_KEY, instanceName: INSTANCE_NAME,
    enviarWhatsapp: enviarEmPartes, enviarDocumentoWhatsapp,
  }));
  console.log("Módulo do App 2L carregado (/app/*).");
} catch (e) {
  console.log("Módulo do App 2L ausente — Jade do WhatsApp segue sem as rotas /app/*.");
}

app.listen(PORT, () => {
  console.log(`API 2L no ar na porta ${PORT} - Jade pronta`);
  const faltando = ["EVOLUTION_URL", "EVOLUTION_API_KEY", "ANTHROPIC_API_KEY", "GROQ_API_KEY"].filter((v) => !process.env[v]);
  if (faltando.length) console.log(`ATENÇÃO: variáveis faltando no Railway: ${faltando.join(", ")}`);
  else console.log("Variáveis essenciais presentes (Evolution, Claude, Groq).");
});
