import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import type { LeaderboardEntry } from '../types/models';

export type PeriodFilter = 'all' | 'today' | 'week' | 'month';

function getPeriodCutoff(period: PeriodFilter): number {
  const now = Date.now();
  if (period === 'today') {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
  if (period === 'week') return now - 7 * 86400000;
  if (period === 'month') return now - 30 * 86400000;
  return 0;
}

/**
 * Computes Leaderboard dynamically from point_transactions + team_members
 * so point_transactions is always the single source of truth (PRD Section 15).
 */
export function useLeaderboard(period: PeriodFilter = 'all'): LeaderboardEntry[] {
  const data = useLiveQuery(async () => {
    const [members, transactions] = await Promise.all([
      db.team_members.toArray(),
      db.point_transactions.toArray(),
    ]);

    const cutoff = getPeriodCutoff(period);
    const map = new Map<string, Omit<LeaderboardEntry, 'rank' | 'isTied'>>();

    for (const m of members) {
      map.set(m.id, {
        memberId: m.id,
        name: m.name,
        avatarColor: m.avatar_color,
        avatarInitials: m.avatar_initials,
        status: m.status,
        totalPoints: 0,
        totalWins: 0,
        totalParticipations: 0,
      });
    }

    for (const tx of transactions) {
      const ts = new Date(tx.created_at).getTime();
      if (cutoff > 0 && ts < cutoff) continue;

      let entry = map.get(tx.member_id);
      if (!entry) {
        // Deleted member preserved for historical accuracy
        entry = {
          memberId: tx.member_id,
          name: tx.member_name_snapshot || 'Mantan Anggota',
          avatarColor: '#8B95B0',
          avatarInitials: (tx.member_name_snapshot || 'MA').slice(0, 2).toUpperCase(),
          status: 'inactive',
          totalPoints: 0,
          totalWins: 0,
          totalParticipations: 0,
        };
        map.set(tx.member_id, entry);
      }

      entry.totalPoints += tx.amount;
      if (tx.transaction_type === 'auto_win') {
        entry.totalWins += 1;
      }
      if (tx.transaction_type === 'auto_participation') {
        entry.totalParticipations += 1;
      }
    }

    const sorted = Array.from(map.values())
      .filter((e) => e.status === 'active' || e.totalPoints !== 0 || e.totalWins > 0)
      .sort((a, b) => {
        if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
        if (b.totalWins !== a.totalWins) return b.totalWins - a.totalWins;
        return a.name.localeCompare(b.name, 'id');
      });

    // Assign standard competition ranking with tie flags (PRD 9.5)
    const ranked: LeaderboardEntry[] = [];
    for (let i = 0; i < sorted.length; i++) {
      const cur = sorted[i];
      const prev = i > 0 ? sorted[i - 1] : null;
      const sameAsPrev =
        prev !== null && prev.totalPoints === cur.totalPoints && prev.totalWins === cur.totalWins;
      const rank = sameAsPrev ? ranked[i - 1].rank : i + 1;
      ranked.push({ ...cur, rank, isTied: sameAsPrev });
    }

    // Mark the earlier item in a tie as tied too
    for (let i = 0; i < ranked.length - 1; i++) {
      if (ranked[i].rank === ranked[i + 1].rank) {
        ranked[i].isTied = true;
      }
    }

    return ranked;
  }, [period]);

  return data ?? [];
}
