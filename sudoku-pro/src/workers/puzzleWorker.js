import { generatePuzzleWithSeed } from './sudokuEngine.js';

self.addEventListener('message', (event) => {
  const { requestId, type, mode, difficulty, seed } = event.data;

  if (type === 'GENERATE_PUZZLE') {
    try {
      const puzzle = generatePuzzleWithSeed(mode, difficulty, seed);
      self.postMessage({ requestId, ok: true, puzzle });
    } catch (error) {
      self.postMessage({
        requestId,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
});
