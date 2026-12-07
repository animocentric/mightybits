import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ShoppingBag, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useCart, useMe, useStoreConfig, type Quote } from '@/lib/store';
import { inr, waLink } from '@/lib/format';
import { Button, Card, Empty, ProductImage, QtyStepper } from '@/components/ui';
import { WhatsAppIcon } from '@/components/Layout';

export function useQuote() {
  const { lines } = useCart();
  const items = lines.map((l) => ({ variant_id: l.variant_id, quantity: l.quantity }));
  return useQuery({ queryKey: ['quote', items], queryFn: () => api.post<Quote>('/shop/quote', { items }), enabled: items.length > 0, retry: false });
}

export default function Cart() {
  const { lines, setQty, remove } = useCart();
  const { data: me } = useMe();
  const { data: cfg } = useStoreConfig();
  const quote = useQuote();
  const nav = useNavigate();
  if (!lines.length) return <div className="container-x py-12"><Empty title="Your cart is empty" icon={<ShoppingBag className="size-6" />}><p className="mb-4">Fresh greens are waiting.</p><Link to="/shop"><Button>Shop microgreens</Button></Link></Empty></div>;
  const q = quote.data;
  const waText = `Hi MightyBits! I'd like to order:\n\n${lines.map((l) => `• ${l.name} (${l.label}) × ${l.quantity} = ${inr(l.price * l.quantity)}`).join('\n')}\n\nEstimated total: ${inr(q?.subtotal ?? lines.reduce((a, l) => a + l.price * l.quantity, 0))} + delivery charges\n\nName:\nPhone:\nAddress:`;
  const remaining = q && q.free_delivery_above > 0 && q.delivery_fee > 0 ? q.free_delivery_above - q.subtotal : 0;
  return (
    <div className="container-x py-10">
      <h1 className="mb-6 text-4xl font-bold">Your cart</h1>
      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <Card className="divide-y divide-line">
          {lines.map((l) => {
            const ql = q?.lines.find((x) => x.variant_id === l.variant_id);
            return (
              <div key={l.variant_id} className="flex gap-4 p-4">
                <Link to={`/shop/${l.slug}`} className="size-20 shrink-0 overflow-hidden rounded-xl"><ProductImage src={l.image_url} alt={l.name} className="size-full" /></Link>
                <div className="flex flex-1 flex-col gap-2">
                  <div className="flex justify-between gap-3">
                    <div><Link to={`/shop/${l.slug}`} className="font-semibold hover:text-leaf">{l.name}</Link><p className="text-sm text-ink-soft">{l.label} · {inr(ql?.unit_price ?? l.price)} each</p></div>
                    <p className="font-semibold tabular">{inr(ql?.line_total ?? l.price * l.quantity)}</p>
                  </div>
                  {ql && !ql.in_stock && <p className="flex items-center gap-1 text-xs font-medium text-warn"><AlertTriangle className="size-3.5" />Not enough in stock. Reduce the quantity or remove it.</p>}
                  <div className="flex items-center justify-between">
                    <QtyStepper small value={l.quantity} onChange={(v) => setQty(l.variant_id, v)} max={l.max} />
                    <button onClick={() => remove(l.variant_id)} className="flex items-center gap-1 text-xs text-ink-soft hover:text-danger"><Trash2 className="size-3.5" />Remove</button>
                  </div>
                </div>
              </div>
            );
          })}
        </Card>
        <div className="space-y-4">
          <Card className="space-y-3 p-5">
            <h2 className="text-lg font-semibold">Summary</h2>
            {quote.error ? <p className="text-sm text-danger">{(quote.error as Error).message}</p> : (
              <>
                <div className="flex justify-between text-sm"><span className="text-ink-soft">Subtotal</span><span className="tabular">{inr(q?.subtotal)}</span></div>
                <div className="flex justify-between text-sm"><span className="text-ink-soft">Delivery</span><span className="tabular">{q ? (q.delivery_fee ? inr(q.delivery_fee) : 'Free') : '—'}</span></div>
                {remaining > 0 && <p className="rounded-lg bg-leaf-soft px-3 py-2 text-xs text-leaf-dark">Add {inr(remaining)} more for free delivery.</p>}
                <div className="flex justify-between border-t border-line pt-3 text-lg font-bold"><span>Total</span><span className="tabular">{inr(q?.total)}</span></div>
              </>
            )}
            <Button size="lg" className="w-full" disabled={!q?.all_in_stock} onClick={() => nav(me ? '/checkout' : '/login?next=/checkout')}>{me ? 'Checkout' : 'Sign in to checkout'}</Button>
          </Card>
          <Card className="space-y-2 p-5 text-sm">
            <p className="font-semibold">Rather order on WhatsApp?</p>
            <p className="text-ink-soft">We'll send your cart to our team and confirm by chat.</p>
            <a href={waLink(cfg?.store.whatsapp ?? '918247620741', waText)} target="_blank" rel="noreferrer"><Button variant="whatsapp" className="mt-1 w-full"><WhatsAppIcon className="size-4" />Send cart on WhatsApp</Button></a>
          </Card>
        </div>
      </div>
    </div>
  );
}
