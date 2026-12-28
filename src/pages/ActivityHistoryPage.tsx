import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Award, Disc3, Eye, EyeOff, HelpCircle, History, Moon, ShieldAlert } from 'lucide-react';
import { db } from '../db/database';
import type { GamePlayer, GameResult, GameSession, UndercoverConfig } from '../types/models';
import { formatDateTime, formatDurationWords } from '../utils/sanitize';
import { Modal } from '../components/ui/Modal';
import { Avatar } from '../components/ui/Avatar';

type FilterTab = 'all' | 'games' | 'spins' | 'questions' | 'points';

export function ActivityHistoryPage() {
  const [tab, setTab] = useState<FilterTab>('all');
  const [detailResult, setDetailResult] = useState<GameResult | null>(null);
  const [revealSecrets, setRevealSecrets] = useState(false);

  const gameResults = useLiveQuery(() => db.game_results.orderBy('completed_at').reverse().toArray(), []) ?? [];
  const spinHistory = useLiveQuery(() => db.spin_history.orderBy('selected_at').reverse().toArray(), []) ?? [];
  const questionHistory = useLiveQuery(() => db.question_history.orderBy('displayed_at').reverse().toArray(), []) ?? [];
  const pointTx = useLiveQuery(() => db.point_transactions.orderBy('created_at').reverse().toArray(), []) ?? [];

  const detailSession = useLiveQuery<GameSession | undefined>(
    () => (detailResult ? db.game_sessions.get(detailResult.session_id) : undefined),
    [detailResult?.session_id]
  );
  const detailPlayers = useLiveQuery<GamePlayer[]>(
    () => (detailResult ? db.game_players.where('session_id').equals(detailResult.session_id).toArray() : []),
    [detailResult?.session_id]
  ) ?? [];

  // Unified public timeline (strictly hides secret roles & secret words per PRD Section 12 & 17)
  const timeline = useMemo(() => {
    const items: Array<{
      id: string;
      kind: 'games' | 'spins' | 'questions' | 'points';
      title: string;
      sub: string;
      badge: string;
      badgeCls: string;
      iso: string;
      ts: number;
      result?: GameResult;
    }> = [];

    for (const r of gameResults) {
      items.push({
        id: `g-${r.id}`,
        kind: 'games',
        title: `${r.game_type === 'werewolf' ? 'Werewolf' : 'Undercover'} — ${r.winner_label} Menang`,
        sub: `${r.participant_count} pemain · Durasi ${formatDurationWords(r.duration_seconds)} · ${r.result_summary}`,
        badge: r.game_type === 'werewolf' ? 'Werewolf' : 'Undercover',
        badgeCls: r.game_type === 'werewolf' ? 'pill-purple' : 'pill-red',
        iso: r.completed_at,
        ts: new Date(r.completed_at).getTime(),
        result: r,
      });
    }

    for (const s of spinHistory) {
      items.push({
        id: `s-${s.id}`,
        kind: 'spins',
        title: `Spin Wheel memilih ${s.participant_name}`,
        sub: `Mode ${s.mode === 'multiple' ? 'Multiple Winners' : 'Single Winner'}`,
        badge: 'Spin Wheel',
        badgeCls: 'pill-amber',
        iso: s.selected_at,
        ts: new Date(s.selected_at).getTime(),
      });
    }

    for (const q of questionHistory) {
      items.push({
        id: `q-${q.id}`,
        kind: 'questions',
        title: q.question_text_snapshot,
        sub: `Kategori ${q.category_name_snapshot}`,
        badge: q.status === 'answered' ? 'Terjawab' : 'Dilewati',
        badgeCls: q.status === 'answered' ? 'pill-blue' : 'pill-neutral',
        iso: q.displayed_at,
        ts: new Date(q.displayed_at).getTime(),
      });
    }

    for (const t of pointTx) {
      items.push({
        id: `p-${t.id}`,
        kind: 'points',
        title: `${t.member_name_snapshot} (${t.amount >= 0 ? `+${t.amount}` : t.amount} pt)`,
        sub: t.reason,
        badge: 'Poin',
        badgeCls: t.amount >= 0 ? 'pill-green' : 'pill-red',
        iso: t.created_at,
        ts: new Date(t.created_at).getTime(),
      });
    }

    return items
      .filter((i) => tab === 'all' || i.kind === tab)
      .sort((a, b) => b.ts - a.ts);
  }, [gameResults, spinHistory, questionHistory, pointTx, tab]);

  const iconFor = (kind: FilterTab | 'games' | 'spins' | 'questions' | 'points', badge: string) => {
    if (kind === 'games') return badge === 'Werewolf' ? <Moon size={16} color="#6C63FF" /> : <EyeOff size={16} color="#C93B47" />;
    if (kind === 'spins') return <Disc3 size={16} color="#E07A22" />;
    if (kind === 'questions') return <HelpCircle size={16} color="#1678B5" />;
    return <Award size={16} color="#1C8553" />;
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Activity History</h1>
          <p className="page-subtitle">
            Log aktivitas publik seluruh modul · Informasi rahasia permainan disembunyikan secara default
          </p>
        </div>

        <div className="segmented">
          {(
            [
              ['all', 'Semua'],
              ['games', `Game (${gameResults.length})`],
              ['spins', `Spin (${spinHistory.length})`],
              ['questions', `Pertanyaan (${questionHistory.length})`],
              ['points', `Poin (${pointTx.length})`],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              className={`segmented-btn${tab === k ? ' active' : ''}`}
              onClick={() => setTab(k)}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <div className="card">
        {timeline.length === 0 ? (
          <div className="empty-state">
            <span className="empty-icon"><History size={24} /></span>
            <strong>Belum ada riwayat pada kategori ini</strong>
            <p style={{ fontSize: 13 }}>Aktivitas baru akan langsung muncul secara real-time di sini.</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {timeline.slice(0, 80).map((item, idx) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  padding: '13px 6px',
                  borderBottom: idx < Math.min(timeline.length, 80) - 1 ? '1px solid var(--color-divider)' : 'none',
                }}
              >
                <span
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 11,
                    background: 'var(--color-surface-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {iconFor(item.kind, item.badge)}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--color-text)' }}>
                    {item.title}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 2 }}>
                    {item.sub}
                  </div>
                </div>
                <span className={`pill ${item.badgeCls} hide-mobile`}>{item.badge}</span>
                <span style={{ fontSize: 12, color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>
                  {formatDateTime(item.iso)}
                </span>
                {item.result && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setRevealSecrets(false);
                      setDetailResult(item.result!);
                    }}
                  >
                    Detail
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Host Detail Modal */}
      <Modal
        open={Boolean(detailResult)}
        onClose={() => setDetailResult(null)}
        title={detailResult ? `Detail Sesi ${detailResult.game_type === 'werewolf' ? 'Werewolf' : 'Undercover'}` : ''}
        subtitle={detailResult ? formatDateTime(detailResult.completed_at) : ''}
        wide
      >
        {detailResult && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              <div style={{ padding: 12, borderRadius: 12, background: 'var(--color-surface-subtle)' }}>
                <div style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>Pemenang</div>
                <div style={{ fontWeight: 800, marginTop: 2 }}>{detailResult.winner_label}</div>
              </div>
              <div style={{ padding: 12, borderRadius: 12, background: 'var(--color-surface-subtle)' }}>
                <div style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>Peserta</div>
                <div style={{ fontWeight: 800, marginTop: 2 }}>{detailResult.participant_count} pemain</div>
              </div>
              <div style={{ padding: 12, borderRadius: 12, background: 'var(--color-surface-subtle)' }}>
                <div style={{ fontSize: 11.5, color: 'var(--color-text-muted)' }}>Durasi</div>
                <div style={{ fontWeight: 800, marginTop: 2 }}>{formatDurationWords(detailResult.duration_seconds)}</div>
              </div>
            </div>

            <p style={{ fontSize: 13.5, color: 'var(--color-text-secondary)' }}>
              {detailResult.result_summary}
            </p>

            {/* Collapsed Secret Host Toggle */}
            <div style={{ padding: 14, borderRadius: 14, border: '1px dashed var(--color-border-strong)', background: 'var(--color-surface-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 13, fontWeight: 600 }}>
                  <ShieldAlert size={16} color="var(--color-primary)" />
                  Area Khusus Host (Role & Kata Rahasia)
                </span>
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={() => setRevealSecrets((r) => !r)}
                >
                  {revealSecrets ? <EyeOff size={14} /> : <Eye size={14} />}
                  {revealSecrets ? 'Sembunyikan' : 'Tampilkan'}
                </button>
              </div>

              {revealSecrets && (
                <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {detailResult.game_type === 'undercover' && detailSession && (
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      <span className="pill pill-green">
                        Civilian: {(detailSession.configuration as UndercoverConfig).civilianWord}
                      </span>
                      <span className="pill pill-red">
                        Undercover: {(detailSession.configuration as UndercoverConfig).undercoverWord}
                      </span>
                    </div>
                  )}
                  <div className="player-grid">
                    {detailPlayers.map((p) => (
                      <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 10, borderRadius: 10, background: '#fff', border: '1px solid var(--color-border)' }}>
                        <Avatar initials={p.avatar_initials_snapshot} color={p.avatar_color_snapshot} size={28} />
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 12.5 }}>{p.member_name_snapshot}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--color-primary-strong)', fontWeight: 600 }}>
                            {p.role.replace('_', ' ')} {p.secret_word ? `· ${p.secret_word}` : ''}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </Modal>
    </>
  );
}
