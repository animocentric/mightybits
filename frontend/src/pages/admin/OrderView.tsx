import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ChevronLeft, MapPin, Phone, Mail } from 'lucide-react';
import { api, errMsg } from '@/lib/api';
import { date, dateTime, grams, inr, label, waLink } from '@/lib/format';
import { Badge, Button, Card, Field, Input, Modal, Select, Spinner } from '@/components/ui';
import { WhatsAppIcon } from '@/components/Layout';
import { NEXT_ACTION } from './Orders';
import { can, PageHeader, useAdminMe } from './AdminApp';

const BACK: Record<string, { to: string; label: string }[]> = {
  reserved: [{ to: 'confirmed', label: 'Release stock' }],
  preparing: [{ to: 'reserved', label: 'Back to reserved' }],
  out_for_delivery: [{ to: 'packed', label: 'Delivery failed (return)' }],
};

export default function OrderView() {
  const { id } = useParams();
  const qc = useQueryClient();
  const { data: me } = useAdminMe();
  const { data: meta } = useQuery({ queryKey: ['admin', 'meta'], queryFn: () => api.get('/admin/meta') });
  const { data: o, isLoading } = useQuery({ queryKey: ['admin', 'order', id], queryFn: () => api.get(`/admin/orders/${id}`).then((r) => r.order) });
  const [pay, setPay] = useState<{ amount: string; method: string; reference: string } | null>(null);
  const [cancel, setCancel] = useState<string | null>(null);
  const [deliver, setDeliver] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ delivery_date: string; delivery_window: string; tracking_note: string } | null>(null);
  const done = (r: any) => { qc.setQueryData(['admin', 'order', id], r.order); qc.invalidateQueries({ queryKey: ['admin', 'orders'] }); qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] }); };
  const status = useMutation({ mutationFn: (b: any) => api.post(`/admin/orders/${id}/status`, b), onSuccess: (r) => { done(r); setCancel(null); setDeliver(null); toast.success('Status updated'); }, onError: (e) => toast.error(errMsg(e)) });
  const payment = useMutation({ mutationFn: () => api.post(`/admin/orders/${id}/payments`, { amount: Number(pay!.amount), method: pay!.method, reference: pay!.reference || null }), onSuccess: (r) => { done(r); setPay(null); toast.success('Payment recorded'); }, onError: (e) => toast.error(errMsg(e)) });
  const patch = useMutation({ mutationFn: () => api.patch(`/admin/orders/${id}`, { ...edit, delivery_window: edit!.delivery_window || null, tracking_note: edit!.tracking_note || null }), onSuccess: (r) => { done(r); setEdit(null); toast.success('Saved'); }, onError: (e) => toast.error(errMsg(e)) });
  if (isLoading || !o) return <Spinner />;
  const next = NEXT_ACTION[o.status];
  const outstanding = o.total - o.amount_paid;
  const phone = o.contact_phone ?? o.customer_phone;

  return (
    <>
      <Link to="/admin/orders" className="mb-3 inline-flex items-center gap-1 text-sm text-ink-soft hover:text-ink"><ChevronLeft className="size-4" />Orders</Link>
      <PageHeader title={`Order ${o.order_number}`} sub={`${label(o.channel)} · placed ${date(o.order_date)}${o.subscription ? ` · subscription ${o.subscription.code}` : ''}`}>
        {BACK[o.status]?.map((b) => <Button key={b.to} variant="outline" loading={status.isPending} onClick={() => status.mutate({ to: b.to })}>{b.label}</Button>)}
        {!['delivered', 'cancelled'].includes(o.status) && o.status !== 'out_for_delivery' && <Button variant="ghost" className="text-danger" onClick={() => setCancel('')}>Cancel order</Button>}
        {next && <Button loading={status.isPending} onClick={() => (next.to === 'delivered' ? setDeliver(o.contact_name ?? o.customer_name) : status.mutate({ to: next.to }))}>{next.label}</Button>}
      </PageHeader>
      <div className="mb-5 flex flex-wrap gap-2"><Badge tone="dark">{label(o.status)}</Badge><Badge tone="blue">Delivery: {label(o.delivery_status)}</Badge><Badge tone={o.payment_status === 'paid' ? 'green' : 'amber'}>Payment: {label(o.payment_status)}</Badge></div>

      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Card className="p-5">
            <h2 className="mb-3 font-sans font-semibold">Items</h2>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-line">
                {o.items.map((i: any) => <tr key={i.id}><td className="py-2">{i.name}<p className="text-xs text-ink-soft">{i.variety} · {grams(i.total_grams)}</p></td><td className="py-2 text-right">{i.quantity} × {inr(i.unit_price, 2)}</td><td className="py-2 text-right font-semibold tabular">{inr(i.line_total, 2)}</td></tr>)}
              </tbody>
            </table>
            <div className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
              <div className="flex justify-between"><span className="text-ink-soft">Subtotal</span><span>{inr(o.subtotal, 2)}</span></div>
              <div className="flex justify-between"><span className="text-ink-soft">Delivery</span><span>{inr(o.delivery_fee, 2)}</span></div>
              {o.discount > 0 && <div className="flex justify-between"><span className="text-ink-soft">Discount</span><span>−{inr(o.discount, 2)}</span></div>}
              <div className="flex justify-between text-base font-bold"><span>Total</span><span>{inr(o.total, 2)}</span></div>
              <div className="flex justify-between"><span className="text-ink-soft">Paid</span><span>{inr(o.amount_paid, 2)}</span></div>
            </div>
          </Card>
          <Card className="p-5">
            <h2 className="mb-3 font-sans font-semibold">Harvest lots reserved</h2>
            {o.reservations.length ? (
              <ul className="space-y-1 text-sm">{o.reservations.map((r: any) => <li key={r.id} className="flex justify-between"><span>{r.lot_code} <span className="text-ink-soft">(best before {date(r.best_before)})</span></span><span>{grams(Number(r.quantity_g))} · <span className="capitalize text-ink-soft">{r.status}</span></span></li>)}</ul>
            ) : <p className="text-sm text-ink-soft">{o.status === 'confirmed' ? 'No stock reserved yet. Use "Reserve stock" when the harvest is in.' : 'None.'}</p>}
          </Card>
          <Card className="p-5">
            <h2 className="mb-3 font-sans font-semibold">History</h2>
            <ol className="space-y-2 text-sm">{o.events.map((e: any, i: number) => <li key={i} className="flex gap-3"><span className="w-32 shrink-0 text-ink-soft">{dateTime(e.occurred_at)}</span><span>{e.title}{e.user_name && <span className="text-ink-soft"> · {e.user_name}</span>}{e.notes && <span className="block text-ink-soft">{e.notes}</span>}</span></li>)}</ol>
          </Card>
        </div>
        <div className="space-y-5">
          <Card className="space-y-2 p-5 text-sm">
            <h2 className="font-sans font-semibold">Customer</h2>
            <p className="font-medium">{o.customer_name}</p>
            {phone && <a href={`tel:${phone}`} className="flex items-center gap-2 text-leaf"><Phone className="size-4" />{phone}</a>}
            {(o.contact_email ?? o.customer_email) && <p className="flex items-center gap-2 text-ink-soft"><Mail className="size-4" />{o.contact_email ?? o.customer_email}</p>}
            {phone && <a href={waLink('91' + phone.replace(/\D/g, '').slice(-10), `Hi ${o.customer_name}, this is MightyBits about your order ${o.order_number}.`)} target="_blank" rel="noreferrer"><Button size="sm" variant="whatsapp" className="mt-1"><WhatsAppIcon className="size-4" />WhatsApp customer</Button></a>}
          </Card>
          <Card className="space-y-2 p-5 text-sm">
            <div className="flex items-center justify-between"><h2 className="font-sans font-semibold">Delivery</h2>{!['delivered', 'cancelled'].includes(o.status) && <button className="text-sm font-medium text-leaf" onClick={() => setEdit({ delivery_date: o.delivery_date ?? '', delivery_window: o.delivery_window ?? '', tracking_note: o.tracking_note ?? '' })}>Edit</button>}</div>
            <p><b>{date(o.delivery_date, { weekday: 'long', day: 'numeric', month: 'long' })}</b>{o.delivery_window && `, ${o.delivery_window}`}</p>
            <p className="flex gap-2 whitespace-pre-line text-ink-soft"><MapPin className="mt-0.5 size-4 shrink-0" />{o.delivery_address}</p>
            {o.tracking_note && <p className="rounded-lg bg-info-soft p-2 text-info">Note to customer: {o.tracking_note}</p>}
            {o.delivered_at && <p className="text-ink-soft">Delivered {dateTime(o.delivered_at)}{o.recipient_name ? ` to ${o.recipient_name}` : ''}</p>}
            {o.notes && <p className="whitespace-pre-line rounded-lg bg-sage p-2">{o.notes}</p>}
          </Card>
          <Card className="space-y-3 p-5 text-sm">
            <div className="flex items-center justify-between"><h2 className="font-sans font-semibold">Payments</h2>{outstanding > 0.004 && o.status !== 'cancelled' && can(me?.admin, 'payments.manage') && <Button size="sm" onClick={() => setPay({ amount: outstanding.toFixed(2), method: o.payment_method ?? 'cash', reference: '' })}>Record payment</Button>}</div>
            {o.payments.length ? o.payments.map((p: any) => <div key={p.id} className="flex justify-between"><span className={p.voided ? 'line-through' : ''}>{dateTime(p.paid_at)} · {label(p.method)}{p.reference ? ` · ${p.reference}` : ''}</span><span className="tabular">{inr(Number(p.amount), 2)}</span></div>) : <p className="text-ink-soft">No payments yet. Customer chose {label(o.payment_method) || '—'}.</p>}
          </Card>
        </div>
      </div>

      <Modal open={!!pay} onClose={() => setPay(null)} title="Record payment">
        {pay && <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); payment.mutate(); }}>
          <Field label="Amount (₹)"><Input type="number" step="0.01" min="0.01" max={outstanding} value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></Field>
          <Field label="Method"><Select value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>{meta?.payment_methods.map((m: string) => <option key={m} value={m}>{label(m)}</option>)}</Select></Field>
          <Field label="Reference (UPI txn id etc.)"><Input value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} /></Field>
          <Button type="submit" loading={payment.isPending}>Save payment</Button>
        </form>}
      </Modal>
      <Modal open={cancel !== null} onClose={() => setCancel(null)} title="Cancel order">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); status.mutate({ to: 'cancelled', notes: cancel || null }); }}>
          <p className="text-sm text-ink-soft">Reserved stock is released back to the website. {['packed'].includes(o.status) && 'Packed stock is NOT returned automatically: adjust it in the farm app.'}</p>
          <Field label="Reason"><Input value={cancel ?? ''} onChange={(e) => setCancel(e.target.value)} required={o.status === 'packed'} /></Field>
          <Button variant="danger" type="submit" loading={status.isPending}>Cancel order</Button>
        </form>
      </Modal>
      <Modal open={deliver !== null} onClose={() => setDeliver(null)} title="Confirm delivery">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); status.mutate({ to: 'delivered', recipient_name: deliver || null }); }}>
          <Field label="Received by"><Input value={deliver ?? ''} onChange={(e) => setDeliver(e.target.value)} /></Field>
          {outstanding > 0.004 && <p className="rounded-lg bg-warn-soft p-2 text-sm text-warn">{inr(outstanding, 2)} is still unpaid. Record the payment after delivery.</p>}
          <Button type="submit" loading={status.isPending}>Mark delivered</Button>
        </form>
      </Modal>
      <Modal open={!!edit} onClose={() => setEdit(null)} title="Delivery details">
        {edit && <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); patch.mutate(); }}>
          <Field label="Delivery date"><Input type="date" value={edit.delivery_date} onChange={(e) => setEdit({ ...edit, delivery_date: e.target.value })} /></Field>
          <Field label="Time slot"><Input value={edit.delivery_window} onChange={(e) => setEdit({ ...edit, delivery_window: e.target.value })} /></Field>
          <Field label="Note shown to the customer" hint="e.g. rider name and phone, or 'arriving by 9 AM'"><Input value={edit.tracking_note} onChange={(e) => setEdit({ ...edit, tracking_note: e.target.value })} maxLength={255} /></Field>
          <Button type="submit" loading={patch.isPending}>Save</Button>
        </form>}
      </Modal>
    </>
  );
}
