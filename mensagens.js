// Jade fala como gente no WhatsApp: várias mensagens curtas,
// uma ideia por mensagem, em vez de um textão numa só.
// Regra: 2 a 3 mensagens no normal, no máximo 4.
// Cada parágrafo (\n\n) vira uma mensagem. Parágrafo muito longo
// (> 260 caracteres) é quebrado em frases, sem cortar frase no meio.

function dividirEmMensagens(texto) {
  if (!texto) return [];
  const paragrafos = String(texto)
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  const mensagens = [];
  for (const p of paragrafos) {
    if (p.length <= 260) {
      mensagens.push(p);
      continue;
    }
    // Parágrafo longo com linhas (lista, passos, estações): agrupa linhas, sem cortar linha no meio
    if (p.includes("\n")) {
      const linhas = p.split("\n").map((l) => l.trim()).filter(Boolean);
      let atual = "";
      for (const linha of linhas) {
        if (!atual) atual = linha;
        else if ((atual + "\n" + linha).length <= 260) atual += "\n" + linha;
        else { mensagens.push(atual); atual = linha; }
      }
      if (atual) mensagens.push(atual);
      continue;
    }
    // Parágrafo longo sem linhas: quebra por frase
    const frases = p.match(/[^.!?]+[.!?]+["”)]?/g) || [p];
    let atual = "";
    for (const f of frases) {
      const frase = f.trim();
      if (!atual) {
        atual = frase;
      } else if ((atual + " " + frase).length <= 260) {
        atual += " " + frase;
      } else {
        mensagens.push(atual);
        atual = frase;
      }
    }
    if (atual) mensagens.push(atual);
  }
  // No máximo 4 mensagens: junta o resto na última
  if (mensagens.length > 4) {
    const primeiras = mensagens.slice(0, 3);
    const resto = mensagens.slice(3).join("\n\n");
    return [...primeiras, resto];
  }
  return mensagens;
}

function esperar(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

module.exports = { dividirEmMensagens, esperar };
