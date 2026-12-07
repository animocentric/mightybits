import { useCallback, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, ChevronLeft, Repeat } from 'lucide-react';
import { api, errMsg } from '@/lib/api';
import { useMe, useStoreConfig, type Plan } from '@/lib/store';
import { date, inr, label } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button, Card, Field, ProductImage, Spinner, Textarea } from '@/components/ui';
import AddressPicker, { emptyAddress, type Address } from '@/components/AddressPicker';
import NotFound from './NotFound';

interface Greens { box_label: string; products: { product_id: number; name: string; taste: string | null; image_url: string | null }[] }

const PAY_LABEL: Record<string, string> = { upi: 'UPI', cash: 'Cash on first delivery', bank_transfer: 'Bank transfer', card: 'Card' };

export default function Subscribe() {
  const { slug } = useParams();
  const { data: me, isLoading: meLoading } = useMe();
  const { data: cfg } = useStoreConfig();
  const { data, isLoading } = useQuery({ queryKey: ['plan', slug], queryFn: () => api.get<{ plan: Plan; weekdays: { weekday: number; name: string; first_date: string | null }[]; greens: Greens }>(`/shop/plans/${slug}`) });
  const [weekday, setWeekday] = useState<number>();
  const [address, setAddress] = useState<Address>(emptyAddress());
  const [isNew, setIsNew] = useState(false);
  const [pay, setPay] = useState<string>();
  const [notes, setNotes] = useState('');
  const [greens, setGreens] = useState('rotate');
  const nav = useNavigate();
  const qc = useQueryClient();
  const onAddr = useCallback((a: Address, n: boolean) => { setAddress(a); setIsNew(n); }, []);
  const wd = weekday ?? data?.weekdays[0]?.weekday;
  const payMethod = pay ?? cfg?.subscriptions.payment_methods[0];
  const submit = useMutation({
    mutationFn: () => api.post<{ subscription: { code: string } }>('/shop/subscribe', { plan_id: data!.plan.id, delivery_weekday: wd, greens_choice: data!.greens.products.length ? greens : null, address, payment_method: payMethod, notes: notes || null, save_address: isNew }),
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ['account'] }); toast.success(`Subscription ${r.subscription.code} created`); nav('/account/subscriptions'); },
    onError: (e) => toast.error(errMsg(e)),
  });
  if (isLoading || meLoading) return <Spinner className="py-40" />;
  if (!data) return <NotFound />;
  if (!me) return <Navigate to={`/login?next=/subscribe/${slug}`} replace />;
  const p = data.plan;
  const first = data.weekdays.find((w) => w.weekday === wd)?.first_date;
  const g = data.greens;
  const hasChoice = g.products.length > 0;
  const fav = g.products.find((x) => `product:${x.product_id}` === greens);
  return (
    <form className="container-x grid gap-8 py-10 lg:grid-cols-[1fr_380px]" onSubmit={(e) => { e.preventDefault(); submit.mutate(); }}>
      <div className="space-y-6">
        <Link to="/subscriptions" className="inline-flex items-center gap-1 text-sm text-ink-soft hover:text-ink"><ChevronLeft className="size-4" />All plans</Link>
        <h1 className="text-4xl font-bold">Subscribe: {p.name}</h1>
        {hasChoice && (
          <Card className="space-y-3 p-5">
            <div><h2 className="text-lg font-semibold">1. Your greens</h2><p className="text-sm text-ink-soft">One {g.box_label} box every week. Pick a favourite, or let us rotate through our varieties.</p></div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <button type="button" onClick={() => setGreens('rotate')} className={cn('flex items-center gap-3 rounded-xl border-2 p-3 text-left sm:col-span-2 lg:col-span-3', greens === 'rotate' ? 'border-leaf bg-leaf-soft' : 'border-line hover:border-leaf/40')}>
                <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-leaf text-white"><Repeat className="size-5" /></span>
                <span><span className="block font-semibold">Rotate weekly</span><span className="block text-xs text-ink-soft">A different variety each week: {g.products.map((x) => x.name).join(', ')}</span></span>
              </button>
              {g.products.map((x) => (
                <button type="button" key={x.product_id} onClick={() => setGreens(`product:${x.product_id}`)} className={cn('flex items-center gap-3 rounded-xl border-2 p-2.5 text-left', greens === `product:${x.product_id}` ? 'border-leaf bg-leaf-soft' : 'border-line hover:border-leaf/40')}>
                  <ProductImage src={x.image_url} alt={x.name} className="size-11 shrink-0 rounded-lg" />
                  <span className="min-w-0"><span className="block truncate text-sm font-semibold">{x.name}</span>{x.taste && <span className="block truncate text-xs text-ink-soft">{x.taste}</span>}</span>
                </button>
              ))}
            </div>
          </Card>
        )}
        <Card className="space-y-3 p-5">
          <h2 className="text-lg font-semibold">{hasChoice ? 2 : 1}. Weekly delivery day</h2>
          <div className="flex flex-wrap gap-2">
            {data.weekdays.map((w) => <button type="button" key={w.weekday} onClick={() => setWeekday(w.weekday)} className={cn('rounded-xl border-2 px-4 py-2 text-sm font-semibold', wd === w.weekday ? 'border-leaf bg-leaf-soft' : 'border-line')}>Every {w.name}</button>)}
          </div>
          {first && <p className="text-sm text-ink-soft">Earliest first delivery: <b className="text-ink">{date(first, { weekday: 'long', day: 'numeric', month: 'long' })}</b> (once payment is confirmed).</p>}
        </Card>
        <Card className="space-y-4 p-5">
          <h2 className="text-lg font-semibold">{hasChoice ? 3 : 2}. Delivery address</h2>
          <AddressPicker value={address} onChange={onAddr} defaults={{ name: me.name, phone: me.phone ?? '', city: cfg?.delivery.city ?? 'Hyderabad' }} />
        </Card>
        <Card className="space-y-3 p-5">
          <h2 className="text-lg font-semibold">{hasChoice ? 4 : 3}. Payment</h2>
          <div className="flex flex-wrap gap-2">
            {cfg?.subscriptions.payment_methods.map((m) => <button type="button" key={m} onClick={() => setPay(m)} className={cn('rounded-full border px-4 py-1.5 text-sm', payMethod === m ? 'border-leaf bg-leaf text-white' : 'border-line')}>{PAY_LABEL[m] ?? label(m)}</button>)}
          </div>
          {payMethod === 'upi' && cfg?.payments.upi_id && <p className="rounded-xl bg-sage p-3 text-sm">After subscribing, pay <b>{inr(p.price)}</b> to UPI ID <b>{cfg.payments.upi_id}</b> with your subscription code as the reference. We'll confirm and schedule your deliveries.</p>}
          <Field label="Preferences (optional)"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="e.g. no radish, deliver after 8 AM" /></Field>
        </Card>
      </div>
      <div className="lg:pt-16">
        <Card className="sticky top-24 space-y-4 p-5">
          <div><p className="font-display text-2xl font-bold">{p.name}</p><p className="text-sm text-ink-soft">{p.deliveries} weekly deliveries</p></div>
          <div className="space-y-1.5 rounded-xl bg-sage p-3 text-sm">
            <p className="font-semibold">Each box</p>
            {hasChoice
              ? <p className="flex gap-2"><Check className="mt-0.5 size-4 text-leaf" />{fav ? `${fav.name} · ${g.box_label}` : `${g.box_label}, a different variety each week`}</p>
              : p.items.map((i) => <p key={i.id} className="flex gap-2"><Check className="mt-0.5 size-4 text-leaf" />{i.product_name} · {i.label} × {i.quantity}</p>)}
          </div>
          <div className="flex justify-between border-t border-line pt-3 text-lg font-bold"><span>Total</span><span>{inr(p.price)}</span></div>
          <p className="text-xs text-ink-soft">About {inr(Math.round(p.per_delivery))} a box · <b>free delivery</b>. Please read our <Link to="/health" className="font-semibold text-leaf hover:underline">health note</Link>.</p>
          <Button size="lg" type="submit" className="w-full" loading={submit.isPending} disabled={!wd}>Subscribe · {inr(p.price)}</Button>
        </Card>
      </div>
    </form>
  );
}
