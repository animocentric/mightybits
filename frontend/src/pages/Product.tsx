import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CalendarClock, Check, ChevronLeft, ShoppingBag, Repeat } from 'lucide-react';
import { api } from '@/lib/api';
import { useCart, useStoreConfig, type Product } from '@/lib/store';
import { date, inr, waLink } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Badge, Button, ProductImage, QtyStepper, Spinner } from '@/components/ui';
import { WhatsAppIcon } from '@/components/Layout';
import NotFound from './NotFound';

export default function ProductPage() {
  const { slug } = useParams();
  const nav = useNavigate();
  const { data: cfg } = useStoreConfig();
  const { add } = useCart();
  const { data: p, isLoading, error } = useQuery({ queryKey: ['product', slug], queryFn: () => api.get<{ product: Product }>(`/shop/products/${slug}`).then((r) => r.product) });
  const [vid, setVid] = useState<number>();
  const [qty, setQty] = useState(1);
  if (isLoading) return <Spinner className="py-40" />;
  if (error || !p) return <NotFound />;
  const active = p.variants.filter((v) => v.is_active);
  const v = active.find((x) => x.id === vid) ?? active.find((x) => x.available_qty > 0) ?? active[0];
  const max = v ? Math.min(v.max_per_order, v.available_qty) : 0;
  const addToCart = (go?: boolean) => {
    if (!v) return;
    add({ variant_id: v.id, name: p.name, label: v.label, price: v.price, image_url: p.image_url, slug: p.slug, max }, qty);
    toast.success(`${p.name} (${v.label}) × ${qty} added to cart`);
    if (go) nav('/cart');
  };
  return (
    <div className="container-x py-8">
      <Link to="/shop" className="mb-6 inline-flex items-center gap-1 text-sm text-ink-soft hover:text-ink"><ChevronLeft className="size-4" />All microgreens</Link>
      <div className="grid gap-10 md:grid-cols-2">
        <div className="aspect-square overflow-hidden rounded-3xl border border-line"><ProductImage src={p.image_url} alt={p.name} className="size-full" /></div>
        <div className="space-y-6">
          <div>
            <div className="mb-2 flex gap-2">{p.badge && <Badge tone="dark">{p.badge}</Badge>}<Badge tone="green">{p.crop_name}</Badge></div>
            <h1 className="text-4xl font-bold">{p.name}</h1>
            {p.short_description && <p className="mt-3 text-lg text-ink-soft">{p.short_description}</p>}
          </div>
          {v && (
            <div className="flex items-baseline gap-2">
              <span className="font-display text-3xl font-bold tabular">{inr(v.price)}</span>
              {v.mrp && v.mrp > v.price && <span className="text-lg text-ink-soft line-through">{inr(v.mrp)}</span>}
              <span className="text-sm text-ink-soft">for {v.label}</span>
            </div>
          )}
          <div>
            <p className="mb-2 text-sm font-semibold">Pack size</p>
            <div className="flex flex-wrap gap-2">
              {active.map((x) => (
                <button key={x.id} onClick={() => { setVid(x.id); setQty(1); }} className={cn('rounded-xl border-2 px-4 py-2.5 text-left transition-colors', x.id === v?.id ? 'border-leaf bg-leaf-soft' : 'border-line hover:border-leaf/40', x.available_qty < 1 && 'opacity-60')}>
                  <span className="block text-sm font-bold">{x.label}</span>
                  <span className="block text-xs text-ink-soft">{inr(x.price)}{x.available_qty < 1 ? ' · sold out' : ''}</span>
                </button>
              ))}
            </div>
          </div>
          {v && v.available_qty > 0 ? (
            <div className="space-y-3">
              <p className="flex items-center gap-1.5 text-sm font-medium text-leaf"><Check className="size-4" />In stock, harvested fresh{v.available_qty <= 5 ? ` (only ${v.available_qty} left)` : ''}</p>
              <div className="flex flex-wrap items-center gap-3">
                <QtyStepper value={qty} onChange={setQty} max={max} />
                <Button size="lg" onClick={() => addToCart()}><ShoppingBag className="size-4" />Add to cart</Button>
                <Button size="lg" variant="outline" onClick={() => addToCart(true)}>Buy now</Button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-warn-soft p-4 text-sm text-warn">
              <p className="flex items-center gap-2 font-semibold"><CalendarClock className="size-4" />Sold out right now</p>
              <p className="mt-1">{p.next_harvest ? `Our next trays are expected around ${date(p.next_harvest, { weekday: 'long', day: 'numeric', month: 'long' })}.` : 'New trays are growing.'} Message us to reserve some.</p>
            </div>
          )}
          <div className="flex flex-wrap gap-3 border-t border-line pt-5">
            <a href={waLink(cfg?.store.whatsapp ?? '918247620741', `Hi MightyBits! I'd like to order ${p.name}${v ? ` (${v.label})` : ''}.`)} target="_blank" rel="noreferrer"><Button variant="whatsapp" size="sm"><WhatsAppIcon className="size-4" />Order on WhatsApp</Button></a>
            <Link to="/subscriptions"><Button variant="secondary" size="sm"><Repeat className="size-4" />Get it weekly</Button></Link>
          </div>
          {(p.taste || p.good_for) && (
            <dl className="grid gap-3 rounded-2xl bg-sage p-4 sm:grid-cols-2">
              {p.taste && <div><dt className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Taste</dt><dd className="mt-0.5 font-medium">{p.taste}</dd></div>}
              {p.good_for && <div><dt className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Great for</dt><dd className="mt-0.5 font-medium">{p.good_for}</dd></div>}
            </dl>
          )}
          {!!p.highlights.length && (
            <ul className="grid gap-2 sm:grid-cols-2">{p.highlights.map((h) => <li key={h} className="flex items-start gap-2 text-sm"><Check className="mt-0.5 size-4 shrink-0 text-leaf" />{h}</li>)}</ul>
          )}
          {p.description && <div><h2 className="mb-2 text-xl font-semibold">About</h2><p className="whitespace-pre-line text-ink-soft">{p.description}</p></div>}
          {p.how_to_use && <div><h2 className="mb-2 text-xl font-semibold">How to enjoy</h2><p className="whitespace-pre-line text-ink-soft">{p.how_to_use}</p></div>}
          <p className="text-xs text-ink-soft">Please read our <Link to="/health" className="font-semibold text-leaf underline-offset-2 hover:underline">health note</Link> before ordering.{p.image_credit ? <> Photo: {p.image_credit} (<Link to="/credits" className="hover:underline">credits</Link>).</> : null}</p>
        </div>
      </div>
    </div>
  );
}
