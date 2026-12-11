// Jade - atendimento da 2L Locadora, versão conversa fluida + Playbook
// Playbook completo em PLAYBOOK.md, versão código em playbook.js
// Regra central: se está no playbook como NÃO SEI, a Jade NÃO inventa.
// Ela conversa com o superior (sem dizer o nome ao cliente), anota a pendência e mantém a conversa.
const { acharNaoSei, respostaNaoSei } = require("./playbook.js");
const { PORTA, COMO_CARREGAR, buscarMaisProximo, formatarEstacoes, mapaLink } = require("./recarga.js");

// Jade - atendimento da 2L Locadora, versão conversa fluida
//
// Por que a versão anterior travava:
// ela era só "pergunta -> resposta pronta". Cada mensagem caía no mesmo
// bloco, repetia tudo e já empurrava fechamento. Não lembrava o que já
// tinha dito, nem o que o cliente já tinha perguntado.
//
// Agora ela funciona como conversa de verdade:
// 1. Só se apresenta na PRIMEIRA mensagem.
// 2. Lembra o que já disse (histórico) e NÃO repete o mesmo bloco.
// 3. Responde só o que foi perguntado. Se perguntou da caução, fala só da caução.
// 4. Não empurra fechamento. Só fala em fechar quando o CLIENTE disser que quer.
// 5. Faz uma pergunta por vez, para puxar a conversa: pra quando precisa,
//    já trabalha com app, etc. Mensagem curta, como pessoa.

const VALORES = {
  diaria: 220,
  semanal: 1600,
  caucao: 9000,
  carro: "BYD Dolphin Mini",
  endereco: "Av. Nhamundá, 557 - Centro, Manaus/AM - CEP 69025-025",
};

function jaDisse(historico, trecho) {
  return (historico || []).some((m) => m.de === "jade" && m.texto.includes(trecho));
}
// Pergunta repetitiva é o que mais entrega robô e irrita o cliente.
// Antes de perguntar qualquer coisa, verifica se já perguntou ou se ele já respondeu.
function jaPerguntou(historico, palavras) {
  return (historico || []).some((m) => m.de === "jade" && palavras.some((w) => (m.texto || "").toLowerCase().includes(w)));
}
function clienteJaDisse(historico, palavras) {
  return (historico || []).some((m) => m.de === "cliente" && palavras.some((w) => (m.texto || "").toLowerCase().includes(w)));
}

// Humanizar: nunca repetir sempre a mesma frase. Escolhe uma variação.
// Assim a conversa não fica robotizada, cada resposta sai um pouco diferente.
function escolher(lista) {
  return lista[Math.floor(Math.random() * lista.length)];
}
const PERGUNTA_APP = [
  "Você já trabalha com aplicativo ou tá começando agora?",
  "É pra trabalhar com app, né?",
  "Você já roda com app ou vai começar agora?",
];
const PERGUNTA_QUANDO = [
  "Pra quando você tá pensando em precisar do carro?",
  "E quando você ia precisar dele?",
  "Tá precisando pra quando, mais ou menos?",
];
const FECHO_LEVE = [
  "Me diz se ficou alguma dúvida, tá?",
  "Qualquer coisa pode perguntar, tá?",
  "Se tiver mais alguma dúvida, pode falar.",
  "",
];

function responder(texto, nome = "amigo", ehPrimeira = true, historico = []) {
  const t = (texto || "").toLowerCase().trim();
  const primeiroNome = (nome || "amigo").split(" ")[0];
  const jaConversouAntes = (historico || []).length > 0;
  const intro = (ehPrimeira && !jaConversouAntes) ? `Oi ${primeiroNome}! Aqui é a Jade, da 2L Locação 😊\n\n` : "";
  const jaPreco = jaDisse(historico, "R$ 1600") || jaDisse(historico, "R$ 1.600");
  const jaCaucao = jaDisse(historico, "Caução de R$") || jaDisse(historico, "caução é de R$");

  // --- Não trabalhamos com aeronave ---
  if (t.includes("aeronave") || t.includes("avião") || t.includes("aviao") || t.includes("helicóptero") || t.includes("helicoptero")) {
    return (ehPrimeira ? intro : "") + "A gente só trabalha com carro, aeronave a gente não tem não. O que a gente tem é o BYD Dolphin Mini, quer que eu te explique como funciona o aluguel dele?";
  }

  // --- Fechar: SÓ quando o cliente diz que quer fechar / alugar ---
  if (t.includes("quero fechar") || t.includes("quero alugar") || t.includes("vamos fechar") || t.includes("pode fechar") || t.includes("fechar com você") || t.includes("fechar com voce")) {
    return "Perfeito, vamos fechar então.\n\nPra isso eu vou precisar de umas coisinhas: RG e CPF, CNH válida com EAR, comprovante de endereço e o cadastro ativo no app.\n\nPode me mandar as fotos aqui mesmo? Depois eu te envio o contrato pra assinar no Gov.br.";
  }

  // --- RECARGA: agora a Jade SABE, com base na internet / manual ---
  // 1. Onde fica a porta / onde coloca o carregador -> explica a porta
  // 2. Onde carrega / carregador mais próximo -> pede bairro/endereço,
  //    depois busca no mapa com base no endereço que o cliente passar.
  if (t.includes("onde fica a porta") || t.includes("onde coloca o carregador") || t.includes("onde coloco o carregador") || t.includes("onde é a porta") || t.includes("onde e a porta") || t.includes("porta de carregamento") || t.includes("portinhola")) {
    return PORTA + "\n\nQuer que eu te explique como carregar, passo a passo?";
  }
  if (t.includes("recarga") || t.includes("recarregar") || t.includes("carregamento") || t.includes("onde carrega") || t.includes("onde carrego") || t.includes("carregador mais pr") || t.includes("eletroposto") || t.includes("onde carregar") || t.includes("carregar o carro")) {
    // Se o cliente já passou bairro/endereço nesta mensagem ou no histórico, busca o mais próximo
    const textoCompleto = t + " " + (historico || []).map((m) => (m.texto || "").toLowerCase()).join(" ");
    const bairrosConhecidos = ["flores", "chapada", "centro", "raiz", "planalto", "cachoeirinha", "adrian", "djalma", "nilton", "tef", "lindoso", "cidade nova", "parque 10", "parque dez", "constantinopla"];
    const temEndereco = bairrosConhecidos.some((b) => textoCompleto.includes(b)) || t.includes("av.") || t.includes("avenida") || t.includes("rua") || t.includes("moro") || t.includes("estou");
    if (temEndereco) {
      const lista = buscarMaisProximo(textoCompleto);
      return "Achei esses mais próximos de você em Manaus:\n\n" + formatarEstacoes(lista, texto);
    }
    // Sem endereço ainda: explica como carrega e pede o endereço
    return COMO_CARREGAR + "\n\nE pra te passar o carregador mais próximo de você, me diz em qual bairro você está, ou manda seu endereço? Aí eu procuro no mapa pra você.";
  }

  // --- RECARGA (continuação): cliente respondeu com bairro/endereço ---
  // Se a última mensagem da Jade pediu bairro/endereço para recarga,
  // a resposta do cliente é o endereço, mesmo sem a palavra "recarga".
  const ultimaJade = [...(historico || [])].reverse().find((m) => m.de === "jade");
  const pediuEndereco = ultimaJade && (ultimaJade.texto.includes("qual bairro você está") || ultimaJade.texto.includes("manda seu endereço"));
  const bairros = ["flores", "chapada", "centro", "raiz", "planalto", "cachoeirinha", "adrian", "djalma", "nilton", "tef", "lindoso", "cidade nova", "parque 10", "parque dez", "constantinopla", "são jorge", "sao jorge"];
  const temBairro = bairros.some((b) => t.includes(b));
  if (pediuEndereco || temBairro) {
    // Só trata como endereço de recarga se tem bairro no texto,
    // ou se é uma resposta curta sem pergunta (ex: "Flores", "Av. X, 123").
    // Se ele perguntou outra coisa (desconto, valor...), NÃO é endereço.
    const eraRecarga = temBairro || (pediuEndereco && !t.includes("?") && t.length < 80 && !t.includes("desconto") && !t.includes("valor") && !t.includes("pre") && !t.includes("cau") && !t.includes("quanto"));
    if (eraRecarga) {
      const lista = buscarMaisProximo(t);
      return "Achei esses mais próximos de você em Manaus:\n\n" + formatarEstacoes(lista, texto);
    }
  }

  // --- PLAYBOOK: pergunta que a Jade NÃO sabe -> NÃO inventa ---
  // Desconto, mensal, 4 anos, seguro, km, recarga, multa, outro carro, venda...
  // Ela conversa com o superior (sem dizer o nome ao cliente), anota a pendência e mantém a conversa.
  const naoSei = acharNaoSei(texto);
  if (naoSei) return respostaNaoSei(naoSei.assunto, ehPrimeira, primeiroNome);

  // --- OBJEÇÕES com empatia (LAER leve, fallback sem IA) ---
  // Preço alto: reconhece, sentir-sentiu-descobriu, conta dos 3 dias
  if (t.includes("caro") || (t.includes("muito") && (t.includes("semana") || t.includes("valor") || t.includes("preço") || t.includes("preco"))) || t.includes("pesado") || t.includes("salgado") || t.includes("tá alto") || t.includes("ta alto")) {
    return "Entendo, R$ 1.600 por semana pesa no planejamento, faz sentido você pensar bem.\n\nOutros motoristas me falaram a mesma coisa no começo — e o que eles me contaram depois é que, sem a gasolina, a conta da semana mudou pra eles. Na média de R$ 500 a R$ 600 por dia, o aluguel equivale a uns 3 dias de trabalho na semana.\n\nQuer que eu te ajude a fazer essa conta com a sua rotina?";
  }
  // Caução alta: reconhece e escala ao superior, sem prometer
  if ((t.includes("caução") || t.includes("caucao")) && (t.includes("alta") || t.includes("muito") || t.includes("pesado") || t.includes("não tenho") || t.includes("nao tenho"))) {
    return "Entendo perfeitamente, é um valor alto mesmo, e é normal estranhar.\n\nO que eu posso fazer é conversar com meu superior sobre a sua situação — não posso te prometer nada diferente agora, tá?\n\nMe diz como você tava pensando em organizar esse valor, pra eu levar a conversa certinha pra ele?";
  }
  // Sinal de compra: pergunta de prazo/início ou "o que precisa pra pegar" -> próximo passo
  if (t.includes("quando posso pegar") || t.includes("quando começo") || t.includes("quando comeco") || t.includes("como faço pra pegar") || t.includes("como faco pra pegar") || t.includes("o que precisa pra pegar") || t.includes("o que precisa para pegar") || t.includes("posso pegar quando") || t.includes("começa quando") || t.includes("comeca quando")) {
    return "Pra pegar o carro você precisa de RG e CPF, CNH com EAR, comprovante de endereço e o cadastro ativo no app, mais a caução.\n\nQuer que eu já deixe seu cadastro adiantado? E me diz: você prefere começar já na próxima segunda ou na outra?";
  }

  // --- Caução, pergunta específica: responde SÓ a caução, não repete tudo ---
  if (t.includes("caução") || t.includes("caucao") || t.includes("depósito") || t.includes("deposito") || t.includes("garantia")) {
    if (jaCaucao) return "Isso mesmo, R$ 9.000.";
    return "A caução é R$ 9.000, é a garantia do carro. Paga no fechamento, junto com a primeira semana.";
  }

  // --- Pagamento: responde SÓ o pagamento ---
  if (t.includes("como paga") || t.includes("como pago") || t.includes("pagamento") || t.includes("pix") || t.includes("quando paga") || t.includes("toda segunda") || t.includes("segunda-feira")) {
    return "É semanal, toda segunda até 18h, via Pix. É da semana que passou, tá?";
  }

  // --- Prazo / quanto tempo ---
  if (t.includes("quanto tempo") || t.includes("por quanto tempo") || t.includes("prazo") || t.includes("duração") || t.includes("duracao") || t.includes("mês") || t.includes("meses") || t.includes("semanas")) {
    return "É semanal, você fica o tempo que precisar, renovando semana a semana. Tá pensando em ficar por quanto tempo, mais ou menos?";
  }

  // --- CNH / EAR ---
  if (t.includes("cnh") || t.includes("ear") || t.includes("habilitação") || t.includes("habilitacao") || t.includes("carteira")) {
    if (t.includes("não tenho") || t.includes("nao tenho") || t.includes("sem cnh")) {
      return "Entendi. Pra alugar a CNH com EAR é obrigatória, e tem que ser a sua mesmo. Assim que você tirar a sua, a gente fecha na hora, tá?";
    }
    return "Isso, tem que estar válida e com EAR, que é a observação pra trabalhar com aplicativo. A sua já tem?";
  }

  // --- Documentos (pergunta genérica, sem dizer que quer fechar ainda) ---
  if (t.includes("documento") || t.includes("precisa de que") || t.includes("o que precisa")) {
    return "Pra alugar a gente pede RG e CPF, CNH com EAR, comprovante de endereço e o cadastro ativo no app. Quer que eu te explique algum deles?";
  }

  // --- Endereço / localização ---
  if (t.includes("localiza") || t.includes("onde fica") || t.includes("endereço") || t.includes("endereco") || t.includes("onde vocês") || t.includes("onde voces")) {
    return `A gente fica na ${VALORES.endereco}.\n\nAntes de você vir, quer que eu te explique rapidinho como funciona?`;
  }

  // --- Uso com aplicativo: cliente respondeu que é pra app ---
  // Não joga preço ainda, continua despertando desejo e puxando a conversa.
  if (t.includes("aplicativo") || t.includes("app") || t.includes("uber") || t.includes("99") || t.includes("motorista")) {
    if (t.includes("não trabalho") || t.includes("nao trabalho") || t.includes("uso pessoal") || t.includes("pessoal")) {
      return "Entendi, pra uso pessoal então. O Mini é ótimo pra isso também, econômico e confortável. Tá pensando em usar quando?";
    }
    if (jaDisse(historico, "pra app ele é perfeito")) return "Que bom, então você já conhece a rotina. Pra quando você tá pensando em precisar do carro?";
    return "Show, pra app ele é perfeito. Como é elétrico, você não gasta com gasolina e roda o dia todo gastando bem menos.\n\nVocê já roda com app hoje ou vai começar agora?";
  }

  // --- Conseguir pagar / vale a pena: baseado nos locatários atuais ---
  if (t.includes("conseguir pagar") || t.includes("consigo pagar") || t.includes("da pra pagar") || t.includes("dá pra pagar") || t.includes("vale a pena") || t.includes("vou conseguir") || t.includes("será que consigo") || t.includes("quanto ganha") || t.includes("quanto dá pra") || t.includes("quanto da pra") || t.includes("faz quanto por dia") || t.includes("ganha quanto")) {
    return "Quem já aluga aqui faz em média R$ 500 a R$ 600 por dia no app.\n\nEntão o valor da semana cabe tranquilo no que você roda, tá? Claro que varia com as horas que você roda e com a demanda do dia.";
  }

  // --- Preço geral: PRIMEIRO cria conversa e desperta desejo, NÃO joga preço de cara ---
  // Só passa o valor depois que já conversou um pouco, ou se ele perguntar pela segunda vez.
  if (t.includes("valor") || t.includes("preço") || t.includes("preco") || t.includes("quanto") || t.includes("como funciona") || t.includes("aluguel") || t.includes("alugar") || t.includes("disponível") || t.includes("disponivel")) {
    if (jaPreco) return "É aquele mesmo, R$ 1.600 por semana. Quer que eu detalhe alguma parte?";
    // Já perguntou de preço antes? Se sim, agora pode passar o valor.
    const jaPerguntouPreco = (historico || []).some((m) => m.de === "cliente" && /valor|preço|preco|quanto custa|quanto é/.test((m.texto || "").toLowerCase()));
    const jaConversou = (historico || []).filter((m) => m.de === "cliente").length >= 2;
    if (jaPerguntouPreco || jaConversou) {
      const jaPergApp = jaPerguntou(historico, ["aplicativo", "app"]);
      const jaDisseApp = clienteJaDisse(historico, ["aplicativo", "app", "uber", "99", "motorista"]);
      const pergunta = (!jaPergApp && !jaDisseApp) ? "\n\n" + escolher(PERGUNTA_APP) : "";
      return intro + `O ${VALORES.carro} tá R$ ${VALORES.semanal} por semana.\n\nA caução é R$ ${VALORES.caucao}, e o pagamento é toda segunda até 18h.${pergunta}`;
    }
    // Primeira vez: não joga preço. Cria conversa, desperta desejo.
    return intro + "Me diz, você tá procurando o carro pra trabalhar com aplicativo ou pra uso pessoal?\n\nO Mini é 100% elétrico, não gasta nada de gasolina, é bem econômico pra rodar o dia todo.";
  }

  // --- Confirmação / "entendi", "ok", "certo", "sim" ---
  // Não repete nada. Puxa a conversa com UMA pergunta natural.
  if (/^(sim|isso|certo|entendi|ok|beleza|blz|pode ser|show|ótimo|otimo|perfeito|entendido)\b/.test(t) || t === "sim" || t === "ok") {
    if (!jaPreco) {
      if (jaPerguntou(historico, ["aplicativo", "app"])) return "Show!";
      return "Show! Tá procurando pra trabalhar com aplicativo, ou pra uso pessoal?";
    }
    if (jaPerguntou(historico, ["quando", "pra quando"])) return escolher(["Beleza!", "Show!", "Entendi!"]);
    return escolher(["Beleza!", "Show!", "Entendi!"]) + " " + escolher(PERGUNTA_QUANDO);
  }

  // --- Negação / "ainda não", "deixa pra depois" ---
  if (t.includes("vou pensar") || t.includes("depois eu falo") || t.includes("vou ver") || t.includes("deixa eu pensar")) {
    return "Claro, pensa com calma, tá?\n\nSó pra eu te ajudar melhor: ficou algum ponto em aberto — o valor, a caução, ou a CNH? Se for algum desses, a gente resolve junto.";
  }
  if (t.includes("ainda não") || t.includes("ainda nao") || t.includes("deixa pra depois") || t.includes("deixa para depois")) {
    return "Sem pressa, fica tranquilo. Quando quiser, é só me chamar aqui.";
  }

  // --- Agradecimento ---
  if (t.includes("obrigado") || t.includes("obrigada") || t.includes("valeu") || t.includes("agradeço")) {
    return "Por nada! Qualquer dúvida é só chamar. 😊";
  }

  // --- Saudação ---
  if (t.includes("oi") || t.includes("olá") || t.includes("ola") || t.includes("bom dia") || t.includes("boa tarde") || t.includes("boa noite")) {
    if (ehPrimeira && !jaConversouAntes) return `Oi! Aqui é a Jade, da 2L Locação 😊 Me diz o que você tá procurando que eu te ajudo.`;
    return "Me diz o que você tá procurando que eu te ajudo.";
    return "Oi! Tudo bem? O que você precisa?";
  }

  // --- Qualquer outra coisa: NÃO inventa ---
  // Se parece pergunta e não está no playbook, diz que vai conversar com o superior (sem dizer o nome).
  // Se não é pergunta, só puxa a conversa com algo que ela sabe.
  if (t.includes("?") || t.startsWith("como") || t.startsWith("quanto") || t.startsWith("qual") || t.startsWith("tem") || t.startsWith("pode") || t.startsWith("e se") || t.startsWith("o que")) {
    if (jaPerguntou(historico, ["aplicativo", "app"])) return (ehPrimeira ? intro : "") + "Boa pergunta, essa eu vou conversar com meu superior pra não te passar informação errada.\n\nJá anotei aqui e vou conversar com ele rapidinho.";
    return (ehPrimeira ? intro : "") + "Boa pergunta, essa eu vou conversar com meu superior pra não te passar informação errada.\n\nJá anotei aqui e vou conversar com ele rapidinho. Enquanto isso, " + escolher(PERGUNTA_APP).toLowerCase();
  }
  if (ehPrimeira && !jaConversouAntes) return intro + "Pode me dizer o que você precisa? Se quiser, já te explico como funciona o aluguel do nosso BYD Dolphin Mini.";
  return "Pode me dizer o que você precisa?";
  return "Entendi. Me conta um pouco mais o que você precisa, que eu te ajudo a ver o melhor jeito.";
}

module.exports = { responder, VALORES };
