// Recarga do BYD Dolphin Mini - baseado na internet / manual BYD
// Fontes pesquisadas em 11/12/2026:
// - Manual do Proprietário BYD Dolphin Mini (BYD Brasil, seção 4)
// - evkx.net: porta na lateral dianteira direita
// - BYD Brasil / ficha técnica: AC Tipo 2 até 6,6 kW, DC CCS2 até 40 kW (GS) / 30 kW (GL)
// - Recarregados / PlugShare / OndeCarregar: eletropostos em Manaus
//
// Aviso: preço e funcionamento de cada eletroposto mudam. A Jade sempre
// diz para confirmar no app da rede / no local antes de ir.

const PORTA = "A porta de carregamento fica na lateral dianteira direita do carro, do lado do passageiro. Com o carro desligado e destravado, é só pressionar a portinhola que ela abre.";

const COMO_CARREGAR =
  "Para carregar:\n" +
  "1. Desligue o carro e destrave as portas\n" +
  "2. Pressione a portinhola da lateral dianteira direita para abrir\n" +
  "3. Para carga lenta (AC), tire só a tampa de cima e encaixe o conector Tipo 2\n" +
  "4. Para carga rápida (DC), use o conector CCS2, na parte de baixo\n" +
  "5. Confira no painel se a energia está entrando\n\n" +
  "Em casa dá para carregar com o carregador portátil que vem com o carro, numa tomada aterrada, ou com um wallbox. Na rápida, de 10% a 80% leva cerca de 30 a 35 minutos. Na lenta em casa, de 0 a 100% leva cerca de 4h30.";

// Eletropostos conhecidos em Manaus (dez/2026, confirmar no app antes de ir)
// Lista curta, só os mais citados. Não inventar endereço que não está aqui.
const ESTACOES = [
  { nome: "Eletropostos Critéria", endereco: "Rua da Indústria, Chapada — atrás da BYD, esquina da Mercedes", tipo: "Rápida DC 80 kW / 60 kW, CCS2", preco: "R$ 1,40/kWh", bairros: ["chapada", "djalma", "adrianópolis", "adrianopolis"] },
  { nome: "Via Sul Eletroposto", endereco: "Av. Tefé, 27 — Raiz", tipo: "Rápida DC até 120 kW e AC", preco: "confirmar no local", bairros: ["raiz", "tefé", "tefe", "cachoeirinha", "centro"] },
  { nome: "Urutau Eletroposto", endereco: "Av. Constantinopla — Planalto", tipo: "Rápida DC 60 kW", preco: "R$ 1,50/kWh", bairros: ["planalto", "constantinopla", "lírio", "lirio"] },
  { nome: "Sollarium Shopping", endereco: "Av. Prof. Nilton Lins, 33-77 — Flores", tipo: "Lenta AC, Tipo 2", preco: "confirmar no local", bairros: ["flores", "nilton lins", "parque 10", "parque dez"] },
  { nome: "Amazon Ev — Millenium Medical Tower", endereco: "Av. Djalma Batista, 1661 — Chapada", tipo: "Lenta AC, Tipo 2", preco: "confirmar no local", bairros: ["chapada", "djalma", "adrianópolis", "adrianopolis"] },
  { nome: "Eletroposto Brasil II", endereco: "Av. Gov. José Lindoso, 2560", tipo: "Eletroposto, confirmar conector no local", preco: "confirmar no local", bairros: ["lindoso", "jorge teixeira", "cidade nova", "cidade de deus"] },
  { nome: "BYD Parvi Manaus", endereco: "Concessionária BYD em Manaus — Chapada", tipo: "Rápida DC 60 kW, CCS2", preco: "confirmar no local", bairros: ["chapada", "parvi", "byd"] },
];

function mapaLink(endereco) {
  const q = encodeURIComponent(`carregador de carro elétrico perto de ${endereco}, Manaus`);
  return `https://www.google.com/maps/search/?api=1&query=${q}`;
}

function buscarMaisProximo(texto) {
  const t = (texto || "").toLowerCase();
  const achadas = ESTACOES.filter((e) => e.bairros.some((b) => t.includes(b)));
  // Se achou por bairro, devolve essas. Se não, devolve 3 mais centrais + link do mapa.
  return achadas.length ? achadas.slice(0, 3) : ESTACOES.slice(0, 3);
}

function formatarEstacoes(lista, enderecoCliente) {
  const linhas = lista.map((e) => `• ${e.nome} — ${e.endereco}\n  ${e.tipo} — ${e.preco}`).join("\n");
  const link = mapaLink(enderecoCliente || "Manaus");
  return `${linhas}\n\nVeja no mapa, com a sua localização:\n${link}\n\nConfere no app da rede (PlugShare / Recarregados) antes de ir, porque preço e funcionamento podem mudar, tá?`;
}

module.exports = { PORTA, COMO_CARREGAR, ESTACOES, buscarMaisProximo, formatarEstacoes, mapaLink };
