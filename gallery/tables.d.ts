declare module 'virtual:tables' {
  const tables: Record<'lobby' | 'clue' | 'clues' | 'vote' | 'result', import('../src/types/game').GameState>
  export default tables
}
