import { makeRound, bestScore, saveScore } from './quiz';

// A repeatable "random" for the tests.
const seeded = (seed = 7) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

const country = (code, continent) => ({ code, continent, name: code });
const pool = [
  ...['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7'].map((c) => country(c, 'Africa')),
  ...['E1', 'E2', 'E3', 'E4', 'E5', 'E6'].map((c) => country(c, 'Europe')),
  country('O1', 'Oceania'), country('O2', 'Oceania'),
];

describe('makeRound', () => {
  it('asks ten different countries, each among four different options', () => {
    const round = makeRound(pool, { random: seeded() });
    expect(round).toHaveLength(10);
    expect(new Set(round.map((q) => q.answer.code)).size).toBe(10);
    for (const { answer, options } of round) {
      expect(options).toHaveLength(4);
      expect(new Set(options.map((o) => o.code)).size).toBe(4);
      expect(options).toContain(answer);
    }
  });

  it('takes wrong options from the same continent when it has enough countries', () => {
    for (const { answer, options } of makeRound(pool, { random: seeded(3) })) {
      if (answer.continent === 'Oceania') continue; // only two: others fill in
      expect(options.every((o) => o.continent === answer.continent)).toBe(true);
    }
  });

  it('puts the answer in different places', () => {
    const places = makeRound(pool, { random: seeded(11) }).map((q) => q.options.indexOf(q.answer));
    expect(new Set(places).size).toBeGreaterThan(1);
  });

  it('asks fewer questions when the pool is small', () => {
    expect(makeRound(pool.slice(0, 6), { random: seeded() })).toHaveLength(6);
  });
});

describe('best scores', () => {
  beforeEach(() => localStorage.clear());

  it('keeps the best per question type and region', () => {
    expect(bestScore('globe', null)).toBeNull();
    expect(saveScore('globe', null, 6)).toBe(true);
    expect(saveScore('globe', null, 4)).toBe(false);
    expect(saveScore('globe', null, 8)).toBe(true);
    expect(bestScore('globe', null)).toBe(8);
    expect(bestScore('flag', null)).toBeNull();
    expect(bestScore('globe', 'Europe')).toBeNull();
  });
});
