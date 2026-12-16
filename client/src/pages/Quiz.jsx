import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Check, X, ArrowRight, RotateCcw, Flame, Trophy } from 'lucide-react';
import { countriesAPI } from '../utils/api';
import { loadWorldShapes, shapeCode } from '../utils/worldShapes';
import { countryPath } from '../utils/countryPath';
import { fmtNum, isContinent, localizeName, localizeContinent } from '../utils/format';
import { ROUND_SIZE, makeRound, bestScore, saveScore } from '../utils/quiz';
import { SEO } from '../components/SEO';
import ErrorDisplay from '../components/ErrorDisplay';
import Skeleton from '../components/Skeleton';
import QuizGlobe from '../components/QuizGlobe';

// The country quiz: ten questions, each naming a country highlighted on the
// globe ("Where is it?") or the country a flag belongs to ("Whose flag?"),
// from four options. Optionally limited to one continent.

const MODES = ['globe', 'flag'];
const REGIONS = ['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania'];

const Chip = ({ pressed, onClick, children }) => (
  <button
    type="button"
    aria-pressed={pressed}
    onClick={onClick}
    className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${pressed
      ? 'border-primary-600 bg-primary-600 text-white dark:border-primary-400 dark:bg-primary-400 dark:text-gray-950'
      : 'border-gray-200 bg-white text-gray-700 hover:border-primary-400 hover:text-primary-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:text-primary-300'}`}
  >
    {children}
  </button>
);

const Quiz = () => {
  const { t } = useTranslation();
  const [mode, setMode] = useState('globe');
  const [region, setRegion] = useState(null);
  const [round, setRound] = useState(null); // { questions, mode, region }
  const [index, setIndex] = useState(0);
  const [picks, setPicks] = useState([]); // the code picked for each question so far
  const [newBest, setNewBest] = useState(false);
  const [shapes, setShapes] = useState(null);
  const [shapesFailed, setShapesFailed] = useState(false);
  const nextRef = useRef(null);

  // The same request as the home page, so coming from there costs nothing.
  const { data, isError, refetch } = useQuery({
    queryKey: ['countries', 'all', 'population', 'desc'],
    queryFn: () => countriesAPI.getAll({ sortBy: 'population', sortOrder: 'desc' }),
  });

  useEffect(() => {
    let active = true;
    loadWorldShapes('coarse')
      .then((loaded) => { if (active) setShapes(loaded); })
      .catch((error) => {
        console.warn('Could not load country outlines for the quiz.', error);
        if (active) setShapesFailed(true);
      });
    return () => { active = false; };
  }, []);

  // Countries that can be asked: every one with an outline on the globe.
  const pool = useMemo(() => {
    const countries = data?.data.countries ?? [];
    if (!shapes) return [];
    const outlined = new Set(shapes.features.map(shapeCode));
    return countries.filter((c) => c.code && outlined.has(c.code.toUpperCase()));
  }, [data, shapes]);

  const start = (nextMode = mode, nextRegion = region) => {
    const choices = nextRegion ? pool.filter((c) => isContinent(c.continent, nextRegion)) : pool;
    setRound({ questions: makeRound(choices), mode: nextMode, region: nextRegion });
    setIndex(0);
    setPicks([]);
    setNewBest(false);
  };

  // The first round starts once the countries and outlines are in.
  if (!round && pool.length) start();

  const questions = round?.questions ?? [];
  const question = questions[index];
  const picked = picks[index] ?? null;
  const finished = round && index >= questions.length;
  const score = picks.filter((code, i) => code === questions[i].answer.code).length;
  let streak = 0;
  for (let i = picks.length - 1; i >= 0 && picks[i] === questions[i].answer.code; i -= 1) streak += 1;

  const answer = (code) => {
    if (!question || picked) return;
    const all = [...picks, code];
    setPicks(all);
    if (all.length === questions.length) {
      const total = all.filter((c, i) => c === questions[i].answer.code).length;
      setNewBest(saveScore(round.mode, round.region, total));
    }
  };
  const next = () => setIndex((i) => i + 1);

  // After answering, the "Next" button takes the focus, so Enter moves on.
  useEffect(() => {
    if (picked) nextRef.current?.focus();
  }, [picked]);

  // Keys 1 to 4 answer.
  useEffect(() => {
    const onKey = (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || /input|select|textarea/i.test(event.target.tagName)) return;
      const n = Number(event.key);
      if (question && !picked && n >= 1 && n <= question.options.length) answer(question.options[n - 1].code);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const chooseMode = (value) => {
    setMode(value);
    start(value, region);
  };
  const chooseRegion = (value) => {
    setRegion(value);
    start(mode, value);
  };

  const name = (country) => localizeName(country.name);
  const total = fmtNum(questions.length || ROUND_SIZE);
  const best = round && finished ? bestScore(round.mode, round.region) : null;
  const playing = round?.mode;

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <SEO title={t('seo.quizTitle')} description={t('seo.quizDescription')} url="/quiz" />

      <header>
        <p className="eyebrow mb-2">{t('quiz.eyebrow')}</p>
        <h1 className="text-4xl text-gray-900 sm:text-5xl dark:text-white">{t('quiz.title')}</h1>
        <p className="mt-3 max-w-2xl text-lg text-gray-600 dark:text-gray-400">{t('quiz.lead')}</p>
      </header>

      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:gap-8">
        <div role="group" aria-label={t('quiz.modeLabel')} className="flex flex-wrap gap-2">
          {MODES.map((value) => (
            <Chip key={value} pressed={mode === value} onClick={() => chooseMode(value)}>
              {t(`quiz.mode.${value}`)}
            </Chip>
          ))}
        </div>
        <div role="group" aria-label={t('quiz.regionLabel')} className="flex flex-wrap gap-2">
          <Chip pressed={!region} onClick={() => chooseRegion(null)}>{t('quiz.regionAll')}</Chip>
          {REGIONS.map((value) => (
            <Chip key={value} pressed={region === value} onClick={() => chooseRegion(value)}>
              {localizeContinent(value)}
            </Chip>
          ))}
        </div>
      </div>

      {isError || shapesFailed ? (
        <ErrorDisplay onRetry={isError ? refetch : () => window.location.reload()} />
      ) : !round ? (
        <div className="grid gap-10 lg:grid-cols-2">
          <Skeleton variant="card" />
          <Skeleton variant="card" />
        </div>
      ) : finished ? (
        <section className="card" aria-labelledby="quiz-result-title">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div>
              <h2 id="quiz-result-title" className="text-3xl text-gray-900 dark:text-white">
                {t('quiz.resultTitle', { score: fmtNum(score), total })}
              </h2>
              <p className="mt-2 flex items-center gap-2 text-gray-600 dark:text-gray-400">
                <Trophy className="h-4 w-4 text-amber-500" aria-hidden="true" />
                {newBest ? t('quiz.newBest') : t('quiz.best', { best: fmtNum(best ?? score), total })}
              </p>
            </div>
            <button type="button" onClick={() => start()} className="btn-primary">
              <RotateCcw className="h-4 w-4" />
              <span>{t('quiz.playAgain')}</span>
            </button>
          </div>

          <h3 className="mt-8 text-lg font-semibold text-gray-900 dark:text-white">{t('quiz.review')}</h3>
          <ol className="mt-3 divide-y divide-gray-200 dark:divide-gray-800">
            {questions.map(({ answer: country, options }, i) => {
              const right = picks[i] === country.code;
              const chosen = options.find((o) => o.code === picks[i]);
              return (
                <li key={country.code} className="flex items-center gap-4 py-3">
                  {right
                    ? <Check className="h-5 w-5 shrink-0 text-emerald-600" aria-label={t('quiz.reviewRight')} />
                    : <X className="h-5 w-5 shrink-0 text-red-600" aria-label={t('quiz.reviewWrong')} />}
                  <img src={country.flag} alt="" className="h-6 w-9 shrink-0 rounded-xs object-cover ring-1 ring-gray-900/10" />
                  <Link to={countryPath(country)} className="font-medium text-gray-900 hover:text-primary-600 dark:text-gray-100 dark:hover:text-primary-400">
                    {name(country)}
                  </Link>
                  {!right && chosen && (
                    <span className="text-sm text-gray-500 dark:text-gray-400">{t('quiz.youSaid', { name: name(chosen) })}</span>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-2 lg:gap-10">
          <div className="space-y-4">
            {playing === 'flag' && (
              <div className="mx-auto w-full max-w-sm overflow-hidden rounded-2xl bg-white p-2 shadow-lift ring-1 ring-gray-900/5 dark:bg-gray-900 dark:ring-white/10">
                <img src={question.answer.flag} alt={t('quiz.flagAlt')} className="aspect-[3/2] w-full rounded-xl object-cover" />
              </div>
            )}
            {(playing === 'globe' || picked) && (
              <QuizGlobe
                shapes={shapes}
                target={question.answer.code}
                answered={Boolean(picked)}
                wrong={picked && picked !== question.answer.code ? picked : null}
              />
            )}
          </div>

          <section aria-labelledby="quiz-question">
            <div className="flex items-center justify-between gap-4 text-sm text-gray-600 dark:text-gray-400">
              <span>{t('quiz.progress', { n: fmtNum(index + 1), total })}</span>
              <span className="flex items-center gap-4">
                <span>{t('quiz.score', { score: fmtNum(score) })}</span>
                {streak > 1 && (
                  <span className="flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                    <Flame className="h-4 w-4" aria-hidden="true" />
                    {t('quiz.streak', { streak: fmtNum(streak) })}
                  </span>
                )}
              </span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800" aria-hidden="true">
              <div className="h-full rounded-full bg-primary-500 transition-all" style={{ width: `${((index + (picked ? 1 : 0)) / questions.length) * 100}%` }} />
            </div>

            <h2 id="quiz-question" className="mt-6 text-2xl text-gray-900 sm:text-3xl dark:text-white">
              {t(`quiz.prompt.${playing}`)}
            </h2>

            <ul className="mt-5 grid gap-3 sm:grid-cols-2">
              {question.options.map((option, i) => {
                const isAnswer = option.code === question.answer.code;
                const state = !picked ? 'open' : isAnswer ? 'right' : option.code === picked ? 'wrong' : 'other';
                return (
                  <li key={option.code}>
                    <button
                      type="button"
                      onClick={() => answer(option.code)}
                      disabled={Boolean(picked)}
                      aria-keyshortcuts={String(i + 1)}
                      className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-start font-medium transition-colors ${{
                        open: 'border-gray-200 bg-white text-gray-900 hover:border-primary-400 hover:bg-primary-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100 dark:hover:bg-primary-500/10',
                        right: 'border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-200',
                        wrong: 'border-red-500 bg-red-50 text-red-900 dark:bg-red-500/15 dark:text-red-200',
                        other: 'border-gray-200 bg-white text-gray-400 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-500',
                      }[state]}`}
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-gray-100 text-xs text-gray-600 dark:bg-gray-800 dark:text-gray-300" aria-hidden="true">
                        {state === 'right' ? <Check className="h-4 w-4 text-emerald-600" /> : state === 'wrong' ? <X className="h-4 w-4 text-red-600" /> : i + 1}
                      </span>
                      {name(option)}
                    </button>
                  </li>
                );
              })}
            </ul>

            <div aria-live="polite" className="mt-5 min-h-12">
              {picked && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className={`font-medium ${picked === question.answer.code ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}`}>
                    {picked === question.answer.code
                      ? t('quiz.right', { name: name(question.answer) })
                      : t('quiz.wrong', { name: name(question.answer) })}
                  </p>
                  <button ref={nextRef} type="button" onClick={next} className="btn-primary">
                    <span>{index + 1 < questions.length ? t('quiz.next') : t('quiz.results')}</span>
                    <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                  </button>
                </div>
              )}
            </div>
            <p className="mt-6 hidden text-sm text-gray-500 sm:block dark:text-gray-400">{t('quiz.keysHint')}</p>
          </section>
        </div>
      )}
    </div>
  );
};

export default Quiz;
