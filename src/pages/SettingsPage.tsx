import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Database,
  Download,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  exportDatabaseJSON,
  importDatabaseJSON,
  resetAllApplicationData,
  resetGameHistoryData,
  resetLeaderboardData,
  saveSettings,
  type TeamPlayBackup,
} from '../db/database';
import { useSettings } from '../hooks/useSettings';
import { useAppStore } from '../store/useAppStore';
import type { AppSettings, TieHandlingRule } from '../types/models';
import { sound } from '../utils/sound';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

export function SettingsPage() {
  const persisted = useSettings();
  const pushToast = useAppStore((s) => s.pushToast);

  const [draft, setDraft] = useState<AppSettings>(persisted);
  const [confirmAction, setConfirmAction] = useState<'leaderboard' | 'history' | 'all' | 'empty' | null>(null);
  const [pendingBackup, setPendingBackup] = useState<TeamPlayBackup | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraft(persisted);
  }, [persisted]);

  const handleSave = async () => {
    await saveSettings(draft);
    sound.configure(draft.soundEnabled, draft.soundVolume);
    sound.click();
    pushToast({
      type: 'success',
      title: 'Pengaturan disimpan!',
      description: 'Perubahan langsung diterapkan ke seluruh modul.',
    });
  };

  const handleExport = async () => {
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
      title: 'Backup JSON berhasil diunduh',
      description: `teamplay-backup-${dateStr}.json`,
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as TeamPlayBackup;
      if (!parsed || parsed.app !== 'TeamPlay' || !parsed.data) {
        throw new Error('File bukan backup TeamPlay yang valid.');
      }
      setPendingBackup(parsed);
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Gagal membaca file backup',
        description: err instanceof Error ? err.message : 'Pastikan format file JSON benar.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingBackup) return;
    try {
      await importDatabaseJSON(pendingBackup);
      setPendingBackup(null);
      sound.victory();
      pushToast({
        type: 'success',
        title: 'Restore backup berhasil!',
        description: 'Seluruh data tim, pertanyaan, game, dan poin telah dipulihkan.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Gagal memulihkan data',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan saat import.',
      });
    }
  };

  const handleResetConfirm = async () => {
    if (confirmAction === 'leaderboard') {
      await resetLeaderboardData();
      pushToast({ type: 'success', title: 'Leaderboard direset' });
    } else if (confirmAction === 'history') {
      await resetGameHistoryData();
      pushToast({ type: 'success', title: 'Riwayat permainan dibersihkan' });
    } else if (confirmAction === 'all') {
      await resetAllApplicationData(true);
      pushToast({ type: 'success', title: 'Aplikasi direset ke data demo awal' });
    } else if (confirmAction === 'empty') {
      await resetAllApplicationData(false);
      pushToast({ type: 'success', title: 'Data anggota & riwayat dikosongkan', description: 'Bank pertanyaan dan pasangan kata default tetap tersedia.' });
    }
    setConfirmAction(null);
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings & Data</h1>
          <p className="page-subtitle">
            Konfigurasi nama tim, efek suara, durasi timer, aturan poin, serta backup & restore lokal
          </p>
        </div>

        <button type="button" id="save-settings-btn" className="btn btn-primary" onClick={handleSave}>
          <Save size={15} /> Simpan Pengaturan
        </button>
      </div>

      <div className="settings-grid">
        {/* General Settings */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h2 className="card-title">Pengaturan Umum</h2>

          <div className="form-group">
            <label className="form-label">Nama Tim</label>
            <input
              className="input"
              value={draft.teamName}
              onChange={(e) => setDraft({ ...draft, teamName: e.target.value })}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Nama Aplikasi</label>
            <input
              className="input"
              value={draft.appName}
              onChange={(e) => setDraft({ ...draft, appName: e.target.value })}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 13.5 }}>Efek Suara (Web Audio)</div>
              <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Bekerja 100% offline tanpa file eksternal</div>
            </div>
            <button
              type="button"
              className={`toggle${draft.soundEnabled ? ' on' : ''}`}
              onClick={() => setDraft({ ...draft, soundEnabled: !draft.soundEnabled })}
            >
              <span className="toggle-thumb" />
            </button>
          </div>

          <div className="form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label className="form-label">Volume Suara ({draft.soundVolume}%)</label>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() => {
                  sound.configure(true, draft.soundVolume);
                  sound.dayChime();
                }}
              >
                <Volume2 size={13} /> Uji Suara
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={draft.soundVolume}
              onChange={(e) => setDraft({ ...draft, soundVolume: Number(e.target.value) })}
              style={{ accentColor: 'var(--color-primary)' }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="form-label">Tema Tampilan</span>
            <div className="segmented">
              <button
                type="button"
                className={`segmented-btn${draft.theme === 'light' ? ' active' : ''}`}
                onClick={() => setDraft({ ...draft, theme: 'light' })}
              >
                Terang
              </button>
              <button
                type="button"
                className={`segmented-btn${draft.theme === 'dim' ? ' active' : ''}`}
                onClick={() => setDraft({ ...draft, theme: 'dim' })}
              >
                Soft Cool
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="form-label">Bahasa</span>
            <span className="pill pill-purple">Bahasa Indonesia</span>
          </div>
        </div>

        {/* Game Timer & Rules Settings */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 className="card-title">Default Timer & Aturan Game</h2>

          <div className="form-grid-2">
            <div className="form-group">
              <label className="form-label">Random Question (dtk)</label>
              <input
                type="number"
                min={10}
                className="input"
                value={draft.timers.randomQuestion}
                onChange={(e) =>
                  setDraft({ ...draft, timers: { ...draft.timers, randomQuestion: Math.max(10, Number(e.target.value) || 60) } })
                }
              />
            </div>
            <div className="form-group">
              <label className="form-label">Werewolf Malam (dtk)</label>
              <input
                type="number"
                min={10}
                className="input"
                value={draft.timers.werewolfNight}
                onChange={(e) =>
                  setDraft({ ...draft, timers: { ...draft.timers, werewolfNight: Math.max(10, Number(e.target.value) || 45) } })
                }
              />
            </div>
            <div className="form-group">
              <label className="form-label">Werewolf Diskusi (dtk)</label>
              <input
                type="number"
                min={15}
                className="input"
                value={draft.timers.werewolfDiscussion}
                onChange={(e) =>
                  setDraft({ ...draft, timers: { ...draft.timers, werewolfDiscussion: Math.max(15, Number(e.target.value) || 180) } })
                }
              />
            </div>
            <div className="form-group">
              <label className="form-label">Werewolf Voting (dtk)</label>
              <input
                type="number"
                min={10}
                className="input"
                value={draft.timers.werewolfVoting}
                onChange={(e) =>
                  setDraft({ ...draft, timers: { ...draft.timers, werewolfVoting: Math.max(10, Number(e.target.value) || 30) } })
                }
              />
            </div>
            <div className="form-group">
              <label className="form-label">Undercover Petunjuk (dtk)</label>
              <input
                type="number"
                min={10}
                className="input"
                value={draft.timers.undercoverClue}
                onChange={(e) =>
                  setDraft({ ...draft, timers: { ...draft.timers, undercoverClue: Math.max(10, Number(e.target.value) || 30) } })
                }
              />
            </div>
            <div className="form-group">
              <label className="form-label">Undercover Voting (dtk)</label>
              <input
                type="number"
                min={10}
                className="input"
                value={draft.timers.undercoverVoting}
                onChange={(e) =>
                  setDraft({ ...draft, timers: { ...draft.timers, undercoverVoting: Math.max(10, Number(e.target.value) || 30) } })
                }
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Aturan Default Jika Voting Seri</label>
            <select
              className="select"
              value={draft.defaultTieHandling}
              onChange={(e) => setDraft({ ...draft, defaultTieHandling: e.target.value as TieHandlingRule })}
            >
              <option value="revote">Vote Ulang Kandidat Seri</option>
              <option value="random">Eliminasi Acak (Crypto RNG)</option>
              <option value="no_elimination">Tidak Ada Eliminasi</option>
            </select>
          </div>
        </div>

        {/* Point System Settings */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 className="card-title">Konfigurasi Sistem Poin</h2>
          <p className="card-subtitle" style={{ marginTop: -8 }}>Sesuaikan poin otomatis sesuai aturan tim Anda (PRD 9.3).</p>

          <div className="form-grid-2">
            {(
              [
                ['werewolfVillagerWin', 'Menang Werewolf — Villager'],
                ['werewolfWerewolfWin', 'Menang Werewolf — Werewolf'],
                ['undercoverCivilianWin', 'Menang Undercover — Civilian'],
                ['undercoverUndercoverWin', 'Menang Undercover — Undercover'],
                ['undercoverMrWhiteWin', 'Menang Undercover — Mr. White'],
                ['challengeCompletion', 'Challenge Completion'],
                ['mvp', 'Penghargaan MVP'],
                ['participation', 'Partisipasi'],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="form-group">
                <label className="form-label" style={{ fontSize: 12 }}>{label}</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  className="input"
                  value={draft.points[key]}
                  onChange={(e) =>
                    setDraft({ ...draft, points: { ...draft.points, [key]: Math.max(0, Number(e.target.value) || 0) } })
                  }
                />
              </div>
            ))}
          </div>
        </div>

        {/* Data Management & Backup */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <h2 className="card-title">Manajemen Data & Backup</h2>
              <p className="card-subtitle">Disimpan lokal menggunakan IndexedDB (Dexie.js)</p>
            </div>
            <span className="pill pill-green">
              <Check size={12} /> Offline Ready
            </span>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary" onClick={handleExport}>
              <Download size={15} /> Export JSON Backup
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => fileInputRef.current?.click()}>
              <Upload size={15} /> Import JSON Restore
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />
          </div>

          <div style={{ borderTop: '1px solid var(--color-divider)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--color-danger-text)' }}>
              Zona Reset Data (Memerlukan Konfirmasi)
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button type="button" className="btn btn-danger-soft btn-sm" onClick={() => setConfirmAction('leaderboard')}>
                <RotateCcw size={13} /> Reset Leaderboard
              </button>
              <button type="button" className="btn btn-danger-soft btn-sm" onClick={() => setConfirmAction('history')}>
                <Trash2 size={13} /> Reset Riwayat Game
              </button>
              <button type="button" className="btn btn-danger-soft btn-sm" onClick={() => setConfirmAction('empty')}>
                <Database size={13} /> Mulai Kosong (Tanpa Demo)
              </button>
              <button type="button" className="btn btn-danger btn-sm" onClick={() => setConfirmAction('all')}>
                <Trash2 size={13} /> Reset Total (Data Awal)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Confirm Import */}
      <ConfirmDialog
        open={Boolean(pendingBackup)}
        danger={false}
        title="Pulihkan Backup JSON?"
        description={
          pendingBackup
            ? `File diekspor pada ${new Date(pendingBackup.exportedAt).toLocaleString('id-ID')} berisi ${pendingBackup.data.team_members.length} anggota dan ${pendingBackup.data.questions.length} pertanyaan. Data saat ini akan diganti sepenuhnya.`
            : ''
        }
        confirmLabel="Ya, Pulihkan Data"
        onConfirm={handleConfirmImport}
        onCancel={() => setPendingBackup(null)}
      />

      {/* Confirm Reset */}
      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction === 'leaderboard'
            ? 'Reset Leaderboard?'
            : confirmAction === 'history'
            ? 'Hapus Riwayat Permainan?'
            : confirmAction === 'empty'
            ? 'Kosongkan Data Demo?'
            : 'Reset Seluruh Data Aplikasi?'
        }
        description={
          confirmAction === 'leaderboard'
            ? 'Seluruh transaksi poin akan dihapus dan peringkat kembali ke 0.'
            : confirmAction === 'history'
            ? 'Sesi game, hasil, riwayat spin, dan riwayat pertanyaan akan dihapus.'
            : confirmAction === 'empty'
            ? 'Seluruh anggota, poin, dan riwayat akan dikosongkan agar Anda bisa mulai dari nol. Pertanyaan & pasangan kata bawaan tetap tersedia.'
            : 'Seluruh data kustom akan dihapus dan dikembalikan ke dataset contoh awal TeamPlay.'
        }
        confirmLabel="Ya, Reset Sekarang"
        onConfirm={handleResetConfirm}
        onCancel={() => setConfirmAction(null)}
      />
    </>
  );
}
