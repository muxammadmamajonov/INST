import { cn } from '@/lib/cn';
import { Avatar } from './Avatar';

interface Props {
  initial?: string;
  avatarTone?: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  leftBadge?: React.ReactNode;
  trailing?: React.ReactNode;
  onClick?: () => void;
  href?: string;
  className?: string;
}

/**
 * The repeating list-row layout used across the dashboards:
 * avatar  |  title + subtitle  |  badge column  |  trailing.
 */
export function RowCard({
  initial, title, subtitle, leftBadge, trailing, onClick, href, className,
}: Props) {
  const inner = (
    <div className={cn(
      'flex items-center gap-3 rounded-card border border-line bg-surface px-4 py-3 transition',
      (onClick || href) && 'cursor-pointer hover:border-ink/15 hover:shadow-card',
      className,
    )}>
      <Avatar name={initial ?? '?'} size="md" />
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{title}</div>
        {subtitle && <div className="truncate text-[12px] text-muted">{subtitle}</div>}
      </div>
      {leftBadge}
      {trailing && <div className="ml-2 shrink-0">{trailing}</div>}
    </div>
  );

  if (href) return <a href={href}>{inner}</a>;
  if (onClick) return <button onClick={onClick} className="block w-full text-left">{inner}</button>;
  return inner;
}
