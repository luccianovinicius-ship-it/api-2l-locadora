// Jade - regras de atendimento da 2L Locadora
// Tudo aqui é simples: recebe o texto do cliente, devolve a resposta pronta.
// Depois a gente liga a IA de verdade aqui dentro, sem mudar o resto.

const VALORES = {
  diaria: 220,
  semanal: 1600,
  caucao: 9000,
  carro: "BYD Dolphin Mini",
  endereco: "Av. Nhamundá, 557 - Centro, Manaus/AM - CEP 69025-025",
};

function responder(texto, nome = "amigo") {
  const t = (texto || "").toLowerCase();

  // Não trabalhamos com aeronave
  if (t.includes("aeronave") || t.includes("avião") || t.includes("aviao") || t.includes("helicóptero") || t.includes("helicoptero")) {
    return "Oi! Aqui é a Jade, da 2L Locação 😊 A gente aluga carros, não trabalhamos com aeronave. Temos o BYD Dolphin Mini disponível, quer saber como funciona o aluguel dele?";
  }

  // Localização - REGRA: perguntar primeiro se quer saber como funciona
  if (t.includes("localiza") || t.includes("onde fica") || t.includes("endereço") || t.includes("endereco") || t.includes("onde vocês") || t.includes("onde voces")) {
    return `Estamos na ${VALORES.endereco}.\n\nAntes de você vir até aqui, quer que eu te explique rapidinho como funciona o aluguel? Aí você já vem sabendo os valores e o que precisa 😊`;
  }

  // Valores / como funciona
  if (t.includes("valor") || t.includes("preço") || t.includes("preco") || t.includes("quanto") || t.includes("como funciona") || t.includes("aluguel") || t.includes("alugar") || t.includes("disponível") || t.includes("disponivel")) {
    return `Oi ${nome}! Aqui é a Jade, da 2L Locação 😊\n\nTemos o ${VALORES.carro} disponível:\n• R$ ${VALORES.semanal}/semana (pagamento toda segunda até 18h)\n• Caução de R$ ${VALORES.caucao}\n• Para motorista de aplicativo, com CNH com EAR\n\nQuer fechar? Me diz pra quando você precisa e eu te passo os próximos passos.`;
  }

  // Documentos
  if (t.includes("documento") || t.includes("cnh") || t.includes("quero fechar") || t.includes("quero alugar") || t.includes("fechar")) {
    return `Perfeito! Para fechar preciso de:\n• RG e CPF\n• CNH válida com EAR\n• Comprovante de endereço\n• Cadastro ativo no app de motorista\n\nPode me mandar as fotos aqui mesmo. Depois eu te envio o contrato para assinar no Gov.br.`;
  }

  // Saudação
  if (t.includes("oi") || t.includes("olá") || t.includes("ola") || t.includes("bom dia") || t.includes("boa tarde") || t.includes("boa noite")) {
    return `Oi! Aqui é a Jade, da 2L Locação 😊 Você tem interesse em alugar um carro? Temos o BYD Dolphin Mini disponível.`;
  }

  // Padrão - não deixa o cliente sem resposta
  return `Oi! Aqui é a Jade, da 2L Locação 😊 Pode me dizer o que você precisa? Se quiser, já te explico como funciona o aluguel do nosso BYD Dolphin Mini.`;
}

module.exports = { responder, VALORES };
