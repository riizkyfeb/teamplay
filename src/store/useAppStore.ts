import { create } from 'zustand';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  type: ToastType;
}

interface AppUIState {
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;
  gameFullscreen: boolean;
  setGameFullscreen: (fs: boolean) => void;
  quickStartOpen: boolean;
  setQuickStartOpen: (open: boolean) => void;
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  removeToast: (id: string) => void;
}

let toastSeq = 1;

export const useAppStore = create<AppUIState>((set) => ({
  searchOpen: false,
  setSearchOpen: (open) => set({ searchOpen: open }),
  mobileMenuOpen: false,
  setMobileMenuOpen: (open) => set({ mobileMenuOpen: open }),
  gameFullscreen: false,
  setGameFullscreen: (fs) => set({ gameFullscreen: fs }),
  quickStartOpen: false,
  setQuickStartOpen: (open) => set({ quickStartOpen: open }),
  toasts: [],
  pushToast: (toast) => {
    const id = `toast-${Date.now()}-${toastSeq++}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...toast, id }] }));
    window.setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 3600);
  },
  removeToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
