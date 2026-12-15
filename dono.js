// Comandos do dono pelo WhatsApp — interpretar, nunca copiar (11/12/2026)
//
// O erro: o dono manda um COMANDO para a Jade executar ("diz pra ele que...",
// "fala que...", "pode fechar") e a Jade copiava a mensagem dele, palavra por
// palavra, e mandava para o cliente. O cliente recebia a instrução interna.
// A regra agora: a Jade INTERPRETA o comando (decodificarComandoDono, em
// llm.js, via Claude) e responde ao cliente com as próprias palavras.
// Este arquivo só tem os dois socorros determinísticos, sem IA:
//
// 1. limparComandoDono — tira a linguagem de instrução ("diz pra ele que",
//    "fala que", "manda pra ele"...) e devolve só o conteúdo, como frase
//    para o cliente. Se sobrar só "sim"/"não"/"ok" ou uma pergunta para a
//    Jade, devolve null: não há o que mandar ao cliente sem inventar.
// 2. identificarCliente — acha de qual cliente o comando está falando, pelo
//    primeiro nome mencionado na instrução. Só vale se for UM cliente.
//    "Lucciano" nunca é usado para identificar: dono e cliente têm o mesmo
//    nome, e adivinhar mandaria a mensagem para a pessoa errada.

const PREFIXOS_INSTRUCAO = [
  "diz pra ele que", "diz pra ela que", "diz pro cliente que", "diz para ele que",
  "fala pra ele que", "fala pra ela que", "fala pro cliente que", "fala para ele que",
  "manda pra ele que", "manda pra ela que", "manda pro cliente que",
  "responde pra ele que", "responde pra ela que", "responde pro cliente que",
  "avisa pra ele que", "avisa pra ela que", "avisa pro cliente que",
  "pergunta pra ele se", "pergunta pra ela se", "pergunta pro cliente se",
  "diz pra ele", "diz pra ela", "diz pro cliente", "diz para ele",
  "fala pra ele", "fala pra ela", "fala pro cliente", "fala para ele",
  "manda pra ele", "manda pra ela", "manda pro cliente",
  "responde pra ele", "responde pra ela", "responde pro cliente",
  "avisa ele que", "avisa ela que", "avisa o cliente que",
  "diz que", "fala que", "manda que", "responde que", "avisa que",
  "avisa ele", "avisa ela", "avisa o cliente",
  "diz pra", "fala pra", "manda pra", "responde pra",
  "diz", "fala", "manda", "responde", "avisa",
];

const RESPOSTA_CURTA_DEMAIS = /^(sim|não|nao|pode|ok|beleza|fechado|liberado|pode sim|não pode|nao pode|sim, pode|não, não pode)[.!]?$/i;

function limparComandoDono(texto) {
  let t = (texto || "").trim();
  if (!t) return null;
  // Pergunta para a Jade, não instrução para o cliente: não há o que mandar
  if (t.endsWith("?") && !/^(diz|fala|manda|responde|avisa|pergunta)\b/i.test(t)) return null;
  // Tira aspas que o dono às vezes coloca ao redor da frase
  t = t.replace(/^["“”']+|["“”']+$/g, "").trim();
  // Tira os prefixos de instrução, do mais longo para o mais curto
  let mudou = true;
  while (mudou) {
    mudou = false;
    const baixo = t.toLowerCase();
    for (const pre of PREFIXOS_INSTRUCAO) {
      if (baixo.startsWith(pre + " ") || baixo === pre) {
        t = t.slice(pre.length).trim();
        mudou = true;
        break;
      }
    }
  }
  // "diz pro Wanzer que..." -> depois de tirar o "diz", sobra "pro Wanzer que..."
  // Tira o "pro <nome> que" / "para o <nome> que" que sobra no começo.
  t = t.replace(/^(pro|para o|para a)\s+\S+\s+que\s+/i, "");
  // "sim, o carro tá liberado" -> "O carro tá liberado" (o "sim" era para a Jade)
  t = t.replace(/^(sim|não|nao)[,;]\s*/i, "");
  if (!t || RESPOSTA_CURTA_DEMAIS.test(t)) return null;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function identificarCliente(instrucao, conversas) {
  const t = (instrucao || "").toLowerCase();
  const achados = [];
  for (const [telefone, c] of Object.entries(conversas || {})) {
    const primeiro = ((c && c.nome) || "").split(" ")[0].toLowerCase();
    if (primeiro.length < 3) continue;
    if (primeiro === "lucciano") continue; // dono e cliente têm o mesmo nome — ambíguo
    if (t.includes(primeiro)) achados.push({ telefone, nome: c.nome });
  }
  return achados.length === 1 ? achados[0] : null;
}

// decidirAcaoDono — o que fazer com a mensagem do dono, dado o resultado da
// decodificação da IA. Regra de ouro (14/12/2026): texto literal do dono só
// vai ao cliente se ele DITOU a frase ("diz pra ele que..."). Contexto que
// ele explicou ("ele quer adquirir um BYD") e decisão seca ("não dá para
// dar desconto") nunca são copiados: contexto fica guardado esperando a
// decisão; decisão é interpretada pela IA e respondida nas palavras da Jade.
const DITADO = /^(diz|fala|manda|responde|avisa|pergunta)\b/i;

function decidirAcaoDono(decode, texto) {
  if (decode && decode.tipo === "resposta" && decode.texto) {
    return { acao: "enviar", texto: decode.texto };
  }
  if (decode && decode.tipo === "contexto") {
    return { acao: "contexto" };
  }
  // IA indisponível (falha): socorro conservador. Só envia se o dono ditou
  // a frase; qualquer outra coisa vira contexto guardado, nunca cópia.
  if (DITADO.test((texto || "").trim())) {
    const limpo = limparComandoDono(texto);
    if (limpo) return { acao: "enviar", texto: limpo };
  }
  return { acao: "contexto" };
}

module.exports = { limparComandoDono, identificarCliente, decidirAcaoDono };
