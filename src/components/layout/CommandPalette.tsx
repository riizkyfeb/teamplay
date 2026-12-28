import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowRight,
  Disc3,
  EyeOff,
  HelpCircle,
  History,
  LayoutDashboard,
  Moon,
  Search,
  Settings,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';

interface SearchEntry {
  id: string;
  group: string;
  label: string;
  sub: string;
  route: string;
  icon: typeof Search;
}

const STATIC_ENTRIES: SearchEntry[] = [
  { id: 'nav-dash', group: 'Navigasi', label: 'Dashboard', sub: 'Ringkasan aktivitas & statistik tim', route: '/', icon: LayoutDashboard },
  { id: 'nav-rq', group: 'Permainan', label: 'Random Question Card', sub: 'Kartu pertanyaan acak & tantangan', route: '/random-question', icon: HelpCircle },
  { id: 'nav-ww', group: 'Permainan', label: 'Werewolf Game', sub: 'Social deduction 6–20 pemain', route: '/werewolf', icon: Moon },
  { id: 'nav-uc', group: 'Permainan', label: 'Undercover Game', sub: 'Tebak kata rahasia 3–20 pemain', route: '/undercover', icon: EyeOff },
  { id: 'nav-sw', group: 'Permainan', label: 'Spin Wheel', sub: 'Undian roda acak adil', route: '/spin-wheel', icon: Disc3 },
  { id: 'nav-mem', group: 'Manajemen', label: 'Team Members', sub: 'Kelola daftar anggota tim', route: '/members', icon: Users },
  { id: 'nav-lb', group: 'Manajemen', label: 'Leaderboard', sub: 'Peringkat poin & transaksi', route: '/leaderboard', icon: Trophy },
  { id: 'nav-hist', group: 'Manajemen', label: 'Activity History', sub: 'Riwayat permainan & aktivitas', route: '/history', icon: History },
  { id: 'nav-set', group: 'Manajemen', label: 'Settings', sub: 'Timer, poin, suara, & backup JSON', route: '/settings', icon: Settings },
];

export function CommandPalette() {
  const open = useAppStore((s) => s.searchOpen);
  const setOpen = useAppStore((s) => s.setSearchOpen);
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  const members = useLiveQuery(() => db.team_members.toArray(), [open]);
  const questions = useLiveQuery(() => db.questions.limit(40).toArray(), [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!open);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const dynamicEntries: SearchEntry[] = [
      ...(members ?? []).map((m) => ({
        id: `m-${m.id}`,
        group: 'Anggota',
        label: m.name,
        sub: `${m.role_title || 'Anggota'} · ${m.status === 'active' ? 'Aktif' : 'Nonaktif'}`,
        route: '/members',
        icon: User,
      })),
      ...(questions ?? []).map((item) => ({
        id: `q-${item.id}`,
        group: 'Pertanyaan',
        label: item.question_text,
        sub: item.is_custom ? 'Pertanyaan kustom' : 'Bank pertanyaan',
        route: '/random-question',
        icon: HelpCircle,
      })),
    ];

    const all = [...STATIC_ENTRIES, ...dynamicEntries];
    if (!q) return STATIC_ENTRIES.slice(0, 7);
    return all
      .filter((e) => e.label.toLowerCase().includes(q) || e.sub.toLowerCase().includes(q))
      .slice(0, 10);
  }, [query, members, questions]);

  if (!open) return null;

  return (
    <div
      className="modal-overlay"
      style={{ alignItems: 'flex-start', paddingTop: '11vh' }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div className="modal-dialog" style={{ maxWidth: 560 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '14px 18px',
            borderBottom: '1px solid var(--color-divider)',
          }}
        >
          <Search size={17} color="var(--color-text-muted)" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ketik nama game, anggota, atau pertanyaan..."
            style={{
              border: 'none',
              outline: 'none',
              flex: 1,
              fontSize: 14.5,
              background: 'transparent',
            }}
          />
          <span className="kbd-hint">ESC</span>
        </div>

        <div style={{ maxHeight: 380, overflowY: 'auto', padding: 8 }}>
          {results.length === 0 ? (
            <div style={{ padding: 28, textAlign: 'center', color: 'var(--color-text-muted)', fontSize: 13 }}>
              Tidak ditemukan hasil untuk "{query}".
            </div>
          ) : (
            results.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    navigate(item.route);
                    setOpen(false);
                  }}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '10px 12px',
                    border: 'none',
                    borderRadius: 11,
                    background: 'transparent',
                    textAlign: 'left',
                    transition: 'background 140ms ease',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'var(--color-surface-subtle)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'transparent';
                  }}
                >
                  <span
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      background: 'var(--color-primary-softer)',
                      color: 'var(--color-primary)',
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
                        fontSize: 13.5,
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {item.label}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                      {item.group} · {item.sub}
                    </div>
                  </div>
                  <ArrowRight size={14} color="var(--color-text-muted)" />
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
