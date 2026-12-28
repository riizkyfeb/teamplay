import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Edit3, Plus, Search, Trash2, Upload, UserCheck, UserMinus, Users } from 'lucide-react';
import { db } from '../db/database';
import { useLeaderboard } from '../hooks/useLeaderboard';
import { useAppStore } from '../store/useAppStore';
import type { TeamMember } from '../types/models';
import { generateUUID } from '../utils/random';
import { AVATAR_PALETTE, formatDateShort, getInitials, pickAvatarColor, sanitizeText } from '../utils/sanitize';
import { Avatar } from '../components/ui/Avatar';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

export function TeamMembersPage() {
  const pushToast = useAppStore((s) => s.pushToast);
  const members = useLiveQuery(() => db.team_members.orderBy('created_at').reverse().toArray(), []) ?? [];
  const leaderboard = useLeaderboard('all');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<TeamMember | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [roleInput, setRoleInput] = useState('');
  const [colorInput, setColorInput] = useState(AVATAR_PALETTE[0]);

  const [importOpen, setImportOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<TeamMember | null>(null);

  const statsMap = useMemo(
    () => new Map(leaderboard.map((l) => [l.memberId, l])),
    [leaderboard]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (q && !m.name.toLowerCase().includes(q) && !(m.role_title ?? '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [members, search, statusFilter]);

  const openAdd = () => {
    setEditing(null);
    setNameInput('');
    setRoleInput('');
    setColorInput(pickAvatarColor(members.length));
    setEditorOpen(true);
  };

  const openEdit = (m: TeamMember) => {
    setEditing(m);
    setNameInput(m.name);
    setRoleInput(m.role_title ?? '');
    setColorInput(m.avatar_color);
    setEditorOpen(true);
  };

  const handleSave = async () => {
    const cleanName = sanitizeText(nameInput, 60);
    if (!cleanName) {
      pushToast({ type: 'error', title: 'Nama anggota wajib diisi' });
      return;
    }
    const cleanRole = sanitizeText(roleInput, 50);
    const now = new Date().toISOString();

    if (editing) {
      await db.team_members.update(editing.id, {
        name: cleanName,
        role_title: cleanRole || undefined,
        avatar_color: colorInput,
        avatar_initials: getInitials(cleanName),
        updated_at: now,
      });
      pushToast({ type: 'success', title: 'Data anggota diperbarui' });
    } else {
      await db.team_members.add({
        id: generateUUID(),
        name: cleanName,
        role_title: cleanRole || undefined,
        avatar_color: colorInput,
        avatar_initials: getInitials(cleanName),
        status: 'active',
        created_at: now,
        updated_at: now,
      });
      pushToast({ type: 'success', title: `${cleanName} ditambahkan ke tim!` });
    }
    setEditorOpen(false);
  };

  const handleToggleStatus = async (m: TeamMember) => {
    const next = m.status === 'active' ? 'inactive' : 'active';
    await db.team_members.update(m.id, { status: next, updated_at: new Date().toISOString() });
    pushToast({
      type: 'info',
      title: `${m.name} kini ${next === 'active' ? 'Aktif' : 'Nonaktif'}`,
      description: next === 'inactive' ? 'Riwayat permainan tetap aman, namun tidak bisa dipilih di game baru.' : undefined,
    });
  };

  const handleBulkImport = async () => {
    const rawNames = bulkText
      .split(/[\n,;]+/)
      .map((s) => sanitizeText(s, 60))
      .filter(Boolean);
    if (rawNames.length === 0) {
      pushToast({ type: 'error', title: 'Masukkan minimal satu nama' });
      return;
    }
    const existingLower = new Set(members.map((m) => m.name.toLowerCase()));
    const now = new Date().toISOString();
    const toAdd: TeamMember[] = [];
    for (const nm of rawNames) {
      if (existingLower.has(nm.toLowerCase())) continue;
      existingLower.add(nm.toLowerCase());
      toAdd.push({
        id: generateUUID(),
        name: nm,
        avatar_color: pickAvatarColor(nm + toAdd.length),
        avatar_initials: getInitials(nm),
        status: 'active',
        created_at: now,
        updated_at: now,
      });
    }
    if (toAdd.length > 0) {
      await db.team_members.bulkAdd(toAdd);
    }
    setBulkText('');
    setImportOpen(false);
    pushToast({
      type: 'success',
      title: `${toAdd.length} anggota baru berhasil diimpor`,
      description: rawNames.length > toAdd.length ? `${rawNames.length - toAdd.length} nama duplikat dilewati.` : undefined,
    });
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await db.team_members.delete(deleteTarget.id);
    setDeleteTarget(null);
    pushToast({
      type: 'success',
      title: 'Anggota dihapus',
      description: 'Referensi riwayat permainan & transaksi poin tetap tersimpan aman.',
    });
  };

  const activeCount = members.filter((m) => m.status === 'active').length;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Team Members</h1>
          <p className="page-subtitle">
            {activeCount} anggota aktif dari {members.length} total · Digunakan di seluruh game & leaderboard
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={() => setImportOpen(true)}>
            <Upload size={15} /> Impor Massal
          </button>
          <button type="button" id="add-member-btn" className="btn btn-primary" onClick={openAdd}>
            <Plus size={16} /> Tambah Anggota
          </button>
        </div>
      </div>

      <div className="card">
        <div className="card-header" style={{ flexWrap: 'wrap', gap: 12 }}>
          <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: 340 }}>
            <Search
              size={15}
              color="var(--color-text-muted)"
              style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }}
            />
            <input
              type="text"
              className="input"
              placeholder="Cari nama atau posisi..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ paddingLeft: 36 }}
            />
          </div>

          <div className="segmented">
            {(
              [
                ['all', `Semua (${members.length})`],
                ['active', `Aktif (${activeCount})`],
                ['inactive', `Nonaktif (${members.length - activeCount})`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={`segmented-btn${statusFilter === k ? ' active' : ''}`}
                onClick={() => setStatusFilter(k)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="empty-state">
            <span className="empty-icon"><Users size={24} /></span>
            <strong>Tidak ada anggota ditemukan</strong>
            <p style={{ fontSize: 13 }}>Coba ubah filter pencarian atau tambahkan anggota baru.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Anggota</th>
                  <th>Status</th>
                  <th>Poin</th>
                  <th>Menang</th>
                  <th>Bergabung</th>
                  <th style={{ textAlign: 'right' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((m) => {
                  const st = statsMap.get(m.id);
                  return (
                    <tr key={m.id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                          <Avatar initials={m.avatar_initials} color={m.avatar_color} size={36} />
                          <div>
                            <div style={{ fontWeight: 700, fontSize: 13.5 }}>{m.name}</div>
                            <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                              {m.role_title || 'Anggota Tim'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={`pill ${m.status === 'active' ? 'pill-green' : 'pill-neutral'}`}>
                          {m.status === 'active' ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="tabular" style={{ fontWeight: 700, color: 'var(--color-primary-strong)' }}>
                        {st?.totalPoints ?? 0} pt
                      </td>
                      <td className="tabular">{st?.totalWins ?? 0}×</td>
                      <td style={{ color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>
                        {formatDateShort(m.created_at)}
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon btn-sm"
                          onClick={() => handleToggleStatus(m)}
                          title={m.status === 'active' ? 'Nonaktifkan' : 'Aktifkan'}
                        >
                          {m.status === 'active' ? <UserMinus size={15} /> : <UserCheck size={15} color="var(--color-success)" />}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon btn-sm"
                          onClick={() => openEdit(m)}
                          title="Edit anggota"
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon btn-sm"
                          style={{ color: 'var(--color-danger-text)' }}
                          onClick={() => setDeleteTarget(m)}
                          title="Hapus anggota"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editing ? 'Edit Anggota' : 'Tambah Anggota Baru'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setEditorOpen(false)}>Batal</button>
            <button type="button" className="btn btn-primary" onClick={handleSave}>Simpan</button>
          </>
        }
      >
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 4 }}>
          <Avatar initials={getInitials(nameInput || 'TP')} color={colorInput} size={60} ring />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="member-name-input">Nama Lengkap *</label>
          <input
            id="member-name-input"
            className="input"
            placeholder="Contoh: Dina Rahmawati"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            autoFocus
          />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="member-role-input">Divisi / Peran (Opsional)</label>
          <input
            id="member-role-input"
            className="input"
            placeholder="Contoh: Product Manager"
            value={roleInput}
            onChange={(e) => setRoleInput(e.target.value)}
          />
        </div>
        <div className="form-group">
          <label className="form-label">Warna Avatar</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {AVATAR_PALETTE.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColorInput(c)}
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: '50%',
                  border: colorInput === c ? '3px solid var(--color-text)' : '2px solid #fff',
                  backgroundColor: c,
                  boxShadow: '0 2px 6px rgba(0,0,0,0.12)',
                }}
                aria-label={`Pilih warna ${c}`}
              />
            ))}
          </div>
        </div>
      </Modal>

      {/* Bulk Import Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Impor Daftar Anggota"
        subtitle="Pisahkan nama dengan baris baru atau koma. Nama duplikat akan dilewati otomatis."
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setImportOpen(false)}>Batal</button>
            <button type="button" className="btn btn-primary" onClick={handleBulkImport}>Impor Sekarang</button>
          </>
        }
      >
        <div className="form-group">
          <label className="form-label" htmlFor="bulk-import-input">Daftar Nama</label>
          <textarea
            id="bulk-import-input"
            className="textarea"
            rows={6}
            placeholder={'Andi Saputra\nBella Kartika\nCandra Gunawan'}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Hapus ${deleteTarget?.name}?`}
        description="Anggota akan dihapus dari daftar aktif. Untuk menjaga keutuhan riwayat permainan & leaderboard, nama anggota tetap tersimpan pada transaksi lama."
        confirmLabel="Hapus Anggota"
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
