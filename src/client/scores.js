// Personal bests kept in the browser (bonus: score persistence).
const STORAGE_KEY = 'red-tetris-scores';

export const readScores = (storage = window.localStorage) => {
  const stored = storage.getItem(STORAGE_KEY);
  if (!stored) return [];
  const scores = JSON.parse(stored);
  if (!Array.isArray(scores)) throw new Error('Saved scores are not in a valid format.');
  return scores.filter(entry =>
    entry && typeof entry.name === 'string' && Number.isFinite(entry.score)
  );
};

export const mergeScore = (scores, name, score) => {
  const key = name.toLowerCase();
  const previous = scores.find(entry => entry.name.toLowerCase() === key);
  const best = Math.max(score, previous?.score || 0);
  return [
    ...scores.filter(entry => entry.name.toLowerCase() !== key),
    { name, score: best }
  ].sort((left, right) => right.score - left.score).slice(0, 5);
};

export const saveScore = (name, score, storage = window.localStorage) => {
  const next = mergeScore(readScores(storage), name, score);
  storage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
};
