import { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Award,
  Check,
  Disc3,
  Edit3,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { db } from '../db/database';
import { useSettings } from '../hooks/useSettings';
import { useAppStore } from '../store/useAppStore';
import { cryptoRandomInt, generateUUID } from '../utils/random';
import { formatDateTime, sanitizeText } from '../utils/sanitize';
import { sound } from '../utils/sound';
import { Modal } from '../components/ui/Modal';

interface WheelEntry {
  id: string;
  name: string;
  memberId?: string;
}

const SLICE_COLORS = [
  '#6C63FF',
  '#56B8F5',
  '#35B779',
  '#FFC857',
  '#F16B75',
  '#9B72F2',
  '#0E9EA8',
  '#F2994A',
];

const WHEEL_STORAGE_KEY = 'teamplay_wheel_entries_v1';

export function SpinWheelPage() {
  const settings = useSettings();
  const pushToast = useAppStore((s) => s.pushToast);

  const activeMembers = useLiveQuery(() => db.team_members.where('status').equals('active').toArray(), []) ?? [];
  const spinHistory = useLiveQuery(() => db.spin_history.orderBy('selected_at').reverse().limit(30).toArray(), []) ?? [];

  const [entries, setEntries] = useState<WheelEntry[]>(() => {
    try {
      const saved = localStorage.getItem(WHEEL_STORAGE_KEY);
      if (saved) return JSON.parse(saved) as WheelEntry[];
    } catch {
      // ignore
    }
    return [];
  });
  const [poolSeeded, setPoolSeeded] = useState(false);
  const [newName, setNewName] = useState('');
  const [mode, setMode] = useState<'single' | 'multiple'>('single');
  const [multiCount, setMultiCount] = useState(2);
  const [noRepeat, setNoRepeat] = useState(true);
  const [pickedInSession, setPickedInSession] = useState<string[]>([]);
  const [pendingHideIds, setPendingHideIds] = useState<string[]>([]);
  const [isSpinning, setIsSpinning] = useState(false);
  const [winner, setWinner] = useState<WheelEntry | null>(null);
  const [multiWinners, setMultiWinners] = useState<WheelEntry[]>([]);
  const [sessionId, setSessionId] = useState(() => generateUUID());
  const [editEntry, setEditEntry] = useState<WheelEntry | null>(null);
  const [editName, setEditName] = useState('');
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [selectedImportIds, setSelectedImportIds] = useState<string[]>([]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rotationRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  // Auto-populate wheel with active team members on very first open if empty
  useEffect(() => {
    if (!poolSeeded && activeMembers.length > 0 && entries.length === 0) {
      setEntries(
        activeMembers.slice(0, 8).map((m) => ({
          id: generateUUID(),
          name: m.name,
          memberId: m.id,
        }))
      );
      setPoolSeeded(true);
    }
  }, [activeMembers, entries.length, poolSeeded]);

  useEffect(() => {
    localStorage.setItem(WHEEL_STORAGE_KEY, JSON.stringify(entries));
  }, [entries]);

  const activeIdsSet = new Set(pickedInSession);
  const availableEntries = noRepeat
    ? entries.filter((e) => !activeIdsSet.has(e.id))
    : entries;
  const remainingCount = noRepeat
    ? entries.filter((e) => !activeIdsSet.has(e.id) && !pendingHideIds.includes(e.id)).length
    : entries.length;

  const drawWheel = useCallback(
    (angleRad: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = window.devicePixelRatio || 1;
      const size = 400;
      if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
        canvas.width = size * dpr;
        canvas.height = size * dpr;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const radius = size / 2 - 14;

      // Subtle outer shadow ring
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 6, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#E6EAF3';
      ctx.lineWidth = 2;
      ctx.stroke();

      const items = availableEntries;
      if (items.length === 0) {
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fillStyle = '#F2F4FA';
        ctx.fill();
        ctx.fillStyle = '#7C859E';
        ctx.font = '600 15px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Tambahkan peserta', cx, cy);
        ctx.restore();
        return;
      }

      const sliceAngle = (Math.PI * 2) / items.length;

      for (let i = 0; i < items.length; i++) {
        const start = angleRad + i * sliceAngle;
        const end = start + sliceAngle;
        const bg = SLICE_COLORS[i % SLICE_COLORS.length];

        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, radius, start, end);
        ctx.closePath();
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();

        // Label
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(start + sliceAngle / 2);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = bg === '#FFC857' ? '#252B42' : '#FFFFFF';
        const fontSize = items.length > 14 ? 11 : items.length > 9 ? 13 : 15;
        ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", Inter, sans-serif`;
        const text = items[i].name.length > 16 ? `${items[i].name.slice(0, 15)}…` : items[i].name;
        ctx.fillText(text, radius - 22, 0);
        ctx.restore();
      }

      // Inner center hub
      ctx.beginPath();
      ctx.arc(cx, cy, 34, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.shadowColor = 'rgba(37, 43, 66, 0.16)';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(cx, cy, 28, 0, Math.PI * 2);
      ctx.fillStyle = '#6C63FF';
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 11px "Plus Jakarta Sans", Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('PUTAR', cx, cy);

      ctx.restore();
    },
    [availableEntries]
  );

  useEffect(() => {
    drawWheel(rotationRef.current);
  }, [drawWheel]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  /**
   * Determines winner BEFORE animation using cryptoRandomInt (PRD 8.4).
   * Pointer is fixed at the top (-Math.PI / 2).
   */
  const runSingleSpin = (pool: WheelEntry[]): Promise<WheelEntry> => {
    return new Promise((resolve) => {
      const targetIndex = cryptoRandomInt(pool.length);
      const chosen = pool[targetIndex];
      const sliceAngle = (Math.PI * 2) / pool.length;

      // Center of chosen slice must land under top pointer (-Math.PI / 2)
      const jitter = (cryptoRandomInt(60) - 30) / 100 * sliceAngle * 0.65;
      const desiredSliceAngle = targetIndex * sliceAngle + sliceAngle / 2 + jitter;
      const targetMod = (-Math.PI / 2 - desiredSliceAngle) % (Math.PI * 2);

      const startRot = rotationRef.current;
      const currentMod = startRot % (Math.PI * 2);
      let delta = targetMod - currentMod;
      if (delta <= 0) delta += Math.PI * 2;
      const totalTurns = 5 + cryptoRandomInt(3);
      const endRot = startRot + totalTurns * Math.PI * 2 + delta;

      const duration = 4200;
      const startTime = performance.now();
      let lastSliceTick = -1;

      const animate = (now: number) => {
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / duration);
        // Smooth easeOutQuart deceleration
        const eased = 1 - Math.pow(1 - t, 4);
        const angle = startRot + (endRot - startRot) * eased;
        rotationRef.current = angle;
        drawWheel(angle);

        // Micro tick sound when crossing slice boundary
        const normalizedTop = ((-Math.PI / 2 - angle) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
        const idx = Math.floor(normalizedTop / sliceAngle);
        if (idx !== lastSliceTick) {
          lastSliceTick = idx;
          sound.wheelTick(0.9 + (1 - t) * 0.25);
        }

        if (t < 1) {
          rafRef.current = requestAnimationFrame(animate);
        } else {
          sound.victory();
          resolve(chosen);
        }
      };

      rafRef.current = requestAnimationFrame(animate);
    });
  };

  const handleSpin = async () => {
    if (isSpinning) return;

    // Remove previously highlighted No-Repeat winners right as the next spin begins
    let currentPool = availableEntries;
    if (noRepeat && pendingHideIds.length > 0) {
      const nextPicked = [...pickedInSession, ...pendingHideIds];
      setPickedInSession(nextPicked);
      setPendingHideIds([]);
      currentPool = entries.filter((e) => !nextPicked.includes(e.id));
    }

    if (currentPool.length === 0) {
      pushToast({
        type: 'warning',
        title: 'Tidak ada peserta tersisa',
        description: 'Klik Reset Roda atau tambahkan peserta baru.',
      });
      return;
    }

    setIsSpinning(true);
    setWinner(null);

    if (mode === 'single') {
      const picked = await runSingleSpin(currentPool);
      setWinner(picked);
      setMultiWinners([picked]);
      if (noRepeat) {
        setPendingHideIds([picked.id]);
      }
      await db.spin_history.add({
        id: generateUUID(),
        participant_name: picked.name,
        session_id: sessionId,
        mode: 'single',
        selected_at: new Date().toISOString(),
      });
    } else {
      const count = Math.min(multiCount, currentPool.length);
      const localWinners: WheelEntry[] = [];
      let localPool = [...currentPool];
      for (let i = 0; i < count; i++) {
        // Select and animate each unique winner cleanly
        const picked = await runSingleSpin(localPool);
        localWinners.push(picked);
        setMultiWinners([...localWinners]);
        localPool = localPool.filter((e) => e.id !== picked.id);
        await db.spin_history.add({
          id: generateUUID(),
          participant_name: picked.name,
          session_id: sessionId,
          mode: 'multiple',
          selected_at: new Date().toISOString(),
        });
        if (i < count - 1) {
          await new Promise((r) => window.setTimeout(r, 450));
        }
      }
      if (noRepeat) {
        setPendingHideIds(localWinners.map((w) => w.id));
      }
      setWinner(localWinners[0]);
    }

    setIsSpinning(false);
  };

  const handleAddName = () => {
    const clean = sanitizeText(newName, 50);
    if (!clean) return;
    setEntries((prev) => [...prev, { id: generateUUID(), name: clean }]);
    setNewName('');
    sound.click();
  };

  const handleOpenImport = () => {
    setSelectedImportIds(activeMembers.map((m) => m.id));
    setImportModalOpen(true);
  };

  const handleImportMembers = () => {
    const existingNames = new Set(entries.map((e) => e.name.toLowerCase()));
    const toAdd = activeMembers
      .filter((m) => selectedImportIds.includes(m.id) && !existingNames.has(m.name.toLowerCase()))
      .map((m) => ({ id: generateUUID(), name: m.name, memberId: m.id }));
    setEntries((prev) => [...prev, ...toAdd]);
    setImportModalOpen(false);
    pushToast({
      type: 'success',
      title: `${toAdd.length} anggota diimpor ke roda`,
      description: toAdd.length === 0 ? 'Semua anggota yang dipilih sudah ada di roda.' : undefined,
    });
  };

  const handleRemoveEntry = (id: string) => {
    setEntries((prev) => prev.filter((e) => e.id !== id));
    setPickedInSession((prev) => prev.filter((p) => p !== id));
    setPendingHideIds((prev) => prev.filter((p) => p !== id));
  };

  const handleRemoveWinner = () => {
    if (!winner) return;
    handleRemoveEntry(winner.id);
    setWinner(null);
    pushToast({ type: 'info', title: `${winner.name} dihapus dari roda` });
  };

  const handleAwardWinner = async (entry: WheelEntry) => {
    if (!entry.memberId) {
      pushToast({
        type: 'info',
        title: 'Peserta manual tidak terhubung ke anggota',
        description: 'Gunakan Impor Anggota Tim agar bisa langsung menambahkan poin.',
      });
      return;
    }
    await db.point_transactions.add({
      id: generateUUID(),
      member_id: entry.memberId,
      member_name_snapshot: entry.name,
      session_id: sessionId,
      amount: settings.points.participation,
      transaction_type: 'manual_add',
      reason: 'Bonus terpilih dari Spin Wheel',
      created_at: new Date().toISOString(),
    });
    pushToast({
      type: 'success',
      title: `+${settings.points.participation} pt untuk ${entry.name}`,
    });
  };

  const handleResetWheel = () => {
    setPickedInSession([]);
    setPendingHideIds([]);
    setWinner(null);
    setMultiWinners([]);
    setSessionId(generateUUID());
    sound.click();
    pushToast({ type: 'success', title: 'Roda direset', description: 'Semua peserta kembali ke dalam pool undian.' });
  };

  const handleSaveEdit = () => {
    if (!editEntry) return;
    const clean = sanitizeText(editName, 50);
    if (!clean) return;
    setEntries((prev) => prev.map((e) => (e.id === editEntry.id ? { ...e, name: clean } : e)));
    setEditEntry(null);
  };

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Spin Wheel</h1>
          <p className="page-subtitle">
            Tentukan giliran atau pemenang secara acak & adil dengan kriptografi browser (crypto RNG)
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={handleOpenImport}>
            <Users size={15} />
            Impor Anggota Tim
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleResetWheel}>
            <RotateCcw size={15} />
            Reset Pool
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.35fr) minmax(300px, 0.9fr)', gap: 22, alignItems: 'start' }}>
        {/* Wheel Stage */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20, padding: '28px 24px' }}>
          {/* Mode bar */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: 12, flexWrap: 'wrap' }}>
            <div className="segmented">
              <button
                type="button"
                className={`segmented-btn${mode === 'single' ? ' active' : ''}`}
                onClick={() => setMode('single')}
              >
                Single Winner
              </button>
              <button
                type="button"
                className={`segmented-btn${mode === 'multiple' ? ' active' : ''}`}
                onClick={() => setMode('multiple')}
              >
                Multiple Winners
              </button>
            </div>

            {mode === 'multiple' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <span style={{ color: 'var(--color-text-secondary)' }}>Jumlah:</span>
                <input
                  type="number"
                  min={2}
                  max={Math.max(2, availableEntries.length)}
                  value={multiCount}
                  onChange={(e) => setMultiCount(Math.max(2, Number(e.target.value) || 2))}
                  className="input"
                  style={{ width: 68, padding: '6px 8px', textAlign: 'center' }}
                />
              </div>
            )}

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 500, cursor: 'pointer' }}>
              <button
                type="button"
                className={`toggle${noRepeat ? ' on' : ''}`}
                onClick={() => setNoRepeat((n) => !n)}
                aria-label="Mode Tanpa Pengulangan"
              >
                <span className="toggle-thumb" />
              </button>
              No Repeat
            </label>
          </div>

          {/* Canvas Wheel with Top Pointer */}
          <div style={{ position: 'relative', width: '100%', maxWidth: 400, aspectRatio: '1 / 1', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {/* Pointer Triangle */}
            <div
              style={{
                position: 'absolute',
                top: -4,
                left: '50%',
                transform: 'translateX(-50%)',
                zIndex: 5,
                width: 0,
                height: 0,
                borderLeft: '14px solid transparent',
                borderRight: '14px solid transparent',
                borderTop: '28px solid #252B42',
                filter: 'drop-shadow(0 4px 6px rgba(37,43,66,0.28))',
              }}
              aria-hidden="true"
            />
            <canvas
              ref={canvasRef}
              onClick={handleSpin}
              style={{
                width: '100%',
                height: '100%',
                cursor: isSpinning ? 'wait' : 'pointer',
              }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button
              type="button"
              id="spin-wheel-btn"
              className="btn btn-primary btn-lg"
              disabled={isSpinning || availableEntries.length === 0}
              onClick={handleSpin}
            >
              <Disc3 size={18} style={isSpinning ? { animation: 'spin 1s linear infinite' } : undefined} />
              {isSpinning ? 'Memutar...' : mode === 'multiple' ? `Putar ${Math.min(multiCount, availableEntries.length)} Pemenang` : 'Putar Roda'}
            </button>
          </div>

          {multiWinners.length > 0 && !isSpinning && (
            <div
              style={{
                width: '100%',
                padding: '16px 20px',
                borderRadius: 16,
                background: 'linear-gradient(120deg, #fffaf0 0%, #f5f4ff 100%)',
                border: '1px solid rgba(255, 200, 87, 0.5)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                alignItems: 'center',
                textAlign: 'center',
              }}
            >
              <span className="pill pill-amber">
                <Sparkles size={13} /> Pemenang Terpilih
              </span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
                {multiWinners.map((w, idx) => (
                  <div
                    key={`${w.id}-${idx}`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '7px 14px',
                      borderRadius: 999,
                      background: '#fff',
                      border: '1px solid var(--color-border)',
                      fontWeight: 800,
                      fontSize: 16,
                      boxShadow: 'var(--shadow-nav-active)',
                    }}
                  >
                    {mode === 'multiple' && (
                      <span style={{ color: 'var(--color-primary)', fontSize: 12 }}>#{idx + 1}</span>
                    )}
                    {w.name}
                    {w.memberId && (
                      <button
                        type="button"
                        className="btn btn-soft btn-sm"
                        style={{ height: 24, padding: '0 8px', fontSize: 11 }}
                        onClick={() => handleAwardWinner(w)}
                      >
                        <Award size={11} /> +{settings.points.participation}
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {mode === 'single' && winner && (
                <button type="button" className="btn btn-danger-soft btn-sm" onClick={handleRemoveWinner}>
                  <Trash2 size={13} /> Hapus {winner.name} dari Roda
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right Panel: Participants + History */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="card">
            <div className="card-header" style={{ marginBottom: 12 }}>
              <div>
                <h2 className="card-title">Peserta Roda ({remainingCount}/{entries.length})</h2>
                <p className="card-subtitle">Tambahkan nama manual atau impor dari tim</p>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAddName();
              }}
              style={{ display: 'flex', gap: 8, marginBottom: 14 }}
            >
              <input
                type="text"
                className="input"
                placeholder="Ketik nama peserta..."
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
              <button type="submit" className="btn btn-primary">
                <Plus size={16} />
              </button>
            </form>

            <div style={{ maxHeight: 280, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {entries.map((entry, idx) => {
                const used = noRepeat && (pickedInSession.includes(entry.id) || pendingHideIds.includes(entry.id));
                return (
                  <div
                    key={entry.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '8px 10px',
                      borderRadius: 10,
                      background: used ? 'var(--color-surface-subtle)' : 'var(--color-surface)',
                      border: '1px solid var(--color-border)',
                      opacity: used ? 0.52 : 1,
                    }}
                  >
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: '50%',
                        background: SLICE_COLORS[idx % SLICE_COLORS.length],
                        flexShrink: 0,
                      }}
                    />
                    <span
                      style={{
                        flex: 1,
                        fontSize: 13.5,
                        fontWeight: 600,
                        textDecoration: used ? 'line-through' : 'none',
                      }}
                    >
                      {entry.name}
                    </span>
                    {used && <span className="pill pill-green" style={{ fontSize: 10.5 }}>Terpilih</span>}
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon btn-sm"
                      style={{ width: 26, height: 26 }}
                      onClick={() => {
                        setEditEntry(entry);
                        setEditName(entry.name);
                      }}
                    >
                      <Edit3 size={12} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon btn-sm"
                      style={{ width: 26, height: 26, color: 'var(--color-danger-text)' }}
                      onClick={() => handleRemoveEntry(entry.id)}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                );
              })}
              {entries.length === 0 && (
                <div style={{ textAlign: 'center', padding: 20, color: 'var(--color-text-muted)', fontSize: 13 }}>
                  Daftar kosong. Tambahkan nama atau impor anggota tim.
                </div>
              )}
            </div>
          </div>

          <div className="card">
            <h3 className="card-title" style={{ marginBottom: 10 }}>Riwayat Putaran</h3>
            {spinHistory.length === 0 ? (
              <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>Belum ada riwayat putaran.</p>
            ) : (
              <div style={{ maxHeight: 210, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                {spinHistory.slice(0, 10).map((s) => (
                  <div
                    key={s.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 10px',
                      borderRadius: 10,
                      background: 'var(--color-surface-subtle)',
                      fontSize: 12.5,
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>{s.participant_name}</span>
                    <span style={{ color: 'var(--color-text-muted)' }}>{formatDateTime(s.selected_at)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Edit Name Modal */}
      <Modal
        open={Boolean(editEntry)}
        onClose={() => setEditEntry(null)}
        title="Edit Nama Peserta"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setEditEntry(null)}>Batal</button>
            <button type="button" className="btn btn-primary" onClick={handleSaveEdit}>Simpan</button>
          </>
        }
      >
        <div className="form-group">
          <label className="form-label" htmlFor="sw-edit-name">Nama</label>
          <input id="sw-edit-name" className="input" value={editName} onChange={(e) => setEditName(e.target.value)} />
        </div>
      </Modal>

      {/* Import Members Modal */}
      <Modal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        title="Impor Anggota Tim ke Roda"
        subtitle="Pilih anggota aktif yang ingin dimasukkan ke Spin Wheel."
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setImportModalOpen(false)}>Batal</button>
            <button type="button" className="btn btn-primary" onClick={handleImportMembers}>
              <UserPlus size={15} /> Impor ({selectedImportIds.length})
            </button>
          </>
        }
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setSelectedImportIds(activeMembers.map((m) => m.id))}
          >
            Pilih Semua
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelectedImportIds([])}>
            Bersihkan
          </button>
        </div>
        <div className="player-grid">
          {activeMembers.map((m) => {
            const selected = selectedImportIds.includes(m.id);
            return (
              <button
                key={m.id}
                type="button"
                className={`player-tile${selected ? ' selected' : ''}`}
                onClick={() =>
                  setSelectedImportIds((prev) =>
                    prev.includes(m.id) ? prev.filter((x) => x !== m.id) : [...prev, m.id]
                  )
                }
              >
                <span
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: 6,
                    border: selected ? 'none' : '1.5px solid var(--color-border-strong)',
                    background: selected ? 'var(--color-primary)' : 'transparent',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {selected && <Check size={13} />}
                </span>
                <span style={{ fontWeight: 600, fontSize: 13 }}>{m.name}</span>
              </button>
            );
          })}
        </div>
      </Modal>
    </>
  );
}
