import { Minus, Pause, Play, Plus, RotateCcw, Timer } from 'lucide-react';
import type { GameTimerControls } from '../../hooks/useGameTimer';
import { formatDuration } from '../../utils/sanitize';

interface TimerWidgetProps {
  timer: GameTimerControls;
  label?: string;
  compact?: boolean;
}

export function TimerWidget({ timer, label = 'Timer', compact = false }: TimerWidgetProps) {
  const isCritical = timer.isFinished || (timer.remainingSeconds <= 5 && timer.remainingSeconds > 0 && timer.isRunning);
  const isWarning = !isCritical && timer.remainingSeconds <= 15 && timer.remainingSeconds > 0 && timer.isRunning;

  return (
    <div
      className={`timer-widget${isCritical ? ' critical' : isWarning ? ' warning' : ''}`}
      style={compact ? { padding: '12px 14px', gap: 10 } : undefined}
    >
      <div className="timer-display-row">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Timer size={16} color={isCritical ? 'var(--color-danger-text)' : isWarning ? 'var(--color-accent-text)' : 'var(--color-primary)'} />
          <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-text-secondary)' }}>
            {timer.isFinished ? 'Waktu Habis!' : label}
          </span>
        </div>
        <div className="timer-digits" style={compact ? { fontSize: 28 } : undefined}>
          {formatDuration(timer.remainingSeconds)}
        </div>
      </div>

      <div className="timer-track">
        <div
          className="timer-fill"
          style={{ width: `${Math.round(timer.progress * 100)}%` }}
        />
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {!timer.isRunning ? (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => (timer.remainingSeconds > 0 && timer.progress > 0 && !timer.isFinished ? timer.resume() : timer.start())}
            >
              <Play size={13} fill="currentColor" />
              {timer.progress > 0 && !timer.isFinished ? 'Lanjut' : 'Mulai'}
            </button>
          ) : (
            <button type="button" className="btn btn-secondary btn-sm" onClick={timer.pause}>
              <Pause size={13} />
              Jeda
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => timer.reset()}
            title="Reset Timer"
          >
            <RotateCcw size={13} />
            Reset
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => timer.adjust(-15)}
            title="Kurangi 15 detik"
          >
            <Minus size={12} /> 15d
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => timer.adjust(15)}
            title="Tambah 15 detik"
          >
            <Plus size={12} /> 15d
          </button>
        </div>
      </div>
    </div>
  );
}
