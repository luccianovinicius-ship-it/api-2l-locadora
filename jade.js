// Jade - regras de atendimento da 2L Locadora
// REGRA DE HUMANIZAÇÃO 1: ela só se apresenta na PRIMEIRA mensagem da conversa.
// Depois disso, responde direto, como uma pessoa que já está conversando.
// Nada de "Oi! Aqui é a Jade, da 2L Locação" em toda mensagem.
// REGRA DE HUMANIZAÇÃO 2: ela NÃO empurra fechamento. Responde a dúvida
// primeiro, com calma, e só fala em fechar quando o CLIENTE disser que
// quer fechar / alugar. Pergunta aberta no fim, nunca "Quer fechar?" logo
// depois de responder um valor.

const VALORES = {
  diaria: 220,
  semanal: 1600,
  caucao: 9000,
  carro: "BYD Dolphin Mini",
  endereco: "Av. Nhamundá, 557 - Centro, Manaus/AM - CEP 69025-025",
};

// ehPrimeira = true só na primeira mensagem que o cliente manda.
// Nas próximas, a Jade já conhece ele e não se apresenta de novo.
function responder(texto, nome = "amigo", ehPrimeira = true) {
  const t = (texto || "").toLowerCase();
  const primeiroNome = (nome || "amigo").split(" ")[0];
  // Só na primeira mensagem ela se apresenta. Depois, nada de apresentação.
  const intro = ehPrimeira ? `Oi ${primeiroNome}! Aqui é a Jade, da 2L Locação 😊\n\n` : "";

  // Não trabalhamos com aeronave
  if (t.includes("aeronave") || t.includes("avião") || t.includes("aviao") || t.includes("helicóptero") || t.includes("helicoptero")) {
    if (ehPrimeira) return intro + "A gente aluga carros, não trabalhamos com aeronave. Temos o BYD Dolphin Mini disponível, quer saber como funciona o aluguel dele?";
    return "A gente só trabalha com carro, aeronave a gente não tem. Mas o BYD Dolphin Mini está disponível, quer saber como funciona?";
  }

  // Localização - REGRA: perguntar primeiro se quer saber como funciona
  if (t.includes("localiza") || t.includes("onde fica") || t.includes("endereço") || t.includes("endereco") || t.includes("onde vocês") || t.includes("onde voces")) {
    if (ehPrimeira) return `Estamos na ${VALORES.endereco}.\n\nAntes de você vir até aqui, quer que eu te explique rapidinho como funciona o aluguel? Aí você já vem sabendo os valores e o que precisa 😊`;
    return `A gente fica na ${VALORES.endereco}.\n\nQuer que eu te explique rapidinho como funciona antes de você vir? Aí você já vem sabendo os valores e o que precisa 😊`;
  }

  // Valores / como funciona - responde a dúvida, sem empurrar fechamento.
  // Só pergunta o que o cliente precisa saber a mais. Fechar só quando ele disser que quer.
  if (t.includes("valor") || t.includes("preço") || t.includes("preco") || t.includes("quanto") || t.includes("como funciona") || t.includes("aluguel") || t.includes("alugar") || t.includes("disponível") || t.includes("disponivel")) {
    const corpo = `Temos o ${VALORES.carro} disponível:\n• R$ ${VALORES.semanal}/semana (pagamento toda segunda até 18h)\n• Caução de R$ ${VALORES.caucao}\n• Para motorista de aplicativo, com CNH com EAR\n\nFicou alguma dúvida sobre os valores ou sobre como funciona? Pode perguntar à vontade.`;
    if (ehPrimeira) return intro + corpo;
    return corpo;
  }

  // Documentos
  if (t.includes("documento") || t.includes("cnh") || t.includes("quero fechar") || t.includes("quero alugar") || t.includes("fechar")) {
    if (ehPrimeira) return intro + `Para fechar preciso de:\n• RG e CPF\n• CNH válida com EAR\n• Comprovante de endereço\n• Cadastro ativo no app de motorista\n\nPode me mandar as fotos aqui mesmo. Depois eu te envio o contrato para assinar no Gov.br.`;
    return `Para fechar preciso de:\n• RG e CPF\n• CNH válida com EAR\n• Comprovante de endereço\n• Cadastro ativo no app de motorista\n\nPode me mandar as fotos aqui mesmo. Depois eu te envio o contrato para assinar no Gov.br.`;
  }

  // Saudação - sem empurrar, só abre a conversa
  if (t.includes("oi") || t.includes("olá") || t.includes("ola") || t.includes("bom dia") || t.includes("boa tarde") || t.includes("boa noite")) {
    if (ehPrimeira) return `Oi! Aqui é a Jade, da 2L Locação 😊 Me diz o que você tá procurando que eu te ajudo.`;
    return "Oi! Tudo bem? Me diz o que você precisa que eu já te ajudo.";
  }

  // Padrão - não deixa o cliente sem resposta, sem se apresentar de novo
  if (ehPrimeira) return intro + "Pode me dizer o que você precisa? Se quiser, já te explico como funciona o aluguel do nosso BYD Dolphin Mini.";
  return "Pode me dizer o que você precisa? Se quiser, já te explico como funciona o aluguel do nosso BYD Dolphin Mini.";
}

module.exports = { responder, VALORES };
