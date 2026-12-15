// Áudio no WhatsApp — a Jade entende mensagem de voz (11/12/2026; Groq 14/12/2026)
//
// O problema: cliente manda áudio e a Jade não entendia nada, porque o
// webhook só lia texto. Agora: quando chega áudio, a Jade baixa o áudio,
// transcreve e responde ao texto transcrito, como se ele tivesse digitado.
// A resposta dela continua em texto.
//
// Quem transcreve (nesta ordem):
// 1) Groq — Whisper Large V3 Turbo, plano grátis sem cartão (até 8h de
//    áudio/dia). Precisa de GROQ_API_KEY no Railway. É o caminho principal
//    desde 14/12/2026, porque a conta OpenAI ficou sem billing ativo.
// 2) OpenAI — Whisper (whisper-1), reserva. Precisa de OPENAI_API_KEY no
//    Railway E billing ativo na conta; sem saldo, a OpenAI recusa.
// Sem nenhuma das duas chaves, transcreverAudio devolve null e o servidor
// pede ao cliente para mandar em texto, sem inventar resposta.
//
// Como baixa o áudio (duas tentativas, nesta ordem):
// 1) URL direta do WhatsApp (audioMessage.url, mmg.whatsapp.net) — download direto.
// 2) Evolution API: POST /chat/getBase64FromMediaMessage/{instance} com a
//    mensagem original — devolve o áudio em base64.

const EVOLUTION_URL = process.env.EVOLUTION_URL || "";
const EVOLUTION_API_KEY = process.env.EVOLUTION_API_KEY || "";
const INSTANCE_NAME = process.env.INSTANCE_NAME || "2l-locadora";

// Provedores de transcrição, em ordem de tentativa. Ambos usam o mesmo
// formato de requisição (multipart, compatível com a API da OpenAI).
const PROVEDORES = [
  {
    nome: "Groq",
    url: "https://api.groq.com/openai/v1/audio/transcriptions",
    modelo: "whisper-large-v3-turbo",
    chave: () => process.env.GROQ_API_KEY || "",
  },
  {
    nome: "OpenAI",
    url: "https://api.openai.com/v1/audio/transcriptions",
    modelo: "whisper-1",
    chave: () => process.env.OPENAI_API_KEY || "",
  },
];

// Acha o audioMessage no payload do webhook (direto ou dentro de ephemeral).
function extrairAudio(msg) {
  const m = msg?.message || {};
  if (m.audioMessage) return m.audioMessage;
  if (m.ephemeralMessage?.message?.audioMessage) return m.ephemeralMessage.message.audioMessage;
  if (m.viewOnceMessage?.message?.audioMessage) return m.viewOnceMessage.message.audioMessage;
  return null;
}

async function baixarAudio(audio, msgOriginal) {
  // 1) URL direta do WhatsApp
  if (audio.url) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 15000);
      const r = await fetch(audio.url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (r.ok) {
        const buf = Buffer.from(await r.arrayBuffer());
        if (buf.length > 0) return { buffer: buf, mimetype: audio.mimetype || "audio/ogg" };
      }
    } catch (e) { console.log("Download direto do áudio falhou, tentando Evolution:", e.message); }
  }
  // 2) Evolution getBase64FromMediaMessage
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    const r = await fetch(`${EVOLUTION_URL}/chat/getBase64FromMediaMessage/${INSTANCE_NAME}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: EVOLUTION_API_KEY },
      body: JSON.stringify({ message: msgOriginal, convertToMp4: false }),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!r.ok) return null;
    const data = await r.json();
    const b64 = data.base64 || data.data?.base64 || (typeof data === "string" ? data : null);
    if (!b64) return null;
    return { buffer: Buffer.from(b64, "base64"), mimetype: audio.mimetype || "audio/ogg" };
  } catch (e) {
    console.log("Evolution getBase64 falhou:", e.message);
    return null;
  }
}

async function transcreverComProvedor(provedor, buffer, mimetype) {
  const apiKey = provedor.chave();
  if (!apiKey) return null;
  try {
    const form = new FormData();
    const tipo = (mimetype || "audio/ogg").split(";")[0].trim();
    const ext = tipo.includes("mp4") || tipo.includes("m4a") ? "m4a" : tipo.includes("mpeg") ? "mp3" : tipo.includes("wav") ? "wav" : "ogg";
    form.append("file", new Blob([buffer], { type: tipo }), `audio.${ext}`);
    form.append("model", provedor.modelo);
    form.append("language", "pt");
    form.append("response_format", "json");
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25000);
    const r = await fetch(provedor.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!r.ok) {
      console.log(`Transcrição via ${provedor.nome} falhou:`, r.status);
      return null;
    }
    const data = await r.json();
    const texto = (data.text || "").trim();
    return texto || null;
  } catch (e) {
    console.log(`Erro ao transcrever áudio via ${provedor.nome}:`, e.message);
    return null;
  }
}

async function transcreverAudio(buffer, mimetype) {
  const comChave = PROVEDORES.filter((p) => p.chave());
  if (comChave.length === 0) {
    console.log("Sem GROQ_API_KEY nem OPENAI_API_KEY: não dá para transcrever áudio.");
    return null;
  }
  for (const provedor of comChave) {
    const texto = await transcreverComProvedor(provedor, buffer, mimetype);
    if (texto) {
      console.log(`Transcrição via ${provedor.nome} OK.`);
      return texto;
    }
  }
  return null;
}

// Caminho completo: recebe o payload do webhook, devolve o texto transcrito ou null.
async function transcreverAudioMensagem(msg) {
  const audio = extrairAudio(msg);
  if (!audio) return null;
  const baixado = await baixarAudio(audio, msg);
  if (!baixado) {
    console.log("Não consegui baixar o áudio.");
    return null;
  }
  const texto = await transcreverAudio(baixado.buffer, baixado.mimetype);
  if (texto) console.log(`Áudio transcrito (${audio.seconds || "?"}s): "${texto.slice(0, 150)}"`);
  return texto;
}

module.exports = { extrairAudio, transcreverAudioMensagem, transcreverAudio, baixarAudio };
