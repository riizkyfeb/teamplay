import { AlertCircle, CheckCircle2, Info, X, AlertTriangle } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';

export function ToastContainer() {
  const toasts = useAppStore((s) => s.toasts);
  const removeToast = useAppStore((s) => s.removeToast);

  if (toasts.length === 0) return null;

  return (
    <div className="toast-container" aria-live="polite">
      {toasts.map((t) => {
        const iconMap = {
          success: <CheckCircle2 size={18} color="var(--color-success)" />,
          error: <AlertCircle size={18} color="var(--color-danger)" />,
          warning: <AlertTriangle size={18} color="#d98a00" />,
          info: <Info size={18} color="var(--color-primary)" />,
        };
        return (
          <div key={t.id} className="toast" role="status">
            <span style={{ flexShrink: 0, marginTop: 1 }}>{iconMap[t.type]}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="toast-title">{t.title}</div>
              {t.description && <div className="toast-desc">{t.description}</div>}
            </div>
            <button
              type="button"
              onClick={() => removeToast(t.id)}
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--color-text-muted)',
                padding: 2,
              }}
              aria-label="Tutup notifikasi"
            >
              <X size={15} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
