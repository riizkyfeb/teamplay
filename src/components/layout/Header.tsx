import { Menu, Plus, Search, Share2 } from 'lucide-react';
import { exportDatabaseJSON } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';

export function Header() {
  const setSearchOpen = useAppStore((s) => s.setSearchOpen);
  const setMobileMenuOpen = useAppStore((s) => s.setMobileMenuOpen);
  const setQuickStartOpen = useAppStore((s) => s.setQuickStartOpen);
  const pushToast = useAppStore((s) => s.pushToast);

  const handleQuickExport = async () => {
    try {
      const backup = await exportDatabaseJSON();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dateStr = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `teamplay-backup-${dateStr}.json`;
      a.click();
      URL.revokeObjectURL(url);
      pushToast({
        type: 'success',
        title: 'Backup berhasil diekspor',
        description: `File teamplay-backup-${dateStr}.json telah diunduh.`,
      });
    } catch {
      pushToast({
        type: 'error',
        title: 'Gagal mengekspor backup',
        description: 'Silakan coba kembali melalui menu Settings.',
      });
    }
  };

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="mobile-menu-btn"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Buka menu navigasi"
        >
          <Menu size={18} />
        </button>

        <button
          type="button"
          id="global-search-trigger"
          className="search-trigger"
          onClick={() => setSearchOpen(true)}
        >
          <Search size={15} />
          <span className="search-trigger-text">Cari anggota, game, pertanyaan...</span>
          <span className="kbd-hint hide-mobile">⌘K</span>
        </button>
      </div>

      <div className="topbar-right">
        <button
          type="button"
          className="btn btn-secondary hide-mobile"
          onClick={handleQuickExport}
          title="Ekspor backup JSON"
        >
          <Share2 size={14} />
          Ekspor
        </button>

        <button
          type="button"
          id="quick-start-game-btn"
          className="btn btn-primary"
          onClick={() => setQuickStartOpen(true)}
        >
          <Plus size={16} strokeWidth={2.5} />
          <span>Mulai Game</span>
        </button>

        <div className="host-badge" title="Mode Host / Moderator">
          HT
        </div>
      </div>
    </header>
  );
}
