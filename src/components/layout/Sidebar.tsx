import { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ChevronDown,
  Disc3,
  EyeOff,
  Gamepad2,
  HelpCircle,
  History,
  LayoutDashboard,
  Moon,
  Settings,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { db } from '../../db/database';
import { useLeaderboard } from '../../hooks/useLeaderboard';
import { useSettings } from '../../hooks/useSettings';
import { useAppStore } from '../../store/useAppStore';
import { Avatar } from '../ui/Avatar';

export function Sidebar() {
  const settings = useSettings();
  const leaderboard = useLeaderboard('all');
  const location = useLocation();
  const navigate = useNavigate();
  const mobileMenuOpen = useAppStore((s) => s.mobileMenuOpen);
  const setMobileMenuOpen = useAppStore((s) => s.setMobileMenuOpen);

  const activeSessions = useLiveQuery(
    () =>
      db.game_sessions
        .filter((s) => s.status !== 'FINISHED' && s.status !== 'CANCELLED' && s.status !== 'IDLE')
        .toArray(),
    []
  );

  const isMiniGameRoute =
    location.pathname.startsWith('/werewolf') || location.pathname.startsWith('/undercover');
  const [miniGamesOpen, setMiniGamesOpen] = useState(true);

  const topMembers = leaderboard.filter((m) => m.status === 'active').slice(0, 5);
  const activeCount = activeSessions?.length ?? 0;

  const closeMobile = () => setMobileMenuOpen(false);

  const scoreColor = (idx: number, pts: number) => {
    if (pts <= 0) return 'var(--color-danger-text)';
    if (idx === 0 || idx === 1) return 'var(--color-success-text)';
    if (idx === 2) return '#1678b5';
    if (idx === 3) return '#b75d0f';
    return 'var(--color-text-secondary)';
  };

  return (
    <>
      <div
        className={`sidebar-backdrop${mobileMenuOpen ? ' mobile-open' : ''}`}
        onClick={closeMobile}
      />
      <aside className={`sidebar${mobileMenuOpen ? ' mobile-open' : ''}`} aria-label="Navigasi utama">
        <div className="sidebar-brand">
          <div className="brand-mark">{settings.appName.slice(0, 1).toUpperCase()}</div>
          <div className="brand-text">
            <div className="brand-name">{settings.appName}</div>
            <div className="brand-sub">{settings.teamName}</div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon mobile-menu-btn"
            style={{ marginLeft: 'auto', width: 32, height: 32 }}
            onClick={closeMobile}
            aria-label="Tutup menu"
          >
            <X size={16} />
          </button>
        </div>

        <div className="sidebar-scroll">
          <nav className="sidebar-nav">
            <NavLink
              to="/"
              end
              onClick={closeMobile}
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            >
              <span className="nav-icon-box">
                <LayoutDashboard size={14} strokeWidth={2.2} />
              </span>
              <span className="nav-label">Dashboard</span>
            </NavLink>

            <NavLink
              to="/random-question"
              onClick={closeMobile}
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            >
              <span className="nav-icon-box">
                <HelpCircle size={14} strokeWidth={2.2} />
              </span>
              <span className="nav-label">Random Question</span>
            </NavLink>

            <div>
              <button
                type="button"
                className={`nav-item${isMiniGameRoute ? ' active' : ''}`}
                onClick={() => setMiniGamesOpen((o) => !o)}
                aria-expanded={miniGamesOpen}
              >
                <span className="nav-icon-box">
                  <Gamepad2 size={14} strokeWidth={2.2} />
                </span>
                <span className="nav-label">Mini Games</span>
                {activeCount > 0 && <span className="nav-badge">{activeCount}</span>}
                <ChevronDown
                  size={14}
                  style={{
                    color: 'var(--color-text-muted)',
                    transform: miniGamesOpen ? 'rotate(0deg)' : 'rotate(-90deg)',
                    transition: 'transform 160ms ease',
                  }}
                />
              </button>

              {miniGamesOpen && (
                <div className="nav-sublist">
                  <NavLink
                    to="/werewolf"
                    onClick={closeMobile}
                    className={({ isActive }) => `nav-subitem${isActive ? ' active' : ''}`}
                  >
                    <Moon size={13} />
                    <span className="nav-label">Werewolf</span>
                    {activeSessions?.some((s) => s.game_type === 'werewolf') && (
                      <span className="nav-badge">Live</span>
                    )}
                  </NavLink>
                  <NavLink
                    to="/undercover"
                    onClick={closeMobile}
                    className={({ isActive }) => `nav-subitem${isActive ? ' active' : ''}`}
                  >
                    <EyeOff size={13} />
                    <span className="nav-label">Undercover</span>
                    {activeSessions?.some((s) => s.game_type === 'undercover') && (
                      <span className="nav-badge">Live</span>
                    )}
                  </NavLink>
                </div>
              )}
            </div>

            <NavLink
              to="/spin-wheel"
              onClick={closeMobile}
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            >
              <span className="nav-icon-box">
                <Disc3 size={14} strokeWidth={2.2} />
              </span>
              <span className="nav-label">Spin Wheel</span>
            </NavLink>

            <NavLink
              to="/members"
              onClick={closeMobile}
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            >
              <span className="nav-icon-box">
                <Users size={14} strokeWidth={2.2} />
              </span>
              <span className="nav-label">Team Members</span>
            </NavLink>

            <NavLink
              to="/leaderboard"
              onClick={closeMobile}
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            >
              <span className="nav-icon-box">
                <Trophy size={14} strokeWidth={2.2} />
              </span>
              <span className="nav-label">Leaderboard</span>
            </NavLink>

            <NavLink
              to="/history"
              onClick={closeMobile}
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            >
              <span className="nav-icon-box">
                <History size={14} strokeWidth={2.2} />
              </span>
              <span className="nav-label">Activity History</span>
            </NavLink>

            <NavLink
              to="/settings"
              onClick={closeMobile}
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            >
              <span className="nav-icon-box">
                <Settings size={14} strokeWidth={2.2} />
              </span>
              <span className="nav-label">Settings</span>
            </NavLink>
          </nav>

          {topMembers.length > 0 && (
            <div style={{ marginTop: 6 }}>
              <div className="sidebar-section-header">Anggota Teratas · Poin</div>
              <div className="sidebar-team-list">
                {topMembers.map((m, idx) => (
                  <button
                    key={m.memberId}
                    type="button"
                    className="sidebar-member-row"
                    style={{ border: 'none', background: 'transparent', width: '100%', textAlign: 'left' }}
                    onClick={() => {
                      closeMobile();
                      navigate('/leaderboard');
                    }}
                  >
                    <Avatar initials={m.avatarInitials} color={m.avatarColor} size={26} />
                    <span className="sidebar-member-name">{m.name}</span>
                    <span
                      className="sidebar-member-score"
                      style={{ color: scoreColor(idx, m.totalPoints) }}
                    >
                      {m.totalPoints} pt
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="sidebar-footer">
          <span className="offline-dot">Lokal & Siap Offline</span>
          <span style={{ fontWeight: 600 }}>v1.0</span>
        </div>
      </aside>
    </>
  );
}
