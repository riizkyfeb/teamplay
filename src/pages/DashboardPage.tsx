import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowRight,
  Award,
  Disc3,
  EyeOff,
  HelpCircle,
  Moon,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { db } from '../db/database';
import { useLeaderboard } from '../hooks/useLeaderboard';
import { useSettings } from '../hooks/useSettings';
import { Avatar } from '../components/ui/Avatar';
import { MiniSparkline } from '../components/ui/MiniSparkline';
import { formatRelativeTime, getGreeting } from '../utils/sanitize';

type RangeKey = 'today' | 'week' | 'all';
type GameFilterKey = 'all' | 'werewolf' | 'undercover' | 'random_question' | 'spin_wheel';

interface WeeklyChartDatum {
  label: string;
  points: number;
  projected: boolean;
}

export function DashboardPage() {
  const settings = useSettings();
  const navigate = useNavigate();
  const [range, setRange] = useState<RangeKey>('all');
  const [gameFilter, setGameFilter] = useState<GameFilterKey>('all');

  const members = useLiveQuery(() => db.team_members.toArray(), []) ?? [];
  const results = useLiveQuery(() => db.game_results.orderBy('completed_at').reverse().toArray(), []) ?? [];
  const spinHistory = useLiveQuery(() => db.spin_history.orderBy('selected_at').reverse().toArray(), []) ?? [];
  const questionHistory = useLiveQuery(() => db.question_history.orderBy('displayed_at').reverse().toArray(), []) ?? [];
  const transactions = useLiveQuery(() => db.point_transactions.orderBy('created_at').reverse().toArray(), []) ?? [];
  const activeSessions = useLiveQuery(
    () =>
      db.game_sessions
        .filter((s) => s.status !== 'FINISHED' && s.status !== 'CANCELLED' && s.status !== 'IDLE')
        .toArray(),
    []
  ) ?? [];

  const leaderboard = useLeaderboard(range === 'today' ? 'today' : range === 'week' ? 'week' : 'all');

  const activeMembers = useMemo(() => members.filter((m) => m.status === 'active'), [members]);

  const cutoffMs = useMemo(() => {
    if (range === 'today') {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      return d.getTime();
    }
    if (range === 'week') return Date.now() - 7 * 86400000;
    return 0;
  }, [range]);

  const filteredResults = useMemo(
    () =>
      results.filter((r) => {
        if (cutoffMs > 0 && new Date(r.completed_at).getTime() < cutoffMs) return false;
        if (gameFilter === 'werewolf' || gameFilter === 'undercover') return r.game_type === gameFilter;
        if (gameFilter === 'random_question' || gameFilter === 'spin_wheel') return false;
        return true;
      }),
    [results, cutoffMs, gameFilter]
  );

  const filteredSpins = useMemo(
    () =>
      spinHistory.filter((s) => {
        if (cutoffMs > 0 && new Date(s.selected_at).getTime() < cutoffMs) return false;
        if (gameFilter !== 'all' && gameFilter !== 'spin_wheel') return false;
        return true;
      }),
    [spinHistory, cutoffMs, gameFilter]
  );

  const filteredQuestions = useMemo(
    () =>
      questionHistory.filter((q) => {
        if (cutoffMs > 0 && new Date(q.displayed_at).getTime() < cutoffMs) return false;
        if (gameFilter !== 'all' && gameFilter !== 'random_question') return false;
        return true;
      }),
    [questionHistory, cutoffMs, gameFilter]
  );

  const totalPoints = useMemo(
    () =>
      transactions
        .filter((t) => cutoffMs === 0 || new Date(t.created_at).getTime() >= cutoffMs)
        .reduce((acc, t) => acc + t.amount, 0),
    [transactions, cutoffMs]
  );

  const participatingMemberIds = useMemo(() => {
    const ids = new Set<string>();
    for (const t of transactions) {
      if (cutoffMs > 0 && new Date(t.created_at).getTime() < cutoffMs) continue;
      if (t.amount > 0) ids.add(t.member_id);
    }
    return ids;
  }, [transactions, cutoffMs]);

  const participationRate =
    activeMembers.length > 0
      ? Math.min(100, Math.round((participatingMemberIds.size / activeMembers.length) * 100))
      : 0;

  const totalActivitiesCount = filteredResults.length + filteredSpins.length + filteredQuestions.length;

  // Weekly cumulative points chart (mirroring the clean Forecast bar visual in image.png)
  const weeklyData: WeeklyChartDatum[] = useMemo(() => {
    const weeks = 6;
    const now = Date.now();
    const bucketPts: number[] = Array(weeks).fill(0);

    for (const t of transactions) {
      const ageDays = (now - new Date(t.created_at).getTime()) / 86400000;
      const idx = weeks - 1 - Math.floor(Math.max(0, ageDays) / 7);
      if (idx >= 0 && idx < weeks) {
        bucketPts[idx] += Math.max(0, t.amount);
      }
    }

    const cumulative: WeeklyChartDatum[] = [];
    let running = 0;
    for (let i = 0; i < weeks; i++) {
      running += bucketPts[i];
      cumulative.push({
        label: `M${i + 1}`,
        points: running,
        projected: false,
      });
    }

    // Add 4 projected upcoming weeks with soft dashed lavender style (exact signature of image.png)
    const avgWeekly = Math.max(25, Math.round(running / Math.max(1, weeks)));
    for (let p = 1; p <= 4; p++) {
      cumulative.push({
        label: `M${weeks + p}`,
        points: running + avgWeekly * p,
        projected: true,
      });
    }
    return cumulative;
  }, [transactions]);

  const targetPoints = useMemo(() => {
    const peak = weeklyData[weeklyData.length - 1]?.points ?? 200;
    return Math.max(200, Math.round(peak * 0.9));
  }, [weeklyData]);

  // Activity breakdown (mirroring Pipeline by stage in image.png)
  const breakdown = useMemo(() => {
    const wwCount = results.filter((r) => r.game_type === 'werewolf').length;
    const ucCount = results.filter((r) => r.game_type === 'undercover').length;
    const rqCount = questionHistory.length;
    const swCount = spinHistory.length;
    const total = Math.max(1, wwCount + ucCount + rqCount + swCount);

    return [
      {
        key: 'werewolf',
        label: 'Werewolf',
        color: '#56B8F5',
        value: `${wwCount} sesi`,
        sub: `${results.filter((r) => r.game_type === 'werewolf').reduce((a, b) => a + b.participant_count, 0)} pemain`,
        pct: Math.round((wwCount / total) * 100),
        route: '/werewolf',
      },
      {
        key: 'undercover',
        label: 'Undercover',
        color: '#7B92F8',
        value: `${ucCount} sesi`,
        sub: `${results.filter((r) => r.game_type === 'undercover').reduce((a, b) => a + b.participant_count, 0)} pemain`,
        pct: Math.round((ucCount / total) * 100),
        route: '/undercover',
      },
      {
        key: 'random_question',
        label: 'Random Question',
        color: '#8D7BF8',
        value: `${rqCount} kartu`,
        sub: `${questionHistory.filter((q) => q.status === 'answered').length} terjawab`,
        pct: Math.round((rqCount / total) * 100),
        route: '/random-question',
      },
      {
        key: 'spin_wheel',
        label: 'Spin Wheel',
        color: '#9B5DE5',
        value: `${swCount} putaran`,
        sub: `${new Set(spinHistory.map((s) => s.participant_name)).size} terpilih`,
        pct: Math.round((swCount / total) * 100),
        route: '/spin-wheel',
      },
    ];
  }, [results, questionHistory, spinHistory]);

  // Public Recent Activity feed (NO secret roles or secret words shown!)
  const recentActivity = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      meta: string;
      time: string;
      ts: number;
      color: string;
      bg: string;
      icon: typeof Trophy;
    }> = [];

    for (const r of results.slice(0, 4)) {
      items.push({
        id: `res-${r.id}`,
        title: `${r.game_type === 'werewolf' ? 'Werewolf' : 'Undercover'} selesai — ${r.winner_label} menang`,
        meta: `${r.participant_count} pemain · ${Math.round(r.duration_seconds / 60)} menit`,
        time: formatRelativeTime(r.completed_at),
        ts: new Date(r.completed_at).getTime(),
        color: r.game_type === 'werewolf' ? '#6C63FF' : '#B854D8',
        bg: r.game_type === 'werewolf' ? '#EEEDFF' : '#F7ECFB',
        icon: r.game_type === 'werewolf' ? Moon : EyeOff,
      });
    }

    for (const s of spinHistory.slice(0, 3)) {
      items.push({
        id: `sp-${s.id}`,
        title: `Spin Wheel memilih ${s.participant_name}`,
        meta: s.mode === 'multiple' ? 'Mode Multi Pemenang' : 'Mode Tunggal',
        time: formatRelativeTime(s.selected_at),
        ts: new Date(s.selected_at).getTime(),
        color: '#E07A22',
        bg: '#FFF3E4',
        icon: Disc3,
      });
    }

    for (const q of questionHistory.slice(0, 2)) {
      items.push({
        id: `qh-${q.id}`,
        title: `Pertanyaan ${q.category_name_snapshot}`,
        meta: q.status === 'skipped' ? 'Dilewati' : 'Terjawab bersama tim',
        time: formatRelativeTime(q.displayed_at),
        ts: new Date(q.displayed_at).getTime(),
        color: '#1678B5',
        bg: '#EAF6FE',
        icon: HelpCircle,
      });
    }

    return items.sort((a, b) => b.ts - a.ts).slice(0, 6);
  }, [results, spinHistory, questionHistory]);

  const top3 = leaderboard.slice(0, 3);
  const newMembersThisMonth = members.filter(
    (m) => Date.now() - new Date(m.created_at).getTime() < 21 * 86400000
  ).length;

  const quickCards = [
    {
      title: 'Random Question',
      desc: 'Kartu pertanyaan acak 6 kategori lengkap dengan animasi flip & timer.',
      badge: 'Ice Breaking',
      color: '#56B8F5',
      bg: '#EAF6FE',
      route: '/random-question',
      icon: HelpCircle,
    },
    {
      title: 'Werewolf',
      desc: 'Main peran rahasia dengan fase malam, siang, diskusi & voting otomatis.',
      badge: '6–20 Pemain',
      color: '#6C63FF',
      bg: '#EEEDFF',
      route: '/werewolf',
      icon: Moon,
    },
    {
      title: 'Undercover',
      desc: 'Tebak kata rahasia & cari siapa penyusup serta Mr. White di antara tim.',
      badge: '3–20 Pemain',
      color: '#B854D8',
      bg: '#F7ECFB',
      route: '/undercover',
      icon: EyeOff,
    },
    {
      title: 'Spin Wheel',
      desc: 'Undian roda interaktif adil dengan mode No Repeat & multi pemenang.',
      badge: 'Acak Adil',
      color: '#E07A22',
      bg: '#FFF3E4',
      route: '/spin-wheel',
      icon: Disc3,
    },
  ];

  return (
    <>
      {/* Greeting & Filters Row (exact visual rhythm of image.png) */}
      <div className="page-header">
        <div>
          <h1 className="page-title" style={{ letterSpacing: '-0.02em' }}>{`${getGreeting()}, Host 👋`}</h1>
          <p className="page-subtitle">
            {settings.teamName} · {activeMembers.length} anggota aktif siap bermain · Data tersimpan lokal di perangkat ini
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div className="segmented" role="group" aria-label="Filter periode">
            {(
              [
                ['today', 'Hari ini'],
                ['week', 'Minggu ini'],
                ['all', 'Semua'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`segmented-btn${range === key ? ' active' : ''}`}
                onClick={() => setRange(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            className="select"
            style={{ width: 'auto', minWidth: 148, height: 38, paddingTop: 0, paddingBottom: 0, fontWeight: 500 }}
            value={gameFilter}
            onChange={(e) => setGameFilter(e.target.value as GameFilterKey)}
            aria-label="Filter aktivitas"
          >
            <option value="all">Semua game</option>
            <option value="werewolf">Werewolf</option>
            <option value="undercover">Undercover</option>
            <option value="random_question">Random Question</option>
            <option value="spin_wheel">Spin Wheel</option>
          </select>
        </div>
      </div>

      {/* Resume active game banner if one exists */}
      {activeSessions.length > 0 && (
        <div
          className="card"
          style={{
            background: 'linear-gradient(120deg, #6c63ff 0%, #56b8f5 100%)',
            color: '#fff',
            border: 'none',
            padding: '16px 22px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span
              style={{
                width: 38,
                height: 38,
                borderRadius: 11,
                background: 'rgba(255,255,255,0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Sparkles size={18} />
            </span>
            <div>
              <div style={{ fontWeight: 700, fontSize: 14.5 }}>
                Ada sesi {activeSessions[0].game_type === 'werewolf' ? 'Werewolf' : 'Undercover'} yang sedang berlangsung!
              </div>
              <div style={{ fontSize: 12.5, opacity: 0.9 }}>
                Ronde {activeSessions[0].runtime_state.round} · Status: {activeSessions[0].status}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn"
            style={{ background: '#fff', color: 'var(--color-primary-strong)' }}
            onClick={() => navigate(`/${activeSessions[0].game_type}`)}
          >
            Lanjutkan Sesi
            <ArrowRight size={15} />
          </button>
        </div>
      )}

      {/* 4-Column KPI Row matching image.png */}
      <section className="kpi-grid" aria-label="Statistik utama">
        <div className="card card-interactive kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Partisipasi tim</span>
            <span className="pill pill-green">{participationRate >= 80 ? '+Aktif' : 'Stabil'}</span>
          </div>
          <div className="kpi-middle">
            <div>
              <div className="kpi-value">{participationRate}%</div>
              <div className="kpi-sub">
                {participatingMemberIds.size} dari {activeMembers.length} anggota
              </div>
            </div>
            <MiniSparkline values={[3, 4, 5, 6, 7, 8, Math.max(5, Math.round(participationRate / 10))]} />
          </div>
          <div className="kpi-footer">
            Anggota aktif yang telah ikut serta dan memperoleh poin pada periode ini.
          </div>
        </div>

        <div className="card card-interactive kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Anggota aktif</span>
            <span className="pill pill-purple">+{newMembersThisMonth} baru</span>
          </div>
          <div className="kpi-middle">
            <div>
              <div className="kpi-value">{activeMembers.length}</div>
              <div className="kpi-sub">Total {members.length} terdaftar</div>
            </div>
            <MiniSparkline values={[5, 6, 6, 7, 8, 9, Math.max(6, activeMembers.length)]} />
          </div>
          <div className="kpi-footer">
            Siap dipilih dalam Werewolf, Undercover, dan impor Spin Wheel.
          </div>
        </div>

        <div className="card card-interactive kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Total poin tim</span>
            <span className="pill pill-green">+{transactions.slice(0, 5).reduce((a, b) => a + Math.max(0, b.amount), 0)} terakhir</span>
          </div>
          <div className="kpi-middle">
            <div>
              <div className="kpi-value">{totalPoints}</div>
              <div className="kpi-sub">{transactions.length} transaksi tercatat</div>
            </div>
            <MiniSparkline values={[20, 35, 50, 62, 74, 88, 100]} />
          </div>
          <div className="kpi-footer">
            Dihitung otomatis dari riwayat transaksi poin & hasil kemenangan.
          </div>
        </div>

        <div className="card card-interactive kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Aktivitas selesai</span>
            <span className="pill pill-neutral">Target 15+</span>
          </div>
          <div className="kpi-middle">
            <div>
              <div className="kpi-value">{totalActivitiesCount}</div>
              <div className="kpi-sub">
                {filteredResults.length} game · {filteredSpins.length} spin
              </div>
            </div>
            <MiniSparkline values={[2, 3, 4, 3, 5, 6, Math.max(4, totalActivitiesCount)]} />
          </div>
          <div className="kpi-footer">
            Gabungan sesi game, pertanyaan, dan putaran roda bersama tim.
          </div>
        </div>
      </section>

      {/* Mid 2-Column Row matching Forecast + Pipeline by stage */}
      <section className="dashboard-mid-grid">
        {/* Left: Statistik Aktivitas Bar Chart */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="card-header" style={{ marginBottom: 4, flexWrap: 'wrap' }}>
            <div>
              <h2 className="card-title">Statistik Aktivitas</h2>
              <p className="card-subtitle">Akumulasi poin tim per minggu dibanding target {targetPoints} pt</p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 12, color: 'var(--color-text-secondary)' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 9, height: 9, borderRadius: 3, background: 'var(--color-primary)' }} />
                Terkumpul
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span
                  style={{
                    width: 9,
                    height: 9,
                    borderRadius: 3,
                    background: 'rgba(108,99,255,0.16)',
                    border: '1px dashed #9d96ff',
                  }}
                />
                Proyeksi
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 12, borderTop: '1.5px dashed #8c95ae' }} />
                Target
              </span>
            </div>
          </div>

          <div style={{ width: '100%', height: 256 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyData} margin={{ top: 14, right: 8, left: -16, bottom: 0 }} barCategoryGap="24%">
                <defs>
                  <linearGradient id="tpBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#9085ff" />
                    <stop offset="100%" stopColor="#5c56f5" />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#edf0f6" strokeDasharray="3 3" />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#7c859e', fontSize: 12, fontWeight: 500 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#8a93ac', fontSize: 11.5 }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(108, 99, 255, 0.05)' }}
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid #e7eaf2',
                    boxShadow: '0 8px 24px rgba(37,43,66,0.1)',
                    fontSize: 12.5,
                  }}
                  formatter={(value: unknown, _name: unknown, props: { payload?: WeeklyChartDatum }) => [
                    `${Number(value)} pt`,
                    props?.payload?.projected ? 'Proyeksi poin' : 'Poin terkumpul',
                  ]}
                />
                <ReferenceLine y={targetPoints} stroke="#8f98b2" strokeDasharray="4 4" strokeWidth={1.2} />
                <Bar dataKey="points" radius={[7, 7, 3, 3]} isAnimationActive={false}>
                  {weeklyData.map((entry, idx) => (
                    <Cell
                      key={`cell-${idx}`}
                      fill={entry.projected ? 'rgba(108, 99, 255, 0.14)' : 'url(#tpBarGrad)'}
                      stroke={entry.projected ? '#9e97ff' : 'none'}
                      strokeWidth={entry.projected ? 1.2 : 0}
                      strokeDasharray={entry.projected ? '4 3' : undefined}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: Ringkasan Permainan (Pipeline-style segmented bar) */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
          <div className="card-header" style={{ marginBottom: 4 }}>
            <div>
              <h2 className="card-title">Ringkasan Permainan</h2>
              <p className="card-subtitle">
                {results.length + questionHistory.length + spinHistory.length} aktivitas tercatat di 4 modul
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ color: 'var(--color-primary)', padding: '0 6px' }}
              onClick={() => navigate('/history')}
            >
              Riwayat <ArrowRight size={13} />
            </button>
          </div>

          <p style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 6 }}>
            Proporsi sesi berdasarkan modul permainan utama tim.
          </p>

          <div className="seg-progress-bar" aria-hidden="true">
            {breakdown.map((b) => (
              <div
                key={b.key}
                className="seg-progress-piece"
                style={{
                  width: `${Math.max(8, b.pct)}%`,
                  background: b.color,
                }}
              />
            ))}
          </div>

          <div className="stage-list">
            {breakdown.map((b) => (
              <button
                key={b.key}
                type="button"
                className="stage-row"
                onClick={() => navigate(b.route)}
              >
                <span className="stage-dot" style={{ background: b.color }} />
                <span className="stage-name">{b.label}</span>
                <span className="stage-metric">{b.value}</span>
                <span className="stage-count">{b.sub}</span>
                <span className="stage-pct">{b.pct}%</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Quick Access Game Cards (DASH-05) */}
      <section>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <h2 style={{ fontSize: 17, fontWeight: 700 }}>Akses Cepat Permainan</h2>
          <span style={{ fontSize: 12.5, color: 'var(--color-text-muted)' }}>
            Klik untuk langsung memulai sesi bersama tim
          </span>
        </div>
        <div className="dashboard-quick-grid">
          {quickCards.map((g) => {
            const Icon = g.icon;
            return (
              <button
                key={g.route}
                type="button"
                className="card card-interactive"
                onClick={() => navigate(g.route)}
                style={{
                  textAlign: 'left',
                  padding: 20,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                  border: '1px solid rgba(37,43,66,0.06)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                  <span
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 12,
                      background: g.bg,
                      color: g.color,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon size={20} />
                  </span>
                  <span className="pill pill-neutral">{g.badge}</span>
                </div>
                <div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 700 }}>
                    {g.title}
                  </div>
                  <p style={{ fontSize: 12.5, color: 'var(--color-text-secondary)', marginTop: 4, lineHeight: 1.48 }}>
                    {g.desc}
                  </p>
                </div>
                <div
                  style={{
                    marginTop: 'auto',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: 'var(--color-primary)',
                  }}
                >
                  Main sekarang <ArrowRight size={13} />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Bottom 2-Column Row: Top 3 Leaderboard Preview + Recent Activity (DASH-03 & DASH-04) */}
      <section className="dashboard-bottom-grid">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Top 3 Leaderboard</h2>
              <p className="card-subtitle">Peraih poin tertinggi saat ini</p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ color: 'var(--color-primary)' }}
              onClick={() => navigate('/leaderboard')}
            >
              Lihat semua <ArrowRight size={13} />
            </button>
          </div>

          {top3.length === 0 ? (
            <div className="empty-state" style={{ padding: '24px 12px' }}>
              <Trophy size={26} color="var(--color-text-muted)" />
              <p>Belum ada data poin tercatat.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {top3.map((entry, i) => {
                const rankBadgeColors = [
                  { bg: '#FFF6E0', fg: '#9A6B00', border: 'rgba(255,200,87,0.45)' },
                  { bg: '#F0F3F9', fg: '#4B556E', border: 'var(--color-border)' },
                  { bg: '#FBF1EA', fg: '#9A5424', border: 'rgba(224,122,34,0.28)' },
                ][i];
                return (
                  <div
                    key={entry.memberId}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '12px 14px',
                      borderRadius: 14,
                      background: i === 0 ? 'linear-gradient(90deg, #fffaf0 0%, #ffffff 100%)' : 'var(--color-surface-subtle)',
                      border: `1px solid ${rankBadgeColors.border}`,
                    }}
                  >
                    <span
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 9,
                        background: rankBadgeColors.bg,
                        color: rankBadgeColors.fg,
                        fontWeight: 800,
                        fontSize: 13,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      #{entry.rank}
                    </span>
                    <Avatar initials={entry.avatarInitials} color={entry.avatarColor} size={36} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {entry.name}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                        {entry.totalWins} menang · {entry.totalParticipations} sesi
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontWeight: 800, fontSize: 16, color: 'var(--color-primary-strong)', fontVariantNumeric: 'tabular-nums' }}>
                        {entry.totalPoints}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>poin</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Featured ice-breaking tip */}
          <div
            style={{
              marginTop: 14,
              padding: '12px 14px',
              borderRadius: 12,
              background: 'var(--color-primary-softer)',
              border: '1px solid rgba(108,99,255,0.12)',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <Award size={18} color="var(--color-primary)" style={{ flexShrink: 0 }} />
            <div style={{ fontSize: 12.5, color: 'var(--color-text-secondary)', flex: 1 }}>
              <strong>Aktivitas unggulan:</strong> Coba sesi 10 menit <em>Random Challenge</em> untuk pemanasan sebelum rapat!
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Aktivitas Terbaru</h2>
              <p className="card-subtitle">
                <span className="offline-dot" style={{ display: 'inline-flex' }}>
                  Live · {recentActivity.length} aktivitas terakhir
                </span>
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ color: 'var(--color-primary)' }}
              onClick={() => navigate('/history')}
            >
              Semua <ArrowRight size={13} />
            </button>
          </div>

          {recentActivity.length === 0 ? (
            <div className="empty-state" style={{ padding: '24px 12px' }}>
              <p>Belum ada aktivitas tercatat. Mulai permainan pertamamu!</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {recentActivity.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '11px 4px',
                      borderBottom: idx < recentActivity.length - 1 ? '1px solid var(--color-divider)' : 'none',
                    }}
                  >
                    <span
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 10,
                        background: item.bg,
                        color: item.color,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <Icon size={16} />
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: 600,
                          color: 'var(--color-text)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {item.title}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{item.meta}</div>
                    </div>
                    <span style={{ fontSize: 11.5, color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>
                      {item.time}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
