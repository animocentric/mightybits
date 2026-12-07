import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { CalendarClock, Plus } from 'lucide-react';
import { useCart, type Product } from '@/lib/store';
import { date, inr } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Badge, Button, ProductImage } from './ui';

export default function ProductCard({ p }: { p: Product }) {
  const { add } = useCart();
  const active = p.variants.filter((v) => v.is_active);
  const [vid, setVid] = useState(() => (active.find((v) => v.available_qty > 0) ?? active[0])?.id);
  const v = active.find((x) => x.id === vid) ?? active[0];
  if (!v) return null;
  const soldOut = v.available_qty < 1;
  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-paper transition-shadow hover:shadow-lg hover:shadow-leaf/5">
      <Link to={`/shop/${p.slug}`} className="relative block aspect-[4/3] overflow-hidden">
        <ProductImage src={p.image_url} alt={p.name} className="size-full transition-transform duration-500 group-hover:scale-105" />
        <div className="absolute left-3 top-3 flex gap-1.5">
          {p.badge && <Badge tone="dark">{p.badge}</Badge>}
          {!p.in_stock && <Badge tone="amber">Sold out</Badge>}
        </div>
      </Link>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <Link to={`/shop/${p.slug}`} className="font-display text-lg font-semibold leading-snug hover:text-leaf">{p.name}</Link>
          {p.taste ? <p className="mt-1 text-sm font-medium text-leaf">{p.taste}</p> : p.short_description && <p className="mt-1 line-clamp-2 text-sm text-ink-soft">{p.short_description}</p>}
          {p.good_for && <p className="mt-1 line-clamp-2 text-sm text-ink-soft"><span className="font-semibold text-ink">Great for:</span> {p.good_for}</p>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {active.map((x) => (
            <button key={x.id} onClick={() => setVid(x.id)} className={cn('rounded-full border px-3 py-1 text-xs font-semibold transition-colors', x.id === v.id ? 'border-leaf bg-leaf text-white' : 'border-line text-ink-soft hover:border-leaf/50', x.available_qty < 1 && x.id !== v.id && 'opacity-50')}>{x.label}</button>
          ))}
        </div>
        <div className="mt-auto flex items-center justify-between gap-2">
          <div>
            <span className="text-lg font-bold tabular">{inr(v.price)}</span>
            {v.mrp && v.mrp > v.price && <span className="ml-1.5 text-sm text-ink-soft line-through tabular">{inr(v.mrp)}</span>}
          </div>
          {soldOut ? (
            <span className="flex items-center gap-1 text-xs font-medium text-warn"><CalendarClock className="size-3.5" />{p.next_harvest ? `Back ${date(p.next_harvest)}` : 'Sold out'}</span>
          ) : (
            <Button size="sm" onClick={() => { add({ variant_id: v.id, name: p.name, label: v.label, price: v.price, image_url: p.image_url, slug: p.slug, max: Math.min(v.max_per_order, v.available_qty) }); toast.success(`${p.name} (${v.label}) added to cart`); }}>
              <Plus className="size-4" />Add
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
