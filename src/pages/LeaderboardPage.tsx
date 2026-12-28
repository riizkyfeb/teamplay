import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Award, Crown, Minus, Plus, RotateCcw, Search, Trophy } from 'lucide-react';
import { db, resetLeaderboardData } from '../db/database';
import { type PeriodFilter, useLeaderboard } from '../hooks/useLeaderboard';
import { useSettings } from '../hooks/useSettings';
import { useAppStore } from '../store/useAppStore';
import { generateUUID } from '../utils/random';
import { formatDateTime, sanitizeText } from '../utils/sanitize';
import { sound } from '../utils/sound';
import { Avatar } from '../components/ui/Avatar';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

const TX_TYPE_LABEL: Record<string, { label: string; cls: string }> = {
  auto_win: { label: 'Menang Game', cls: 'pill-green' },
  auto_participation: { label: 'Partisipasi', cls: 'pill-blue' },
  challenge: { label: 'Challenge', cls: 'pill-purple' },
  mvp: { label: 'MVP', cls: 'pill-amber' },
  manual_add: { label: 'Tambah Manual', cls: 'pill-green' },
  manual_deduct: { label: 'Kurang Manual', cls: 'pill-red' },
  reset: { label: 'Reset', cls: 'pill-neutral' },
};

export function LeaderboardPage() {
  const settings = useSettings();
  const pushToast = useAppStore((s) => s.pushToast);

  const [tab, setTab] = useState<'ranking' | 'transactions'>('ranking');
  const [period, setPeriod] = useState<PeriodFilter>('all');
  const [search, setSearch] = useState('');

  const ranking = useLeaderboard(period);
  const activeMembers = useLiveQuery(() => db.team_members.where('status').equals('active').toArray(), []) ?? [];
  const transactions = useLiveQuery(() => db.point_transactions.orderBy('created_at').reverse().toArray(), []) ?? [];

  // Manual point adjustment modal
  const [pointModalOpen, setPointModalOpen] = useState(false);
  const [adjMemberId, setAdjMemberId] = useState('');
  const [adjMode, setAdjMode] = useState<'add' | 'deduct'>('add');
  const [adjAmount, setAdjAmount] = useState(5);
  const [adjType, setAdjType] = useState<'manual_add' | 'challenge' | 'mvp'>('manual_add');
  const [adjReason, setAdjReason] = useState('');
  const [resetOpen, setResetOpen] = useState(false);

  const filteredRanking = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return ranking;
    return ranking.filter((r) => r.name.toLowerCase().includes(q));
  }, [ranking, search]);

  const podium = ranking.slice(0, 3);
  // Display order on podium: #2, #1, #3 so #1 sits centered & tallest
  const podiumOrdered =
    podium.length === 3 ? [podium[1], podium[0], podium[2]] : podium;

  const openAdjustModal = (memberId?: string, mode: 'add' | 'deduct' = 'add') => {
    setAdjMemberId(memberId ?? activeMembers[0]?.id ?? '');
    setAdjMode(mode);
    setAdjAmount(mode === 'add' ? settings.points.challengeCompletion : 2);
    setAdjType(mode === 'add' ? 'manual_add' : 'manual_add');
    setAdjReason('');
    setPointModalOpen(true);
  };

  const handleSaveAdjustment = async () => {
    const member = activeMembers.find((m) => m.id === adjMemberId);
    if (!member) {
      pushToast({ type: 'error', title: 'Pilih anggota terlebih dahulu' });
      return;
    }
    const cleanReason = sanitizeText(adjReason, 160);
    if (!cleanReason) {
      pushToast({ type: 'error', title: 'Alasan perubahan poin wajib diisi!' });
      return;
    }
    const absAmt = Math.max(1, Math.min(500, Math.round(adjAmount)));
    const amount = adjMode === 'add' ? absAmt : -absAmt;

    await db.point_transactions.add({
      id: generateUUID(),
      member_id: member.id,
      member_name_snapshot: member.name,
      session_id: null,
      amount,
      transaction_type: adjMode === 'deduct' ? 'manual_deduct' : adjType,
      reason: cleanReason,
      created_at: new Date().toISOString(),
    });
    sound.click();
    setPointModalOpen(false);
    pushToast({
      type: 'success',
      title: `${amount > 0 ? `+${amount}` : amount} pt untuk ${member.name}`,
      description: cleanReason,
    });
  };

  const handleResetLeaderboard = async () => {
    await resetLeaderboardData();
    setResetOpen(false);
    pushToast({ type: 'success', title: 'Leaderboard direset', description: 'Seluruh transaksi poin telah dikosongkan.' });
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Leaderboard & Poin</h1>
          <p className="page-subtitle">
            Peringkat tim otomatis berdasarkan total poin & jumlah kemenangan (sumber: transaksi poin)
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={() => setResetOpen(true)}>
            <RotateCcw size={15} /> Reset
          </button>
          <button type="button" id="adjust-points-btn" className="btn btn-primary" onClick={() => openAdjustModal()}>
            <Plus size={16} /> Kelola Poin Manual
          </button>
        </div>
      </div>

      {/* Tabs + Period Filter */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div className="segmented">
          <button type="button" className={`segmented-btn${tab === 'ranking' ? ' active' : ''}`} onClick={() => setTab('ranking')}>
            Peringkat Anggota
          </button>
          <button type="button" className={`segmented-btn${tab === 'transactions' ? ' active' : ''}`} onClick={() => setTab('transactions')}>
            Riwayat Transaksi ({transactions.length})
          </button>
        </div>

        {tab === 'ranking' && (
          <div className="segmented">
            {(
              [
                ['today', 'Hari ini'],
                ['week', '7 Hari'],
                ['month', '30 Hari'],
                ['all', 'Semua'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className={`segmented-btn${period === k ? ' active' : ''}`}
                onClick={() => setPeriod(k)}
              >
                {lbl}
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === 'ranking' && (
        <>
          {/* Top 3 Podium */}
          {podium.length > 0 && !search && (
            <div className="podium-grid">
              {podiumOrdered.map((entry) => {
                const isFirst = entry.rank === 1;
                const badgeColor =
                  entry.rank === 1 ? '#FFC857' : entry.rank === 2 ? '#98A2B8' : '#D98245';
                return (
                  <div key={entry.memberId} className={`podium-card rank-${Math.min(3, entry.rank)}`}>
                    {isFirst && (
                      <Crown size={22} color="#E6A100" fill="#FFC857" style={{ marginBottom: 2 }} />
                    )}
                    <div style={{ position: 'relative' }}>
                      <Avatar initials={entry.avatarInitials} color={entry.avatarColor} size={isFirst ? 64 : 52} ring />
                      <span
                        style={{
                          position: 'absolute',
                          bottom: -4,
                          right: -4,
                          width: 24,
                          height: 24,
                          borderRadius: '50%',
                          background: badgeColor,
                          color: entry.rank === 1 ? '#252B42' : '#fff',
                          fontWeight: 800,
                          fontSize: 12,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          border: '2px solid #fff',
                        }}
                      >
                        {entry.rank}
                      </span>
                    </div>
                    <div style={{ fontWeight: 800, fontSize: isFirst ? 17 : 15, marginTop: 4 }}>{entry.name}</div>
                    <div style={{ fontFamily: 'var(--font-display)', fontSize: isFirst ? 28 : 22, fontWeight: 800, color: 'var(--color-primary-strong)' }}>
                      {entry.totalPoints} <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text-muted)' }}>pt</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                      {entry.totalWins} menang · {entry.totalParticipations} sesi
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Full Ranking Table */}
          <div className="card">
            <div className="card-header" style={{ flexWrap: 'wrap', gap: 12 }}>
              <div>
                <h2 className="card-title">Daftar Peringkat Lengkap</h2>
                <p className="card-subtitle">Jika poin sama, diurutkan berdasarkan jumlah kemenangan</p>
              </div>
              <div style={{ position: 'relative', width: '100%', maxWidth: 260 }}>
                <Search size={14} color="var(--color-text-muted)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type="text"
                  className="input"
                  placeholder="Cari anggota..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{ paddingLeft: 34 }}
                />
              </div>
            </div>

            {filteredRanking.length === 0 ? (
              <div className="empty-state">
                <span className="empty-icon"><Trophy size={24} /></span>
                <strong>Belum ada data peringkat</strong>
                <p style={{ fontSize: 13 }}>Selesaikan permainan atau tambahkan poin manual untuk mulai mengisi leaderboard.</p>
              </div>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Peringkat</th>
                      <th>Anggota</th>
                      <th>Total Poin</th>
                      <th>Menang</th>
                      <th>Partisipasi</th>
                      <th style={{ textAlign: 'right' }}>Ubah Poin</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRanking.map((entry) => (
                      <tr key={entry.memberId}>
                        <td>
                          <span
                            className={`pill ${
                              entry.rank === 1 ? 'pill-amber' : entry.rank <= 3 ? 'pill-purple' : 'pill-neutral'
                            }`}
                          >
                            {entry.isTied ? `= #${entry.rank}` : `#${entry.rank}`}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <Avatar initials={entry.avatarInitials} color={entry.avatarColor} size={32} />
                            <span style={{ fontWeight: 700 }}>{entry.name}</span>
                            {entry.status === 'inactive' && <span className="pill pill-neutral">Nonaktif</span>}
                          </div>
                        </td>
                        <td className="tabular" style={{ fontWeight: 800, fontSize: 15, color: 'var(--color-primary-strong)' }}>
                          {entry.totalPoints} pt
                        </td>
                        <td className="tabular">{entry.totalWins}×</td>
                        <td className="tabular">{entry.totalParticipations} sesi</td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <button
                            type="button"
                            className="btn btn-soft btn-sm"
                            style={{ marginRight: 6 }}
                            onClick={() => openAdjustModal(entry.memberId, 'add')}
                            disabled={entry.status === 'inactive'}
                          >
                            <Plus size={13} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger-soft btn-sm"
                            onClick={() => openAdjustModal(entry.memberId, 'deduct')}
                            disabled={entry.status === 'inactive'}
                          >
                            <Minus size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'transactions' && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Riwayat Transaksi Poin</h2>
              <p className="card-subtitle">Setiap perubahan poin wajib tercatat lengkap dengan alasannya</p>
            </div>
          </div>

          {transactions.length === 0 ? (
            <div className="empty-state">
              <p>Belum ada transaksi poin.</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Anggota</th>
                    <th>Jenis</th>
                    <th>Perubahan</th>
                    <th>Alasan</th>
                    <th>Waktu</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((t) => {
                    const meta = TX_TYPE_LABEL[t.transaction_type] ?? { label: t.transaction_type, cls: 'pill-neutral' };
                    return (
                      <tr key={t.id}>
                        <td style={{ fontWeight: 600 }}>{t.member_name_snapshot}</td>
                        <td><span className={`pill ${meta.cls}`}>{meta.label}</span></td>
                        <td
                          className="tabular"
                          style={{
                            fontWeight: 800,
                            color: t.amount >= 0 ? 'var(--color-success-text)' : 'var(--color-danger-text)',
                          }}
                        >
                          {t.amount >= 0 ? `+${t.amount}` : t.amount} pt
                        </td>
                        <td style={{ maxWidth: 320, color: 'var(--color-text-secondary)' }}>{t.reason}</td>
                        <td style={{ color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>{formatDateTime(t.created_at)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Modal
        open={pointModalOpen}
        onClose={() => setPointModalOpen(false)}
        title="Kelola Poin Manual"
        subtitle="Seluruh penyesuaian dicatat ke riwayat transaksi poin."
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setPointModalOpen(false)}>Batal</button>
            <button type="button" className={`btn ${adjMode === 'add' ? 'btn-primary' : 'btn-danger'}`} onClick={handleSaveAdjustment}>
              <Award size={15} /> Simpan {adjMode === 'add' ? `+${adjAmount}` : `-${adjAmount}`} Poin
            </button>
          </>
        }
      >
        <div className="segmented" style={{ width: '100%' }}>
          <button
            type="button"
            className={`segmented-btn${adjMode === 'add' ? ' active' : ''}`}
            style={{ flex: 1 }}
            onClick={() => setAdjMode('add')}
          >
            + Tambah Poin
          </button>
          <button
            type="button"
            className={`segmented-btn${adjMode === 'deduct' ? ' active' : ''}`}
            style={{ flex: 1 }}
            onClick={() => setAdjMode('deduct')}
          >
            - Kurangi Poin
          </button>
        </div>

        <div className="form-group">
          <label className="form-label">Pilih Anggota</label>
          <select className="select" value={adjMemberId} onChange={(e) => setAdjMemberId(e.target.value)}>
            {activeMembers.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </div>

        {adjMode === 'add' && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setAdjType('challenge');
                setAdjAmount(settings.points.challengeCompletion);
                setAdjReason('Menyelesaikan tantangan tim');
              }}
            >
              Challenge (+{settings.points.challengeCompletion})
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setAdjType('mvp');
                setAdjAmount(settings.points.mvp);
                setAdjReason('Penghargaan MVP sesi');
              }}
            >
              MVP (+{settings.points.mvp})
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setAdjType('manual_add');
                setAdjAmount(settings.points.participation);
                setAdjReason('Bonus partisipasi aktif');
              }}
            >
              Partisipasi (+{settings.points.participation})
            </button>
          </div>
        )}

        <div className="form-group">
          <label className="form-label">Jumlah Poin</label>
          <input
            type="number"
            min={1}
            max={500}
            className="input"
            value={adjAmount}
            onChange={(e) => setAdjAmount(Math.max(1, Number(e.target.value) || 1))}
          />
        </div>

        <div className="form-group">
          <label className="form-label">Alasan (Wajib)</label>
          <input
            type="text"
            className="input"
            placeholder="Contoh: Juara tebak lagu dadakan / koreksi salah input"
            value={adjReason}
            onChange={(e) => setAdjReason(e.target.value)}
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={resetOpen}
        title="Reset Seluruh Leaderboard?"
        description="Semua transaksi poin akan dihapus sehingga poin seluruh anggota kembali ke 0. Tindakan ini tidak dapat dibatalkan."
        confirmLabel="Ya, Reset Poin"
        onConfirm={handleResetLeaderboard}
        onCancel={() => setResetOpen(false)}
      />
    </>
  );
}
