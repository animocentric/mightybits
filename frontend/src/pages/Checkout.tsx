import { useCallback, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, errMsg } from '@/lib/api';
import { useCart, useMe, useStoreConfig } from '@/lib/store';
import { date, inr } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button, Card, Field, Spinner, Textarea } from '@/components/ui';
import AddressPicker, { emptyAddress, type Address } from '@/components/AddressPicker';
import { useQuote } from './Cart';

export default function Checkout() {
  const { data: me, isLoading } = useMe();
  const { data: cfg } = useStoreConfig();
  const { lines, clear } = useCart();
  const quote = useQuote();
  const slots = useQuery({ queryKey: ['slots'], queryFn: () => api.get<{ dates: string[]; windows: string[] }>('/shop/delivery-slots') });
  const [address, setAddress] = useState<Address>(emptyAddress());
  const [isNew, setIsNew] = useState(false);
  const [day, setDay] = useState<string>();
  const [win, setWin] = useState<string>();
  const [pay, setPay] = useState<string>();
  const [notes, setNotes] = useState('');
  const qc = useQueryClient();
  const nav = useNavigate();
  const onAddr = useCallback((a: Address, n: boolean) => { setAddress(a); setIsNew(n); }, []);
  const place = useMutation({
    mutationFn: () => api.post<{ order: { order_number: string } }>('/shop/checkout', {
      items: lines.map((l) => ({ variant_id: l.variant_id, quantity: l.quantity })), delivery_date: day ?? slots.data?.dates[0], delivery_window: win ?? slots.data?.windows[0],
      address, payment_method: pay ?? cfg?.payments.methods[0]?.code, notes: notes || null, save_address: isNew,
    }),
    onSuccess: (r) => { nav(`/order-placed/${r.order.order_number}`, { replace: true }); clear(); qc.invalidateQueries({ queryKey: ['products'] }); qc.invalidateQueries({ queryKey: ['account'] }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  if (isLoading) return <Spinner className="py-40" />;
  if (!me) return <Navigate to="/login?next=/checkout" replace />;
  if (!lines.length) return <Navigate to="/cart" replace />;
  const q = quote.data;
  const selDay = day ?? slots.data?.dates[0];
  const selWin = win ?? slots.data?.windows[0];
  const selPay = pay ?? cfg?.payments.methods[0]?.code;
  const method = cfg?.payments.methods.find((m) => m.code === selPay);

  return (
    <form className="container-x grid gap-8 py-10 lg:grid-cols-[1fr_360px]" onSubmit={(e) => { e.preventDefault(); place.mutate(); }}>
      <div className="space-y-6">
        <h1 className="text-4xl font-bold">Checkout</h1>
        <Card className="space-y-4 p-5">
          <h2 className="text-lg font-semibold">1. Delivery address</h2>
          <AddressPicker value={address} onChange={onAddr} defaults={{ name: me.name, phone: me.phone ?? '', city: cfg?.delivery.city ?? 'Hyderabad' }} />
          {!!cfg?.delivery.pincodes.length && <p className="text-xs text-ink-soft">We currently deliver to PIN codes: {cfg.delivery.pincodes.join(', ')}</p>}
        </Card>
        <Card className="space-y-4 p-5">
          <h2 className="text-lg font-semibold">2. Delivery day</h2>
          {slots.isLoading ? <Spinner className="py-4" /> : (
            <>
              <div className="flex flex-wrap gap-2">
                {slots.data?.dates.map((d) => <button type="button" key={d} onClick={() => setDay(d)} className={cn('rounded-xl border-2 px-4 py-2 text-sm font-semibold', selDay === d ? 'border-leaf bg-leaf-soft' : 'border-line hover:border-leaf/40')}>{date(d)}</button>)}
              </div>
              <div className="flex flex-wrap gap-2">
                {slots.data?.windows.map((w) => <button type="button" key={w} onClick={() => setWin(w)} className={cn('rounded-full border px-4 py-1.5 text-sm', selWin === w ? 'border-leaf bg-leaf text-white' : 'border-line')}>{w}</button>)}
              </div>
              <p className="text-xs text-ink-soft">We harvest your greens on the morning of delivery.</p>
            </>
          )}
        </Card>
        <Card className="space-y-3 p-5">
          <h2 className="text-lg font-semibold">3. Payment</h2>
          {cfg?.payments.methods.map((m) => (
            <label key={m.code} className={cn('flex cursor-pointer items-start gap-3 rounded-xl border-2 p-3', selPay === m.code ? 'border-leaf bg-leaf-soft/40' : 'border-line')}>
              <input type="radio" name="pay" className="mt-1 accent-leaf" checked={selPay === m.code} onChange={() => setPay(m.code)} />
              <span><span className="block font-semibold">{m.label}</span>{m.instructions && <span className="block text-sm text-ink-soft">{m.instructions}</span>}</span>
            </label>
          ))}
          {selPay === 'upi' && cfg?.payments.upi_id && <p className="rounded-xl bg-sage p-3 text-sm">UPI ID: <b>{cfg.payments.upi_id}</b> ({cfg.payments.upi_name}). Use your order number as the reference.</p>}
          <Field label="Notes for us (optional)"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="Gate code, preferred time, etc." /></Field>
        </Card>
      </div>
      <div className="lg:pt-16">
        <Card className="sticky top-24 space-y-3 p-5">
          <h2 className="text-lg font-semibold">Order summary</h2>
          {q?.lines.map((l) => <div key={l.variant_id} className="flex justify-between gap-3 text-sm"><span>{l.product_name} · {l.label} × {l.quantity}</span><span className="tabular">{inr(l.line_total)}</span></div>)}
          <div className="space-y-1.5 border-t border-line pt-3 text-sm">
            <div className="flex justify-between"><span className="text-ink-soft">Subtotal</span><span>{inr(q?.subtotal)}</span></div>
            <div className="flex justify-between"><span className="text-ink-soft">Delivery</span><span>{q?.delivery_fee ? inr(q.delivery_fee) : 'Free'}</span></div>
          </div>
          <div className="flex justify-between border-t border-line pt-3 text-lg font-bold"><span>Total</span><span>{inr(q?.total)}</span></div>
          {quote.error && <p className="text-sm text-danger">{errMsg(quote.error)}</p>}
          <Button size="lg" type="submit" className="w-full" loading={place.isPending} disabled={!q?.all_in_stock || !selDay}>Place order · {inr(q?.total)}</Button>
          <p className="text-center text-xs text-ink-soft">Please read our <Link to="/health" className="font-semibold text-leaf hover:underline">health note</Link> before ordering.</p>
          <p className="text-center text-xs text-ink-soft">{method?.code === 'cash' ? 'Pay when your greens arrive.' : 'You can pay now by UPI or on delivery.'}</p>
        </Card>
      </div>
    </form>
  );
}
