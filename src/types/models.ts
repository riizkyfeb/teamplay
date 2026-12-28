export type MemberStatus = 'active' | 'inactive';

export interface TeamMember {
  id: string;
  name: string;
  role_title?: string;
  avatar_color: string;
  avatar_initials: string;
  status: MemberStatus;
  created_at: string;
  updated_at: string;
}

export interface QuestionCategory {
  id: string;
  name: string;
  description: string;
  color: string;
  icon: string;
  is_active: boolean;
}

export interface Question {
  id: string;
  category_id: string;
  question_text: string;
  is_active: boolean;
  is_custom: boolean;
  created_at: string;
}

export interface QuestionHistory {
  id: string;
  question_id: string;
  question_text_snapshot: string;
  category_name_snapshot: string;
  displayed_at: string;
  status: 'answered' | 'skipped';
  cycle_id: string;
}

export interface WordPair {
  id: string;
  civilian_word: string;
  undercover_word: string;
  category: string;
  is_active: boolean;
}

export type GameType = 'werewolf' | 'undercover' | 'random_question' | 'spin_wheel';

export type SessionStatus =
  | 'IDLE'
  | 'SETUP'
  | 'ROLE_ASSIGNMENT'
  | 'NIGHT'
  | 'DAY'
  | 'CLUE'
  | 'DISCUSSION'
  | 'VOTING'
  | 'ELIMINATION'
  | 'WIN_CHECK'
  | 'FINISHED'
  | 'CANCELLED';

export type WerewolfRole = 'werewolf' | 'villager' | 'seer' | 'doctor';
export type UndercoverRole = 'civilian' | 'undercover' | 'mr_white';
export type TieHandlingRule = 'revote' | 'random' | 'no_elimination';

export interface WerewolfConfig {
  werewolfCount: number;
  seerEnabled: boolean;
  doctorEnabled: boolean;
  nightDuration: number;
  discussionDuration: number;
  votingDuration: number;
  tieHandling: TieHandlingRule;
  allowSelfProtect: boolean;
}

export interface WerewolfNightState {
  round: number;
  step: 'werewolf' | 'seer' | 'doctor' | 'summary';
  werewolfTargetId: string | null;
  seerTargetId: string | null;
  seerResult: { targetId: string; isWerewolf: boolean } | null;
  doctorTargetId: string | null;
  lastSummary: {
    eliminatedId: string | null;
    savedId: string | null;
    message: string;
  } | null;
}

export interface UndercoverConfig {
  undercoverCount: number;
  mrWhiteCount: number;
  wordPairId: string | 'random';
  civilianWord: string;
  undercoverWord: string;
  clueDuration: number;
  discussionDuration: number;
  votingDuration: number;
  tieHandling: TieHandlingRule;
  mrWhiteNeverFirst: boolean;
}

export interface EliminationLog {
  round: number;
  phase: 'night' | 'vote' | 'mr_white_guess';
  playerId: string;
  playerName: string;
  reason: string;
}

export interface ActiveGameState {
  phase: SessionStatus;
  round: number;
  revealIndex: number;
  revealVisible: boolean;
  turnIndex: number;
  night?: WerewolfNightState;
  votingMode?: 'turn_by_turn' | 'host_tally';
  currentVoterIndex?: number;
  pendingVotes?: Record<string, string>; // voterId -> targetId
  lastEliminatedId?: string | null;
  lastEventMessage?: string | null;
  tieCandidateIds?: string[];
  mrWhiteGuessPending?: boolean;
  mrWhiteGuessPlayerId?: string | null;
  mrWhiteLastGuess?: string | null;
  eliminationHistory: EliminationLog[];
  pointsAwarded?: boolean;
  mvpMemberId?: string | null;
}

export interface GameSession {
  id: string;
  game_type: 'werewolf' | 'undercover';
  status: SessionStatus;
  started_at: string;
  completed_at: string | null;
  configuration: WerewolfConfig | UndercoverConfig;
  runtime_state: ActiveGameState;
  winner: string | null;
}

export interface GamePlayer {
  id: string;
  session_id: string;
  member_id: string;
  member_name_snapshot: string;
  avatar_color_snapshot: string;
  avatar_initials_snapshot: string;
  role: WerewolfRole | UndercoverRole;
  secret_word?: string | null;
  is_alive: boolean;
  turn_order: number;
}

export interface GameVote {
  id: string;
  session_id: string;
  round_number: number;
  voter_id: string;
  target_id: string;
  created_at: string;
}

export interface GameResult {
  id: string;
  session_id: string;
  game_type: 'werewolf' | 'undercover';
  winner: string;
  winner_label: string;
  result_summary: string;
  participant_count: number;
  duration_seconds: number;
  completed_at: string;
}

export type PointTransactionType =
  | 'auto_win'
  | 'auto_participation'
  | 'manual_add'
  | 'manual_deduct'
  | 'challenge'
  | 'mvp'
  | 'reset';

export interface PointTransaction {
  id: string;
  member_id: string;
  member_name_snapshot: string;
  session_id: string | null;
  amount: number;
  transaction_type: PointTransactionType;
  reason: string;
  created_at: string;
}

export interface SpinHistory {
  id: string;
  participant_name: string;
  session_id: string;
  mode: 'single' | 'multiple';
  selected_at: string;
}

export interface AppSettingsRow {
  key: string;
  value: string;
}

export interface AppSettings {
  teamName: string;
  appName: string;
  soundEnabled: boolean;
  soundVolume: number; // 0..100
  theme: 'light' | 'dim';
  language: 'id';
  timers: {
    randomQuestion: number;
    werewolfNight: number;
    werewolfDiscussion: number;
    werewolfVoting: number;
    undercoverClue: number;
    undercoverVoting: number;
  };
  defaultTieHandling: TieHandlingRule;
  points: {
    werewolfVillagerWin: number;
    werewolfWerewolfWin: number;
    undercoverCivilianWin: number;
    undercoverUndercoverWin: number;
    undercoverMrWhiteWin: number;
    challengeCompletion: number;
    mvp: number;
    participation: number;
  };
}

export interface LeaderboardEntry {
  memberId: string;
  name: string;
  avatarColor: string;
  avatarInitials: string;
  status: MemberStatus;
  totalPoints: number;
  totalWins: number;
  totalParticipations: number;
  rank: number;
  isTied: boolean;
}
