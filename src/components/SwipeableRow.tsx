import {
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type TouchEvent,
} from 'react';

export interface SwipeActionItem {
  id: string;
  label: string;
  icon?: ReactNode;
  tone: 'neutral' | 'primary' | 'amber' | 'danger';
  onClick: () => void;
  ariaLabel?: string;
  testId?: string;
}

interface SwipeableRowProps {
  children: ReactNode;
  actions: SwipeActionItem[];
  actionWidth?: number;
  disabled?: boolean;
  className?: string;
  testId?: string;
}

const TONE_CLASSES: Record<SwipeActionItem['tone'], string> = {
  neutral: 'bg-slate-600 hover:bg-slate-700 text-white',
  primary: 'bg-blue-600 hover:bg-blue-700 text-white',
  amber: 'bg-amber-600 hover:bg-amber-700 text-white',
  danger: 'bg-rose-600 hover:bg-rose-700 text-white',
};

export function SwipeableRow({
  children,
  actions,
  actionWidth = 72,
  disabled = false,
  className = '',
  testId,
}: SwipeableRowProps) {
  const maxReveal = Math.max(0, actions.length * actionWidth);
  const [offsetX, setOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const baseOffsetRef = useRef(0);
  const lockAxisRef = useRef<'none' | 'horizontal' | 'vertical'>('none');
  const didSwipeRef = useRef(false);

  const isOpen = offsetX < -maxReveal * 0.45;

  const close = () => {
    setIsDragging(false);
    setOffsetX(0);
  };

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (disabled || actions.length === 0 || e.touches.length !== 1) return;
    const t = e.touches[0];
    startXRef.current = t.clientX;
    startYRef.current = t.clientY;
    baseOffsetRef.current = offsetX;
    lockAxisRef.current = 'none';
    didSwipeRef.current = false;
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (disabled || actions.length === 0 || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - startXRef.current;
    const dy = t.clientY - startYRef.current;

    if (lockAxisRef.current === 'none') {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.15) {
        lockAxisRef.current = 'horizontal';
        setIsDragging(true);
      } else {
        lockAxisRef.current = 'vertical';
        return;
      }
    }

    if (lockAxisRef.current !== 'horizontal') return;
    didSwipeRef.current = true;

    const raw = baseOffsetRef.current + dx;
    const clamped = Math.max(-maxReveal, Math.min(0, raw));
    setOffsetX(clamped);
  };

  const handleTouchEnd = () => {
    if (lockAxisRef.current !== 'horizontal') {
      lockAxisRef.current = 'none';
      return;
    }
    setIsDragging(false);
    lockAxisRef.current = 'none';
    if (offsetX < -Math.min(44, maxReveal * 0.35)) {
      setOffsetX(-maxReveal);
    } else {
      setOffsetX(0);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled || actions.length === 0) return;
    if (e.key === 'ArrowLeft' && e.altKey) {
      e.preventDefault();
      setOffsetX(-maxReveal);
    } else if (e.key === 'Escape' && offsetX !== 0) {
      e.preventDefault();
      close();
    }
  };

  return (
    <div
      data-testid={testId}
      data-swipe-open={isOpen ? 'true' : 'false'}
      onKeyDown={handleKeyDown}
      className={`relative overflow-hidden select-none touch-pan-y ${className}`}
    >
      {/* Revealed action tray behind the row */}
      {actions.length > 0 && (
        <div
          aria-hidden={!isOpen}
          className="absolute inset-y-0 right-0 flex items-stretch"
          style={{ width: `${maxReveal}px` }}
        >
          {actions.map((action) => (
            <button
              key={action.id}
              type="button"
              tabIndex={isOpen ? 0 : -1}
              data-testid={action.testId}
              aria-label={action.ariaLabel || action.label}
              onClick={(e) => {
                e.stopPropagation();
                close();
                action.onClick();
              }}
              style={{ width: `${actionWidth}px` }}
              className={`flex flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold transition-colors cursor-pointer ${TONE_CLASSES[action.tone]}`}
            >
              {action.icon}
              <span className="truncate max-w-full leading-none">{action.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Foreground swipeable content */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onClickCapture={(e) => {
          if (didSwipeRef.current) {
            didSwipeRef.current = false;
            e.preventDefault();
            e.stopPropagation();
            return;
          }
          if (isOpen) {
            e.preventDefault();
            e.stopPropagation();
            close();
          }
        }}
        style={{
          transform: `translate3d(${offsetX}px, 0, 0)`,
          transition: isDragging
            ? 'none'
            : 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
        className="relative bg-white dark:bg-slate-950 will-change-transform"
      >
        {children}
      </div>
    </div>
  );
}
