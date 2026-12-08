// Nomes legíveis dos jogos. A chave (game_key) é a que o Unity envia.
// Adiciona aqui os teus jogos: 'chave_no_unity': 'Nome que aparece no relatório'
export const GAME_LABELS = {
  // memoria: 'Jogo da Memória',
  // sequencias: 'Sequências',
}

export function gameLabel(key) {
  return GAME_LABELS[key] ?? key
}
