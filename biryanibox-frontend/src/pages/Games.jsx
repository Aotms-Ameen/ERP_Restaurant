import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, ChefHat, Download, Grid3X3, HelpCircle, Layers,
  QrCode, RotateCcw, Trophy, CheckCircle2,
} from 'lucide-react';
import QRCode from 'qrcode';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import OrderCountdown from '../components/OrderCountdown';
import { ordersAPI } from '../services/api';
import '../styles/cart-light.css';

// ── Party Animal QR ─────────────────────────────────────────────────────────
// The party games are their own app at /party, so a phone that scans this code
// is handed straight to the game (a full page load, not a react-router route).
// VITE_PUBLIC_URL keeps a printed card pointing at the live storefront when the
// code is generated from a local dashboard.
const partyUrl = () => {
  const configured = import.meta.env?.VITE_PUBLIC_URL;
  const base = (configured || window.location.origin).replace(/\/+$/, '');
  return `${base}/party`;
};

// ── Persisted records ────────────────────────────────────────────────────────
// Scores live on the device only. There is no account-level leaderboard yet, so
// nothing here talks to the backend and a game can never disturb an order.
const SCORE_KEY = 'bb_game_scores';
const ACTIVE_KEY = 'bb_active_order';

const emptyScores = () => ({
  ttt:    { w: 0, l: 0, d: 0 },
  memory: { plays: 0, bestMoves: null, bestSecs: null },
  quiz:   { plays: 0, best: null },
});

const loadScores = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(SCORE_KEY) || '{}') || {};
    const base = emptyScores();
    return {
      ttt:    { ...base.ttt, ...(raw.ttt || {}) },
      memory: { ...base.memory, ...(raw.memory || {}) },
      quiz:   { ...base.quiz, ...(raw.quiz || {}) },
    };
  } catch { return emptyScores(); }
};

const saveScores = (scores) => {
  try { localStorage.setItem(SCORE_KEY, JSON.stringify(scores)); } catch { /* private mode */ }
};

const loadActiveOrder = () => {
  try { return JSON.parse(localStorage.getItem(ACTIVE_KEY) || 'null'); } catch { return null; }
};

const TERMINAL = ['served', 'paid', 'delivered', 'cancelled'];

// ── Live order strip ─────────────────────────────────────────────────────────
// Keeps the kitchen timer visible while the customer plays, mirroring the cart
// tracker: poll every 12s, stop (and forget) the order once it is terminal.
const ActiveOrderStrip = ({ active }) => {
  const navigate = useNavigate();
  const [order, setOrder] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!active?.orderId) return undefined;
    let alive = true;
    let interval;

    const load = async () => {
      try {
        const res = await ordersAPI.track(active.orderId);
        if (!alive) return;
        const next = res?.data || null;
        setOrder(next);
        if (next && TERMINAL.includes(next.status)) {
          localStorage.removeItem(ACTIVE_KEY);
          clearInterval(interval);
        }
      } catch {
        if (alive) setFailed(true);
      }
    };

    load();
    interval = setInterval(load, 12000);
    return () => { alive = false; clearInterval(interval); };
  }, [active?.orderId]);

  if (!active?.orderId) return null;

  return (
    <div className="rounded-3xl border border-primary/20 bg-secondary/40 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <ChefHat size={15} className="shrink-0 text-primary" />
          <span className="min-w-0">
            <span className="block text-[10px] font-black uppercase tracking-widest text-primary">Order in progress</span>
            <span className="block truncate text-xs font-bold text-white/60">
              #{order?.order_number || active.orderNum || '—'}
            </span>
          </span>
        </div>
        <button onClick={() => navigate('/cart')}
          className="flex shrink-0 items-center gap-1 text-[10px] font-black uppercase tracking-widest text-primary hover:opacity-80 transition-opacity">
          Track <ArrowRight size={13} />
        </button>
      </div>

      {order
        ? <OrderCountdown order={order} className="mt-3" />
        : (
          <p className="mt-2 text-xs font-bold text-text-muted" role="status">
            {failed ? 'Live details are unavailable right now — your order is still with the kitchen.' : 'Loading your order…'}
          </p>
        )}
    </div>
  );
};

// ── Tic-tac-toe ──────────────────────────────────────────────────────────────
const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

const winnerOf = (board) => {
  for (const [a, b, c] of LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a];
  }
  return board.every(Boolean) ? 'draw' : null;
};

const freeCells = (board) => board.reduce((acc, value, i) => (value ? acc : [...acc, i]), []);

const scoreOf = (board) => {
  const win = winnerOf(board);
  if (win === 'O') return 10;
  if (win === 'X') return -10;
  if (win === 'draw') return 0;
  return null;
};

const minimax = (board, houseTurn) => {
  const settled = scoreOf(board);
  if (settled !== null) return settled;
  const scores = freeCells(board).map((i) => {
    const next = [...board];
    next[i] = houseTurn ? 'O' : 'X';
    return minimax(next, !houseTurn);
  });
  return houseTurn ? Math.max(...scores) : Math.min(...scores);
};

// The house plays a perfect game most of the time, but slips just often enough
// that a one-round break between courses stays fun instead of hopeless.
const houseMove = (board) => {
  const cells = freeCells(board);
  if (!cells.length) return null;
  if (Math.random() < 0.25) return cells[Math.floor(Math.random() * cells.length)];
  let best = cells[0];
  let bestScore = -Infinity;
  for (const i of cells) {
    const next = [...board];
    next[i] = 'O';
    const value = minimax(next, false);
    if (value > bestScore) { bestScore = value; best = i; }
  }
  return best;
};

const TicTacToe = ({ record, onResult }) => {
  const [board, setBoard] = useState(() => Array(9).fill(null));
  const [turn, setTurn] = useState('X');
  const settledRef = useRef(false);

  const outcome = useMemo(() => {
    const win = winnerOf(board);
    if (win === 'X') return 'win';
    if (win === 'O') return 'loss';
    if (win === 'draw') return 'draw';
    return null;
  }, [board]);

  useEffect(() => {
    if (!outcome || settledRef.current) return;
    settledRef.current = true;
    onResult(outcome);
  }, [outcome, onResult]);

  useEffect(() => {
    if (outcome || turn !== 'O') return undefined;
    const timer = setTimeout(() => {
      setBoard((prev) => {
        if (winnerOf(prev)) return prev;
        const index = houseMove(prev);
        if (index === null) return prev;
        const next = [...prev];
        next[index] = 'O';
        return next;
      });
      setTurn('X');
    }, 420);
    return () => clearTimeout(timer);
  }, [turn, outcome]);

  const play = (index) => {
    if (outcome || turn !== 'X' || board[index]) return;
    setBoard((prev) => {
      if (prev[index]) return prev;
      const next = [...prev];
      next[index] = 'X';
      return next;
    });
    setTurn('O');
  };

  const reset = () => {
    settledRef.current = false;
    setBoard(Array(9).fill(null));
    setTurn('X');
  };

  const banner = outcome === 'win'
    ? 'Round won — the house is rattled.'
    : outcome === 'loss'
      ? 'The house takes this one. Rematch?'
      : outcome === 'draw'
        ? 'Dead heat. Nobody blinked.'
        : '';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-white/60">
          <span className={`h-1.5 w-1.5 rounded-full ${turn === 'X' && !outcome ? 'bg-primary' : 'bg-white/20'}`} />
          {outcome ? 'Round over' : turn === 'X' ? 'Your turn — you are X' : 'House is thinking…'}
        </p>
        <div className="flex flex-wrap items-center gap-2 text-[10px] font-black uppercase tracking-widest text-text-muted">
          <span className="rounded-full border border-white/10 px-2.5 py-1">W {record.w}</span>
          <span className="rounded-full border border-white/10 px-2.5 py-1">L {record.l}</span>
          <span className="rounded-full border border-white/10 px-2.5 py-1">D {record.d}</span>
        </div>
      </div>

      <div className="mx-auto grid max-w-sm grid-cols-3 gap-2">
        {board.map((cell, i) => (
          <button
            key={i}
            onClick={() => play(i)}
            disabled={Boolean(outcome) || Boolean(cell)}
            aria-label={`Row ${Math.floor(i / 3) + 1} column ${(i % 3) + 1}${cell ? `, ${cell}` : ', empty'}`}
            className={`flex aspect-square items-center justify-center rounded-2xl border text-4xl font-black transition-colors sm:text-5xl
              ${cell ? 'border-white/20 bg-white/5' : 'border-white/20 bg-secondary/60 hover:border-primary/40 hover:bg-primary/10'}
              ${cell === 'X' ? 'text-primary' : 'text-white'}
              disabled:cursor-default`}
          >
            {cell && <span key={cell} className="micro-cell-glyph">{cell}</span>}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-xs font-bold text-text-muted">
          {banner || 'Three in a row wins. You move first.'}
        </p>
        <button onClick={reset}
          className="flex items-center gap-1.5 rounded-full border border-white/10 px-3.5 py-2 text-[10px] font-black uppercase tracking-widest text-white/60 transition-colors hover:border-primary/40 hover:text-primary">
          <RotateCcw size={12} /> New round
        </button>
      </div>
    </div>
  );
};

// ── Memory match ─────────────────────────────────────────────────────────────
const MEMORY_FACES = ['🍚', '🍗', '🌶️', '🥚', '🧅', '🍋'];

const buildMemoryDeck = () => {
  const deck = [...MEMORY_FACES, ...MEMORY_FACES].map((emoji, i) => ({
    id: `${emoji}-${i}`,
    emoji,
    flipped: false,
    matched: false,
  }));
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
};

const MemoryMatch = ({ record, onComplete }) => {
  const [cards, setCards] = useState(buildMemoryDeck);
  const [moves, setMoves] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const startRef = useRef(null);
  const pairRef = useRef('');
  const settledRef = useRef(false);

  const openCards = cards.reduce((acc, card, i) => (card.flipped && !card.matched ? [...acc, i] : acc), []);
  const openKey = openCards.join('-');
  const matched = cards.filter((card) => card.matched).length;
  const complete = matched === cards.length;

  useEffect(() => {
    if (!running || complete) return undefined;
    const id = setInterval(() => {
      if (startRef.current) setElapsed(Math.floor((Date.now() - startRef.current) / 1000));
    }, 500);
    return () => clearInterval(id);
  }, [running, complete]);

  useEffect(() => {
    if (openCards.length !== 2) return undefined;
    const key = openCards.slice().sort((a, b) => a - b).join('-');
    if (pairRef.current === key) return undefined;
    pairRef.current = key;
    setMoves((m) => m + 1);

    const [a, b] = openCards;
    const same = cards[a].emoji === cards[b].emoji;
    const timer = setTimeout(() => {
      setCards((prev) => prev.map((card, i) => {
        if (i !== a && i !== b) return card;
        return same ? { ...card, matched: true } : { ...card, flipped: false };
      }));
    }, same ? 380 : 760);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openKey]);

  useEffect(() => {
    if (!complete || settledRef.current) return;
    settledRef.current = true;
    setRunning(false);
    const secs = startRef.current ? Math.floor((Date.now() - startRef.current) / 1000) : 0;
    setElapsed(secs);
    onComplete({ moves, secs });
  }, [complete, moves, onComplete]);

  const flip = (index) => {
    const card = cards[index];
    if (complete || card.flipped || card.matched || openCards.length >= 2) return;
    if (!startRef.current) {
      startRef.current = Date.now();
      setRunning(true);
    }
    setCards((prev) => prev.map((c, i) => (i === index ? { ...c, flipped: true } : c)));
  };

  const reset = () => {
    pairRef.current = '';
    startRef.current = null;
    settledRef.current = false;
    setCards(buildMemoryDeck());
    setMoves(0);
    setElapsed(0);
    setRunning(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 text-[10px] font-black uppercase tracking-widest text-text-muted">
        <span className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-white/10 px-2.5 py-1">Pairs {matched / 2} / {MEMORY_FACES.length}</span>
          <span className="rounded-full border border-white/10 px-2.5 py-1">Moves {moves}</span>
          <span className="rounded-full border border-white/10 px-2.5 py-1">{elapsed}s</span>
        </span>
        <span className="text-white/40">
          {record.bestMoves ? `Best ${record.bestMoves} moves · ${record.bestSecs}s` : 'No finished round yet'}
        </span>
      </div>

      <div className="mx-auto grid max-w-md grid-cols-3 gap-2 sm:grid-cols-4">
        {cards.map((card, i) => {
          const faceUp = card.flipped || card.matched;
          return (
            <button
              key={card.id}
              onClick={() => flip(i)}
              disabled={faceUp || complete}
              aria-label={faceUp ? `Card showing ${card.emoji}` : 'Hidden card'}
              className={`flex aspect-square items-center justify-center rounded-2xl border text-3xl transition-colors sm:text-4xl
                ${card.matched
                  ? 'border-green-500/40 bg-green-500/10'
                  : faceUp
                    ? 'border-primary/40 bg-primary/10'
                    : 'border-white/20 bg-secondary/60 hover:border-primary/40 hover:bg-primary/10'}
                ${faceUp ? 'micro-card-flipped' : ''}
                disabled:cursor-default`}
            >
              {faceUp ? card.emoji : <span className="text-sm font-black text-white/30">?</span>}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-xs font-bold text-text-muted">
          {complete
            ? `All pairs matched in ${moves} moves.${record.bestMoves && moves <= record.bestMoves ? ' New personal best!' : ''}`
            : 'Flip two cards at a time. Match all six pairs to finish.'}
        </p>
        <button onClick={reset}
          className="flex items-center gap-1.5 rounded-full border border-white/10 px-3.5 py-2 text-[10px] font-black uppercase tracking-widest text-white/60 transition-colors hover:border-primary/40 hover:text-primary">
          <RotateCcw size={12} /> Shuffle
        </button>
      </div>
    </div>
  );
};

// ── Biryani quiz ─────────────────────────────────────────────────────────────
const QUIZ = [
  {
    q: 'Which rice is layered into a Hyderabadi dum biryani?',
    options: ['Basmati', 'Jasmine', 'Sona masoori', 'Black rice'],
    answer: 0,
  },
  {
    q: 'What does "dum" cooking actually mean?',
    options: ['Open-flame grilling', 'Sealing the pot and cooking on low heat', 'Pressure cooking', 'Deep frying'],
    answer: 1,
  },
  {
    q: 'Which spice gives the rice its saffron-orange streaks?',
    options: ['Turmeric', 'Paprika', 'Saffron', 'Cinnamon'],
    answer: 2,
  },
  {
    q: 'Andhra-style biryani is best known for…',
    options: ['Sweetness', 'Coconut milk', 'Guntur chilli heat', 'No spice at all'],
    answer: 2,
  },
  {
    q: 'Which cooling side is served alongside biryani?',
    options: ['Raita', 'Ketchup', 'Soy sauce', 'Mayonnaise'],
    answer: 0,
  },
];

const Quiz = ({ record, onFinish }) => {
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const settledRef = useRef(false);

  useEffect(() => {
    if (!done || settledRef.current) return;
    settledRef.current = true;
    onFinish(score);
  }, [done, score, onFinish]);

  const current = QUIZ[index];

  const choose = (option) => {
    if (picked !== null) return;
    setPicked(option);
    if (option === current.answer) setScore((s) => s + 1);
  };

  const advance = () => {
    if (index + 1 >= QUIZ.length) { setDone(true); return; }
    setIndex((i) => i + 1);
    setPicked(null);
  };

  const restart = () => {
    settledRef.current = false;
    setIndex(0);
    setPicked(null);
    setScore(0);
    setDone(false);
  };

  if (done) {
    return (
      <div className="space-y-4">
        <div role="status" className="rounded-2xl border border-primary/30 bg-primary/5 px-4 py-6 text-center">
          <Trophy size={26} className="mx-auto text-primary" />
          <p className="mt-2 text-2xl font-black text-white">{score} / {QUIZ.length}</p>
          <p className="mt-1 text-xs font-bold text-text-muted">
            {score === QUIZ.length
              ? 'Full marks — you could run the kitchen.'
              : score >= 3
                ? 'Solid. The dum respects you.'
                : 'The house knows its spice better. Another round?'}
          </p>
          {record.best !== null && (
            <p className="mt-2 text-[10px] font-black uppercase tracking-widest text-white/40">Personal best {record.best} / {QUIZ.length}</p>
          )}
        </div>
        <div className="flex justify-center">
          <button onClick={restart}
            className="flex items-center gap-1.5 rounded-full border border-white/10 px-4 py-2 text-[10px] font-black uppercase tracking-widest text-white/60 transition-colors hover:border-primary/40 hover:text-primary">
            <RotateCcw size={12} /> Play again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 text-[10px] font-black uppercase tracking-widest text-text-muted">
        <span>Question {index + 1} / {QUIZ.length}</span>
        <span>Score {score}</span>
      </div>

      <p className="text-lg font-black leading-snug text-white sm:text-xl">{current.q}</p>

      <div className="space-y-2">
        {current.options.map((option, i) => {
          const isAnswer = i === current.answer;
          const isPicked = picked === i;
          const showRight = picked !== null && isAnswer;
          const showWrong = picked !== null && isPicked && !isAnswer;
          return (
            <button
              key={option}
              onClick={() => choose(i)}
              disabled={picked !== null}
              aria-pressed={isPicked}
              className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left text-sm font-bold transition-colors
                ${showRight ? 'micro-answer-right' : ''} ${showWrong ? 'micro-answer-wrong' : ''}
                ${showRight
                  ? 'border-green-500/40 bg-green-500/10 text-green-400'
                  : showWrong
                    ? 'border-red-500/40 bg-red-500/10 text-red-400'
                    : picked === null
                      ? 'border-white/20 bg-secondary/60 text-white/80 hover:border-primary/40 hover:bg-primary/10'
                      : 'border-white/10 bg-white/5 text-white/40'}
                disabled:cursor-default`}
            >
              {option}
              {showRight && <CheckCircle2 size={15} className="micro-icon-pop shrink-0" />}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-xs font-bold text-text-muted">
          {picked === null
            ? 'Pick one answer.'
            : picked === current.answer
              ? 'Correct — that is the house answer.'
              : `Not quite. It is ${current.options[current.answer]}.`}
        </p>
        <button
          onClick={advance}
          disabled={picked === null}
          className="flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-[10px] font-black uppercase tracking-widest text-white transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          {index + 1 >= QUIZ.length ? 'See score' : 'Next'} <ArrowRight size={12} />
        </button>
      </div>
    </div>
  );
};

// ── Page ─────────────────────────────────────────────────────────────────────
const GAMES = [
  { id: 'tictactoe', name: 'Tic-Tac-Toe', icon: Grid3X3, hint: 'Classic 3×3 against the house.' },
  { id: 'memory',    name: 'Memory Match', icon: Layers,   hint: 'Flip pairs of biryani ingredients.' },
  { id: 'quiz',      name: 'Biryani Quiz', icon: HelpCircle, hint: 'Five questions on dum and spice.' },
];

const Games = ({ embedded = false }) => {
  const navigate = useNavigate();
  const [game, setGame] = useState('tictactoe');
  const [scores, setScores] = useState(loadScores);
  const [active] = useState(loadActiveOrder);
  const [partyQr, setPartyQr] = useState('');
  const [partyCopied, setPartyCopied] = useState(false);

  useEffect(() => { saveScores(scores); }, [scores]);

  // Table card QR. Ink-on-white keeps it scannable from a printed sheet; if the
  // encoder fails the Play button below still opens the games.
  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(partyUrl(), { width: 512, margin: 1, color: { dark: '#111111', light: '#FFFFFF' } })
      .then((url) => { if (!cancelled) setPartyQr(url); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const copyPartyLink = async () => {
    try {
      await navigator.clipboard.writeText(partyUrl());
      setPartyCopied(true);
      setTimeout(() => setPartyCopied(false), 2000);
    } catch {
      window.location.assign('/party');
    }
  };

  const downloadPartyQr = () => {
    if (!partyQr) return;
    const a = document.createElement('a');
    a.href = partyQr;
    a.download = 'biryani-box-party-games-qr.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const recordTtt = useCallback((outcome) => {
    setScores((prev) => ({
      ...prev,
      ttt: {
        w: prev.ttt.w + (outcome === 'win' ? 1 : 0),
        l: prev.ttt.l + (outcome === 'loss' ? 1 : 0),
        d: prev.ttt.d + (outcome === 'draw' ? 1 : 0),
      },
    }));
  }, []);

  const recordMemory = useCallback(({ moves, secs }) => {
    setScores((prev) => ({
      ...prev,
      memory: {
        plays: prev.memory.plays + 1,
        bestMoves: prev.memory.bestMoves === null || moves < prev.memory.bestMoves ? moves : prev.memory.bestMoves,
        bestSecs: prev.memory.bestSecs === null || secs < prev.memory.bestSecs ? secs : prev.memory.bestSecs,
      },
    }));
  }, []);

  const recordQuiz = useCallback((score) => {
    setScores((prev) => ({
      ...prev,
      quiz: {
        plays: prev.quiz.plays + 1,
        best: prev.quiz.best === null ? score : Math.max(prev.quiz.best, score),
      },
    }));
  }, []);

  const activeMeta = GAMES.find((g) => g.id === game) || GAMES[0];

  // Inside the single-page landing the hero is the home section, so "Back to
  // Menu" scrolls up to the menu instead of leaving the page.
  const goToMenu = () => {
    if (embedded) {
      window.dispatchEvent(new CustomEvent('bb_menu_reset'));
      document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      navigate('/');
    }
  };

  return (
    <div className={embedded ? 'light-page relative' : 'light-page min-h-screen'}>
      {!embedded && <Navbar />}

      <section className={embedded ? 'relative overflow-hidden pb-10' : 'relative overflow-hidden pb-10 pt-36 sm:pt-40'}>
        <div className="pointer-events-none absolute right-0 top-0 h-[520px] w-[520px] -translate-y-1/2 translate-x-1/3 rounded-full bg-primary/10 blur-[160px]" />
        <div className="container relative z-10">
          <button onClick={goToMenu}
            className="mb-8 flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-white/50 transition-colors hover:text-primary">
            <ArrowLeft size={14} /> Back to Menu
          </button>
          <span className="mb-6 block text-[10px] font-black uppercase tracking-[0.4em] text-primary">Play while you wait</span>
          <h1 className="mb-5 font-heading text-4xl font-black leading-none sm:text-5xl md:text-6xl">
            A quick game <span className="text-primary">between courses.</span>
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-text-muted sm:text-lg">
            Three short games to pass the wait while the dum does its work. Nothing here touches
            your cart, your table or your bill.
          </p>
        </div>
      </section>

      <section className="pb-16">
        <div className="container max-w-4xl space-y-6">
          {active?.orderId && <ActiveOrderStrip active={active} />}

          {/* Party Animal — the multi-player games app mounted at /party on this
              origin. A full navigation: it is not a react-router route. The QR is
              what a customer scans off the table card to land in the game. */}
          <div className="relative overflow-hidden rounded-3xl border border-primary/25 bg-secondary/40 p-5 sm:p-6">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <span className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">2–16 players · one phone</span>
                <h2 className="mt-2 text-xl font-black text-white sm:text-2xl">Party Animal — pass the phone</h2>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-text-muted">
                  Truth or Dare, Animal Race and Dragon Gate, with a room code so the whole table can
                  watch. Your order keeps cooking while you play.
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => window.location.assign('/party')}
                    className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-3 text-[10px] font-black uppercase tracking-widest text-white transition-transform hover:scale-[1.02]"
                  >
                    Play Party Animal <ArrowRight size={14} />
                  </button>
                  <button
                    onClick={copyPartyLink}
                    className="inline-flex items-center gap-2 rounded-full border border-primary/30 px-4 py-3 text-[10px] font-black uppercase tracking-widest text-text-muted transition-colors hover:border-primary hover:text-primary"
                  >
                    <span key={partyCopied ? 'copied' : 'copy'} className="micro-icon-pop" style={{ display: 'inline-flex' }}>
                      {partyCopied ? <CheckCircle2 size={14} /> : <QrCode size={14} />}
                    </span>
                    {partyCopied ? 'Link copied' : 'Copy link'}
                  </button>
                </div>
              </div>

              <div className="shrink-0 self-start text-center sm:self-center">
                <div className="mx-auto w-[128px] rounded-2xl border border-primary/25 bg-white p-2">
                  {partyQr
                    ? <img src={partyQr} alt="QR code that opens the Party Animal games" className="block h-auto w-full" />
                    : <div className="aspect-square w-full rounded-lg bg-slate-100" />}
                </div>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.2em] text-text-muted">Scan to play</p>
                <button
                  onClick={downloadPartyQr}
                  disabled={!partyQr}
                  className="mt-1 inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-primary disabled:opacity-40"
                >
                  <Download size={12} /> Save for print
                </button>
              </div>
            </div>
          </div>

          <div role="tablist" aria-label="Games" className="grid grid-cols-3 gap-2 sm:gap-3">
            {GAMES.map(({ id, name, icon: Icon }) => {
              const selected = game === id;
              return (
                <button
                  key={id}
                  role="tab"
                  aria-selected={selected}
                  aria-controls={`panel-${id}`}
                  id={`tab-${id}`}
                  onClick={() => setGame(id)}
                  className={`flex flex-col items-center gap-2 rounded-2xl border px-2 py-3 text-[9px] font-black uppercase tracking-widest transition-colors sm:flex-row sm:justify-center sm:px-4 sm:text-[10px]
                    ${selected
                      ? 'micro-tab-active border-primary/40 bg-primary/10 text-primary'
                      : 'border-white/10 bg-secondary/40 text-white/50 hover:border-primary/30 hover:text-primary'}`}
                >
                  <Icon size={15} />
                  <span className="text-center leading-tight">{name}</span>
                </button>
              );
            })}
          </div>

          <div
            role="tabpanel"
            id={`panel-${game}`}
            aria-labelledby={`tab-${game}`}
            className="rounded-3xl border border-white/5 bg-secondary/40 p-4 sm:p-6 md:p-7"
          >
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-black text-white">{activeMeta.name}</h2>
                <p className="mt-0.5 text-[11px] font-bold text-text-muted">{activeMeta.hint}</p>
              </div>
              <span className="rounded-full border border-white/10 px-2.5 py-1 text-[9px] font-black uppercase tracking-widest text-white/40">
                Plays on this device
              </span>
            </div>

            {game === 'tictactoe' && <TicTacToe record={scores.ttt} onResult={recordTtt} />}
            {game === 'memory' && <MemoryMatch record={scores.memory} onComplete={recordMemory} />}
            {game === 'quiz' && <Quiz record={scores.quiz} onFinish={recordQuiz} />}
          </div>

          <p className="text-center text-[10px] font-bold text-white/30">
            Scores stay on this device — no account needed, and the kitchen is never interrupted.
          </p>
        </div>
      </section>

      {!embedded && <Footer />}
    </div>
  );
};

export default Games;
