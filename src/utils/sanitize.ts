const AVATAR_PALETTE = [
  '#4B7CF5', // Cobalt blue
  '#0E9EA8', // Teal
  '#B854D8', // Orchid
  '#199E67', // Emerald
  '#E07A22', // Amber orange
  '#6C63FF', // Primary indigo
  '#E85278', // Rose
  '#56B8F5', // Sky blue
  '#3A5BA0', // Slate blue
  '#D94B57', // Coral red
];

export function pickAvatarColor(seed: string | number): string {
  if (typeof seed === 'number') {
    return AVATAR_PALETTE[Math.abs(seed) % AVATAR_PALETTE.length];
  }
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

export { AVATAR_PALETTE };

export function sanitizeText(value: string, maxLength = 300): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

export function normalizeAnswer(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\u00c0-\u024f\s]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getInitials(name: string): string {
  const clean = sanitizeText(name, 80);
  if (!clean) return 'TP';
  const parts = clean.split(' ');
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function formatDurationWords(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} dtk`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return rem > 0 ? `${m} mnt ${rem} dtk` : `${m} mnt`;
}

export function formatDateShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatRelativeTime(iso: string): string {
  const now = Date.now();
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '-';
  const diffSec = Math.round((now - ts) / 1000);
  if (diffSec < 60) return 'Baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return 'Kemarin';
  if (diffDay < 7) return `${diffDay} hari lalu`;
  return formatDateShort(iso);
}

export function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 11) return 'Selamat pagi';
  if (h < 15) return 'Selamat siang';
  if (h < 18) return 'Selamat sore';
  return 'Selamat malam';
}
