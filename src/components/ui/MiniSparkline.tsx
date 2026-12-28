interface MiniSparklineProps {
  values: number[];
  highlightLast?: boolean;
}

/**
 * Miniature rising pill-bar chart inspired directly by the uploaded KPI cards.
 */
export function MiniSparkline({ values, highlightLast = true }: MiniSparklineProps) {
  const safe = values.length > 0 ? values : [2, 3, 4, 3, 5, 6, 7];
  const max = Math.max(1, ...safe);

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-end',
        gap: 4,
        height: 40,
        paddingBottom: 2,
        flexShrink: 0,
      }}
      aria-hidden="true"
    >
      {safe.map((v, i) => {
        const pct = Math.max(22, Math.round((v / max) * 100));
        const isLast = highlightLast && i === safe.length - 1;
        return (
          <span
            key={i}
            style={{
              width: 5,
              height: `${pct}%`,
              borderRadius: 999,
              background: isLast
                ? 'linear-gradient(180deg, #8b7bff 0%, #6c63ff 100%)'
                : `rgba(108, 99, 255, ${(0.18 + (i / safe.length) * 0.22).toFixed(2)})`,
              transition: 'height 380ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />
        );
      })}
    </div>
  );
}
