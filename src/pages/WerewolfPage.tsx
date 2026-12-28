import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Award,
  Check,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  Moon,
  Play,
  RotateCcw,
  Shield,
  Skull,
  Sun,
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
  WerewolfConfig,
  WerewolfRole,
} from '../types/models';
import { cryptoRandomInt, cryptoShuffle, generateUUID } from '../utils/random';
import { sound } from '../utils/sound';
import { Avatar } from '../components/ui/Avatar';
import { TimerWidget } from '../components/ui/TimerWidget';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

const ROLE_INFO: Record<WerewolfRole, { label: string; color: string; bg: string; desc: string; icon: typeof Moon }> = {
  werewolf: {
    label: 'Werewolf',
    color: '#C93B47',
    bg: '#FEECEF',
    desc: 'Setiap malam pilih satu pemain untuk dieliminasi. Menang jika jumlah Werewolf ≥ pemain non-Werewolf.',
    icon: Skull,
  },
  villager: {
    label: 'Villager',
    color: '#1C8553',
    bg: '#E6F7EF',
    desc: 'Amati diskusi dan bekerja sama dengan desa untuk menemukan serta mengeliminasi seluruh Werewolf.',
    icon: Users,
  },
  seer: {
    label: 'Seer',
    color: '#584EF0',
    bg: '#EEEDFF',
    desc: 'Setiap malam kamu dapat memeriksa identitas rahasia satu pemain (Werewolf atau bukan).',
    icon: Eye,
  },
  doctor: {
    label: 'Doctor',
    color: '#1678B5',
    bg: '#EAF6FE',
    desc: 'Setiap malam lindungi satu pemain dari serangan Werewolf. Jika tepat, eliminasi malam dibatalkan.',
    icon: Shield,
  },
};

const PHASE_STEPS = [
  { key: 'SETUP', label: 'Setup' },
  { key: 'ROLE_ASSIGNMENT', label: 'Role' },
  { key: 'NIGHT', label: 'Malam' },
  { key: 'DAY', label: 'Siang' },
  { key: 'VOTING', label: 'Voting' },
  { key: 'FINISHED', label: 'Hasil' },
];

export function WerewolfPage() {
  const settings = useSettings();
  const pushToast = useAppStore((s) => s.pushToast);
  const gameFullscreen = useAppStore((s) => s.gameFullscreen);
  const setGameFullscreen = useAppStore((s) => s.setGameFullscreen);

  const activeMembers = useLiveQuery(() => db.team_members.where('status').equals('active').toArray(), []) ?? [];
  const activeSession = useLiveQuery(
    () =>
      db.game_sessions
        .filter((s) => s.game_type === 'werewolf' && s.status !== 'CANCELLED' && s.status !== 'FINISHED')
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
  const [werewolfCount, setWerewolfCount] = useState(2);
  const [seerEnabled, setSeerEnabled] = useState(true);
  const [doctorEnabled, setDoctorEnabled] = useState(true);
  const [allowSelfProtect, setAllowSelfProtect] = useState(true);
  const [tieHandling, setTieHandling] = useState<TieHandlingRule>(settings.defaultTieHandling);
  const [nightDuration, setNightDuration] = useState(settings.timers.werewolfNight);
  const [discussionDuration, setDiscussionDuration] = useState(settings.timers.werewolfDiscussion);
  const [votingDuration, setVotingDuration] = useState(settings.timers.werewolfVoting);
  const [abortDialogOpen, setAbortDialogOpen] = useState(false);
  const [seerPeekRevealed, setSeerPeekRevealed] = useState(false);
  const [mvpSelection, setMvpSelection] = useState<string>('');
  const [voterBallotTarget, setVoterBallotTarget] = useState<string>('');

  const timer = useGameTimer(discussionDuration);

  useEffect(() => {
    if (!selectionInit && activeMembers.length > 0) {
      setSelectedIds(activeMembers.slice(0, Math.min(8, activeMembers.length)).map((m) => m.id));
      setSelectionInit(true);
    }
  }, [activeMembers, selectionInit]);

  useEffect(() => {
    if (session?.runtime_state.phase === 'DAY') {
      const cfg = session.configuration as WerewolfConfig;
      timer.reset(cfg.discussionDuration);
    } else if (session?.runtime_state.phase === 'VOTING') {
      const cfg = session.configuration as WerewolfConfig;
      timer.reset(cfg.votingDuration);
    } else if (session?.runtime_state.phase === 'NIGHT') {
      const cfg = session.configuration as WerewolfConfig;
      timer.reset(cfg.nightDuration);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.runtime_state.phase, session?.id]);

  // Validation (PRD 6.3)
  const specialRolesCount = (seerEnabled ? 1 : 0) + (doctorEnabled ? 1 : 0);
  const villagerCount = selectedIds.length - werewolfCount - specialRolesCount;
  const validationErrors: string[] = [];
  if (selectedIds.length < 6) validationErrors.push('Minimal 6 pemain aktif diperlukan.');
  if (selectedIds.length > 20) validationErrors.push('Maksimal 20 pemain dalam satu sesi.');
  if (werewolfCount < 1) validationErrors.push('Minimal harus terdapat 1 Werewolf.');
  if (werewolfCount + specialRolesCount > selectedIds.length) validationErrors.push('Jumlah role melebihi jumlah peserta.');
  if (villagerCount < 1) validationErrors.push('Minimal harus terdapat 1 Villager.');
  if (werewolfCount >= selectedIds.length - werewolfCount) {
    validationErrors.push('Jumlah Werewolf tidak boleh menyamai atau melebihi pemain non-Werewolf di awal.');
  }

  const updateSessionState = async (sessId: string, nextState: ActiveGameState, nextStatus = nextState.phase, winner: string | null = null) => {
    await db.game_sessions.update(sessId, {
      status: nextStatus,
      runtime_state: nextState,
      winner,
      completed_at: nextStatus === 'FINISHED' ? new Date().toISOString() : null,
    });
  };

  const checkWinCondition = (currentPlayers: GamePlayer[]): 'villager' | 'werewolf' | null => {
    const alive = currentPlayers.filter((p) => p.is_alive);
    const aliveWolves = alive.filter((p) => p.role === 'werewolf').length;
    const aliveNonWolves = alive.length - aliveWolves;
    if (aliveWolves === 0) return 'villager';
    if (aliveWolves >= aliveNonWolves) return 'werewolf';
    return null;
  };

  const finalizeGame = async (
    sess: GameSession,
    winner: 'villager' | 'werewolf',
    nextState: ActiveGameState,
    currentPlayers: GamePlayer[]
  ) => {
    const completedAt = new Date().toISOString();
    const durationSec = Math.max(
      1,
      Math.round((new Date(completedAt).getTime() - new Date(sess.started_at).getTime()) / 1000)
    );
    await db.transaction('rw', [db.game_sessions, db.game_results], async () => {
      await db.game_sessions.update(sess.id, {
        status: 'FINISHED',
        winner,
        completed_at: completedAt,
        runtime_state: { ...nextState, phase: 'FINISHED', pointsAwarded: false },
      });
      await db.game_results.add({
        id: generateUUID(),
        session_id: sess.id,
        game_type: 'werewolf',
        winner,
        winner_label: winner === 'villager' ? 'Tim Villager' : 'Tim Werewolf',
        result_summary:
          winner === 'villager'
            ? `Seluruh Werewolf berhasil dieliminasi dalam ${nextState.round} ronde.`
            : `Werewolf mendominasi jumlah pemain pada ronde ke-${nextState.round}.`,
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

    const chosenMembers = activeMembers.filter((m) => selectedIds.includes(m.id));
    const rolePool: WerewolfRole[] = [];
    for (let i = 0; i < werewolfCount; i++) rolePool.push('werewolf');
    if (seerEnabled) rolePool.push('seer');
    if (doctorEnabled) rolePool.push('doctor');
    while (rolePool.length < chosenMembers.length) rolePool.push('villager');

    const shuffledRoles = cryptoShuffle(rolePool);
    const shuffledMembers = cryptoShuffle(chosenMembers);
    const sessId = generateUUID();

    const config: WerewolfConfig = {
      werewolfCount,
      seerEnabled,
      doctorEnabled,
      nightDuration,
      discussionDuration,
      votingDuration,
      tieHandling,
      allowSelfProtect,
    };

    const initialState: ActiveGameState = {
      phase: 'ROLE_ASSIGNMENT',
      round: 1,
      revealIndex: 0,
      revealVisible: false,
      turnIndex: 0,
      eliminationHistory: [],
      votingMode: 'turn_by_turn',
      pendingVotes: {},
    };

    const newPlayers: GamePlayer[] = shuffledMembers.map((m, idx) => ({
      id: generateUUID(),
      session_id: sessId,
      member_id: m.id,
      member_name_snapshot: m.name,
      avatar_color_snapshot: m.avatar_color,
      avatar_initials_snapshot: m.avatar_initials,
      role: shuffledRoles[idx],
      is_alive: true,
      turn_order: idx + 1,
    }));

    await db.transaction('rw', [db.game_sessions, db.game_players], async () => {
      await db.game_sessions.add({
        id: sessId,
        game_type: 'werewolf',
        status: 'ROLE_ASSIGNMENT',
        started_at: new Date().toISOString(),
        completed_at: null,
        configuration: config,
        runtime_state: initialState,
        winner: null,
      });
      await db.game_players.bulkAdd(newPlayers);
    });
    setFinishedSessionId(null);
    sound.reveal();
    pushToast({ type: 'success', title: 'Sesi Werewolf dimulai!', description: 'Serahkan perangkat bergantian untuk melihat role.' });
  };

  // Phase 2: Role assignment handlers
  const handleRevealToggle = async (show: boolean) => {
    if (!session) return;
    if (show) {
      sound.reveal();
      await updateSessionState(session.id, { ...session.runtime_state, revealVisible: true });
    } else {
      const nextIdx = session.runtime_state.revealIndex + 1;
      if (nextIdx >= players.length) {
        sound.nightBell();
        await updateSessionState(session.id, {
          ...session.runtime_state,
          phase: 'NIGHT',
          revealIndex: 0,
          revealVisible: false,
          night: {
            round: 1,
            step: 'werewolf',
            werewolfTargetId: null,
            seerTargetId: null,
            seerResult: null,
            doctorTargetId: null,
            lastSummary: null,
          },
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

  // Phase 3: Night phase
  const alivePlayers = useMemo(() => players.filter((p) => p.is_alive), [players]);
  const hasAliveSeer = alivePlayers.some((p) => p.role === 'seer');
  const hasAliveDoctor = alivePlayers.some((p) => p.role === 'doctor');

  const handleNightWerewolfPick = async (targetId: string) => {
    if (!session || !session.runtime_state.night) return;
    sound.click();
    const cfg = session.configuration as WerewolfConfig;
    const nextStep = cfg.seerEnabled && hasAliveSeer ? 'seer' : cfg.doctorEnabled && hasAliveDoctor ? 'doctor' : 'summary';
    setSeerPeekRevealed(false);
    await updateSessionState(session.id, {
      ...session.runtime_state,
      night: { ...session.runtime_state.night, werewolfTargetId: targetId, step: nextStep },
    });
  };

  const handleNightSeerPick = async (targetId: string) => {
    if (!session || !session.runtime_state.night) return;
    const target = players.find((p) => p.id === targetId);
    if (!target) return;
    sound.reveal();
    setSeerPeekRevealed(true);
    await updateSessionState(session.id, {
      ...session.runtime_state,
      night: {
        ...session.runtime_state.night,
        seerTargetId: targetId,
        seerResult: { targetId, isWerewolf: target.role === 'werewolf' },
      },
    });
  };

  const handleNightSeerDone = async () => {
    if (!session || !session.runtime_state.night) return;
    const cfg = session.configuration as WerewolfConfig;
    setSeerPeekRevealed(false);
    const nextStep = cfg.doctorEnabled && hasAliveDoctor ? 'doctor' : 'summary';
    await updateSessionState(session.id, {
      ...session.runtime_state,
      night: { ...session.runtime_state.night, step: nextStep },
    });
  };

  const handleNightDoctorPick = async (targetId: string) => {
    if (!session || !session.runtime_state.night) return;
    sound.click();
    await updateSessionState(session.id, {
      ...session.runtime_state,
      night: { ...session.runtime_state.night, doctorTargetId: targetId, step: 'summary' },
    });
  };

  const handleResolveNight = async () => {
    if (!session || !session.runtime_state.night) return;
    const night = session.runtime_state.night;
    const attackId = night.werewolfTargetId;
    const protectId = night.doctorTargetId;

    let updatedPlayers = [...players];
    let log = [...session.runtime_state.eliminationHistory];
    let message = 'Malam berlalu dengan tenang tanpa korban.';
    let eliminatedId: string | null = null;

    if (attackId && attackId === protectId) {
      message = 'Semalam ada serangan, namun Doctor berhasil menyelamatkan target!';
    } else if (attackId) {
      const victim = players.find((p) => p.id === attackId);
      if (victim) {
        await db.game_players.update(victim.id, { is_alive: false });
        updatedPlayers = players.map((p) => (p.id === victim.id ? { ...p, is_alive: false } : p));
        eliminatedId = victim.id;
        message = `${victim.member_name_snapshot} tereliminasi tadi malam!`;
        log = [
          ...log,
          {
            round: session.runtime_state.round,
            phase: 'night',
            playerId: victim.id,
            playerName: victim.member_name_snapshot,
            reason: 'Serangan Werewolf',
          },
        ];
      }
    }

    const nextState: ActiveGameState = {
      ...session.runtime_state,
      phase: 'DAY',
      lastEliminatedId: eliminatedId,
      lastEventMessage: message,
      eliminationHistory: log,
      night: { ...night, lastSummary: { eliminatedId, savedId: attackId === protectId ? protectId : null, message } },
    };

    const winner = checkWinCondition(updatedPlayers);
    if (winner) {
      await finalizeGame(session, winner, nextState, updatedPlayers);
    } else {
      sound.dayChime();
      await updateSessionState(session.id, nextState);
    }
  };

  const handleStartVoting = async (mode: 'turn_by_turn' | 'host_tally') => {
    if (!session) return;
    setVoterBallotTarget('');
    await updateSessionState(session.id, {
      ...session.runtime_state,
      phase: 'VOTING',
      votingMode: mode,
      currentVoterIndex: 0,
      pendingVotes: {},
      tieCandidateIds: [],
    });
  };

  const processVoteTally = async (votesMap: Record<string, string>) => {
    if (!session) return;
    const cfg = session.configuration as WerewolfConfig;
    const counts = new Map<string, number>();

    // Store votes in DB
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

    if (leaders.length === 0) {
      pushToast({ type: 'warning', title: 'Belum ada suara masuk' });
      return;
    }

    let eliminatedId: string | null = null;
    let eventMsg = '';

    if (leaders.length > 1) {
      if (cfg.tieHandling === 'revote') {
        await updateSessionState(session.id, {
          ...session.runtime_state,
          pendingVotes: {},
          currentVoterIndex: 0,
          tieCandidateIds: leaders,
          lastEventMessage: 'Hasil voting seri! Silakan lakukan voting ulang di antara kandidat seri.',
        });
        pushToast({ type: 'warning', title: 'Voting Seri!', description: 'Ulangi voting untuk kandidat yang seri.' });
        return;
      } else if (cfg.tieHandling === 'random') {
        eliminatedId = leaders[cryptoRandomInt(leaders.length)];
        const picked = players.find((p) => p.id === eliminatedId);
        eventMsg = `Hasil seri! Sistem memilih acak ${picked?.member_name_snapshot ?? 'pemain'} untuk dieliminasi.`;
      } else {
        eventMsg = 'Hasil voting seri — Tidak ada pemain yang dieliminasi ronde ini.';
      }
    } else {
      eliminatedId = leaders[0];
      const victim = players.find((p) => p.id === eliminatedId);
      eventMsg = `${victim?.member_name_snapshot ?? 'Pemain'} dieliminasi oleh desa (${maxVotes} suara).`;
    }

    let updatedPlayers = [...players];
    let log = [...session.runtime_state.eliminationHistory];
    if (eliminatedId) {
      const victim = players.find((p) => p.id === eliminatedId);
      if (victim) {
        await db.game_players.update(victim.id, { is_alive: false });
        updatedPlayers = players.map((p) => (p.id === victim.id ? { ...p, is_alive: false } : p));
        log = [
          ...log,
          {
            round: session.runtime_state.round,
            phase: 'vote',
            playerId: victim.id,
            playerName: victim.member_name_snapshot,
            reason: 'Eliminasi Voting Siang',
          },
        ];
      }
    }

    const winner = checkWinCondition(updatedPlayers);
    const nextRound = session.runtime_state.round + 1;
    const nextState: ActiveGameState = {
      ...session.runtime_state,
      round: winner ? session.runtime_state.round : nextRound,
      lastEliminatedId: eliminatedId,
      lastEventMessage: eventMsg,
      eliminationHistory: log,
      pendingVotes: {},
      tieCandidateIds: [],
      night: {
        round: nextRound,
        step: 'werewolf',
        werewolfTargetId: null,
        seerTargetId: null,
        seerResult: null,
        doctorTargetId: null,
        lastSummary: null,
      },
    };

    if (winner) {
      await finalizeGame(session, winner, nextState, updatedPlayers);
    } else {
      sound.nightBell();
      await updateSessionState(session.id, { ...nextState, phase: 'NIGHT' });
      pushToast({ type: 'info', title: eventMsg, description: `Memasuki Malam Ronde ${nextRound}.` });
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
    // Strict duplicate check in DB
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
        reason: `Partisipasi Werewolf (${players.length} pemain)`,
        created_at: now,
      });
      const won =
        (session.winner === 'villager' && p.role !== 'werewolf') ||
        (session.winner === 'werewolf' && p.role === 'werewolf');
      if (won) {
        const winPts =
          session.winner === 'werewolf'
            ? settings.points.werewolfWerewolfWin
            : settings.points.werewolfVillagerWin;
        txs.push({
          id: generateUUID(),
          member_id: p.member_id,
          member_name_snapshot: p.member_name_snapshot,
          session_id: session.id,
          amount: winPts,
          transaction_type: 'auto_win' as const,
          reason: `Menang Werewolf (${ROLE_INFO[p.role as WerewolfRole].label})`,
          created_at: now,
        });
      }
    }

    if (mvpSelection) {
      const mvpPlayer = players.find((p) => p.member_id === mvpSelection);
      if (mvpPlayer) {
        txs.push({
          id: generateUUID(),
          member_id: mvpPlayer.member_id,
          member_name_snapshot: mvpPlayer.member_name_snapshot,
          session_id: session.id,
          amount: settings.points.mvp,
          transaction_type: 'mvp' as const,
          reason: 'MVP Sesi Werewolf',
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
    pushToast({
      type: 'success',
      title: 'Poin berhasil masuk ke Leaderboard!',
      description: `${txs.length} transaksi poin tercatat tanpa duplikasi.`,
    });
  };

  const handleAbortSession = async () => {
    if (activeSession) {
      await db.game_sessions.update(activeSession.id, { status: 'CANCELLED' });
    }
    setFinishedSessionId(null);
    setAbortDialogOpen(false);
    pushToast({ type: 'info', title: 'Sesi Werewolf dibatalkan' });
  };

  const handleNewGame = () => {
    setFinishedSessionId(null);
    setMvpSelection('');
  };

  // ==================== RENDER ====================

  const currentPhase = session?.runtime_state.phase ?? 'SETUP';

  const renderPhaseBar = () => {
    const idxMap: Record<string, number> = {
      SETUP: 0,
      ROLE_ASSIGNMENT: 1,
      NIGHT: 2,
      DAY: 3,
      VOTING: 4,
      FINISHED: 5,
    };
    const activeIdx = idxMap[currentPhase] ?? 0;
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
          {session && (
            <span className="pill pill-purple">Ronde {session.runtime_state.round}</span>
          )}
          <button
            type="button"
            className="btn btn-secondary btn-icon btn-sm"
            onClick={() => setGameFullscreen(!gameFullscreen)}
            title="Mode layar penuh"
          >
            {gameFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
          {activeSession && (
            <button
              type="button"
              className="btn btn-danger-soft btn-sm"
              onClick={() => setAbortDialogOpen(true)}
            >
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
          <h1 className="page-title">Werewolf Game</h1>
          <p className="page-subtitle">
            Social deduction dengan role rahasia, fase malam, siang, diskusi & deteksi pemenang otomatis
          </p>
        </div>
      </div>

      {renderPhaseBar()}

      {/* PHASE 1: SETUP */}
      {!session && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.35fr) minmax(290px, 0.9fr)', gap: 20, alignItems: 'start' }}>
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Pilih Pemain ({selectedIds.length})</h2>
                <p className="card-subtitle">Minimal 6 dan maksimal 20 anggota aktif</p>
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
                      <div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>
                        {selected ? 'Ikut bermain' : 'Ketuk pilih'}
                      </div>
                    </div>
                    {selected && <Check size={16} color="var(--color-primary)" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <h2 className="card-title">Konfigurasi Role & Aturan</h2>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>Jumlah Werewolf</div>
                <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Pemangsa di malam hari</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setWerewolfCount((c) => Math.max(1, c - 1))}>-</button>
                <strong style={{ width: 22, textAlign: 'center' }}>{werewolfCount}</strong>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setWerewolfCount((c) => Math.min(6, c + 1))}>+</button>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>Role Seer</div>
                <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Periksa 1 pemain per malam</div>
              </div>
              <button type="button" className={`toggle${seerEnabled ? ' on' : ''}`} onClick={() => setSeerEnabled((v) => !v)}>
                <span className="toggle-thumb" />
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>Role Doctor</div>
                <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Lindungi 1 pemain per malam</div>
              </div>
              <button type="button" className={`toggle${doctorEnabled ? ' on' : ''}`} onClick={() => setDoctorEnabled((v) => !v)}>
                <span className="toggle-thumb" />
              </button>
            </div>

            {doctorEnabled && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>Doctor boleh lindungi diri sendiri</span>
                <button type="button" className={`toggle${allowSelfProtect ? ' on' : ''}`} onClick={() => setAllowSelfProtect((v) => !v)}>
                  <span className="toggle-thumb" />
                </button>
              </div>
            )}

            <div style={{ padding: 12, borderRadius: 12, background: 'var(--color-surface-subtle)', fontSize: 12.5 }}>
              <strong>Komposisi:</strong> {werewolfCount} Werewolf · {seerEnabled ? '1 Seer · ' : ''}{doctorEnabled ? '1 Doctor · ' : ''}
              {Math.max(0, villagerCount)} Villager
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: 11.5 }}>Malam (dtk)</label>
                <input type="number" className="input" value={nightDuration} onChange={(e) => setNightDuration(Math.max(10, Number(e.target.value) || 45))} />
              </div>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: 11.5 }}>Diskusi (dtk)</label>
                <input type="number" className="input" value={discussionDuration} onChange={(e) => setDiscussionDuration(Math.max(15, Number(e.target.value) || 180))} />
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
              id="start-werewolf-btn"
              className="btn btn-primary btn-lg"
              disabled={validationErrors.length > 0}
              onClick={handleStartGame}
            >
              <Play size={16} fill="currentColor" />
              Mulai Pembagian Role
            </button>
          </div>
        </div>
      )}

      {/* PHASE 2: PRIVATE ROLE ASSIGNMENT */}
      {session && currentPhase === 'ROLE_ASSIGNMENT' && (() => {
        const currentPlayer = players[session.runtime_state.revealIndex];
        if (!currentPlayer) return null;
        const info = ROLE_INFO[currentPlayer.role as WerewolfRole];
        const RoleIcon = info.icon;
        return (
          <div className="privacy-screen">
            <span className="pill pill-purple">
              Pemain {session.runtime_state.revealIndex + 1} dari {players.length}
            </span>
            {!session.runtime_state.revealVisible ? (
              <>
                <Avatar initials={currentPlayer.avatar_initials_snapshot} color={currentPlayer.avatar_color_snapshot} size={68} ring />
                <h2 style={{ fontSize: 28, fontWeight: 800 }}>Giliran {currentPlayer.member_name_snapshot}</h2>
                <p style={{ maxWidth: 420, color: 'var(--color-text-secondary)', fontSize: 14.5 }}>
                  Pastikan pemain lain tidak melihat layar! Tekan tombol di bawah untuk melihat role rahasiamu secara privat.
                </p>
                <button type="button" className="btn btn-primary btn-lg" onClick={() => handleRevealToggle(true)}>
                  <Eye size={17} /> Lihat Role Saya
                </button>
              </>
            ) : (
              <>
                <span
                  style={{
                    width: 72,
                    height: 72,
                    borderRadius: 22,
                    background: info.bg,
                    color: info.color,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 10px 24px -8px rgba(37,43,66,0.18)',
                  }}
                >
                  <RoleIcon size={34} />
                </span>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text-muted)' }}>
                  Role Rahasia {currentPlayer.member_name_snapshot}
                </div>
                <h2 style={{ fontSize: 34, fontWeight: 800, color: info.color }}>{info.label}</h2>
                <p style={{ maxWidth: 460, color: 'var(--color-text-secondary)', fontSize: 14.5, lineHeight: 1.55 }}>
                  {info.desc}
                </p>
                <button type="button" className="btn btn-primary btn-lg" onClick={() => handleRevealToggle(false)}>
                  <EyeOff size={17} /> Sembunyikan & Lanjut
                </button>
              </>
            )}
          </div>
        );
      })()}

      {/* PHASE 3: NIGHT PHASE */}
      {session && currentPhase === 'NIGHT' && session.runtime_state.night && (() => {
        const night = session.runtime_state.night;
        const cfg = session.configuration as WerewolfConfig;
        const doctorPlayer = players.find((p) => p.role === 'doctor' && p.is_alive);
        const nonWolvesAlive = alivePlayers.filter((p) => p.role !== 'werewolf');
        const protectTargets = cfg.allowSelfProtect
          ? alivePlayers
          : alivePlayers.filter((p) => p.id !== doctorPlayer?.id);

        return (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.45fr) minmax(260px, 0.75fr)', gap: 20, alignItems: 'start' }}>
            <div className="privacy-screen night" style={{ minHeight: 400, alignItems: 'stretch', textAlign: 'left', padding: 32 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                <span className="pill" style={{ background: 'rgba(255,255,255,0.14)', color: '#fff' }}>
                  <Moon size={13} /> Fase Malam · Ronde {session.runtime_state.round}
                </span>
                <span style={{ fontSize: 12.5, opacity: 0.8 }}>Panel Khusus Host</span>
              </div>

              {night.step === 'werewolf' && (
                <>
                  <h2 style={{ fontSize: 26, fontWeight: 800 }}>1. Giliran Werewolf Memilih Target</h2>
                  <p style={{ opacity: 0.85, fontSize: 14 }}>
                    Minta seluruh warga memejamkan mata. Hanya Werewolf yang membuka mata dan memilih satu korban malam ini.
                  </p>
                  <div className="player-grid" style={{ marginTop: 8 }}>
                    {nonWolvesAlive.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className="player-tile"
                        style={{ background: 'rgba(255,255,255,0.08)', borderColor: 'rgba(255,255,255,0.18)', color: '#fff' }}
                        onClick={() => handleNightWerewolfPick(p.id)}
                      >
                        <Avatar initials={p.avatar_initials_snapshot} color={p.avatar_color_snapshot} size={32} />
                        <span style={{ fontWeight: 600, fontSize: 13.5 }}>{p.member_name_snapshot}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}

              {night.step === 'seer' && (
                <>
                  <h2 style={{ fontSize: 26, fontWeight: 800 }}>2. Giliran Seer Memeriksa Pemain</h2>
                  {!seerPeekRevealed ? (
                    <>
                      <p style={{ opacity: 0.85, fontSize: 14 }}>
                        Pilih satu pemain hidup untuk diperiksa secara privat oleh Seer.
                      </p>
                      <div className="player-grid" style={{ marginTop: 8 }}>
                        {alivePlayers.filter((p) => p.role !== 'seer').map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            className="player-tile"
                            style={{ background: 'rgba(255,255,255,0.08)', borderColor: 'rgba(255,255,255,0.18)', color: '#fff' }}
                            onClick={() => handleNightSeerPick(p.id)}
                          >
                            <Avatar initials={p.avatar_initials_snapshot} color={p.avatar_color_snapshot} size={32} />
                            <span style={{ fontWeight: 600, fontSize: 13.5 }}>{p.member_name_snapshot}</span>
                          </button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <div style={{ textAlign: 'center', padding: '24px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
                      <span
                        className="pill"
                        style={{
                          fontSize: 15,
                          padding: '8px 18px',
                          background: night.seerResult?.isWerewolf ? '#FEECEF' : '#E6F7EF',
                          color: night.seerResult?.isWerewolf ? '#C93B47' : '#1C8553',
                        }}
                      >
                        {night.seerResult?.isWerewolf ? 'WEREWOLF!' : 'BUKAN WEREWOLF'}
                      </span>
                      <p style={{ fontSize: 14.5 }}>
                        Hasil pemeriksaan privat untuk{' '}
                        <strong>{players.find((p) => p.id === night.seerResult?.targetId)?.member_name_snapshot}</strong>.
                      </p>
                      <button type="button" className="btn btn-primary" onClick={handleNightSeerDone}>
                        <EyeOff size={15} /> Sembunyikan Hasil & Lanjut
                      </button>
                    </div>
                  )}
                </>
              )}

              {night.step === 'doctor' && (
                <>
                  <h2 style={{ fontSize: 26, fontWeight: 800 }}>3. Giliran Doctor Melindungi</h2>
                  <p style={{ opacity: 0.85, fontSize: 14 }}>
                    Pilih satu pemain untuk dilindungi malam ini. Jika sama dengan target Werewolf, pemain selamat!
                  </p>
                  <div className="player-grid" style={{ marginTop: 8 }}>
                    {protectTargets.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className="player-tile"
                        style={{ background: 'rgba(255,255,255,0.08)', borderColor: 'rgba(255,255,255,0.18)', color: '#fff' }}
                        onClick={() => handleNightDoctorPick(p.id)}
                      >
                        <Avatar initials={p.avatar_initials_snapshot} color={p.avatar_color_snapshot} size={32} />
                        <span style={{ fontWeight: 600, fontSize: 13.5 }}>{p.member_name_snapshot}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}

              {night.step === 'summary' && (
                <div style={{ textAlign: 'center', margin: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
                  <Sun size={42} color="#FFC857" />
                  <h2 style={{ fontSize: 26, fontWeight: 800 }}>Semua Aksi Malam Selesai!</h2>
                  <p style={{ opacity: 0.85, maxWidth: 420 }}>
                    Minta seluruh pemain membuka mata. Tekan tombol di bawah untuk mengumumkan hasil malam dan memulai diskusi siang.
                  </p>
                  <button type="button" className="btn btn-primary btn-lg" onClick={handleResolveNight}>
                    Umumkan Hasil Malam
                  </button>
                </div>
              )}
            </div>

            <div className="card">
              <h3 className="card-title" style={{ marginBottom: 10 }}>Timer Malam</h3>
              <TimerWidget timer={timer} label="Sisa Malam" compact />
              <div style={{ marginTop: 14, fontSize: 12.5, color: 'var(--color-text-muted)' }}>
                Pemain hidup: <strong style={{ color: 'var(--color-text)' }}>{alivePlayers.length}</strong> / {players.length}
              </div>
            </div>
          </div>
        );
      })()}

      {/* PHASE 4: DAY DISCUSSION */}
      {session && currentPhase === 'DAY' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(280px, 0.85fr)', gap: 20, alignItems: 'start' }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div
              style={{
                padding: '18px 20px',
                borderRadius: 16,
                background: session.runtime_state.lastEliminatedId ? 'var(--color-danger-soft)' : 'var(--color-success-soft)',
                color: session.runtime_state.lastEliminatedId ? 'var(--color-danger-text)' : 'var(--color-success-text)',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <Sun size={24} />
              <div>
                <div style={{ fontWeight: 800, fontSize: 16 }}>Pagi Hari — Ronde {session.runtime_state.round}</div>
                <div style={{ fontSize: 13.5, marginTop: 2 }}>{session.runtime_state.lastEventMessage}</div>
              </div>
            </div>

            <div>
              <h3 className="card-title" style={{ marginBottom: 10 }}>Daftar Pemain (Role Tetap Rahasia)</h3>
              <div className="player-grid">
                {players.map((p) => (
                  <div key={p.id} className={`player-tile${!p.is_alive ? ' eliminated' : ''}`}>
                    <Avatar initials={p.avatar_initials_snapshot} color={p.avatar_color_snapshot} size={32} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {p.member_name_snapshot}
                      </div>
                      <div style={{ fontSize: 11, color: p.is_alive ? 'var(--color-success-text)' : 'var(--color-danger-text)' }}>
                        {p.is_alive ? 'Hidup' : 'Tereliminasi'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', paddingTop: 6 }}>
              <button type="button" className="btn btn-primary btn-lg" onClick={() => handleStartVoting('turn_by_turn')}>
                <Vote size={17} /> Mulai Voting Bergiliran
              </button>
              <button type="button" className="btn btn-secondary btn-lg" onClick={() => handleStartVoting('host_tally')}>
                Rekam Suara Cepat (Host)
              </button>
            </div>
          </div>

          <div className="card">
            <h3 className="card-title" style={{ marginBottom: 12 }}>Timer Diskusi Siang</h3>
            <TimerWidget timer={timer} label="Waktu Diskusi" />
          </div>
        </div>
      )}

      {/* PHASE 5: VOTING */}
      {session && currentPhase === 'VOTING' && (() => {
        const tieIds = session.runtime_state.tieCandidateIds ?? [];
        const voteCandidates = (tieIds.length > 0 ? alivePlayers.filter((p) => tieIds.includes(p.id)) : alivePlayers);
        const currentVoterIdx = session.runtime_state.currentVoterIndex ?? 0;
        const currentVoter = alivePlayers[currentVoterIdx];
        const pending = session.runtime_state.pendingVotes ?? {};

        return (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(280px, 0.8fr)', gap: 20, alignItems: 'start' }}>
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="card-header" style={{ marginBottom: 0 }}>
                <div>
                  <h2 className="card-title">
                    {session.runtime_state.votingMode === 'turn_by_turn'
                      ? `Voting Bergiliran (${currentVoterIdx + 1}/${alivePlayers.length})`
                      : 'Rekam Suara Host'}
                  </h2>
                  <p className="card-subtitle">
                    {tieIds.length > 0 ? 'Vote ulang untuk kandidat seri!' : 'Pemain tidak boleh memilih dirinya sendiri.'}
                  </p>
                </div>
              </div>

              {session.runtime_state.votingMode === 'turn_by_turn' && currentVoter ? (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, background: 'var(--color-primary-softer)' }}>
                    <Avatar initials={currentVoter.avatar_initials_snapshot} color={currentVoter.avatar_color_snapshot} size={40} />
                    <div>
                      <div style={{ fontSize: 12, color: 'var(--color-primary-strong)', fontWeight: 600 }}>Pemilih Saat Ini</div>
                      <div style={{ fontSize: 18, fontWeight: 800 }}>{currentVoter.member_name_snapshot}</div>
                    </div>
                  </div>
                  <div className="player-grid">
                    {voteCandidates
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
                  <button
                    type="button"
                    className="btn btn-primary btn-lg"
                    disabled={!voterBallotTarget}
                    onClick={handleCastTurnVote}
                  >
                    {currentVoterIdx + 1 >= alivePlayers.length ? 'Kirim Suara & Hitung Hasil' : 'Kirim Suara & Pemain Berikutnya'}
                  </button>
                </>
              ) : (
                <>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {alivePlayers.map((voter) => (
                      <div
                        key={voter.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                          padding: '10px 12px',
                          borderRadius: 12,
                          background: 'var(--color-surface-subtle)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <Avatar initials={voter.avatar_initials_snapshot} color={voter.avatar_color_snapshot} size={30} />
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
                          {voteCandidates
                            .filter((c) => c.id !== voter.id)
                            .map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.member_name_snapshot}
                              </option>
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

      {/* PHASE 7: FINISHED / RESULTS */}
      {session && currentPhase === 'FINISHED' && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
          <div
            style={{
              padding: '28px 24px',
              borderRadius: 18,
              textAlign: 'center',
              background:
                session.winner === 'villager'
                  ? 'linear-gradient(135deg, #e6f7ef 0%, #eaf6fe 100%)'
                  : 'linear-gradient(135deg, #feecef 0%, #eeedff 100%)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <Trophy size={40} color={session.winner === 'villager' ? '#1C8553' : '#C93B47'} />
            <span className="pill pill-purple">Permainan Selesai · {session.runtime_state.round} Ronde</span>
            <h2 style={{ fontSize: 32, fontWeight: 800 }}>
              {session.winner === 'villager' ? 'Tim Villager Menang!' : 'Tim Werewolf Menang!'}
            </h2>
          </div>

          <div>
            <h3 className="card-title" style={{ marginBottom: 12 }}>Role Seluruh Peserta</h3>
            <div className="player-grid">
              {players.map((p) => {
                const info = ROLE_INFO[p.role as WerewolfRole];
                return (
                  <div
                    key={p.id}
                    style={{
                      padding: 12,
                      borderRadius: 14,
                      background: info.bg,
                      border: `1px solid ${info.color}33`,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <Avatar initials={p.avatar_initials_snapshot} color={p.avatar_color_snapshot} size={34} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{p.member_name_snapshot}</div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: info.color }}>{info.label}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {session.runtime_state.eliminationHistory.length > 0 && (
            <div>
              <h3 className="card-title" style={{ marginBottom: 8 }}>Riwayat Eliminasi</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {session.runtime_state.eliminationHistory.map((e, idx) => (
                  <div key={idx} style={{ fontSize: 13, padding: '8px 12px', borderRadius: 10, background: 'var(--color-surface-subtle)' }}>
                    <strong>Ronde {e.round} ({e.phase === 'night' ? 'Malam' : 'Voting'}):</strong> {e.playerName} — {e.reason}
                  </div>
                ))}
              </div>
            </div>
          )}

          {!session.runtime_state.pointsAwarded ? (
            <div
              style={{
                padding: 16,
                borderRadius: 14,
                background: 'var(--color-primary-softer)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 14,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <Award size={20} color="var(--color-primary)" />
                <span style={{ fontSize: 13.5, fontWeight: 600 }}>MVP (Opsional +{settings.points.mvp} pt):</span>
                <select
                  className="select"
                  style={{ width: 'auto', minWidth: 180 }}
                  value={mvpSelection}
                  onChange={(e) => setMvpSelection(e.target.value)}
                >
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
            <button type="button" className="btn btn-secondary btn-lg" onClick={handleNewGame}>
              <RotateCcw size={16} /> Main Lagi
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={abortDialogOpen}
        title="Akhiri Sesi Werewolf?"
        description="Sesi yang sedang berjalan akan dibatalkan tanpa memberikan poin leaderboard."
        confirmLabel="Akhiri Sesi"
        onConfirm={handleAbortSession}
        onCancel={() => setAbortDialogOpen(false)}
      />
    </>
  );
}
