import Dexie, { type Table } from 'dexie';
import type {
  AppSettings,
  AppSettingsRow,
  GamePlayer,
  GameResult,
  GameSession,
  GameVote,
  PointTransaction,
  Question,
  QuestionCategory,
  QuestionHistory,
  SpinHistory,
  TeamMember,
  WordPair,
} from '../types/models';
import {
  DEFAULT_SETTINGS,
  SEED_CATEGORIES,
  SEED_GAME_PLAYERS,
  SEED_GAME_RESULTS,
  SEED_MEMBERS,
  SEED_POINT_TRANSACTIONS,
  SEED_QUESTIONS,
  SEED_QUESTION_HISTORY,
  SEED_SESSIONS,
  SEED_SPIN_HISTORY,
  SEED_WORD_PAIRS,
} from './seedData';

export class TeamPlayDatabase extends Dexie {
  team_members!: Table<TeamMember, string>;
  questions!: Table<Question, string>;
  question_categories!: Table<QuestionCategory, string>;
  question_history!: Table<QuestionHistory, string>;
  word_pairs!: Table<WordPair, string>;
  game_sessions!: Table<GameSession, string>;
  game_players!: Table<GamePlayer, string>;
  game_votes!: Table<GameVote, string>;
  game_results!: Table<GameResult, string>;
  point_transactions!: Table<PointTransaction, string>;
  spin_history!: Table<SpinHistory, string>;
  app_settings!: Table<AppSettingsRow, string>;

  constructor() {
    super('teamplay_db_v1');
    this.version(1).stores({
      team_members: 'id, name, status, created_at',
      questions: 'id, category_id, is_active, is_custom, created_at',
      question_categories: 'id, name, is_active',
      question_history: 'id, question_id, displayed_at, status, cycle_id',
      word_pairs: 'id, category, is_active',
      game_sessions: 'id, game_type, status, started_at, completed_at',
      game_players: 'id, session_id, member_id, is_alive',
      game_votes: 'id, session_id, round_number, voter_id, target_id',
      game_results: 'id, session_id, game_type, completed_at',
      point_transactions: 'id, member_id, session_id, transaction_type, created_at',
      spin_history: 'id, session_id, selected_at',
      app_settings: 'key',
    });
  }
}

export const db = new TeamPlayDatabase();

const SETTINGS_KEY = 'app_settings';
const SEEDED_FLAG_KEY = 'teamplay_seeded_v1';

export async function initializeDatabase(): Promise<void> {
  const existingFlag = await db.app_settings.get(SEEDED_FLAG_KEY);
  if (existingFlag) {
    return;
  }

  await db.transaction(
    'rw',
    [
      db.team_members,
      db.question_categories,
      db.questions,
      db.word_pairs,
      db.game_sessions,
      db.game_players,
      db.game_results,
      db.point_transactions,
      db.spin_history,
      db.question_history,
      db.app_settings,
    ],
    async () => {
      const checkAgain = await db.app_settings.get(SEEDED_FLAG_KEY);
      if (checkAgain) return;

      await db.team_members.bulkPut(SEED_MEMBERS);
      await db.question_categories.bulkPut(SEED_CATEGORIES);
      await db.questions.bulkPut(SEED_QUESTIONS);
      await db.word_pairs.bulkPut(SEED_WORD_PAIRS);
      await db.game_sessions.bulkPut(SEED_SESSIONS);
      await db.game_players.bulkPut(SEED_GAME_PLAYERS);
      await db.game_results.bulkPut(SEED_GAME_RESULTS);
      await db.point_transactions.bulkPut(SEED_POINT_TRANSACTIONS);
      await db.spin_history.bulkPut(SEED_SPIN_HISTORY);
      await db.question_history.bulkPut(SEED_QUESTION_HISTORY);

      await db.app_settings.put({
        key: SETTINGS_KEY,
        value: JSON.stringify(DEFAULT_SETTINGS),
      });
      await db.app_settings.put({
        key: SEEDED_FLAG_KEY,
        value: new Date().toISOString(),
      });
    }
  );
}

export async function getSettings(): Promise<AppSettings> {
  const row = await db.app_settings.get(SETTINGS_KEY);
  if (!row) return DEFAULT_SETTINGS;
  try {
    const parsed = JSON.parse(row.value) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      timers: { ...DEFAULT_SETTINGS.timers, ...(parsed.timers ?? {}) },
      points: { ...DEFAULT_SETTINGS.points, ...(parsed.points ?? {}) },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await db.app_settings.put({
    key: SETTINGS_KEY,
    value: JSON.stringify(settings),
  });
}

export interface TeamPlayBackup {
  schemaVersion: number;
  exportedAt: string;
  app: string;
  data: {
    team_members: TeamMember[];
    questions: Question[];
    question_categories: QuestionCategory[];
    question_history: QuestionHistory[];
    word_pairs: WordPair[];
    game_sessions: GameSession[];
    game_players: GamePlayer[];
    game_votes: GameVote[];
    game_results: GameResult[];
    point_transactions: PointTransaction[];
    spin_history: SpinHistory[];
    app_settings: AppSettingsRow[];
  };
}

export async function exportDatabaseJSON(): Promise<TeamPlayBackup> {
  const [
    team_members,
    questions,
    question_categories,
    question_history,
    word_pairs,
    game_sessions,
    game_players,
    game_votes,
    game_results,
    point_transactions,
    spin_history,
    app_settings,
  ] = await Promise.all([
    db.team_members.toArray(),
    db.questions.toArray(),
    db.question_categories.toArray(),
    db.question_history.toArray(),
    db.word_pairs.toArray(),
    db.game_sessions.toArray(),
    db.game_players.toArray(),
    db.game_votes.toArray(),
    db.game_results.toArray(),
    db.point_transactions.toArray(),
    db.spin_history.toArray(),
    db.app_settings.toArray(),
  ]);

  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    app: 'TeamPlay',
    data: {
      team_members,
      questions,
      question_categories,
      question_history,
      word_pairs,
      game_sessions,
      game_players,
      game_votes,
      game_results,
      point_transactions,
      spin_history,
      app_settings,
    },
  };
}

export async function importDatabaseJSON(backup: TeamPlayBackup): Promise<void> {
  if (!backup || backup.app !== 'TeamPlay' || !backup.data) {
    throw new Error('Format file backup TeamPlay tidak valid.');
  }
  const d = backup.data;
  const requiredArrays: Array<keyof TeamPlayBackup['data']> = [
    'team_members',
    'questions',
    'question_categories',
    'word_pairs',
  ];
  for (const k of requiredArrays) {
    if (!Array.isArray(d[k])) {
      throw new Error(`Bagian "${k}" tidak ditemukan atau rusak dalam file backup.`);
    }
  }

  await db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
    await db.team_members.bulkPut(d.team_members ?? []);
    await db.questions.bulkPut(d.questions ?? []);
    await db.question_categories.bulkPut(d.question_categories ?? []);
    await db.question_history.bulkPut(d.question_history ?? []);
    await db.word_pairs.bulkPut(d.word_pairs ?? []);
    await db.game_sessions.bulkPut(d.game_sessions ?? []);
    await db.game_players.bulkPut(d.game_players ?? []);
    await db.game_votes.bulkPut(d.game_votes ?? []);
    await db.game_results.bulkPut(d.game_results ?? []);
    await db.point_transactions.bulkPut(d.point_transactions ?? []);
    await db.spin_history.bulkPut(d.spin_history ?? []);
    await db.app_settings.bulkPut(d.app_settings ?? []);
    await db.app_settings.put({
      key: SEEDED_FLAG_KEY,
      value: new Date().toISOString(),
    });
  });
}

export async function resetLeaderboardData(): Promise<void> {
  await db.point_transactions.clear();
}

export async function resetGameHistoryData(): Promise<void> {
  await db.transaction(
    'rw',
    [db.game_sessions, db.game_players, db.game_votes, db.game_results, db.spin_history, db.question_history],
    async () => {
      await Promise.all([
        db.game_sessions.clear(),
        db.game_players.clear(),
        db.game_votes.clear(),
        db.game_results.clear(),
        db.spin_history.clear(),
        db.question_history.clear(),
      ]);
    }
  );
}

export async function resetAllApplicationData(reseedDefaults = true): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
  });
  if (reseedDefaults) {
    await initializeDatabase();
  } else {
    await db.transaction(
      'rw',
      [db.question_categories, db.questions, db.word_pairs, db.app_settings],
      async () => {
        await db.question_categories.bulkPut(SEED_CATEGORIES);
        await db.questions.bulkPut(SEED_QUESTIONS);
        await db.word_pairs.bulkPut(SEED_WORD_PAIRS);
        await db.app_settings.put({
          key: SETTINGS_KEY,
          value: JSON.stringify(DEFAULT_SETTINGS),
        });
        await db.app_settings.put({
          key: SEEDED_FLAG_KEY,
          value: new Date().toISOString(),
        });
      }
    );
  }
}
