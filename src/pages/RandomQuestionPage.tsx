import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Award,
  Check,
  Edit3,
  Maximize2,
  Minimize2,
  Plus,
  RotateCcw,
  Shuffle,
  SkipForward,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { db } from '../db/database';
import { useGameTimer } from '../hooks/useGameTimer';
import { useSettings } from '../hooks/useSettings';
import { useAppStore } from '../store/useAppStore';
import type { Question } from '../types/models';
import { cryptoRandomInt, generateUUID } from '../utils/random';
import { formatDateTime, sanitizeText } from '../utils/sanitize';
import { sound } from '../utils/sound';
import { TimerWidget } from '../components/ui/TimerWidget';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

type TabKey = 'play' | 'bank' | 'history';

const CYCLE_STORAGE_KEY = 'teamplay_rq_cycle_id';

export function RandomQuestionPage() {
  const settings = useSettings();
  const pushToast = useAppStore((s) => s.pushToast);
  const gameFullscreen = useAppStore((s) => s.gameFullscreen);
  const setGameFullscreen = useAppStore((s) => s.setGameFullscreen);

  const [tab, setTab] = useState<TabKey>('play');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [cycleId, setCycleId] = useState<string>(() => localStorage.getItem(CYCLE_STORAGE_KEY) || generateUUID());
  const [currentQuestion, setCurrentQuestion] = useState<Question | null>(null);
  const [isFlipped, setIsFlipped] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'revealed'>('idle');
  const [cycleExhausted, setCycleExhausted] = useState(false);

  // Question Bank state
  const [bankFilterCat, setBankFilterCat] = useState<string>('all');
  const [bankSearch, setBankSearch] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingQ, setEditingQ] = useState<Question | null>(null);
  const [formText, setFormText] = useState('');
  const [formCatId, setFormCatId] = useState('cat-ice-breaking');
  const [deleteTarget, setDeleteTarget] = useState<Question | null>(null);

  // Bonus challenge point modal
  const [awardModalOpen, setAwardModalOpen] = useState(false);
  const [awardMemberId, setAwardMemberId] = useState('');

  const categories = useLiveQuery(() => db.question_categories.toArray(), []) ?? [];
  const allQuestions = useLiveQuery(() => db.questions.orderBy('created_at').reverse().toArray(), []) ?? [];
  const history = useLiveQuery(() => db.question_history.orderBy('displayed_at').reverse().toArray(), []) ?? [];
  const activeMembers = useLiveQuery(() => db.team_members.where('status').equals('active').toArray(), []) ?? [];

  const timer = useGameTimer(settings.timers.randomQuestion);

  useEffect(() => {
    localStorage.setItem(CYCLE_STORAGE_KEY, cycleId);
  }, [cycleId]);

  useEffect(() => {
    if (!timer.isRunning && timer.progress === 0) {
      timer.setDuration(settings.timers.randomQuestion);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.timers.randomQuestion]);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const usedIdsInCycle = useMemo(
    () => new Set(history.filter((h) => h.cycle_id === cycleId).map((h) => h.question_id)),
    [history, cycleId]
  );

  const activePool = useMemo(
    () =>
      allQuestions.filter((q) => {
        if (!q.is_active) return false;
        const cat = categoryMap.get(q.category_id);
        if (cat && !cat.is_active) return false;
        if (selectedCategoryId !== 'all' && q.category_id !== selectedCategoryId) return false;
        return true;
      }),
    [allQuestions, categoryMap, selectedCategoryId]
  );

  const remainingPool = useMemo(
    () => activePool.filter((q) => !usedIdsInCycle.has(q.id)),
    [activePool, usedIdsInCycle]
  );

  const recordHistory = async (q: Question, status: 'answered' | 'skipped') => {
    await db.question_history.add({
      id: generateUUID(),
      question_id: q.id,
      question_text_snapshot: q.question_text,
      category_name_snapshot: categoryMap.get(q.category_id)?.name ?? 'Umum',
      displayed_at: new Date().toISOString(),
      status,
      cycle_id: cycleId,
    });
  };

  const drawQuestion = (poolOverride?: Question[]) => {
    const candidates = poolOverride ?? remainingPool;
    if (candidates.length === 0) {
      setCycleExhausted(true);
      pushToast({
        type: 'info',
        title: 'Siklus pertanyaan selesai!',
        description: 'Semua pertanyaan pada kategori ini telah tampil. Klik Reset Siklus untuk mulai lagi.',
      });
      return;
    }
    setCycleExhausted(false);
    // Avoid showing identical card back-to-back if alternatives exist
    const nonSame =
      currentQuestion && candidates.length > 1
        ? candidates.filter((c) => c.id !== currentQuestion.id)
        : candidates;
    const picked = nonSame[cryptoRandomInt(nonSame.length)];
    setIsFlipped(false);
    window.setTimeout(() => {
      setCurrentQuestion(picked);
      setIsFlipped(true);
      setPhase('revealed');
      sound.cardFlip();
      timer.reset(settings.timers.randomQuestion);
    }, isFlipped ? 180 : 30);
  };

  const handleRevealOrDraw = () => {
    if (!currentQuestion) {
      drawQuestion();
      return;
    }
    setIsFlipped((f) => {
      const next = !f;
      if (next) sound.cardFlip();
      return next;
    });
  };

  const handleNext = async () => {
    if (currentQuestion) {
      await recordHistory(currentQuestion, 'answered');
    }
    const nextPool = remainingPool.filter((q) => q.id !== currentQuestion?.id);
    drawQuestion(nextPool);
  };

  const handleSkip = async () => {
    if (currentQuestion) {
      await recordHistory(currentQuestion, 'skipped');
    }
    const nextPool = remainingPool.filter((q) => q.id !== currentQuestion?.id);
    drawQuestion(nextPool);
  };

  const handleResetCycle = () => {
    const nextCycle = generateUUID();
    setCycleId(nextCycle);
    setCycleExhausted(false);
    setCurrentQuestion(null);
    setIsFlipped(false);
    setPhase('idle');
    timer.reset(settings.timers.randomQuestion);
    sound.click();
    pushToast({
      type: 'success',
      title: 'Siklus pertanyaan direset',
      description: 'Seluruh pertanyaan aktif siap diacak ulang tanpa pengulangan.',
    });
  };

  const openCreateModal = () => {
    setEditingQ(null);
    setFormText('');
    setFormCatId(selectedCategoryId !== 'all' ? selectedCategoryId : categories[0]?.id ?? 'cat-ice-breaking');
    setEditorOpen(true);
  };

  const openEditModal = (q: Question) => {
    setEditingQ(q);
    setFormText(q.question_text);
    setFormCatId(q.category_id);
    setEditorOpen(true);
  };

  const handleSaveQuestion = async () => {
    const clean = sanitizeText(formText, 280);
    if (!clean) {
      pushToast({ type: 'error', title: 'Pertanyaan tidak boleh kosong' });
      return;
    }
    if (editingQ) {
      await db.questions.update(editingQ.id, {
        question_text: clean,
        category_id: formCatId,
      });
      if (currentQuestion?.id === editingQ.id) {
        setCurrentQuestion({ ...currentQuestion, question_text: clean, category_id: formCatId });
      }
      pushToast({ type: 'success', title: 'Pertanyaan diperbarui' });
    } else {
      await db.questions.add({
        id: generateUUID(),
        category_id: formCatId,
        question_text: clean,
        is_active: true,
        is_custom: true,
        created_at: new Date().toISOString(),
      });
      pushToast({ type: 'success', title: 'Pertanyaan baru ditambahkan' });
    }
    setEditorOpen(false);
  };

  const handleToggleActive = async (q: Question) => {
    await db.questions.update(q.id, { is_active: !q.is_active });
    sound.click();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await db.questions.delete(deleteTarget.id);
    if (currentQuestion?.id === deleteTarget.id) {
      setCurrentQuestion(null);
      setIsFlipped(false);
      setPhase('idle');
    }
    setDeleteTarget(null);
    pushToast({ type: 'success', title: 'Pertanyaan dihapus' });
  };

  const handleAwardChallenge = async () => {
    const member = activeMembers.find((m) => m.id === awardMemberId);
    if (!member) {
      pushToast({ type: 'error', title: 'Pilih anggota terlebih dahulu' });
      return;
    }
    const pts = settings.points.challengeCompletion;
    await db.point_transactions.add({
      id: generateUUID(),
      member_id: member.id,
      member_name_snapshot: member.name,
      session_id: null,
      amount: pts,
      transaction_type: 'challenge',
      reason: `Menjawab Random Question (${currentCat?.name ?? 'Umum'})`,
      created_at: new Date().toISOString(),
    });
    sound.victory();
    setAwardModalOpen(false);
    setAwardMemberId('');
    pushToast({
      type: 'success',
      title: `+${pts} poin untuk ${member.name}`,
      description: 'Tercatat otomatis di Leaderboard & Riwayat Transaksi.',
    });
  };

  const currentCat = currentQuestion ? categoryMap.get(currentQuestion.category_id) : undefined;

  const filteredBank = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    return allQuestions.filter((item) => {
      if (bankFilterCat !== 'all' && item.category_id !== bankFilterCat) return false;
      if (q && !item.question_text.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allQuestions, bankFilterCat, bankSearch]);

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Random Question Card</h1>
          <p className="page-subtitle">
            Tarik kartu pertanyaan acak tanpa pengulangan untuk ice breaking & diskusi tim
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div className="segmented">
            <button type="button" className={`segmented-btn${tab === 'play' ? ' active' : ''}`} onClick={() => setTab('play')}>
              Main Kartu
            </button>
            <button type="button" className={`segmented-btn${tab === 'bank' ? ' active' : ''}`} onClick={() => setTab('bank')}>
              Bank Pertanyaan ({allQuestions.length})
            </button>
            <button type="button" className={`segmented-btn${tab === 'history' ? ' active' : ''}`} onClick={() => setTab('history')}>
              Riwayat ({history.length})
            </button>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-icon"
            onClick={() => setGameFullscreen(!gameFullscreen)}
            title={gameFullscreen ? 'Keluar layar penuh' : 'Mode layar penuh'}
          >
            {gameFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        </div>
      </div>

      {tab === 'play' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.55fr) minmax(290px, 0.85fr)', gap: 20, alignItems: 'start' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* Category chips */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button
                type="button"
                className={`btn btn-sm ${selectedCategoryId === 'all' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => {
                  setSelectedCategoryId('all');
                  setCycleExhausted(false);
                }}
              >
                Semua Kategori
              </button>
              {categories.filter((c) => c.is_active).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={`btn btn-sm ${selectedCategoryId === cat.id ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => {
                    setSelectedCategoryId(cat.id);
                    setCycleExhausted(false);
                  }}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: selectedCategoryId === cat.id ? '#fff' : cat.color,
                    }}
                  />
                  {cat.name}
                </button>
              ))}
            </div>

            {/* 3D Flip Card Stage */}
            <div className="flip-scene">
              <div
                className={`flip-card${isFlipped && currentQuestion ? ' is-flipped' : ''}`}
                onClick={handleRevealOrDraw}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') {
                    e.preventDefault();
                    handleRevealOrDraw();
                  }
                }}
                aria-label="Kartu pertanyaan acak"
              >
                {/* Front Face */}
                <div className="flip-face flip-front">
                  <div
                    style={{
                      width: 60,
                      height: 60,
                      borderRadius: 18,
                      background: 'rgba(255,255,255,0.2)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: 18,
                    }}
                  >
                    <Sparkles size={30} color="#fff" />
                  </div>
                  <h2 style={{ color: '#fff', fontSize: 28, fontWeight: 800, marginBottom: 10 }}>
                    {cycleExhausted ? 'Siklus Selesai!' : 'Kartu Pertanyaan TeamPlay'}
                  </h2>
                  <p style={{ color: 'rgba(255,255,255,0.9)', fontSize: 15, maxWidth: 420 }}>
                    {cycleExhausted
                      ? 'Semua pertanyaan di kategori ini sudah ditampilkan. Klik tombol Reset Siklus di bawah untuk mengulang.'
                      : 'Klik kartu atau tekan tombol Acak Pertanyaan untuk membuka pertanyaan baru bersama tim!'}
                  </p>
                </div>

                {/* Back Face (Question Revealed) */}
                <div className="flip-face flip-back">
                  {currentQuestion && (
                    <>
                      <span
                        className="pill"
                        style={{
                          background: `${currentCat?.color ?? '#6C63FF'}22`,
                          color: currentCat?.color ?? 'var(--color-primary)',
                          marginBottom: 20,
                          fontSize: 12.5,
                          padding: '5px 13px',
                        }}
                      >
                        {currentCat?.name ?? 'Umum'}
                        {currentQuestion.is_custom ? ' · Kustom' : ''}
                      </span>
                      <h2
                        style={{
                          fontSize: gameFullscreen ? 34 : 26,
                          fontWeight: 700,
                          lineHeight: 1.38,
                          maxWidth: 620,
                          color: 'var(--color-text)',
                        }}
                      >
                        “{currentQuestion.question_text}”
                      </h2>
                      <p style={{ marginTop: 22, fontSize: 12.5, color: 'var(--color-text-muted)' }}>
                        Klik kartu untuk membalik · Gunakan timer di samping untuk waktu menjawab
                      </p>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                {phase === 'idle' || cycleExhausted ? (
                  cycleExhausted ? (
                    <button type="button" className="btn btn-primary btn-lg" onClick={handleResetCycle}>
                      <RotateCcw size={17} />
                      Reset Siklus Baru
                    </button>
                  ) : (
                    <button type="button" className="btn btn-primary btn-lg" onClick={() => drawQuestion()}>
                      <Shuffle size={17} />
                      Acak Pertanyaan
                    </button>
                  )
                ) : (
                  <>
                    <button type="button" className="btn btn-primary btn-lg" onClick={handleNext}>
                      <Check size={17} />
                      Terjawab & Lanjut
                    </button>
                    <button type="button" className="btn btn-secondary btn-lg" onClick={handleSkip}>
                      <SkipForward size={17} />
                      Lewati
                    </button>
                  </>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {currentQuestion && (
                  <button
                    type="button"
                    className="btn btn-soft"
                    onClick={() => {
                      setAwardMemberId(activeMembers[0]?.id ?? '');
                      setAwardModalOpen(true);
                    }}
                  >
                    <Award size={15} />
                    +{settings.points.challengeCompletion} pt
                  </button>
                )}
                <button type="button" className="btn btn-ghost btn-sm" onClick={handleResetCycle}>
                  <RotateCcw size={14} />
                  Reset Siklus
                </button>
              </div>
            </div>
          </div>

          {/* Right Panel: Timer + Cycle Progress */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="card">
              <div className="card-header" style={{ marginBottom: 12 }}>
                <div>
                  <h3 className="card-title">Timer Menjawab</h3>
                  <p className="card-subtitle">Default {settings.timers.randomQuestion} detik (ubah di Settings)</p>
                </div>
              </div>
              <TimerWidget timer={timer} label="Sisa Waktu" />
            </div>

            <div className="card">
              <h3 className="card-title" style={{ marginBottom: 6 }}>Progres Siklus</h3>
              <p className="card-subtitle" style={{ marginBottom: 14 }}>
                Pertanyaan tidak akan berulang selama masih tersisa dalam siklus ini.
              </p>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
                <span>Tersisa</span>
                <span className="tabular" style={{ color: 'var(--color-primary)' }}>
                  {remainingPool.length} / {activePool.length} kartu
                </span>
              </div>
              <div className="timer-track" style={{ height: 9 }}>
                <div
                  className="timer-fill"
                  style={{
                    width: `${activePool.length > 0 ? Math.round(((activePool.length - remainingPool.length) / activePool.length) * 100) : 0}%`,
                  }}
                />
              </div>
              <div style={{ marginTop: 14, display: 'flex', gap: 8 }}>
                <button type="button" className="btn btn-secondary btn-sm" style={{ flex: 1 }} onClick={openCreateModal}>
                  <Plus size={14} /> Tambah Pertanyaan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'bank' && (
        <div className="card">
          <div className="card-header" style={{ flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', flex: 1 }}>
              <input
                type="text"
                className="input"
                placeholder="Cari teks pertanyaan..."
                value={bankSearch}
                onChange={(e) => setBankSearch(e.target.value)}
                style={{ maxWidth: 260 }}
              />
              <select
                className="select"
                value={bankFilterCat}
                onChange={(e) => setBankFilterCat(e.target.value)}
                style={{ width: 'auto', minWidth: 180 }}
              >
                <option value="all">Semua Kategori</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <button type="button" className="btn btn-primary" onClick={openCreateModal}>
              <Plus size={16} /> Tambah Pertanyaan
            </button>
          </div>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Pertanyaan</th>
                  <th>Kategori</th>
                  <th>Tipe</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredBank.map((q) => {
                  const cat = categoryMap.get(q.category_id);
                  return (
                    <tr key={q.id}>
                      <td style={{ maxWidth: 420, fontWeight: 500 }}>{q.question_text}</td>
                      <td>
                        <span className="pill pill-neutral">{cat?.name ?? '-'}</span>
                      </td>
                      <td>
                        <span className={`pill ${q.is_custom ? 'pill-purple' : 'pill-blue'}`}>
                          {q.is_custom ? 'Kustom' : 'Default'}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className={`toggle${q.is_active ? ' on' : ''}`}
                          onClick={() => handleToggleActive(q)}
                          aria-label="Aktifkan atau nonaktifkan pertanyaan"
                        >
                          <span className="toggle-thumb" />
                        </button>
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon btn-sm"
                          onClick={() => openEditModal(q)}
                          title="Edit pertanyaan"
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon btn-sm"
                          style={{ color: 'var(--color-danger-text)' }}
                          onClick={() => setDeleteTarget(q)}
                          title="Hapus pertanyaan"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredBank.length === 0 && (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: 32, color: 'var(--color-text-muted)' }}>
                      Tidak ada pertanyaan yang cocok dengan filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Riwayat Pertanyaan</h2>
              <p className="card-subtitle">Termasuk pertanyaan yang dijawab maupun dilewati</p>
            </div>
          </div>
          {history.length === 0 ? (
            <div className="empty-state">
              <p>Belum ada pertanyaan yang ditampilkan.</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Pertanyaan</th>
                    <th>Kategori</th>
                    <th>Status</th>
                    <th>Waktu</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((h) => (
                    <tr key={h.id}>
                      <td style={{ maxWidth: 420, fontWeight: 500 }}>{h.question_text_snapshot}</td>
                      <td><span className="pill pill-neutral">{h.category_name_snapshot}</span></td>
                      <td>
                        <span className={`pill ${h.status === 'answered' ? 'pill-green' : 'pill-amber'}`}>
                          {h.status === 'answered' ? 'Terjawab' : 'Dilewati'}
                        </span>
                      </td>
                      <td style={{ color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>
                        {formatDateTime(h.displayed_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingQ ? 'Edit Pertanyaan' : 'Tambah Pertanyaan Kustom'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setEditorOpen(false)}>
              Batal
            </button>
            <button type="button" className="btn btn-primary" onClick={handleSaveQuestion}>
              Simpan Pertanyaan
            </button>
          </>
        }
      >
        <div className="form-group">
          <label className="form-label" htmlFor="rq-cat-select">Kategori</label>
          <select
            id="rq-cat-select"
            className="select"
            value={formCatId}
            onChange={(e) => setFormCatId(e.target.value)}
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="rq-text-input">Teks Pertanyaan</label>
          <textarea
            id="rq-text-input"
            className="textarea"
            rows={4}
            placeholder="Tulis pertanyaan seru untuk tim Anda..."
            value={formText}
            onChange={(e) => setFormText(e.target.value)}
          />
        </div>
      </Modal>

      <Modal
        open={awardModalOpen}
        onClose={() => setAwardModalOpen(false)}
        title={`Beri Poin Challenge (+${settings.points.challengeCompletion})`}
        subtitle="Apresiasi anggota yang menjawab atau menyelesaikan tantangan dengan baik."
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setAwardModalOpen(false)}>
              Batal
            </button>
            <button type="button" className="btn btn-primary" onClick={handleAwardChallenge}>
              Tambahkan Poin
            </button>
          </>
        }
      >
        <div className="form-group">
          <label className="form-label" htmlFor="rq-award-member">Pilih Anggota Aktif</label>
          <select
            id="rq-award-member"
            className="select"
            value={awardMemberId}
            onChange={(e) => setAwardMemberId(e.target.value)}
          >
            {activeMembers.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Pertanyaan?"
        description="Pertanyaan ini akan dihapus permanen dari bank pertanyaan. Riwayat sebelumnya tetap aman."
        confirmLabel="Hapus"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
