import {
  generateClassicPuzzle,
  generateKillerPuzzle,
  generateArrowPuzzle,
} from './sudokuEngine.js';

self.addEventListener('message', (event) => {
  const { requestId, type, mode, difficulty } = event.data;

  if (type === 'GENERATE_PUZZLE') {
    try {
      let puzzle;
      if (mode === 'killer') {
        puzzle = generateKillerPuzzle(difficulty);
      } else if (mode === 'arrow') {
        puzzle = generateArrowPuzzle(difficulty);
      } else {
        puzzle = generateClassicPuzzle(difficulty);
      }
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
