interface AvatarProps {
  initials: string;
  color: string;
  size?: number;
  ring?: boolean;
}

export function Avatar({ initials, color, size = 32, ring = false }: AvatarProps) {
  return (
    <span
      className="avatar"
      style={{
        width: size,
        height: size,
        backgroundColor: color,
        fontSize: Math.max(10, Math.round(size * 0.36)),
        boxShadow: ring ? '0 0 0 2px #fff, 0 2px 8px rgba(37,43,66,0.12)' : undefined,
      }}
      aria-hidden="true"
    >
      {initials.slice(0, 2).toUpperCase()}
    </span>
  );
}
