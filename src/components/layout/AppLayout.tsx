import { type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Disc3, EyeOff, HelpCircle, Minimize2, Moon } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { CommandPalette } from './CommandPalette';
import { ToastContainer } from '../ui/ToastContainer';
import { Modal } from '../ui/Modal';

const QUICK_GAMES = [
  {
    route: '/random-question',
    title: 'Random Question',
    desc: 'Kartu pertanyaan acak untuk ice breaking, funny, deep talk, hingga tantangan.',
    meta: 'Semua anggota · 6 kategori',
    color: '#56B8F5',
    bg: '#EAF6FE',
    icon: HelpCircle,
  },
  {
    route: '/werewolf',
    title: 'Werewolf',
    desc: 'Social deduction klasik dengan fase malam, siang, diskusi, dan voting otomatis.',
    meta: '6–20 pemain · Role rahasia',
    color: '#6C63FF',
    bg: '#EEEDFF',
    icon: Moon,
  },
  {
    route: '/undercover',
    title: 'Undercover',
    desc: 'Tebak siapa penyusup & Mr. White melalui petunjuk satu kata rahasia.',
    meta: '3–20 pemain · Kata mirip',
    color: '#B854D8',
    bg: '#F7ECFB',
    icon: EyeOff,
  },
  {
    route: '/spin-wheel',
    title: 'Spin Wheel',
    desc: 'Roda undian adil berbasis crypto RNG untuk memilih giliran atau pemenang.',
    meta: 'Semua anggota · No Repeat',
    color: '#E07A22',
    bg: '#FFF3E4',
    icon: Disc3,
  },
];

export function AppLayout({ children }: { children: ReactNode }) {
  const gameFullscreen = useAppStore((s) => s.gameFullscreen);
  const setGameFullscreen = useAppStore((s) => s.setGameFullscreen);
  const quickStartOpen = useAppStore((s) => s.quickStartOpen);
  const setQuickStartOpen = useAppStore((s) => s.setQuickStartOpen);
  const navigate = useNavigate();

  return (
    <div className={`app-shell${gameFullscreen ? ' is-fullscreen' : ''}`}>
      <Sidebar />
      <div className="main-area">
        <Header />

        {gameFullscreen && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '14px 28px',
              background: 'var(--color-surface)',
              borderBottom: '1px solid var(--color-border)',
            }}
          >
            <span style={{ fontWeight: 700, fontFamily: 'var(--font-display)', fontSize: 15 }}>
              Mode Presentasi Layar Penuh
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setGameFullscreen(false)}
            >
              <Minimize2 size={14} />
              Keluar Layar Penuh
            </button>
          </div>
        )}

        <main className="page-content">{children}</main>
      </div>

      <CommandPalette />
      <ToastContainer />

      <Modal
        open={quickStartOpen}
        onClose={() => setQuickStartOpen(false)}
        title="Pilih Aktivitas atau Game"
        subtitle="Langsung mulai sesi hiburan bersama tim Anda."
        wide
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
            gap: 14,
          }}
        >
          {QUICK_GAMES.map((g) => {
            const Icon = g.icon;
            return (
              <button
                key={g.route}
                type="button"
                className="card card-interactive"
                style={{
                  textAlign: 'left',
                  padding: 18,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  border: '1px solid var(--color-border)',
                }}
                onClick={() => {
                  setQuickStartOpen(false);
                  navigate(g.route);
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span
                    style={{
                      width: 40,
                      height: 40,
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
                  <ArrowRight size={16} color="var(--color-text-muted)" />
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15, fontFamily: 'var(--font-display)' }}>
                    {g.title}
                  </div>
                  <p style={{ fontSize: 12.5, color: 'var(--color-text-secondary)', marginTop: 4, lineHeight: 1.45 }}>
                    {g.desc}
                  </p>
                </div>
                <span className="pill pill-neutral" style={{ alignSelf: 'flex-start', marginTop: 'auto' }}>
                  {g.meta}
                </span>
              </button>
            );
          })}
        </div>
      </Modal>
    </div>
  );
}
