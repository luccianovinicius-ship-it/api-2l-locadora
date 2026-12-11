// API 2L Locadora - simples de propósito
// 1 arquivo, 4 rotas. Sem banco, sem complicação.
// Como funciona: WhatsApp (Evolution API) -> avisa aqui na hora -> Jade responde na hora
// Nada de abrir navegador e ficar verificando de 1 em 1 minuto.

const express = require("express");
const { responder } = require("./jade.js");
const { responderComIA } = require("./llm.js");
const { dividirEmMensagens, esperar } = require("./mensagens.js");

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;
const EVOLUTION_URL = process.env.EVOLUTION_URL || "";
const EVOLUTION_API_KEY = process.env.EVOLUTION_API_KEY || "";
const INSTANCE_NAME = process.env.INSTANCE_NAME || "2l-locadora";
const API_TOKEN = process.env.API_TOKEN || "";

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

// Envia em várias mensagens curtas, como gente no WhatsApp,
// em vez de um textão numa só. Uma ideia por mensagem, com pausa curta.
async function enviarEmPartes(telefone, texto) {
  const partes = dividirEmMensagens(texto);
  for (let i = 0; i < partes.length; i++) {
    await fetch(`${EVOLUTION_URL}/message/sendText/${INSTANCE_NAME}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: EVOLUTION_API_KEY },
      body: JSON.stringify({ number: String(telefone), text: partes[i] }),
    });
    if (i < partes.length - 1) await esperar(1500 + Math.floor(Math.random() * 1500)); // 1,5 a 3s entre mensagens, como quem digita
  }
  return partes.length;
}

// Memória simples das conversas (depois vira banco, se precisar)
const fs = require("fs");
const ARQUIVO_CONVERSAS = "./conversas.json";
let conversas = {};
try { if (fs.existsSync(ARQUIVO_CONVERSAS)) conversas = JSON.parse(fs.readFileSync(ARQUIVO_CONVERSAS, "utf8")); } catch (e) { console.log("Não consegui carregar conversas salvas, começando do zero."); }
function salvarConversas() { try { fs.writeFileSync(ARQUIVO_CONVERSAS, JSON.stringify(conversas)); } catch (e) {} }

// 1. Saúde - pra saber se a API está no ar
app.get("/", (req, res) => res.json({ ok: true, servico: "API 2L Locadora - Jade", status: "no ar" }));
app.get("/saude", (req, res) => res.json({ ok: true, hora: new Date().toISOString() }));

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
    const texto = msg.message?.conversation || msg.message?.extendedTextMessage?.text || "";
    if (!texto || !telefone) return;

    console.log(`[${new Date().toLocaleString("pt-BR")}] ${nome} (${telefone}): ${texto}`);

    // Guarda na memória
    conversas[telefone] = conversas[telefone] || { nome, telefone, mensagens: [] };
    // Primeira mensagem = a Jade ainda nunca respondeu esse cliente.
    // Só nesse caso ela se apresenta. Depois, responde direto.
    const ehPrimeira = !conversas[telefone].mensagens.some((m) => m.de === "jade");
    conversas[telefone].mensagens.push({ de: "cliente", texto, hora: new Date().toISOString() });

    // Jade responde - primeiro tenta a IA de verdade (processa a mensagem,
    // entende contexto, varia a forma de falar). Sem chave, cai para as regras.
    // O usuário autorizou até 30 segundos para responder, para ficar mais humano:
    // espera um pouco antes de responder, como quem leu, pensou e digitou.
    let resposta = null;
    try {
      resposta = await responderComIA(texto, nome.split(" ")[0], ehPrimeira, conversas[telefone].mensagens);
    } catch (e) {
      console.log("LLM indisponível, usando regras:", e.message);
    }
    if (!resposta) resposta = responder(texto, nome.split(" ")[0], ehPrimeira, conversas[telefone].mensagens);
    // Pausa humana antes da primeira mensagem: 4 a 10 segundos
    await esperar(4000 + Math.floor(Math.random() * 6000));
    conversas[telefone].mensagens.push({ de: "jade", texto: resposta, hora: new Date().toISOString() });
    salvarConversas();
    // Playbook: se a Jade disse que vai conversar com o superior,
    // anota a pendência para ele responder depois.
    if (resposta.includes("conversar com meu superior")) {
      conversas[telefone].pendencias = conversas[telefone].pendencias || [];
      conversas[telefone].pendencias.push({ pergunta: texto, hora: new Date().toISOString() });
      console.log(`PENDÊNCIA para LUCCIANO - ${telefone}: ${texto}`);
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

app.listen(PORT, () => console.log(`API 2L no ar na porta ${PORT} - Jade pronta`));
