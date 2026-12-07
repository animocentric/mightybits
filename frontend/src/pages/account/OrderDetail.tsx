import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, ChevronLeft, MapPin, XCircle } from 'lucide-react';
import { api, errMsg } from '@/lib/api';
import { useStoreConfig } from '@/lib/store';
import { STAGES, date, dateTime, inr, label, waLink } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Badge, Button, Card, Spinner } from '@/components/ui';
import { WhatsAppIcon } from '@/components/Layout';
import NotFound from '../NotFound';
import { STAGE_LABEL, STAGE_TONE } from './Account';

export default function OrderDetail() {
  const { number } = useParams();
  const qc = useQueryClient();
  const { data: cfg } = useStoreConfig();
  const { data: o, isLoading, error } = useQuery({ queryKey: ['account', 'order', number], queryFn: () => api.get<{ order: any }>(`/account/orders/${number}`).then((r) => r.order), refetchInterval: 60_000 });
  const cancel = useMutation({
    mutationFn: () => api.post(`/account/orders/${number}/cancel`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['account'] }); qc.invalidateQueries({ queryKey: ['products'] }); toast.success('Order cancelled'); },
    onError: (e) => toast.error(errMsg(e)),
  });
  if (isLoading) return <Spinner className="py-40" />;
  if (error || !o) return <NotFound />;
  const idx = STAGES.findIndex((s) => s.key === (o.stage === 'delivery_failed' ? 'packed' : o.stage));
  const stamp = (key: string) => {
    const map: Record<string, string[]> = { confirmed: ['confirmed', 'reserved'], harvesting: ['preparing'], packed: ['packed'], out_for_delivery: ['out_for_delivery'], delivered: ['delivered'] };
    const e = [...o.events].reverse().find((ev: any) => map[key]?.includes(ev.to_status));
    return e?.occurred_at;
  };
  return (
    <div className="container-x max-w-3xl py-10">
      <Link to="/account" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-soft hover:text-ink"><ChevronLeft className="size-4" />My orders</Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="text-3xl font-bold">Order {o.order_number}</h1><p className="text-sm text-ink-soft">Placed {date(o.order_date)} · {o.subscription ? `subscription ${o.subscription.code}` : label(o.channel)}</p></div>
        <Badge tone={STAGE_TONE[o.stage]} className="text-sm">{STAGE_LABEL[o.stage]}</Badge>
      </div>

      <Card className="mb-5 p-5">
        {o.stage === 'cancelled' ? (
          <p className="flex items-center gap-2 font-semibold text-danger"><XCircle className="size-5" />This order was cancelled.</p>
        ) : (
          <>
            <p className="mb-5 text-sm">Delivery on <b>{date(o.delivery_date, { weekday: 'long', day: 'numeric', month: 'long' })}</b>{o.delivery_window ? `, ${o.delivery_window}` : ''}</p>
            <ol className="relative grid gap-4 sm:grid-cols-5 sm:gap-2">
              {STAGES.map((s, i) => {
                const done = i <= idx;
                return (
                  <li key={s.key} className="flex items-center gap-3 sm:flex-col sm:text-center">
                    <span className={cn('grid size-9 shrink-0 place-items-center rounded-full border-2', done ? 'border-leaf bg-leaf text-white' : 'border-line bg-paper text-ink-soft')}>{done ? <Check className="size-4" /> : i + 1}</span>
                    <span><span className={cn('block text-sm font-semibold', !done && 'text-ink-soft')}>{s.label}</span>{done && stamp(s.key) && <span className="block text-xs text-ink-soft">{dateTime(stamp(s.key))}</span>}</span>
                  </li>
                );
              })}
            </ol>
            {o.stage === 'delivery_failed' && <p className="mt-4 rounded-xl bg-warn-soft p-3 text-sm text-warn">We couldn't reach you. We'll contact you to arrange a new delivery.</p>}
            {o.tracking_note && <p className="mt-4 rounded-xl bg-info-soft p-3 text-sm text-info">{o.tracking_note}</p>}
          </>
        )}
      </Card>

      <div className="grid gap-5 md:grid-cols-[1fr_280px]">
        <Card className="p-5">
          <h2 className="mb-3 font-semibold">Items</h2>
          <div className="space-y-2">
            {o.items.map((i: any) => <div key={i.id} className="flex justify-between gap-3 text-sm"><span>{i.name} × {i.quantity}</span><span className="tabular">{inr(i.line_total)}</span></div>)}
          </div>
          <div className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
            <div className="flex justify-between"><span className="text-ink-soft">Subtotal</span><span>{inr(o.subtotal)}</span></div>
            <div className="flex justify-between"><span className="text-ink-soft">Delivery</span><span>{o.delivery_fee ? inr(o.delivery_fee) : 'Free'}</span></div>
            {o.discount > 0 && <div className="flex justify-between"><span className="text-ink-soft">Discount</span><span>−{inr(o.discount)}</span></div>}
            <div className="flex justify-between pt-1 text-base font-bold"><span>Total</span><span>{inr(o.total)}</span></div>
            <div className="flex justify-between text-ink-soft"><span>Payment</span><span className="capitalize">{label(o.payment_status)}{o.payment_method ? ` · ${label(o.payment_method)}` : ''}</span></div>
          </div>
        </Card>
        <div className="space-y-4">
          <Card className="p-5 text-sm">
            <h2 className="mb-2 flex items-center gap-1.5 font-semibold"><MapPin className="size-4" />Delivery address</h2>
            <p className="whitespace-pre-line text-ink-soft">{o.delivery_address}</p>
          </Card>
          <a href={waLink(cfg?.store.whatsapp ?? '918247620741', `Hi MightyBits! About my order ${o.order_number}:`)} target="_blank" rel="noreferrer"><Button variant="whatsapp" className="w-full"><WhatsAppIcon className="size-4" />Help with this order</Button></a>
          {['confirmed'].includes(o.stage) && o.status !== 'preparing' && !o.subscription && (
            <Button variant="ghost" className="w-full text-danger" loading={cancel.isPending} onClick={() => confirm('Cancel this order?') && cancel.mutate()}>Cancel order</Button>
          )}
        </div>
      </div>
    </div>
  );
}
