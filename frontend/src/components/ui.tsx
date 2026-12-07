import { forwardRef, useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Loader2, X, Leaf } from 'lucide-react';
import { cn } from '@/lib/utils';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline' | 'whatsapp';
const variants: Record<Variant, string> = {
  primary: 'bg-leaf text-white hover:bg-leaf-dark shadow-sm',
  secondary: 'bg-leaf-soft text-leaf-dark hover:bg-[#cde6c2]',
  outline: 'border border-line bg-paper text-ink hover:bg-sage',
  ghost: 'text-ink-soft hover:bg-sage hover:text-ink',
  danger: 'bg-danger text-white hover:bg-red-800',
  whatsapp: 'bg-[#25D366] text-white hover:bg-[#1ebe5b] shadow-sm',
};
const sizes = { sm: 'h-8 px-3 text-sm', md: 'h-10 px-4 text-sm', lg: 'h-12 px-6 text-base' };

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { variant?: Variant; size?: keyof typeof sizes; loading?: boolean }
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({ variant = 'primary', size = 'md', loading, className, children, disabled, ...p }, ref) => (
  <button ref={ref} disabled={disabled || loading} className={cn('inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap', variants[variant], sizes[size], className)} {...p}>
    {loading && <Loader2 className="size-4 animate-spin" />}
    {children}
  </button>
));

export const inputCls = 'w-full rounded-xl border border-line bg-paper px-3 py-2.5 text-sm text-ink placeholder:text-ink-soft/60 focus:border-leaf focus:outline-none focus:ring-2 focus:ring-leaf/15 disabled:bg-sage';
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => <input ref={ref} className={cn(inputCls, className)} {...p} />);
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => <textarea ref={ref} className={cn(inputCls, 'min-h-20', className)} {...p} />);
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(({ className, ...p }, ref) => <select ref={ref} className={cn(inputCls, 'pr-8', className)} {...p} />);

export function Field({ label, hint, error, children, className }: { label: string; hint?: ReactNode; error?: string | null; children: ReactNode; className?: string }) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1.5 block text-sm font-medium text-ink">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-danger">{error}</span> : hint ? <span className="mt-1 block text-xs text-ink-soft">{hint}</span> : null}
    </label>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('rounded-2xl border border-line bg-paper', className)}>{children}</div>;
}

const tones = {
  green: 'bg-leaf-soft text-leaf-dark', gray: 'bg-sage text-ink-soft', amber: 'bg-warn-soft text-warn', red: 'bg-danger-soft text-danger', blue: 'bg-info-soft text-info', dark: 'bg-ink text-white',
};
export function Badge({ tone = 'gray', children, className }: { tone?: keyof typeof tones; children: ReactNode; className?: string }) {
  return <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize', tones[tone], className)}>{children}</span>;
}

export function Spinner({ className }: { className?: string }) {
  return <div className={cn('flex justify-center py-16 text-leaf', className)}><Loader2 className="size-7 animate-spin" /></div>;
}

export function Empty({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      <div className="grid size-14 place-items-center rounded-full bg-sage text-leaf">{icon ?? <Leaf className="size-6" />}</div>
      <p className="font-display text-lg font-semibold">{title}</p>
      {children && <div className="max-w-sm text-sm text-ink-soft">{children}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4" onMouseDown={onClose}>
      <div className={cn('max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-paper p-5 shadow-xl sm:rounded-2xl', wide ? 'sm:max-w-2xl' : 'sm:max-w-md')} onMouseDown={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between gap-4">
          <h3 className="font-display text-lg font-semibold">{title}</h3>
          <button onClick={onClose} className="rounded-full p-1.5 text-ink-soft hover:bg-sage" aria-label="Close"><X className="size-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function QtyStepper({ value, onChange, max, min = 1, small }: { value: number; onChange: (v: number) => void; max: number; min?: number; small?: boolean }) {
  return (
    <div className={cn('inline-flex items-center rounded-full border border-line bg-paper', small ? 'h-8' : 'h-10')}>
      <button type="button" className="px-3 text-lg leading-none text-ink-soft hover:text-ink disabled:opacity-30" disabled={value <= min} onClick={() => onChange(value - 1)} aria-label="Decrease">−</button>
      <span className="min-w-6 text-center text-sm font-semibold tabular">{value}</span>
      <button type="button" className="px-3 text-lg leading-none text-ink-soft hover:text-ink disabled:opacity-30" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label="Increase">+</button>
    </div>
  );
}

export function ProductImage({ src, alt, className }: { src: string | null; alt: string; className?: string }) {
  if (src) return <img src={src} alt={alt} loading="lazy" className={cn('object-cover', className)} />;
  return (
    <div className={cn('grid place-items-center bg-gradient-to-br from-leaf-soft via-sage to-white', className)} aria-label={alt}>
      <img src="/brand/logo-mark.png" alt="" className="w-1/3 max-w-28 opacity-25" />
    </div>
  );
}
