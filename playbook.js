// Playbook da Jade - versão código
// Baseado no briefing da 2L Locadora + PLAYBOOK.md
// Regra central: se está aqui em NAO_SEI, a Jade NÃO inventa.
// Exceção: recarga NÃO está mais aqui. Desde 11/12/2026 a Jade responde recarga
// com base na internet/manual (recarga.js) e busca o carregador mais próximo no mapa.
// Ela conversa com o superior (LUCCIANO, sem dizer o nome ao cliente), anota a pendência e mantém a conversa.

const NAO_SEI = [
  // cada item: palavras que o cliente usa -> assunto que a Jade não sabe
  { palavras: ["desconto", "mais barato", "valor menor", "negociar", "abaixar", "r$ 1500", "r$1500", "1500 por semana"], assunto: "desconto no valor semanal" },
  { palavras: ["mensal", "mensalidade", "por mês", "valor mensal", "4 anos", "quatro anos", "longo prazo", "fidelidade", "48 meses"], assunto: "valor mensal / contrato longo" },
  { palavras: ["caução parcelada", "caucao parcelada", "diluir", "diluída", "diluida", "parcelar a caução", "parcelar a caucao"], assunto: "caução parcelada / diluída" },
  { palavras: ["seguro", "proteção veicular", "protecao veicular", "franquia do seguro", "apólice", "apolice"], assunto: "seguro / proteção veicular e franquia" },
  { palavras: ["franquia de km", "limite de km", "quantos km", "km por dia", "km por semana", "quilometragem"], assunto: "franquia / limite de km" },
  { palavras: ["multa", "atraso", "atrasou", "não paguei", "nao paguei", "bloqueio", "bloquear", "recolhimento", "recolher o carro", "o que acontece se"], assunto: "multa / atraso / bloqueio" },
  { palavras: ["outro carro", "outro modelo", "outro veículo", "outro veiculo", "tem outro", "só esse"], assunto: "outro carro além do Dolphin Mini" },
  { palavras: ["vender", "venda", "seminovo", "seminovos", "mult results", "comprar um carro", "financiamento"], assunto: "venda de carro / Mult Results" },
  { palavras: ["placa do segundo", "renavam do segundo", "km do segundo", "segundo carro"], assunto: "dados do segundo carro" },
];

// Frase de fuga - sempre a mesma estrutura, nunca inventar:
// 1. reconhece, 2. diz que vai conversar com o superior (sem dizer o nome), 3. mantém a conversa com algo que ela sabe.
function respostaNaoSei(assunto, ehPrimeira, nome) {
  const intro = ehPrimeira ? `Oi ${nome}! Aqui é a Jade, da 2L Locação 😊\n\n` : "";
  return intro + `Boa pergunta, essa de ${assunto} eu vou conversar com meu superior pra não te passar informação errada.\n\nJá anotei aqui e vou conversar com ele rapidinho. Enquanto isso, me diz: você já trabalha com aplicativo ou tá começando agora?`;
}

function acharNaoSei(texto) {
  const t = (texto || "").toLowerCase();
  return NAO_SEI.find((item) => item.palavras.some((p) => t.includes(p))) || null;
}

module.exports = { NAO_SEI, respostaNaoSei, acharNaoSei };
