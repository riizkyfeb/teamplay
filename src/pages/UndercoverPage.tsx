import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Award,
  Check,
  Edit3,
  Eye,
  EyeOff,
  HelpCircle,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Trophy,
  Users,
  Vote,
} from 'lucide-react';
import { db } from '../db/database';
import { useGameTimer } from '../hooks/useGameTimer';
import { useSettings } from '../hooks/useSettings';
import { useAppStore } from '../store/useAppStore';
import type {
  ActiveGameState,
  GamePlayer,
  GameSession,
  PointTransaction,
  TieHandlingRule,
  UndercoverConfig,
  UndercoverRole,
  WordPair,
} from '../types/models';
import { cryptoRandomInt, cryptoShuffle, generateUUID } from '../utils/random';
import { normalizeAnswer, sanitizeText } from '../utils/sanitize';
import { sound } from '../utils/sound';
import { Avatar } from '../components/ui/Avatar';
import { TimerWidget } from '../components/ui/TimerWidget';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

const UC_ROLE_META: Record<UndercoverRole, { label: string; color: string; bg: string }> = {
  civilian: { label: 'Civilian', color: '#1C8553', bg: '#E6F7EF' },
  undercover: { label: 'Undercover', color: '#C93B47', bg: '#FEECEF' },
  mr_white: { label: 'Mr. White', color: '#584EF0', bg: '#EEEDFF' },
};

const PHASE_STEPS = [
  { key: 'SETUP', label: 'Setup' },
  { key: 'ROLE_ASSIGNMENT', label: 'Kata Rahasia' },
  { key: 'CLUE', label: 'Petunjuk' },
  { key: 'VOTING', label: 'Voting' },
  { key: 'FINISHED', label: 'Hasil' },
];

export function UndercoverPage() {
  const settings = useSettings();
  const pushToast = useAppStore((s) => s.pushToast);
  const gameFullscreen = useAppStore((s) => s.gameFullscreen);
  const setGameFullscreen = useAppStore((s) => s.setGameFullscreen);

  const [tab, setTab] = useState<'play' | 'words'>('play');

  const activeMembers = useLiveQuery(() => db.team_members.where('status').equals('active').toArray(), []) ?? [];
  const wordPairs = useLiveQuery(() => db.word_pairs.toArray(), []) ?? [];
  const activeSession = useLiveQuery(
    () =>
      db.game_sessions
        .filter((s) => s.game_type === 'undercover' && s.status !== 'CANCELLED' && s.status !== 'FINISHED')
        .first(),
    []
  );
  const [finishedSessionId, setFinishedSessionId] = useState<string | null>(null);
  const finishedSession = useLiveQuery(
    () => (finishedSessionId ? db.game_sessions.get(finishedSessionId) : undefined),
    [finishedSessionId]
  );

  const session: GameSession | undefined = activeSession ?? finishedSession;
  const players = useLiveQuery(
    () => (session ? db.game_players.where('session_id').equals(session.id).sortBy('turn_order') : []),
    [session?.id]
  ) ?? [];

  // Setup state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectionInit, setSelectionInit] = useState(false);
  const [undercoverCount, setUndercoverCount] = useState(1);
  const [mrWhiteCount, setMrWhiteCount] = useState(1);
  const [wordPairId, setWordPairId] = useState<string>('random');
  const [mrWhiteNeverFirst, setMrWhiteNeverFirst] = useState(true);
  const [clueDuration, setClueDuration] = useState(settings.timers.undercoverClue);
  const [votingDuration, setVotingDuration] = useState(settings.timers.undercoverVoting);
  const [tieHandling, setTieHandling] = useState<TieHandlingRule>(settings.defaultTieHandling);

  // Runtime UI state
  const [voterBallotTarget, setVoterBallotTarget] = useState('');
  const [mrWhiteGuessText, setMrWhiteGuessText] = useState('');
  const [mvpSelection, setMvpSelection] = useState('');
  const [abortDialogOpen, setAbortDialogOpen] = useState(false);

  // Word pair CRUD
  const [wpModalOpen, setWpModalOpen] = useState(false);
  const [editingWp, setEditingWp] = useState<WordPair | null>(null);
  const [wpCiv, setWpCiv] = useState('');
  const [wpUnd, setWpUnd] = useState('');
  const [wpCat, setWpCat] = useState('Umum');
  const [wpDeleteTarget, setWpDeleteTarget] = useState<WordPair | null>(null);

  const timer = useGameTimer(clueDuration);

  useEffect(() => {
    if (!selectionInit && activeMembers.length > 0) {
      setSelectedIds(activeMembers.slice(0, Math.min(6, activeMembers.length)).map((m) => m.id));
      setSelectionInit(true);
    }
  }, [activeMembers, selectionInit]);

  useEffect(() => {
    if (session?.runtime_state.phase === 'CLUE') {
      timer.reset((session.configuration as UndercoverConfig).clueDuration);
    } else if (session?.runtime_state.phase === 'VOTING') {
      timer.reset((session.configuration as UndercoverConfig).votingDuration);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.runtime_state.phase, session?.runtime_state.turnIndex, session?.id]);

  // Validation (PRD 7.3)
  const civilianCount = selectedIds.length - undercoverCount - mrWhiteCount;
  const activeWordPairs = useMemo(() => wordPairs.filter((w) => w.is_active), [wordPairs]);
  const validationErrors: string[] = [];
  if (selectedIds.length < 3) validationErrors.push('Minimal 3 pemain aktif diperlukan.');
  if (selectedIds.length > 20) validationErrors.push('Maksimal 20 pemain.');
  if (undercoverCount < 0 || mrWhiteCount < 0) validationErrors.push('Jumlah role tidak valid.');
  if (undercoverCount + mrWhiteCount < 1) validationErrors.push('Minimal harus ada 1 Undercover atau Mr. White.');
  if (civilianCount < 1) validationErrors.push('Minimal harus terdapat 1 Civilian.');
  if (undercoverCount >= civilianCount && undercoverCount > 0) {
    validationErrors.push('Jumlah Undercover harus lebih sedikit dari Civilian di awal.');
  }
  if (activeWordPairs.length === 0) validationErrors.push('Tambahkan minimal 1 pasangan kata aktif.');

  const alivePlayers = useMemo(() => players.filter((p) => p.is_alive), [players]);

  const updateSessionState = async (sessId: string, nextState: ActiveGameState) => {
    await db.game_sessions.update(sessId, {
      status: nextState.phase,
      runtime_state: nextState,
    });
  };

  const checkWinCondition = (currentPlayers: GamePlayer[]): 'civilian' | 'undercover' | null => {
    const alive = currentPlayers.filter((p) => p.is_alive);
    const civAlive = alive.filter((p) => p.role === 'civilian').length;
    const undAlive = alive.filter((p) => p.role === 'undercover').length;
    const mrwAlive = alive.filter((p) => p.role === 'mr_white').length;

    if (undAlive === 0 && mrwAlive === 0) return 'civilian';
    if (undAlive > 0 && undAlive >= civAlive) return 'undercover';
    return null;
  };

  const finalizeGame = async (
    sess: GameSession,
    winner: 'civilian' | 'undercover' | 'mr_white',
    nextState: ActiveGameState,
    currentPlayers: GamePlayer[],
    customSummary?: string
  ) => {
    const completedAt = new Date().toISOString();
    const durationSec = Math.max(
      1,
      Math.round((new Date(completedAt).getTime() - new Date(sess.started_at).getTime()) / 1000)
    );
    const winnerLabel =
      winner === 'civilian' ? 'Tim Civilian' : winner === 'undercover' ? 'Undercover' : 'Mr. White';

    await db.transaction('rw', [db.game_sessions, db.game_results], async () => {
      await db.game_sessions.update(sess.id, {
        status: 'FINISHED',
        winner,
        completed_at: completedAt,
        runtime_state: { ...nextState, phase: 'FINISHED', mrWhiteGuessPending: false, pointsAwarded: false },
      });
      await db.game_results.add({
        id: generateUUID(),
        session_id: sess.id,
        game_type: 'undercover',
        winner,
        winner_label: winnerLabel,
        result_summary:
          customSummary ??
          (winner === 'civilian'
            ? 'Seluruh Undercover dan Mr. White berhasil diungkap!'
            : winner === 'undercover'
            ? 'Undercover berhasil menyamai jumlah Civilian.'
            : 'Mr. White berhasil menebak kata rahasia Civilian!'),
        participant_count: currentPlayers.length,
        duration_seconds: durationSec,
        completed_at: completedAt,
      });
    });
    setFinishedSessionId(sess.id);
    sound.victory();
  };

  const handleStartGame = async () => {
    if (validationErrors.length > 0) return;

    const chosenPair =
      wordPairId === 'random'
        ? activeWordPairs[cryptoRandomInt(activeWordPairs.length)]
        : activeWordPairs.find((w) => w.id === wordPairId) ?? activeWordPairs[0];

    const chosenMembers = activeMembers.filter((m) => selectedIds.includes(m.id));
    const rolePool: UndercoverRole[] = [];
    for (let i = 0; i < undercoverCount; i++) rolePool.push('undercover');
    for (let i = 0; i < mrWhiteCount; i++) rolePool.push('mr_white');
    while (rolePool.length < chosenMembers.length) rolePool.push('civilian');

    let shuffledRoles = cryptoShuffle(rolePool);
    const shuffledMembers = cryptoShuffle(chosenMembers);

    // Ensure Mr. White doesn't go first if rule enabled
    if (mrWhiteNeverFirst && shuffledRoles[0] === 'mr_white') {
      const swapIdx = shuffledRoles.findIndex((r) => r !== 'mr_white');
      if (swapIdx > 0) {
        [shuffledRoles[0], shuffledRoles[swapIdx]] = [shuffledRoles[swapIdx], shuffledRoles[0]];
      }
    }

    const sessId = generateUUID();
    const config: UndercoverConfig = {
      undercoverCount,
      mrWhiteCount,
      wordPairId: chosenPair.id,
      civilianWord: chosenPair.civilian_word,
      undercoverWord: chosenPair.undercover_word,
      clueDuration,
      discussionDuration: 120,
      votingDuration,
      tieHandling,
      mrWhiteNeverFirst,
    };

    const playersToAdd: GamePlayer[] = shuffledMembers.map((m, idx) => {
      const role = shuffledRoles[idx];
      const secret_word =
        role === 'civilian'
          ? chosenPair.civilian_word
          : role === 'undercover'
          ? chosenPair.undercover_word
          : null;
      return {
        id: generateUUID(),
        session_id: sessId,
        member_id: m.id,
        member_name_snapshot: m.name,
        avatar_color_snapshot: m.avatar_color,
        avatar_initials_snapshot: m.avatar_initials,
        role,
        secret_word,
        is_alive: true,
        turn_order: idx + 1,
      };
    });

    await db.transaction('rw', [db.game_sessions, db.game_players], async () => {
      await db.game_sessions.add({
        id: sessId,
        game_type: 'undercover',
        status: 'ROLE_ASSIGNMENT',
        started_at: new Date().toISOString(),
        completed_at: null,
        configuration: config,
        runtime_state: {
          phase: 'ROLE_ASSIGNMENT',
          round: 1,
          revealIndex: 0,
          revealVisible: false,
          turnIndex: 0,
          votingMode: 'turn_by_turn',
          pendingVotes: {},
          eliminationHistory: [],
        },
        winner: null,
      });
      await db.game_players.bulkAdd(playersToAdd);
    });
    setFinishedSessionId(null);
    sound.reveal();
    pushToast({ type: 'success', title: 'Sesi Undercover dimulai!', description: 'Bagikan perangkat secara bergiliran.' });
  };

  const handleRevealToggle = async (show: boolean) => {
    if (!session) return;
    if (show) {
      sound.reveal();
      await updateSessionState(session.id, { ...session.runtime_state, revealVisible: true });
    } else {
      const nextIdx = session.runtime_state.revealIndex + 1;
      if (nextIdx >= players.length) {
        sound.dayChime();
        await updateSessionState(session.id, {
          ...session.runtime_state,
          phase: 'CLUE',
          revealIndex: 0,
          revealVisible: false,
          turnIndex: 0,
        });
      } else {
        await updateSessionState(session.id, {
          ...session.runtime_state,
          revealIndex: nextIdx,
          revealVisible: false,
        });
      }
    }
  };

  const handleNextClueTurn = async () => {
    if (!session) return;
    const nextIdx = session.runtime_state.turnIndex + 1;
    sound.click();
    if (nextIdx >= alivePlayers.length) {
      await updateSessionState(session.id, {
        ...session.runtime_state,
        phase: 'VOTING',
        votingMode: 'turn_by_turn',
        currentVoterIndex: 0,
        pendingVotes: {},
        tieCandidateIds: [],
      });
    } else {
      await updateSessionState(session.id, { ...session.runtime_state, turnIndex: nextIdx });
    }
  };

  const processVoteTally = async (votesMap: Record<string, string>) => {
    if (!session) return;
    const cfg = session.configuration as UndercoverConfig;
    const counts = new Map<string, number>();

    const voteRows = Object.entries(votesMap).map(([voterId, targetId]) => {
      counts.set(targetId, (counts.get(targetId) ?? 0) + 1);
      return {
        id: generateUUID(),
        session_id: session.id,
        round_number: session.runtime_state.round,
        voter_id: voterId,
        target_id: targetId,
        created_at: new Date().toISOString(),
      };
    });
    if (voteRows.length > 0) await db.game_votes.bulkAdd(voteRows);

    let maxVotes = 0;
    for (const v of counts.values()) maxVotes = Math.max(maxVotes, v);
    const leaders = Array.from(counts.entries())
      .filter(([, c]) => c === maxVotes)
      .map(([id]) => id);

    if (leaders.length === 0) return;

    let eliminatedId: string | null = null;
    if (leaders.length > 1) {
      if (cfg.tieHandling === 'revote') {
        await updateSessionState(session.id, {
          ...session.runtime_state,
          pendingVotes: {},
          currentVoterIndex: 0,
          tieCandidateIds: leaders,
          lastEventMessage: 'Hasil seri! Lakukan voting ulang kandidat seri.',
        });
        pushToast({ type: 'warning', title: 'Voting Seri!', description: 'Ulangi voting kandidat yang seri.' });
        return;
      } else if (cfg.tieHandling === 'random') {
        eliminatedId = leaders[cryptoRandomInt(leaders.length)];
      } else {
        await updateSessionState(session.id, {
          ...session.runtime_state,
          phase: 'CLUE',
          round: session.runtime_state.round + 1,
          turnIndex: 0,
          pendingVotes: {},
          tieCandidateIds: [],
          lastEventMessage: 'Hasil seri — tidak ada pemain dieliminasi.',
        });
        pushToast({ type: 'info', title: 'Tidak ada eliminasi ronde ini' });
        return;
      }
    } else {
      eliminatedId = leaders[0];
    }

    const victim = players.find((p) => p.id === eliminatedId);
    if (!victim) return;

    await db.game_players.update(victim.id, { is_alive: false });
    const updatedPlayers = players.map((p) => (p.id === victim.id ? { ...p, is_alive: false } : p));
    const log = [
      ...session.runtime_state.eliminationHistory,
      {
        round: session.runtime_state.round,
        phase: 'vote' as const,
        playerId: victim.id,
        playerName: victim.member_name_snapshot,
        reason: `Eliminasi Voting (${maxVotes} suara)`,
      },
    ];

    // Special Mr. White Elimination Check (PRD 7.4 Phase 5)
    if (victim.role === 'mr_white') {
      setMrWhiteGuessText('');
      sound.danger();
      await updateSessionState(session.id, {
        ...session.runtime_state,
        phase: 'ELIMINATION',
        mrWhiteGuessPending: true,
        mrWhiteGuessPlayerId: victim.id,
        lastEliminatedId: victim.id,
        lastEventMessage: `${victim.member_name_snapshot} adalah Mr. White! Beri satu kesempatan menebak kata Civilian.`,
        eliminationHistory: log,
      });
      return;
    }

    const winner = checkWinCondition(updatedPlayers);
    const nextState: ActiveGameState = {
      ...session.runtime_state,
      round: winner ? session.runtime_state.round : session.runtime_state.round + 1,
      turnIndex: 0,
      lastEliminatedId: victim.id,
      lastEventMessage: `${victim.member_name_snapshot} (${UC_ROLE_META[victim.role as UndercoverRole].label}) telah tereliminasi!`,
      eliminationHistory: log,
      pendingVotes: {},
      tieCandidateIds: [],
    };

    if (winner) {
      await finalizeGame(session, winner, nextState, updatedPlayers);
    } else {
      sound.dayChime();
      await updateSessionState(session.id, { ...nextState, phase: 'CLUE' });
      pushToast({
        type: 'info',
        title: `${victim.member_name_snapshot} tereliminasi!`,
        description: `Ternyata ia adalah ${UC_ROLE_META[victim.role as UndercoverRole].label}. Lanjut ronde berikutnya.`,
      });
    }
  };

  const handleMrWhiteSubmitGuess = async () => {
    if (!session) return;
    const cfg = session.configuration as UndercoverConfig;
    const guess = normalizeAnswer(mrWhiteGuessText);
    const answer = normalizeAnswer(cfg.civilianWord);

    if (!guess) {
      pushToast({ type: 'error', title: 'Masukkan tebakan kata Civilian terlebih dahulu' });
      return;
    }

    const guesser = players.find((p) => p.id === session.runtime_state.mrWhiteGuessPlayerId);

    if (guess === answer) {
      await finalizeGame(
        session,
        'mr_white',
        { ...session.runtime_state, mrWhiteLastGuess: mrWhiteGuessText },
        players,
        `${guesser?.member_name_snapshot ?? 'Mr. White'} berhasil menebak "${cfg.civilianWord}"!`
      );
    } else {
      // Wrong guess -> continue win check
      const winner = checkWinCondition(players);
      const nextState: ActiveGameState = {
        ...session.runtime_state,
        round: winner ? session.runtime_state.round : session.runtime_state.round + 1,
        turnIndex: 0,
        mrWhiteGuessPending: false,
        mrWhiteLastGuess: mrWhiteGuessText,
        lastEventMessage: `Tebakan "${mrWhiteGuessText}" kurang tepat! Permainan berlanjut.`,
      };
      if (winner) {
        await finalizeGame(session, winner, nextState, players);
      } else {
        sound.dayChime();
        await updateSessionState(session.id, { ...nextState, phase: 'CLUE' });
        pushToast({ type: 'warning', title: 'Tebakan Mr. White salah!', description: 'Permainan berlanjut ke ronde berikutnya.' });
      }
    }
  };

  const handleCastTurnVote = async () => {
    if (!session || !voterBallotTarget) return;
    const idx = session.runtime_state.currentVoterIndex ?? 0;
    const voter = alivePlayers[idx];
    if (!voter || voter.id === voterBallotTarget) return;
    const nextVotes = { ...(session.runtime_state.pendingVotes ?? {}), [voter.id]: voterBallotTarget };
    setVoterBallotTarget('');
    sound.click();
    if (idx + 1 >= alivePlayers.length) {
      await processVoteTally(nextVotes);
    } else {
      await updateSessionState(session.id, {
        ...session.runtime_state,
        pendingVotes: nextVotes,
        currentVoterIndex: idx + 1,
      });
    }
  };

  const handleAwardPoints = async () => {
    if (!session || session.runtime_state.pointsAwarded) return;
    const existingAuto = await db.point_transactions
      .where('session_id')
      .equals(session.id)
      .filter((t) => t.transaction_type === 'auto_win' || t.transaction_type === 'auto_participation')
      .count();

    if (existingAuto > 0) {
      pushToast({ type: 'warning', title: 'Poin sesi ini sudah pernah diberikan' });
      return;
    }

    const now = new Date().toISOString();
    const txs: PointTransaction[] = [];
    for (const p of players) {
      txs.push({
        id: generateUUID(),
        member_id: p.member_id,
        member_name_snapshot: p.member_name_snapshot,
        session_id: session.id,
        amount: settings.points.participation,
        transaction_type: 'auto_participation' as const,
        reason: `Partisipasi Undercover (${players.length} pemain)`,
        created_at: now,
      });
      if (session.winner === p.role) {
        const winPts =
          session.winner === 'civilian'
            ? settings.points.undercoverCivilianWin
            : session.winner === 'undercover'
            ? settings.points.undercoverUndercoverWin
            : settings.points.undercoverMrWhiteWin;
        txs.push({
          id: generateUUID(),
          member_id: p.member_id,
          member_name_snapshot: p.member_name_snapshot,
          session_id: session.id,
          amount: winPts,
          transaction_type: 'auto_win' as const,
          reason: `Menang Undercover (${UC_ROLE_META[p.role as UndercoverRole].label})`,
          created_at: now,
        });
      }
    }

    if (mvpSelection) {
      const mvp = players.find((p) => p.member_id === mvpSelection);
      if (mvp) {
        txs.push({
          id: generateUUID(),
          member_id: mvp.member_id,
          member_name_snapshot: mvp.member_name_snapshot,
          session_id: session.id,
          amount: settings.points.mvp,
          transaction_type: 'mvp' as const,
          reason: 'MVP Sesi Undercover',
          created_at: now,
        });
      }
    }

    await db.transaction('rw', [db.point_transactions, db.game_sessions], async () => {
      await db.point_transactions.bulkAdd(txs);
      await db.game_sessions.update(session.id, {
        runtime_state: { ...session.runtime_state, pointsAwarded: true, mvpMemberId: mvpSelection || null },
      });
    });

    sound.victory();
    pushToast({ type: 'success', title: 'Poin Undercover masuk ke Leaderboard!' });
  };

  // Word pair CRUD handlers
  const openAddWordPair = () => {
    setEditingWp(null);
    setWpCiv('');
    setWpUnd('');
    setWpCat('Umum');
    setWpModalOpen(true);
  };

  const openEditWordPair = (wp: WordPair) => {
    setEditingWp(wp);
    setWpCiv(wp.civilian_word);
    setWpUnd(wp.undercover_word);
    setWpCat(wp.category);
    setWpModalOpen(true);
  };

  const handleSaveWordPair = async () => {
    const c = sanitizeText(wpCiv, 50);
    const u = sanitizeText(wpUnd, 50);
    const cat = sanitizeText(wpCat, 30) || 'Umum';
    if (!c || !u) {
      pushToast({ type: 'error', title: 'Kedua kata wajib diisi' });
      return;
    }
    if (normalizeAnswer(c) === normalizeAnswer(u)) {
      pushToast({ type: 'error', title: 'Kata Civilian dan Undercover harus berbeda' });
      return;
    }
    if (editingWp) {
      await db.word_pairs.update(editingWp.id, { civilian_word: c, undercover_word: u, category: cat });
      pushToast({ type: 'success', title: 'Pasangan kata diperbarui' });
    } else {
      await db.word_pairs.add({ id: generateUUID(), civilian_word: c, undercover_word: u, category: cat, is_active: true });
      pushToast({ type: 'success', title: 'Pasangan kata ditambahkan' });
    }
    setWpModalOpen(false);
  };

  const currentPhase = session?.runtime_state.phase ?? 'SETUP';

  const renderPhaseBar = () => {
    const map: Record<string, number> = {
      SETUP: 0,
      ROLE_ASSIGNMENT: 1,
      CLUE: 2,
      VOTING: 3,
      ELIMINATION: 3,
      FINISHED: 4,
    };
    const activeIdx = map[currentPhase] ?? 0;
    return (
      <div className="game-stage-bar">
        <div className="phase-stepper">
          {PHASE_STEPS.map((st, idx) => (
            <span
              key={st.key}
              className={`phase-chip${idx < activeIdx ? ' done' : idx === activeIdx ? ' current' : ''}`}
            >
              {st.label}
            </span>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {session && <span className="pill pill-purple">Ronde {session.runtime_state.round}</span>}
          <button
            type="button"
            className="btn btn-secondary btn-icon btn-sm"
            onClick={() => setGameFullscreen(!gameFullscreen)}
          >
            {gameFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
          {activeSession && (
            <button type="button" className="btn btn-danger-soft btn-sm" onClick={() => setAbortDialogOpen(true)}>
              Akhiri Sesi
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Undercover Game</h1>
          <p className="page-subtitle">
            Temukan Undercover dan Mr. White lewat petunjuk kata rahasia secara bergantian
          </p>
        </div>

        <div className="segmented">
          <button type="button" className={`segmented-btn${tab === 'play' ? ' active' : ''}`} onClick={() => setTab('play')}>
            Area Permainan
          </button>
          <button type="button" className={`segmented-btn${tab === 'words' ? ' active' : ''}`} onClick={() => setTab('words')}>
            Pasangan Kata ({wordPairs.length})
          </button>
        </div>
      </div>

      {tab === 'words' && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Daftar Pasangan Kata</h2>
              <p className="card-subtitle">Kelola kata rahasia Civilian & Undercover sesuai selera tim Anda</p>
            </div>
            <button type="button" className="btn btn-primary" onClick={openAddWordPair}>
              <Plus size={16} /> Tambah Pasangan
            </button>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Kata Civilian</th>
                  <th>Kata Undercover</th>
                  <th>Kategori</th>
                  <th>Aktif</th>
                  <th style={{ textAlign: 'right' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {wordPairs.map((wp) => (
                  <tr key={wp.id}>
                    <td style={{ fontWeight: 600 }}>{wp.civilian_word}</td>
                    <td style={{ fontWeight: 600, color: 'var(--color-primary-strong)' }}>{wp.undercover_word}</td>
                    <td><span className="pill pill-neutral">{wp.category}</span></td>
                    <td>
                      <button
                        type="button"
                        className={`toggle${wp.is_active ? ' on' : ''}`}
                        onClick={() => db.word_pairs.update(wp.id, { is_active: !wp.is_active })}
                      >
                        <span className="toggle-thumb" />
                      </button>
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => openEditWordPair(wp)}>
                        <Edit3 size={14} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon btn-sm"
                        style={{ color: 'var(--color-danger-text)' }}
                        onClick={() => setWpDeleteTarget(wp)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'play' && (
        <>
          {renderPhaseBar()}

          {/* PHASE 1: SETUP */}
          {!session && (
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.35fr) minmax(290px, 0.9fr)', gap: 20, alignItems: 'start' }}>
              <div className="card">
                <div className="card-header">
                  <div>
                    <h2 className="card-title">Pilih Pemain ({selectedIds.length})</h2>
                    <p className="card-subtitle">Minimal 3 dan maksimal 20 anggota aktif</p>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelectedIds(activeMembers.slice(0, 20).map((m) => m.id))}>
                      Pilih Semua
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelectedIds([])}>
                      Reset
                    </button>
                  </div>
                </div>
                <div className="player-grid">
                  {activeMembers.map((m) => {
                    const selected = selectedIds.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        className={`player-tile${selected ? ' selected' : ''}`}
                        onClick={() =>
                          setSelectedIds((prev) =>
                            prev.includes(m.id) ? prev.filter((x) => x !== m.id) : prev.length < 20 ? [...prev, m.id] : prev
                          )
                        }
                      >
                        <Avatar initials={m.avatar_initials} color={m.avatar_color} size={32} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 600, fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {m.name}
                          </div>
                        </div>
                        {selected && <Check size={16} color="var(--color-primary)" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
                <h2 className="card-title">Konfigurasi Permainan</h2>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13.5 }}>Undercover</div>
                    <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Mendapat kata mirip</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setUndercoverCount((c) => Math.max(0, c - 1))}>-</button>
                    <strong style={{ width: 22, textAlign: 'center' }}>{undercoverCount}</strong>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setUndercoverCount((c) => Math.min(6, c + 1))}>+</button>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13.5 }}>Mr. White</div>
                    <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Tidak mendapat kata</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setMrWhiteCount((c) => Math.max(0, c - 1))}>-</button>
                    <strong style={{ width: 22, textAlign: 'center' }}>{mrWhiteCount}</strong>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setMrWhiteCount((c) => Math.min(3, c + 1))}>+</button>
                  </div>
                </div>

                <div style={{ padding: 12, borderRadius: 12, background: 'var(--color-surface-subtle)', fontSize: 12.5 }}>
                  <strong>Komposisi:</strong> {Math.max(0, civilianCount)} Civilian · {undercoverCount} Undercover · {mrWhiteCount} Mr. White
                </div>

                <div className="form-group">
                  <label className="form-label">Pasangan Kata</label>
                  <select className="select" value={wordPairId} onChange={(e) => setWordPairId(e.target.value)}>
                    <option value="random">🎲 Acak Otomatis ({activeWordPairs.length} tersedia)</option>
                    {activeWordPairs.map((wp) => (
                      <option key={wp.id} value={wp.id}>
                        {wp.category} — (Disembunyikan agar seru)
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>Mr. White tidak mulai pertama</span>
                  <button type="button" className={`toggle${mrWhiteNeverFirst ? ' on' : ''}`} onClick={() => setMrWhiteNeverFirst((v) => !v)}>
                    <span className="toggle-thumb" />
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div className="form-group">
                    <label className="form-label" style={{ fontSize: 11.5 }}>Petunjuk (dtk)</label>
                    <input type="number" className="input" value={clueDuration} onChange={(e) => setClueDuration(Math.max(10, Number(e.target.value) || 30))} />
                  </div>
                  <div className="form-group">
                    <label className="form-label" style={{ fontSize: 11.5 }}>Voting (dtk)</label>
                    <input type="number" className="input" value={votingDuration} onChange={(e) => setVotingDuration(Math.max(10, Number(e.target.value) || 30))} />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Jika Voting Seri</label>
                  <select className="select" value={tieHandling} onChange={(e) => setTieHandling(e.target.value as TieHandlingRule)}>
                    <option value="revote">Vote Ulang Kandidat Seri</option>
                    <option value="random">Eliminasi Acak (Crypto RNG)</option>
                    <option value="no_elimination">Tidak Ada Eliminasi</option>
                  </select>
                </div>

                {validationErrors.length > 0 && (
                  <div style={{ padding: 12, borderRadius: 12, background: 'var(--color-danger-soft)', color: 'var(--color-danger-text)', fontSize: 12.5 }}>
                    {validationErrors.map((err, i) => (
                      <div key={i}>• {err}</div>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  id="start-undercover-btn"
                  className="btn btn-primary btn-lg"
                  disabled={validationErrors.length > 0}
                  onClick={handleStartGame}
                >
                  <Play size={16} fill="currentColor" />
                  Bagikan Kata Rahasia
                </button>
              </div>
            </div>
          )}

          {/* PHASE 2: PRIVATE SECRET ASSIGNMENT */}
          {session && currentPhase === 'ROLE_ASSIGNMENT' && (() => {
            const p = players[session.runtime_state.revealIndex];
            if (!p) return null;
            const isMrWhite = p.role === 'mr_white';
            return (
              <div className="privacy-screen">
                <span className="pill pill-purple">
                  Pemain {session.runtime_state.revealIndex + 1} dari {players.length}
                </span>
                {!session.runtime_state.revealVisible ? (
                  <>
                    <Avatar initials={p.avatar_initials_snapshot} color={p.avatar_color_snapshot} size={68} ring />
                    <h2 style={{ fontSize: 28, fontWeight: 800 }}>Giliran {p.member_name_snapshot}</h2>
                    <p style={{ maxWidth: 420, color: 'var(--color-text-secondary)', fontSize: 14.5 }}>
                      Pastikan pemain lain tidak mengintip! Klik tombol di bawah untuk melihat kata rahasiamu.
                    </p>
                    <button type="button" className="btn btn-primary btn-lg" onClick={() => handleRevealToggle(true)}>
                      <Eye size={17} /> Lihat Kata Saya
                    </button>
                  </>
                ) : (
                  <>
                    <span
                      style={{
                        width: 68,
                        height: 68,
                        borderRadius: 20,
                        background: isMrWhite ? '#EEEDFF' : '#E6F7EF',
                        color: isMrWhite ? '#584EF0' : '#1C8553',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {isMrWhite ? <HelpCircle size={32} /> : <Users size={32} />}
                    </span>
                    <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text-muted)' }}>
                      Kata Rahasia {p.member_name_snapshot}
                    </div>
                    {isMrWhite ? (
                      <>
                        <h2 style={{ fontSize: 34, fontWeight: 800, color: 'var(--color-primary-strong)' }}>
                          Kamu adalah Mr. White!
                        </h2>
                        <p style={{ maxWidth: 440, color: 'var(--color-text-secondary)', fontSize: 14.5 }}>
                          Kamu tidak mendapatkan kata rahasia. Simak petunjuk pemain lain untuk berbaur, dan tebak kata Civilian jika tereliminasi!
                        </p>
                      </>
                    ) : (
                      <>
                        <h2 style={{ fontSize: 40, fontWeight: 800, color: 'var(--color-text)', letterSpacing: '-0.03em' }}>
                          {p.secret_word}
                        </h2>
                        <p style={{ maxWidth: 420, color: 'var(--color-text-secondary)', fontSize: 14 }}>
                          Berikan satu petunjuk yang menggambarkan kata ini tanpa menyebutkannya secara langsung!
                        </p>
                      </>
                    )}
                    <button type="button" className="btn btn-primary btn-lg" onClick={() => handleRevealToggle(false)}>
                      <EyeOff size={17} /> Sembunyikan & Lanjut
                    </button>
                  </>
                )}
              </div>
            );
          })()}

          {/* PHASE 3: CLUE SESSION */}
          {session && currentPhase === 'CLUE' && (() => {
            const speaker = alivePlayers[session.runtime_state.turnIndex];
            return (
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(280px, 0.8fr)', gap: 20, alignItems: 'start' }}>
                <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                  {session.runtime_state.lastEventMessage && (
                    <div style={{ padding: '12px 16px', borderRadius: 12, background: 'var(--color-secondary-soft)', color: '#1678b5', fontSize: 13.5, fontWeight: 600 }}>
                      {session.runtime_state.lastEventMessage}
                    </div>
                  )}

                  {speaker && (
                    <div
                      style={{
                        padding: '28px 24px',
                        borderRadius: 18,
                        background: 'linear-gradient(135deg, #f5f4ff 0%, #eaf6fe 100%)',
                        border: '1px solid rgba(108,99,255,0.16)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        textAlign: 'center',
                        gap: 10,
                      }}
                    >
                      <span className="pill pill-purple">Giliran Petunjuk {session.runtime_state.turnIndex + 1} / {alivePlayers.length}</span>
                      <Avatar initials={speaker.avatar_initials_snapshot} color={speaker.avatar_color_snapshot} size={60} ring />
                      <h2 style={{ fontSize: 28, fontWeight: 800 }}>{speaker.member_name_snapshot}</h2>
                      <p style={{ color: 'var(--color-text-secondary)', fontSize: 14 }}>
                        Sebutkan 1 kata atau frasa singkat sebagai petunjuk!
                      </p>
                      <div style={{ display: 'flex', gap: 10, marginTop: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                        <button type="button" className="btn btn-primary btn-lg" onClick={handleNextClueTurn}>
                          {session.runtime_state.turnIndex + 1 >= alivePlayers.length ? 'Selesai & Mulai Voting' : 'Giliran Berikutnya'}
                        </button>
                      </div>
                    </div>
                  )}

                  <div>
                    <h3 className="card-title" style={{ marginBottom: 10 }}>Urutan Pemain Hidup</h3>
                    <div className="player-grid">
                      {alivePlayers.map((p, idx) => (
                        <div key={p.id} className={`player-tile${idx === session.runtime_state.turnIndex ? ' selected' : ''}`}>
                          <span style={{ fontWeight: 800, color: 'var(--color-text-muted)', fontSize: 12 }}>#{idx + 1}</span>
                          <Avatar initials={p.avatar_initials_snapshot} color={p.avatar_color_snapshot} size={28} />
                          <span style={{ fontWeight: 600, fontSize: 13 }}>{p.member_name_snapshot}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="card">
                  <h3 className="card-title" style={{ marginBottom: 12 }}>Timer Petunjuk</h3>
                  <TimerWidget timer={timer} label="Sisa Waktu Bicara" />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ width: '100%', marginTop: 14 }}
                    onClick={() =>
                      updateSessionState(session.id, {
                        ...session.runtime_state,
                        phase: 'VOTING',
                        votingMode: 'turn_by_turn',
                        currentVoterIndex: 0,
                        pendingVotes: {},
                      })
                    }
                  >
                    <Vote size={15} /> Lompat ke Voting
                  </button>
                </div>
              </div>
            );
          })()}

          {/* PHASE 4: VOTING */}
          {session && currentPhase === 'VOTING' && (() => {
            const tieIds = session.runtime_state.tieCandidateIds ?? [];
            const candidates = tieIds.length > 0 ? alivePlayers.filter((p) => tieIds.includes(p.id)) : alivePlayers;
            const currentVoterIdx = session.runtime_state.currentVoterIndex ?? 0;
            const currentVoter = alivePlayers[currentVoterIdx];
            const pending = session.runtime_state.pendingVotes ?? {};

            return (
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(280px, 0.8fr)', gap: 20, alignItems: 'start' }}>
                <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div className="card-header" style={{ marginBottom: 0 }}>
                    <div>
                      <h2 className="card-title">Voting Eliminasi</h2>
                      <p className="card-subtitle">
                        {tieIds.length > 0 ? 'Voting ulang untuk kandidat seri!' : 'Pilih satu pemain yang paling mencurigakan.'}
                      </p>
                    </div>
                    <div className="segmented">
                      <button
                        type="button"
                        className={`segmented-btn${session.runtime_state.votingMode === 'turn_by_turn' ? ' active' : ''}`}
                        onClick={() => updateSessionState(session.id, { ...session.runtime_state, votingMode: 'turn_by_turn', currentVoterIndex: 0, pendingVotes: {} })}
                      >
                        Bergiliran
                      </button>
                      <button
                        type="button"
                        className={`segmented-btn${session.runtime_state.votingMode === 'host_tally' ? ' active' : ''}`}
                        onClick={() => updateSessionState(session.id, { ...session.runtime_state, votingMode: 'host_tally' })}
                      >
                        Cepat Host
                      </button>
                    </div>
                  </div>

                  {session.runtime_state.votingMode === 'turn_by_turn' && currentVoter ? (
                    <>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, background: 'var(--color-primary-softer)' }}>
                        <Avatar initials={currentVoter.avatar_initials_snapshot} color={currentVoter.avatar_color_snapshot} size={40} />
                        <div>
                          <div style={{ fontSize: 12, color: 'var(--color-primary-strong)', fontWeight: 600 }}>Pemilih {currentVoterIdx + 1}/{alivePlayers.length}</div>
                          <div style={{ fontSize: 18, fontWeight: 800 }}>{currentVoter.member_name_snapshot}</div>
                        </div>
                      </div>
                      <div className="player-grid">
                        {candidates
                          .filter((c) => c.id !== currentVoter.id)
                          .map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              className={`player-tile${voterBallotTarget === c.id ? ' selected' : ''}`}
                              onClick={() => setVoterBallotTarget(c.id)}
                            >
                              <Avatar initials={c.avatar_initials_snapshot} color={c.avatar_color_snapshot} size={32} />
                              <span style={{ fontWeight: 600, fontSize: 13 }}>{c.member_name_snapshot}</span>
                            </button>
                          ))}
                      </div>
                      <button type="button" className="btn btn-primary btn-lg" disabled={!voterBallotTarget} onClick={handleCastTurnVote}>
                        {currentVoterIdx + 1 >= alivePlayers.length ? 'Kirim Suara & Eliminasi' : 'Kirim Suara & Lanjut'}
                      </button>
                    </>
                  ) : (
                    <>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {alivePlayers.map((voter) => (
                          <div
                            key={voter.id}
                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', borderRadius: 12, background: 'var(--color-surface-subtle)' }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <Avatar initials={voter.avatar_initials_snapshot} color={voter.avatar_color_snapshot} size={28} />
                              <strong style={{ fontSize: 13.5 }}>{voter.member_name_snapshot}</strong>
                            </div>
                            <select
                              className="select"
                              style={{ maxWidth: 200 }}
                              value={pending[voter.id] ?? ''}
                              onChange={(e) =>
                                updateSessionState(session.id, {
                                  ...session.runtime_state,
                                  pendingVotes: { ...pending, [voter.id]: e.target.value },
                                })
                              }
                            >
                              <option value="">-- Pilih target --</option>
                              {candidates
                                .filter((c) => c.id !== voter.id)
                                .map((c) => (
                                  <option key={c.id} value={c.id}>{c.member_name_snapshot}</option>
                                ))}
                            </select>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary btn-lg"
                        disabled={Object.values(pending).filter(Boolean).length === 0}
                        onClick={() => processVoteTally(Object.fromEntries(Object.entries(pending).filter(([, v]) => Boolean(v))))}
                      >
                        Hitung Hasil Voting
                      </button>
                    </>
                  )}
                </div>

                <div className="card">
                  <h3 className="card-title" style={{ marginBottom: 12 }}>Timer Voting</h3>
                  <TimerWidget timer={timer} label="Sisa Voting" compact />
                </div>
              </div>
            );
          })()}

          {/* PHASE 5: MR. WHITE GUESS */}
          {session && currentPhase === 'ELIMINATION' && session.runtime_state.mrWhiteGuessPending && (
            <div className="privacy-screen" style={{ gap: 16 }}>
              <span className="pill pill-purple" style={{ fontSize: 13, padding: '6px 14px' }}>
                Kesempatan Terakhir Mr. White!
              </span>
              <h2 style={{ fontSize: 30, fontWeight: 800 }}>
                {players.find((p) => p.id === session.runtime_state.mrWhiteGuessPlayerId)?.member_name_snapshot} adalah Mr. White!
              </h2>
              <p style={{ maxWidth: 460, color: 'var(--color-text-secondary)', fontSize: 14.5 }}>
                Tebak kata rahasia milik <strong>Civilian</strong> untuk mencuri kemenangan sekarang juga!
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleMrWhiteSubmitGuess();
                }}
                style={{ display: 'flex', gap: 10, width: '100%', maxWidth: 420 }}
              >
                <input
                  type="text"
                  className="input"
                  placeholder="Ketik tebakan kata Civilian..."
                  value={mrWhiteGuessText}
                  onChange={(e) => setMrWhiteGuessText(e.target.value)}
                  autoFocus
                  style={{ fontSize: 15, padding: '12px 14px' }}
                />
                <button type="submit" className="btn btn-primary btn-lg">
                  Tebak!
                </button>
              </form>
            </div>
          )}

          {/* PHASE 6: FINISHED */}
          {session && currentPhase === 'FINISHED' && (() => {
            const cfg = session.configuration as UndercoverConfig;
            return (
              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
                <div
                  style={{
                    padding: '28px 24px',
                    borderRadius: 18,
                    textAlign: 'center',
                    background: 'linear-gradient(135deg, #eeedff 0%, #eaf6fe 100%)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 10,
                  }}
                >
                  <Trophy size={40} color="var(--color-primary)" />
                  <h2 style={{ fontSize: 32, fontWeight: 800 }}>
                    {session.winner === 'civilian'
                      ? 'Tim Civilian Menang!'
                      : session.winner === 'undercover'
                      ? 'Undercover Menang!'
                      : 'Mr. White Menang!'}
                  </h2>
                  <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', justifyContent: 'center', marginTop: 6 }}>
                    <span className="pill pill-green" style={{ fontSize: 13.5, padding: '6px 14px' }}>
                      Kata Civilian: <strong>{cfg.civilianWord}</strong>
                    </span>
                    <span className="pill pill-red" style={{ fontSize: 13.5, padding: '6px 14px' }}>
                      Kata Undercover: <strong>{cfg.undercoverWord}</strong>
                    </span>
                  </div>
                </div>

                <div>
                  <h3 className="card-title" style={{ marginBottom: 12 }}>Role Seluruh Peserta</h3>
                  <div className="player-grid">
                    {players.map((p) => {
                      const meta = UC_ROLE_META[p.role as UndercoverRole];
                      return (
                        <div key={p.id} style={{ padding: 12, borderRadius: 14, background: meta.bg, display: 'flex', alignItems: 'center', gap: 10 }}>
                          <Avatar initials={p.avatar_initials_snapshot} color={p.avatar_color_snapshot} size={34} />
                          <div>
                            <div style={{ fontWeight: 700, fontSize: 13 }}>{p.member_name_snapshot}</div>
                            <div style={{ fontSize: 12, fontWeight: 700, color: meta.color }}>
                              {meta.label} {p.secret_word ? `· ${p.secret_word}` : ''}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {!session.runtime_state.pointsAwarded ? (
                  <div style={{ padding: 16, borderRadius: 14, background: 'var(--color-primary-softer)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <Award size={20} color="var(--color-primary)" />
                      <span style={{ fontSize: 13.5, fontWeight: 600 }}>MVP (+{settings.points.mvp} pt):</span>
                      <select className="select" style={{ width: 'auto', minWidth: 180 }} value={mvpSelection} onChange={(e) => setMvpSelection(e.target.value)}>
                        <option value="">-- Tanpa MVP --</option>
                        {players.map((p) => (
                          <option key={p.member_id} value={p.member_id}>{p.member_name_snapshot}</option>
                        ))}
                      </select>
                    </div>
                    <button type="button" className="btn btn-primary" onClick={handleAwardPoints}>
                      Berikan Poin ke Leaderboard
                    </button>
                  </div>
                ) : (
                  <span className="pill pill-green" style={{ alignSelf: 'flex-start', padding: '7px 14px', fontSize: 13 }}>
                    <Check size={14} /> Poin otomatis telah tercatat di Leaderboard (anti-duplikat)
                  </span>
                )}

                <div>
                  <button type="button" className="btn btn-secondary btn-lg" onClick={() => { setFinishedSessionId(null); setMvpSelection(''); }}>
                    <RotateCcw size={16} /> Main Lagi
                  </button>
                </div>
              </div>
            );
          })()}
        </>
      )}

      {/* Word Pair Modal */}
      <Modal
        open={wpModalOpen}
        onClose={() => setWpModalOpen(false)}
        title={editingWp ? 'Edit Pasangan Kata' : 'Tambah Pasangan Kata'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setWpModalOpen(false)}>Batal</button>
            <button type="button" className="btn btn-primary" onClick={handleSaveWordPair}>Simpan</button>
          </>
        }
      >
        <div className="form-group">
          <label className="form-label">Kata Civilian</label>
          <input className="input" placeholder="Contoh: Kopi" value={wpCiv} onChange={(e) => setWpCiv(e.target.value)} />
        </div>
        <div className="form-group">
          <label className="form-label">Kata Undercover</label>
          <input className="input" placeholder="Contoh: Teh" value={wpUnd} onChange={(e) => setWpUnd(e.target.value)} />
        </div>
        <div className="form-group">
          <label className="form-label">Kategori</label>
          <input className="input" placeholder="Contoh: Minuman" value={wpCat} onChange={(e) => setWpCat(e.target.value)} />
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(wpDeleteTarget)}
        title="Hapus Pasangan Kata?"
        description={`Pasangan "${wpDeleteTarget?.civilian_word} / ${wpDeleteTarget?.undercover_word}" akan dihapus.`}
        confirmLabel="Hapus"
        onConfirm={async () => {
          if (wpDeleteTarget) await db.word_pairs.delete(wpDeleteTarget.id);
          setWpDeleteTarget(null);
          pushToast({ type: 'success', title: 'Pasangan kata dihapus' });
        }}
        onCancel={() => setWpDeleteTarget(null)}
      />

      <ConfirmDialog
        open={abortDialogOpen}
        title="Akhiri Sesi Undercover?"
        description="Sesi yang sedang berjalan akan dibatalkan tanpa memberikan poin leaderboard."
        confirmLabel="Akhiri Sesi"
        onConfirm={async () => {
          if (activeSession) await db.game_sessions.update(activeSession.id, { status: 'CANCELLED' });
          setFinishedSessionId(null);
          setAbortDialogOpen(false);
        }}
        onCancel={() => setAbortDialogOpen(false)}
      />
    </>
  );
}
