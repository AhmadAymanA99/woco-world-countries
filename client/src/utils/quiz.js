// The country quiz's rules, kept apart from the page so they can be tested.

export const ROUND_SIZE = 10;
export const OPTIONS = 4;
const BEST_KEY = 'woco-quiz-best';

const shuffle = (list, random) => {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

/**
 * A round of questions from `pool` (countries with `code` and `continent`):
 * each has the `answer` and `options` (the answer and three others, shuffled).
 * The answers are all different. The wrong options come from the answer's
 * continent when it has enough countries, so they are not giveaways.
 */
export function makeRound(pool, { size = ROUND_SIZE, random = Math.random } = {}) {
  const answers = shuffle(pool, random).slice(0, size);
  return answers.map((answer) => {
    const others = pool.filter((c) => c.code !== answer.code);
    const neighbours = others.filter((c) => c.continent === answer.continent);
    const source = neighbours.length >= OPTIONS - 1 ? neighbours : others;
    const wrong = shuffle(source, random).slice(0, OPTIONS - 1);
    return { answer, options: shuffle([answer, ...wrong], random) };
  });
}

/** The best score kept in this browser for a question type and region. */
export function bestScore(mode, region) {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) || '{}')[`${mode}:${region || 'all'}`] ?? null;
  } catch {
    return null;
  }
}

/** Saves `score` if it beats the best so far; returns whether it did. */
export function saveScore(mode, region, score) {
  const best = bestScore(mode, region);
  if (best != null && score <= best) return false;
  try {
    const all = JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
    localStorage.setItem(BEST_KEY, JSON.stringify({ ...all, [`${mode}:${region || 'all'}`]: score }));
  } catch {
    // Storage full or blocked: the score just isn't remembered.
  }
  return true;
}
