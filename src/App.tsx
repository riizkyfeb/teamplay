import { useEffect, useState } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { initializeDatabase } from './db/database';
import { AppLayout } from './components/layout/AppLayout';
import { DashboardPage } from './pages/DashboardPage';
import { RandomQuestionPage } from './pages/RandomQuestionPage';
import { WerewolfPage } from './pages/WerewolfPage';
import { UndercoverPage } from './pages/UndercoverPage';
import { SpinWheelPage } from './pages/SpinWheelPage';
import { TeamMembersPage } from './pages/TeamMembersPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { ActivityHistoryPage } from './pages/ActivityHistoryPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    initializeDatabase()
      .then(() => setReady(true))
      .catch((err) => {
        console.error('Database init error:', err);
        setError(err instanceof Error ? err.message : 'Gagal menyiapkan database lokal.');
      });
  }, []);

  if (error) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center' }}>
        <div className="card" style={{ maxWidth: 440 }}>
          <h2 style={{ marginBottom: 8 }}>Gagal Membuka Database Lokal</h2>
          <p style={{ color: 'var(--color-text-secondary)', fontSize: 13.5 }}>{error}</p>
        </div>
      </div>
    );
  }

  if (!ready) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--color-bg)' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
          <div className="brand-mark" style={{ width: 52, height: 52, fontSize: 24 }}>T</div>
          <div style={{ fontWeight: 700, fontFamily: 'var(--font-display)', fontSize: 16, color: 'var(--color-text)' }}>
            Menyiapkan TeamPlay...
          </div>
        </div>
      </div>
    );
  }

  return (
    <HashRouter>
      <AppLayout>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/random-question" element={<RandomQuestionPage />} />
          <Route path="/werewolf" element={<WerewolfPage />} />
          <Route path="/undercover" element={<UndercoverPage />} />
          <Route path="/spin-wheel" element={<SpinWheelPage />} />
          <Route path="/members" element={<TeamMembersPage />} />
          <Route path="/leaderboard" element={<LeaderboardPage />} />
          <Route path="/history" element={<ActivityHistoryPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppLayout>
    </HashRouter>
  );
}

export default App;
