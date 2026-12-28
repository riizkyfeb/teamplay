import type {
  AppSettings,
  GamePlayer,
  GameResult,
  GameSession,
  PointTransaction,
  Question,
  QuestionCategory,
  QuestionHistory,
  SpinHistory,
  TeamMember,
  WordPair,
} from '../types/models';
import { getInitials } from '../utils/sanitize';

export const DEFAULT_SETTINGS: AppSettings = {
  teamName: 'Tim Kreatif Nusantara',
  appName: 'TeamPlay',
  soundEnabled: true,
  soundVolume: 70,
  theme: 'light',
  language: 'id',
  timers: {
    randomQuestion: 60,
    werewolfNight: 45,
    werewolfDiscussion: 180,
    werewolfVoting: 30,
    undercoverClue: 30,
    undercoverVoting: 30,
  },
  defaultTieHandling: 'revote',
  points: {
    werewolfVillagerWin: 10,
    werewolfWerewolfWin: 10,
    undercoverCivilianWin: 10,
    undercoverUndercoverWin: 10,
    undercoverMrWhiteWin: 10,
    challengeCompletion: 5,
    mvp: 3,
    participation: 1,
  },
};

const daysAgo = (days: number, hoursOffset = 0): string => {
  const d = new Date(Date.now() - days * 86400000 - hoursOffset * 3600000);
  return d.toISOString();
};

export const SEED_CATEGORIES: QuestionCategory[] = [
  {
    id: 'cat-ice-breaking',
    name: 'Ice Breaking',
    description: 'Pertanyaan ringan pembuka suasana agar tim cepat akrab.',
    color: '#56B8F5',
    icon: 'Sparkles',
    is_active: true,
  },
  {
    id: 'cat-funny',
    name: 'Funny Questions',
    description: 'Pertanyaan kocak dan skenario absurd yang mengundang tawa.',
    color: '#FFC857',
    icon: 'Laugh',
    is_active: true,
  },
  {
    id: 'cat-personal',
    name: 'Personal',
    description: 'Cerita seru tentang hobi, kebiasaan, dan keseharian.',
    color: '#6C63FF',
    icon: 'Heart',
    is_active: true,
  },
  {
    id: 'cat-deep-talk',
    name: 'Deep Talk',
    description: 'Diskusi reflektif dan bermakna untuk mengenal nilai satu sama lain.',
    color: '#B854D8',
    icon: 'MessageCircleHeart',
    is_active: true,
  },
  {
    id: 'cat-work',
    name: 'Work & Career',
    description: 'Obrolan santai seputar pengalaman kerja, mimpi, dan kolaborasi.',
    color: '#35B779',
    icon: 'Briefcase',
    is_active: true,
  },
  {
    id: 'cat-challenge',
    name: 'Random Challenge',
    description: 'Tantangan kilat seru untuk memacu energi dan kekompakan tim.',
    color: '#F16B75',
    icon: 'Zap',
    is_active: true,
  },
];

const RAW_QUESTIONS: Array<{ cat: string; text: string }> = [
  // Ice Breaking
  { cat: 'cat-ice-breaking', text: 'Kalau hidupmu dijadikan judul film, kira-kira apa judul yang paling cocok?' },
  { cat: 'cat-ice-breaking', text: 'Makanan apa yang bisa kamu makan setiap hari selama seminggu tanpa bosan?' },
  { cat: 'cat-ice-breaking', text: 'Apa satu emoji yang paling menggambarkan suasana hatimu hari ini?' },
  { cat: 'cat-ice-breaking', text: 'Kalau bisa langsung pindah ke negara mana saja untuk liburan 1 bulan, mau ke mana?' },
  { cat: 'cat-ice-breaking', text: 'Pagi hari tim kopi, teh, matcha, atau cukup air putih?' },
  { cat: 'cat-ice-breaking', text: 'Lagu apa yang selalu otomatis bikin semangatmu naik saat diputar?' },
  { cat: 'cat-ice-breaking', text: 'Hal kecil apa yang selalu berhasil membuat harimu lebih baik?' },
  { cat: 'cat-ice-breaking', text: 'Kalau punya mesin waktu, lebih pilih ke masa lalu atau masa depan?' },
  { cat: 'cat-ice-breaking', text: 'Apa rekomendasi tontonan atau podcast favoritmu akhir-akhir ini?' },

  // Funny Questions
  { cat: 'cat-funny', text: 'Kalau hewan bisa bicara, hewan apa yang paling cerewet dan nyebelin?' },
  { cat: 'cat-funny', text: 'Apa hal paling konyol yang pernah kamu lakukan karena kurang fokus atau ngantuk?' },
  { cat: 'cat-funny', text: 'Jika kamu terdampar di pulau kosong dan hanya boleh bawa 3 barang aneh, apa saja?' },
  { cat: 'cat-funny', text: 'Kalau ada kompetisi olimpiade untuk hal sepele, cabang apa yang pasti kamu menangkan?' },
  { cat: 'cat-funny', text: 'Pernah nggak salah kirim chat ke grup yang salah? Ceritakan versi singkatnya!' },
  { cat: 'cat-funny', text: 'Menurutmu, mie instan paling enak dimakan pakai sendok, garpu, atau sumpit?' },
  { cat: 'cat-funny', text: 'Kalau tiba-tiba semua orang di kantor jadi karakter kartun, kamu jadi siapa?' },
  { cat: 'cat-funny', text: 'Apa kombinasi makanan aneh yang menurutmu enak tapi orang lain anggap absurd?' },
  { cat: 'cat-funny', text: 'Sebutkan satu alasan paling kreatif yang pernah kamu dengar untuk telat datang.' },

  // Personal
  { cat: 'cat-personal', text: 'Hobi apa yang paling kamu nikmati saat akhir pekan tanpa melihat jam?' },
  { cat: 'cat-personal', text: 'Apa kebiasaan unik yang mungkin belum diketahui anggota tim lainnya?' },
  { cat: 'cat-personal', text: 'Kapan terakhir kali kamu mencoba hal baru dan merasa bangga dengannya?' },
  { cat: 'cat-personal', text: 'Lebih suka suasana ramai di kota atau ketenangan di alam terbuka?' },
  { cat: 'cat-personal', text: 'Siapa tokoh fiksi atau nyata yang paling menginspirasimu sejak kecil?' },
  { cat: 'cat-personal', text: 'Barang apa di meja kerja atau tasmu yang punya cerita spesial?' },
  { cat: 'cat-personal', text: 'Skill apa di luar pekerjaan yang paling ingin kamu kuasai tahun ini?' },
  { cat: 'cat-personal', text: 'Apa kenangan masa kecil yang paling sering bikin kamu tersenyum sendiri?' },

  // Deep Talk
  { cat: 'cat-deep-talk', text: 'Nasihat terbaik apa yang pernah kamu terima dan masih kamu pegang sampai sekarang?' },
  { cat: 'cat-deep-talk', text: 'Apa makna "sukses" menurut versimu sendiri saat ini?' },
  { cat: 'cat-deep-talk', text: 'Momen apa dalam hidup yang paling mengubah caramu memandang masalah?' },
  { cat: 'cat-deep-talk', text: 'Apa satu hal yang paling kamu syukuri terjadi dalam 6 bulan terakhir?' },
  { cat: 'cat-deep-talk', text: 'Kapan kamu merasa paling dihargai saat bekerja atau berteman dengan seseorang?' },
  { cat: 'cat-deep-talk', text: 'Kalau bisa memberi pesan singkat untuk dirimu 5 tahun yang lalu, apa yang ingin kamu katakan?' },
  { cat: 'cat-deep-talk', text: 'Apa batasan sehat (boundary) terpenting yang kamu pelajari sebagai orang dewasa?' },
  { cat: 'cat-deep-talk', text: 'Nilai apa yang paling tidak bisa kamu kompromikan dalam sebuah tim?' },

  // Work & Career
  { cat: 'cat-work', text: 'Pekerjaan impian pertamamu waktu SD dulu apa, dan jauh nggak sama yang sekarang?' },
  { cat: 'cat-work', text: 'Lebih produktif bekerja di pagi buta, siang hari, atau tengah malam?' },
  { cat: 'cat-work', text: 'Apa aplikasi atau shortcut favorit yang paling menghemat waktumu saat bekerja?' },
  { cat: 'cat-work', text: 'Kalau boleh bertukar peran dengan satu divisi lain selama sehari, mau coba apa?' },
  { cat: 'cat-work', text: 'Jenis pujian atau feedback apa yang paling bikin kamu termotivasi?' },
  { cat: 'cat-work', text: 'Ceritakan satu pencapaian kecil di proyek terakhir yang bikin kamu lega banget.' },
  { cat: 'cat-work', text: 'Apa ritual favoritmu sebelum mulai fokus mengerjakan tugas berat?' },
  { cat: 'cat-work', text: 'Kalau kantor punya satu fasilitas impian bebas biaya, kamu ingin tambah apa?' },

  // Random Challenge
  { cat: 'cat-challenge', text: 'Tantangan 15 detik: Sebutkan 5 benda berwarna biru yang ada di sekitar ruangan ini!' },
  { cat: 'cat-challenge', text: 'Tunjukkan ekspresi wajah paling kaget saat mendengar meeting mendadak!' },
  { cat: 'cat-challenge', text: 'Promosikan botol minum atau pulpen di dekatmu seperti presenter iklan TV selama 20 detik!' },
  { cat: 'cat-challenge', text: 'Ceritakan aktivitasmu sejak bangun tidur tadi hanya menggunakan 5 kata!' },
  { cat: 'cat-challenge', text: 'Beri satu pujian tulus untuk anggota tim yang duduk di sebelah kanan atau namamu berikutnya!' },
  { cat: 'cat-challenge', text: 'Tiru satu suara efek terkenal (notifikasi HP, klakson, atau bel) seakurat mungkin!' },
  { cat: 'cat-challenge', text: 'Tanpa melihat galeri, sebutkan foto terakhir yang kamu ambil di ponselmu.' },
  { cat: 'cat-challenge', text: 'Buat satu pantun spontan 2 baris tentang semangat tim hari ini!' },
];

export const SEED_QUESTIONS: Question[] = RAW_QUESTIONS.map((q, idx) => ({
  id: `q-seed-${String(idx + 1).padStart(3, '0')}`,
  category_id: q.cat,
  question_text: q.text,
  is_active: true,
  is_custom: false,
  created_at: daysAgo(45),
}));

const RAW_WORD_PAIRS: Array<[string, string, string]> = [
  ['Kopi', 'Teh', 'Minuman'],
  ['Nasi Goreng', 'Mie Goreng', 'Makanan'],
  ['Pantai', 'Gunung', 'Tempat'],
  ['Kucing', 'Anjing', 'Hewan'],
  ['Spotify', 'YouTube Music', 'Aplikasi'],
  ['Gojek', 'Grab', 'Transportasi'],
  ['Sate Ayam', 'Bakso', 'Makanan'],
  ['Bioskop', 'Konser', 'Hiburan'],
  ['Gitar', 'Piano', 'Musik'],
  ['Laptop', 'Tablet', 'Teknologi'],
  ['Sepak Bola', 'Futsal', 'Olahraga'],
  ['Hujan', 'Angin', 'Cuaca'],
  ['Kaos', 'Kemeja', 'Fashion'],
  ['Cokelat', 'Vanila', 'Rasa'],
  ['Martabak Manis', 'Donat', 'Makanan'],
  ['WhatsApp', 'Telegram', 'Aplikasi'],
  ['Es Krim', 'Yoghurt', 'Dessert'],
  ['Kereta Api', 'Pesawat', 'Transportasi'],
  ['Kamera', 'Ponsel', 'Teknologi'],
  ['Soto', 'Rawon', 'Makanan'],
  ['Pulpen', 'Pensil', 'Alat Tulis'],
  ['Bantal', 'Guling', 'Rumah'],
  ['Pizza', 'Burger', 'Makanan'],
  ['Netflix', 'Disney+', 'Hiburan'],
];

export const SEED_WORD_PAIRS: WordPair[] = RAW_WORD_PAIRS.map(([civ, und, category], idx) => ({
  id: `wp-seed-${String(idx + 1).padStart(3, '0')}`,
  civilian_word: civ,
  undercover_word: und,
  category,
  is_active: true,
}));

const RAW_MEMBERS: Array<{
  id: string;
  name: string;
  role: string;
  color: string;
  status: 'active' | 'inactive';
  joinedDaysAgo: number;
}> = [
  { id: 'mem-1', name: 'Nadia Putri', role: 'Product Designer', color: '#4B7CF5', status: 'active', joinedDaysAgo: 62 },
  { id: 'mem-2', name: 'Dimas Pratama', role: 'Frontend Engineer', color: '#0E9EA8', status: 'active', joinedDaysAgo: 60 },
  { id: 'mem-3', name: 'Sari Dewi', role: 'UX Researcher', color: '#B854D8', status: 'active', joinedDaysAgo: 58 },
  { id: 'mem-4', name: 'Budi Santoso', role: 'Backend Engineer', color: '#199E67', status: 'active', joinedDaysAgo: 55 },
  { id: 'mem-5', name: 'Raka Wijaya', role: 'Marketing Lead', color: '#E07A22', status: 'active', joinedDaysAgo: 52 },
  { id: 'mem-6', name: 'Aulia Rahman', role: 'Data Analyst', color: '#6C63FF', status: 'active', joinedDaysAgo: 49 },
  { id: 'mem-7', name: 'Citra Lestari', role: 'Content Strategist', color: '#E85278', status: 'active', joinedDaysAgo: 44 },
  { id: 'mem-8', name: 'Fajar Nugroho', role: 'QA Engineer', color: '#56B8F5', status: 'active', joinedDaysAgo: 38 },
  { id: 'mem-9', name: 'Tari Kusuma', role: 'Operations', color: '#3A5BA0', status: 'active', joinedDaysAgo: 18 },
  { id: 'mem-10', name: 'Reza Firmansyah', role: 'UI Engineer', color: '#D94B57', status: 'active', joinedDaysAgo: 11 },
  { id: 'mem-11', name: 'Intan Permata', role: 'Visual Designer', color: '#0E9EA8', status: 'active', joinedDaysAgo: 5 },
  { id: 'mem-12', name: 'Gilang Ramadhan', role: 'Alumni Magang', color: '#7D87A3', status: 'inactive', joinedDaysAgo: 70 },
];

export const SEED_MEMBERS: TeamMember[] = RAW_MEMBERS.map((m) => ({
  id: m.id,
  name: m.name,
  role_title: m.role,
  avatar_color: m.color,
  avatar_initials: getInitials(m.name),
  status: m.status,
  created_at: daysAgo(m.joinedDaysAgo),
  updated_at: daysAgo(Math.max(1, Math.floor(m.joinedDaysAgo / 4))),
}));

const memberById = (id: string) => SEED_MEMBERS.find((m) => m.id === id)!;

export const SEED_SESSIONS: GameSession[] = [
  {
    id: 'sess-ww-1',
    game_type: 'werewolf',
    status: 'FINISHED',
    started_at: daysAgo(38, 2),
    completed_at: daysAgo(38, 1),
    winner: 'villager',
    configuration: {
      werewolfCount: 2,
      seerEnabled: true,
      doctorEnabled: true,
      nightDuration: 45,
      discussionDuration: 180,
      votingDuration: 30,
      tieHandling: 'revote',
      allowSelfProtect: true,
    },
    runtime_state: { phase: 'FINISHED', round: 3, revealIndex: 0, revealVisible: false, turnIndex: 0, eliminationHistory: [], pointsAwarded: true },
  },
  {
    id: 'sess-uc-1',
    game_type: 'undercover',
    status: 'FINISHED',
    started_at: daysAgo(29, 2),
    completed_at: daysAgo(29, 1),
    winner: 'undercover',
    configuration: {
      undercoverCount: 1,
      mrWhiteCount: 1,
      wordPairId: 'wp-seed-001',
      civilianWord: 'Kopi',
      undercoverWord: 'Teh',
      clueDuration: 30,
      discussionDuration: 120,
      votingDuration: 30,
      tieHandling: 'revote',
      mrWhiteNeverFirst: true,
    },
    runtime_state: { phase: 'FINISHED', round: 2, revealIndex: 0, revealVisible: false, turnIndex: 0, eliminationHistory: [], pointsAwarded: true },
  },
  {
    id: 'sess-ww-2',
    game_type: 'werewolf',
    status: 'FINISHED',
    started_at: daysAgo(20, 3),
    completed_at: daysAgo(20, 2),
    winner: 'werewolf',
    configuration: {
      werewolfCount: 2,
      seerEnabled: true,
      doctorEnabled: true,
      nightDuration: 45,
      discussionDuration: 180,
      votingDuration: 30,
      tieHandling: 'revote',
      allowSelfProtect: true,
    },
    runtime_state: { phase: 'FINISHED', round: 3, revealIndex: 0, revealVisible: false, turnIndex: 0, eliminationHistory: [], pointsAwarded: true },
  },
  {
    id: 'sess-uc-2',
    game_type: 'undercover',
    status: 'FINISHED',
    started_at: daysAgo(12, 2),
    completed_at: daysAgo(12, 1),
    winner: 'civilian',
    configuration: {
      undercoverCount: 2,
      mrWhiteCount: 1,
      wordPairId: 'wp-seed-003',
      civilianWord: 'Pantai',
      undercoverWord: 'Gunung',
      clueDuration: 30,
      discussionDuration: 120,
      votingDuration: 30,
      tieHandling: 'revote',
      mrWhiteNeverFirst: true,
    },
    runtime_state: { phase: 'FINISHED', round: 3, revealIndex: 0, revealVisible: false, turnIndex: 0, eliminationHistory: [], pointsAwarded: true },
  },
  {
    id: 'sess-ww-3',
    game_type: 'werewolf',
    status: 'FINISHED',
    started_at: daysAgo(5, 2),
    completed_at: daysAgo(5, 1),
    winner: 'villager',
    configuration: {
      werewolfCount: 2,
      seerEnabled: true,
      doctorEnabled: true,
      nightDuration: 45,
      discussionDuration: 180,
      votingDuration: 30,
      tieHandling: 'revote',
      allowSelfProtect: true,
    },
    runtime_state: { phase: 'FINISHED', round: 2, revealIndex: 0, revealVisible: false, turnIndex: 0, eliminationHistory: [], pointsAwarded: true },
  },
  {
    id: 'sess-uc-3',
    game_type: 'undercover',
    status: 'FINISHED',
    started_at: daysAgo(2, 1),
    completed_at: daysAgo(2, 0),
    winner: 'mr_white',
    configuration: {
      undercoverCount: 1,
      mrWhiteCount: 1,
      wordPairId: 'wp-seed-005',
      civilianWord: 'Spotify',
      undercoverWord: 'YouTube Music',
      clueDuration: 30,
      discussionDuration: 120,
      votingDuration: 30,
      tieHandling: 'revote',
      mrWhiteNeverFirst: true,
    },
    runtime_state: { phase: 'FINISHED', round: 2, revealIndex: 0, revealVisible: false, turnIndex: 0, eliminationHistory: [], pointsAwarded: true },
  },
];

const mkPlayer = (
  sessionId: string,
  memberId: string,
  role: GamePlayer['role'],
  isAlive: boolean,
  turnOrder: number,
  secretWord?: string | null
): GamePlayer => {
  const m = memberById(memberId);
  return {
    id: `gp-${sessionId}-${memberId}`,
    session_id: sessionId,
    member_id: memberId,
    member_name_snapshot: m.name,
    avatar_color_snapshot: m.avatar_color,
    avatar_initials_snapshot: m.avatar_initials,
    role,
    secret_word: secretWord ?? null,
    is_alive: isAlive,
    turn_order: turnOrder,
  };
};

export const SEED_GAME_PLAYERS: GamePlayer[] = [
  // sess-ww-1 (villager win)
  mkPlayer('sess-ww-1', 'mem-1', 'seer', true, 1),
  mkPlayer('sess-ww-1', 'mem-2', 'doctor', true, 2),
  mkPlayer('sess-ww-1', 'mem-3', 'villager', true, 3),
  mkPlayer('sess-ww-1', 'mem-4', 'villager', false, 4),
  mkPlayer('sess-ww-1', 'mem-5', 'werewolf', false, 5),
  mkPlayer('sess-ww-1', 'mem-6', 'werewolf', false, 6),
  mkPlayer('sess-ww-1', 'mem-7', 'villager', true, 7),
  // sess-uc-1 (undercover win)
  mkPlayer('sess-uc-1', 'mem-1', 'civilian', true, 1, 'Kopi'),
  mkPlayer('sess-uc-1', 'mem-2', 'undercover', true, 2, 'Teh'),
  mkPlayer('sess-uc-1', 'mem-3', 'civilian', false, 3, 'Kopi'),
  mkPlayer('sess-uc-1', 'mem-4', 'civilian', false, 4, 'Kopi'),
  mkPlayer('sess-uc-1', 'mem-5', 'mr_white', false, 5, null),
  mkPlayer('sess-uc-1', 'mem-6', 'civilian', true, 6, 'Kopi'),
  // sess-ww-2 (werewolf win)
  mkPlayer('sess-ww-2', 'mem-1', 'werewolf', true, 1),
  mkPlayer('sess-ww-2', 'mem-2', 'villager', false, 2),
  mkPlayer('sess-ww-2', 'mem-3', 'werewolf', true, 3),
  mkPlayer('sess-ww-2', 'mem-4', 'seer', false, 4),
  mkPlayer('sess-ww-2', 'mem-5', 'doctor', true, 5),
  mkPlayer('sess-ww-2', 'mem-7', 'villager', false, 6),
  mkPlayer('sess-ww-2', 'mem-8', 'villager', true, 7),
  // sess-uc-2 (civilian win)
  mkPlayer('sess-uc-2', 'mem-1', 'civilian', true, 1, 'Pantai'),
  mkPlayer('sess-uc-2', 'mem-2', 'civilian', true, 2, 'Pantai'),
  mkPlayer('sess-uc-2', 'mem-3', 'civilian', true, 3, 'Pantai'),
  mkPlayer('sess-uc-2', 'mem-4', 'civilian', true, 4, 'Pantai'),
  mkPlayer('sess-uc-2', 'mem-5', 'undercover', false, 5, 'Gunung'),
  mkPlayer('sess-uc-2', 'mem-6', 'undercover', false, 6, 'Gunung'),
  mkPlayer('sess-uc-2', 'mem-7', 'mr_white', false, 7, null),
  mkPlayer('sess-uc-2', 'mem-8', 'civilian', true, 8, 'Pantai'),
  // sess-ww-3 (villager win)
  mkPlayer('sess-ww-3', 'mem-1', 'doctor', true, 1),
  mkPlayer('sess-ww-3', 'mem-2', 'seer', true, 2),
  mkPlayer('sess-ww-3', 'mem-3', 'villager', true, 3),
  mkPlayer('sess-ww-3', 'mem-4', 'villager', true, 4),
  mkPlayer('sess-ww-3', 'mem-6', 'villager', true, 5),
  mkPlayer('sess-ww-3', 'mem-8', 'werewolf', false, 6),
  mkPlayer('sess-ww-3', 'mem-9', 'werewolf', false, 7),
  mkPlayer('sess-ww-3', 'mem-10', 'villager', false, 8),
  // sess-uc-3 (mr_white win)
  mkPlayer('sess-uc-3', 'mem-1', 'civilian', true, 1, 'Spotify'),
  mkPlayer('sess-uc-3', 'mem-3', 'civilian', true, 2, 'Spotify'),
  mkPlayer('sess-uc-3', 'mem-4', 'mr_white', false, 3, null),
  mkPlayer('sess-uc-3', 'mem-5', 'undercover', true, 4, 'YouTube Music'),
  mkPlayer('sess-uc-3', 'mem-9', 'civilian', true, 5, 'Spotify'),
  mkPlayer('sess-uc-3', 'mem-10', 'civilian', true, 6, 'Spotify'),
  mkPlayer('sess-uc-3', 'mem-11', 'civilian', true, 7, 'Spotify'),
];

export const SEED_GAME_RESULTS: GameResult[] = [
  {
    id: 'res-ww-1',
    session_id: 'sess-ww-1',
    game_type: 'werewolf',
    winner: 'villager',
    winner_label: 'Tim Villager',
    result_summary: 'Seluruh Werewolf berhasil diidentifikasi dalam 3 ronde diskusi.',
    participant_count: 7,
    duration_seconds: 1260,
    completed_at: daysAgo(38, 1),
  },
  {
    id: 'res-uc-1',
    session_id: 'sess-uc-1',
    game_type: 'undercover',
    winner: 'undercover',
    winner_label: 'Undercover',
    result_summary: 'Undercover berhasil menyamar hingga ronde terakhir dengan sangat rapi.',
    participant_count: 6,
    duration_seconds: 840,
    completed_at: daysAgo(29, 1),
  },
  {
    id: 'res-ww-2',
    session_id: 'sess-ww-2',
    game_type: 'werewolf',
    winner: 'werewolf',
    winner_label: 'Tim Werewolf',
    result_summary: 'Werewolf berhasil menyamakan jumlah dengan pemain non-Werewolf.',
    participant_count: 7,
    duration_seconds: 1420,
    completed_at: daysAgo(20, 2),
  },
  {
    id: 'res-uc-2',
    session_id: 'sess-uc-2',
    game_type: 'undercover',
    winner: 'civilian',
    winner_label: 'Tim Civilian',
    result_summary: 'Seluruh penyusup terungkap dalam sesi voting ronde ke-3.',
    participant_count: 8,
    duration_seconds: 960,
    completed_at: daysAgo(12, 1),
  },
  {
    id: 'res-ww-3',
    session_id: 'sess-ww-3',
    game_type: 'werewolf',
    winner: 'villager',
    winner_label: 'Tim Villager',
    result_summary: 'Kolaborasi Seer dan Doctor menyelamatkan desa dalam 2 ronde.',
    participant_count: 8,
    duration_seconds: 1080,
    completed_at: daysAgo(5, 1),
  },
  {
    id: 'res-uc-3',
    session_id: 'sess-uc-3',
    game_type: 'undercover',
    winner: 'mr_white',
    winner_label: 'Mr. White',
    result_summary: 'Mr. White berhasil menebak kata rahasia Civilian tepat saat tereliminasi!',
    participant_count: 7,
    duration_seconds: 780,
    completed_at: daysAgo(2, 0),
  },
];

// Build point transactions consistent with game sessions + a few bonuses
const buildSeedTransactions = (): PointTransaction[] => {
  const tx: PointTransaction[] = [];
  let seq = 1;
  const add = (
    memberId: string,
    sessionId: string | null,
    amount: number,
    type: PointTransaction['transaction_type'],
    reason: string,
    createdAt: string
  ) => {
    const m = memberById(memberId);
    tx.push({
      id: `pt-seed-${String(seq++).padStart(4, '0')}`,
      member_id: memberId,
      member_name_snapshot: m.name,
      session_id: sessionId,
      amount,
      transaction_type: type,
      reason,
      created_at: createdAt,
    });
  };

  for (const s of SEED_SESSIONS) {
    const players = SEED_GAME_PLAYERS.filter((p) => p.session_id === s.id);
    const ts = s.completed_at ?? s.started_at;
    for (const p of players) {
      add(p.member_id, s.id, 1, 'auto_participation', `Partisipasi ${s.game_type === 'werewolf' ? 'Werewolf' : 'Undercover'}`, ts);
      const won =
        (s.game_type === 'werewolf' && s.winner === 'villager' && p.role !== 'werewolf') ||
        (s.game_type === 'werewolf' && s.winner === 'werewolf' && p.role === 'werewolf') ||
        (s.game_type === 'undercover' && s.winner === p.role);
      if (won) {
        add(
          p.member_id,
          s.id,
          10,
          'auto_win',
          `Menang ${s.game_type === 'werewolf' ? 'Werewolf' : 'Undercover'} (${p.role.replace('_', ' ')})`,
          ts
        );
      }
    }
  }

  // Fun bonuses & MVPs
  add('mem-1', 'sess-ww-3', 3, 'mvp', 'MVP Penyelamat Terbaik (Doctor)', daysAgo(5, 0));
  add('mem-3', 'sess-uc-2', 3, 'mvp', 'MVP Petunjuk Paling Tajam', daysAgo(12, 0));
  add('mem-2', null, 5, 'challenge', 'Menuntaskan Random Challenge pantun spontan', daysAgo(4, 3));
  add('mem-5', null, 5, 'challenge', 'Juara improvisasi iklan pulpen 20 detik', daysAgo(3, 5));
  add('mem-4', 'sess-uc-3', 3, 'mvp', 'MVP Tebakan Akhir Mr. White', daysAgo(2, 0));
  add('mem-6', null, 5, 'challenge', 'Challenge Ice Breaking tersingkat', daysAgo(1, 6));
  add('mem-7', null, 5, 'challenge', 'Menjawab tantangan ekspresi terbaik', daysAgo(1, 2));
  add('mem-9', null, 5, 'challenge', 'Bonus keaktifan sesi pagi', daysAgo(0, 4));
  return tx;
};

export const SEED_POINT_TRANSACTIONS: PointTransaction[] = buildSeedTransactions();

export const SEED_SPIN_HISTORY: SpinHistory[] = [
  { id: 'sp-1', participant_name: 'Raka Wijaya', session_id: 'spin-seed-1', mode: 'single', selected_at: daysAgo(15, 3) },
  { id: 'sp-2', participant_name: 'Citra Lestari', session_id: 'spin-seed-1', mode: 'single', selected_at: daysAgo(10, 4) },
  { id: 'sp-3', participant_name: 'Dimas Pratama', session_id: 'spin-seed-2', mode: 'multiple', selected_at: daysAgo(6, 2) },
  { id: 'sp-4', participant_name: 'Sari Dewi', session_id: 'spin-seed-2', mode: 'multiple', selected_at: daysAgo(6, 2) },
  { id: 'sp-5', participant_name: 'Nadia Putri', session_id: 'spin-seed-3', mode: 'single', selected_at: daysAgo(1, 4) },
];

export const SEED_QUESTION_HISTORY: QuestionHistory[] = [
  {
    id: 'qh-1',
    question_id: 'q-seed-001',
    question_text_snapshot: SEED_QUESTIONS[0].question_text,
    category_name_snapshot: 'Ice Breaking',
    displayed_at: daysAgo(14, 2),
    status: 'answered',
    cycle_id: 'cycle-seed',
  },
  {
    id: 'qh-2',
    question_id: 'q-seed-010',
    question_text_snapshot: SEED_QUESTIONS[9].question_text,
    category_name_snapshot: 'Funny Questions',
    displayed_at: daysAgo(8, 3),
    status: 'answered',
    cycle_id: 'cycle-seed',
  },
  {
    id: 'qh-3',
    question_id: 'q-seed-028',
    question_text_snapshot: SEED_QUESTIONS[27].question_text,
    category_name_snapshot: 'Deep Talk',
    displayed_at: daysAgo(4, 1),
    status: 'answered',
    cycle_id: 'cycle-seed',
  },
  {
    id: 'qh-4',
    question_id: 'q-seed-045',
    question_text_snapshot: SEED_QUESTIONS[44].question_text,
    category_name_snapshot: 'Random Challenge',
    displayed_at: daysAgo(1, 3),
    status: 'answered',
    cycle_id: 'cycle-seed',
  },
  {
    id: 'qh-5',
    question_id: 'q-seed-019',
    question_text_snapshot: SEED_QUESTIONS[18].question_text,
    category_name_snapshot: 'Personal',
    displayed_at: daysAgo(0, 5),
    status: 'skipped',
    cycle_id: 'cycle-seed',
  },
];
