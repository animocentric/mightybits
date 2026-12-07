import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ChevronLeft, ChevronRight, Phone, Plus, Search } from 'lucide-react';
import { api, errMsg } from '@/lib/api';
import { date, inr, label } from '@/lib/format';
import { Badge, Button, Card, Empty, Input, Select, Spinner } from '@/components/ui';
import { STAGE_TONE } from '../account/Account';
import { PageHeader } from './AdminApp';

export const NEXT_ACTION: Record<string, { to: string; label: string } | undefined> = {
  confirmed: { to: 'reserved', label: 'Reserve stock' },
  reserved: { to: 'preparing', label: 'Start packing' },
  preparing: { to: 'packed', label: 'Mark packed' },
  packed: { to: 'out_for_delivery', label: 'Dispatch' },
  out_for_delivery: { to: 'delivered', label: 'Delivered' },
};
const PAY_TONE: Record<string, any> = { paid: 'green', partial: 'amber', unpaid: 'gray' };
const todayIso = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const shift = (d: string, n: number) => { const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + n); return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

export default function Orders({ shipments }: { shipments?: boolean }) {
  const [sp, setSp] = useSearchParams();
  const qc = useQueryClient();
  const [q, setQ] = useState(sp.get('q') ?? '');
  const status = sp.get('status') ?? (shipments ? '' : '');
  const channel = sp.get('channel') ?? '';
  const scope = sp.get('scope') ?? 'store';
  const day = shipments ? sp.get('date') ?? todayIso() : '';
  const page = Number(sp.get('page') ?? 1);
  const params = new URLSearchParams({ ...(status && { status }), ...(channel && { channel }), ...(day && { delivery_date: day }), ...(sp.get('q') && { q: sp.get('q')! }), scope: shipments ? 'all' : scope, page: String(page) });
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'orders', params.toString()], queryFn: () => api.get(`/admin/orders?${params}`), refetchInterval: 60_000 });
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); if (k !== 'page') n.delete('page'); setSp(n); };
  const advance = useMutation({
    mutationFn: ({ id, to }: { id: number; to: string }) => api.post(`/admin/orders/${id}/status`, { to }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin'] }); toast.success('Order updated'); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const orders: any[] = data?.orders ?? [];
  const groups = shipments ? ['confirmed', 'reserved', 'preparing', 'packed', 'out_for_delivery', 'delivered'].map((s) => ({ s, list: orders.filter((o) => o.status === s) })).filter((g) => g.list.length) : [];

  return (
    <>
      <PageHeader title={shipments ? 'Shipments' : 'Orders'} sub={shipments ? 'Every order due for delivery on the chosen day, from all channels.' : 'Website, WhatsApp and subscription orders. They are the same orders the farm app shows.'}>
        <Link to="/admin/orders/new"><Button><Plus className="size-4" />New order</Button></Link>
      </PageHeader>
      <Card className="mb-4 flex flex-wrap items-center gap-2 p-3">
        {shipments ? (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={() => set('date', shift(day, -1))} aria-label="Previous day"><ChevronLeft className="size-4" /></Button>
            <Input type="date" className="w-40" value={day} onChange={(e) => set('date', e.target.value)} />
            <Button variant="ghost" size="sm" onClick={() => set('date', shift(day, 1))} aria-label="Next day"><ChevronRight className="size-4" /></Button>
            <Button variant="outline" size="sm" onClick={() => set('date', todayIso())}>Today</Button>
            <span className="ml-2 text-sm text-ink-soft">{date(day, { weekday: 'long', day: 'numeric', month: 'long' })} · {orders.length} orders</span>
          </div>
        ) : (
          <>
            <form className="relative w-60" onSubmit={(e) => { e.preventDefault(); set('q', q); }}><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-soft" /><Input className="pl-9" placeholder="Order no., name, phone" value={q} onChange={(e) => setQ(e.target.value)} /></form>
            <Select className="w-44" value={status} onChange={(e) => set('status', e.target.value)}>
              <option value="">All statuses</option><option value="open">Open (not delivered)</option>
              {['confirmed', 'reserved', 'preparing', 'packed', 'out_for_delivery', 'delivered', 'cancelled'].map((s) => <option key={s} value={s}>{label(s)}</option>)}
            </Select>
            <Select className="w-40" value={channel} onChange={(e) => set('channel', e.target.value)}>
              <option value="">All channels</option>{['website', 'whatsapp', 'subscription', 'phone', 'direct'].map((s) => <option key={s} value={s}>{label(s)}</option>)}
            </Select>
            <Select className="w-48" value={scope} onChange={(e) => set('scope', e.target.value)}><option value="store">Store orders</option><option value="all">All farm orders</option></Select>
          </>
        )}
      </Card>
      {isLoading ? <Spinner /> : !orders.length ? <Card><Empty title={shipments ? 'Nothing to deliver on this day' : 'No orders match'} /></Card> : shipments ? (
        <div className="space-y-5">
          {groups.map((g) => (
            <div key={g.s}>
              <h2 className="mb-2 font-sans text-sm font-semibold uppercase tracking-wider text-ink-soft">{label(g.s)} · {g.list.length}</h2>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {g.list.map((o) => (
                  <Card key={o.id} className="flex flex-col gap-2 p-4 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div><Link to={`/admin/orders/${o.id}`} className="font-semibold hover:text-leaf">{o.order_number}</Link><p className="text-ink-soft">{o.customer_name} · {label(o.channel)}</p></div>
                      <Badge tone={PAY_TONE[o.payment_status]}>{label(o.payment_status)}</Badge>
                    </div>
                    <p className="text-ink-soft">{o.delivery_window ?? 'Any time'}</p>
                    <p className="line-clamp-3 whitespace-pre-line">{o.delivery_address}</p>
                    <ul className="text-ink-soft">{o.items.map((i: string) => <li key={i}>• {i}</li>)}</ul>
                    <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                      {(o.contact_phone ?? o.customer_phone) ? <a href={`tel:${o.contact_phone ?? o.customer_phone}`} className="flex items-center gap-1 text-leaf"><Phone className="size-3.5" />{o.contact_phone ?? o.customer_phone}</a> : <span />}
                      {NEXT_ACTION[o.status] && <Button size="sm" loading={advance.isPending && advance.variables?.id === o.id} onClick={() => advance.mutate({ id: o.id, to: NEXT_ACTION[o.status]!.to })}>{NEXT_ACTION[o.status]!.label}</Button>}
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-line text-left text-xs uppercase tracking-wider text-ink-soft"><tr>
              <th className="p-3">Order</th><th className="p-3">Customer</th><th className="p-3">Channel</th><th className="p-3">Delivery</th><th className="p-3">Status</th><th className="p-3">Payment</th><th className="p-3 text-right">Total</th><th className="p-3" />
            </tr></thead>
            <tbody className="divide-y divide-line">
              {orders.map((o) => (
                <tr key={o.id} className="hover:bg-sage/40">
                  <td className="p-3"><Link to={`/admin/orders/${o.id}`} className="font-semibold hover:text-leaf">{o.order_number}</Link><p className="text-xs text-ink-soft">{date(o.order_date)}</p></td>
                  <td className="p-3">{o.customer_name}<p className="text-xs text-ink-soft">{o.contact_phone ?? o.customer_phone}</p></td>
                  <td className="p-3 capitalize">{label(o.channel)}</td>
                  <td className="p-3">{date(o.delivery_date)}<p className="text-xs text-ink-soft">{o.delivery_window}</p></td>
                  <td className="p-3"><Badge tone={STAGE_TONE[o.stage]}>{label(o.status)}</Badge></td>
                  <td className="p-3"><Badge tone={PAY_TONE[o.payment_status]}>{label(o.payment_status)}</Badge><p className="text-xs text-ink-soft">{label(o.payment_method)}</p></td>
                  <td className="p-3 text-right font-semibold tabular">{inr(o.total)}</td>
                  <td className="p-3 text-right">{NEXT_ACTION[o.status] && <Button size="sm" variant="outline" loading={advance.isPending && advance.variables?.id === o.id} onClick={() => advance.mutate({ id: o.id, to: NEXT_ACTION[o.status]!.to })}>{NEXT_ACTION[o.status]!.label}</Button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.total > 50 && (
            <div className="flex items-center justify-between border-t border-line p-3 text-sm">
              <span className="text-ink-soft">{data.total} orders</span>
              <div className="flex gap-2"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => set('page', String(page - 1))}>Previous</Button><Button size="sm" variant="outline" disabled={page * 50 >= data.total} onClick={() => set('page', String(page + 1))}>Next</Button></div>
            </div>
          )}
        </Card>
      )}
    </>
  );
}
