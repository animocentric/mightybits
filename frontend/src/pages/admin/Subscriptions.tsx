import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Plus } from 'lucide-react';
import { api, errMsg } from '@/lib/api';
import type { Plan } from '@/lib/store';
import { WEEKDAYS, date, inr, label } from '@/lib/format';
import { Badge, Button, Card, Empty, Field, Input, Modal, Select, Spinner, Textarea } from '@/components/ui';
import { AddressFields, emptyAddress, type Address } from '@/components/AddressPicker';
import CustomerPicker, { type FarmCustomer } from './CustomerPicker';
import { PageHeader } from './AdminApp';

const TONE: Record<string, any> = { pending_payment: 'amber', active: 'green', paused: 'gray', completed: 'blue', cancelled: 'red' };

export default function Subscriptions() {
  const qc = useQueryClient();
  const [status, setStatus] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'subs', status], queryFn: () => api.get(`/admin/subscriptions?status=${status}`).then((r) => r.subscriptions as any[]) });
  return (
    <>
      <PageHeader title="Subscriptions" sub="Activating a subscription schedules its weekly orders in the farm app. Each week's order is created automatically before delivery.">
        <Select className="w-48" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All</option>{Object.keys(TONE).map((s) => <option key={s} value={s}>{label(s)}</option>)}</Select>
        <Button onClick={() => setCreating(true)}><Plus className="size-4" />WhatsApp subscription</Button>
      </PageHeader>
      {isLoading ? <Spinner /> : !data?.length ? <Card><Empty title="No subscriptions" /></Card> : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-line text-left text-xs uppercase tracking-wider text-ink-soft"><tr><th className="p-3">Code</th><th className="p-3">Customer</th><th className="p-3">Plan</th><th className="p-3">Day</th><th className="p-3">Progress</th><th className="p-3">Status</th><th className="p-3">Payment</th></tr></thead>
            <tbody className="divide-y divide-line">
              {data.map((s) => (
                <tr key={s.id} className="cursor-pointer hover:bg-sage/40" onClick={() => setOpenId(s.id)}>
                  <td className="p-3 font-semibold">{s.code}<p className="text-xs font-normal text-ink-soft">{label(s.channel)} · {date(s.created_at)}</p></td>
                  <td className="p-3">{s.customer_name}<p className="text-xs text-ink-soft">{s.customer_phone}</p></td>
                  <td className="p-3">{s.plan_name}<p className="text-xs text-ink-soft">{inr(s.price)}</p></td>
                  <td className="p-3">{WEEKDAYS[s.delivery_weekday]}</td>
                  <td className="p-3">{s.delivered}/{s.deliveries}{s.next_delivery_date && s.status === 'active' && <p className="text-xs text-ink-soft">next {date(s.next_delivery_date)}</p>}</td>
                  <td className="p-3"><Badge tone={TONE[s.status]}>{label(s.status)}</Badge></td>
                  <td className="p-3"><Badge tone={s.payment_status === 'paid' ? 'green' : 'amber'}>{s.payment_status}</Badge><p className="text-xs text-ink-soft">{label(s.payment_method)}</p></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {openId && <SubDetail id={openId} onClose={() => setOpenId(null)} onChanged={() => qc.invalidateQueries({ queryKey: ['admin'] })} />}
      {creating && <NewSub onClose={() => setCreating(false)} onCreated={(id) => { setCreating(false); qc.invalidateQueries({ queryKey: ['admin', 'subs'] }); setOpenId(id); }} />}
    </>
  );
}

function SubDetail({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const qc = useQueryClient();
  const { data: s } = useQuery({ queryKey: ['admin', 'sub', id], queryFn: () => api.get(`/admin/subscriptions/${id}`).then((r) => r.subscription) });
  const { data: meta } = useQuery({ queryKey: ['admin', 'meta'], queryFn: () => api.get('/admin/meta') });
  const [pay, setPay] = useState({ method: '', reference: '', start_date: '' });
  const act = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: any }) => api.post(`/admin/subscriptions/${id}/${path}`, body ?? {}),
    onSuccess: (r) => { qc.setQueryData(['admin', 'sub', id], r.subscription); onChanged(); toast.success('Subscription updated'); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Modal open onClose={onClose} title={s ? `${s.code} · ${s.plan_snapshot.name}` : 'Subscription'} wide>
      {!s ? <Spinner /> : (
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap gap-2"><Badge tone={TONE[s.status]}>{label(s.status)}</Badge><Badge tone={s.payment_status === 'paid' ? 'green' : 'amber'}>{s.payment_status} · {label(s.payment_method)}</Badge>{s.payment_reference && <Badge>Ref {s.payment_reference}</Badge>}</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-sage p-3"><p className="font-semibold">{s.customer_name}</p><p className="text-ink-soft">{s.customer_phone} · {s.customer_email}</p><p className="mt-1 whitespace-pre-line">{s.address_text}</p></div>
            <div className="rounded-xl bg-sage p-3"><p>{inr(s.price)} · {s.plan_snapshot.deliveries} deliveries every <b>{s.weekday_name}</b>{s.delivery_window ? `, ${s.delivery_window}` : ''}</p><p className="mt-1 text-ink-soft">Box: {s.box_text}</p>{s.start_date && <p className="mt-1">{date(s.start_date)} → {date(s.end_date)}</p>}{s.notes && <p className="mt-1 italic">"{s.notes}"</p>}</div>
          </div>
          {s.status === 'pending_payment' && (
            <div className="space-y-3 rounded-xl border border-warn/30 bg-warn-soft/40 p-4">
              <p className="font-semibold">Activate: schedule the weekly deliveries</p>
              <div className="grid gap-2 sm:grid-cols-3">
                <Field label="Payment method"><Select value={pay.method || s.payment_method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>{meta?.payment_methods.map((m: string) => <option key={m} value={m}>{label(m)}</option>)}</Select></Field>
                <Field label="Reference"><Input value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} placeholder="UPI txn id" /></Field>
                <Field label={`First delivery (${s.weekday_name})`} hint="Blank = earliest"><Input type="date" value={pay.start_date} onChange={(e) => setPay({ ...pay, start_date: e.target.value })} /></Field>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button loading={act.isPending} onClick={() => act.mutate({ path: 'activate', body: { paid: true, method: pay.method || null, reference: pay.reference || null, start_date: pay.start_date || null } })}>Payment received · activate</Button>
                <Button variant="outline" loading={act.isPending} onClick={() => act.mutate({ path: 'activate', body: { paid: false, method: pay.method || null, start_date: pay.start_date || null } })}>Activate, collect on delivery</Button>
              </div>
            </div>
          )}
          {s.payment_status === 'unpaid' && s.status !== 'pending_payment' && s.status !== 'cancelled' && (
            <div className="flex flex-wrap items-end gap-2"><Field label="Reference"><Input value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} /></Field><Button loading={act.isPending} onClick={() => act.mutate({ path: 'mark-paid', body: { method: pay.method || null, reference: pay.reference || null } })}>Mark {inr(s.price)} received</Button></div>
          )}
          <div>
            <p className="mb-2 font-semibold">Weekly orders ({s.delivered} delivered of {s.plan_snapshot.deliveries})</p>
            {s.orders.length ? <div className="divide-y divide-line rounded-xl border border-line">{s.orders.map((o: any) => <Link key={o.id} to={`/admin/orders/${o.id}`} className="flex justify-between px-3 py-2 hover:bg-sage/40"><span>{o.order_number} · {date(o.delivery_date)}</span><span className="capitalize text-ink-soft">{label(o.status)} · {o.payment_status}</span></Link>)}</div>
              : <p className="text-ink-soft">{s.status === 'active' ? `The farm app creates each order a couple of days before delivery (next: ${date(s.next_delivery_date ?? s.start_date)}).` : 'None yet.'}</p>}
          </div>
          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            {s.status === 'active' && <Button variant="outline" loading={act.isPending} onClick={() => act.mutate({ path: 'pause' })}>Pause</Button>}
            {s.status === 'paused' && <Button loading={act.isPending} onClick={() => act.mutate({ path: 'resume' })}>Resume (re-schedules remaining weeks)</Button>}
            {!['completed', 'cancelled'].includes(s.status) && <Button variant="ghost" className="text-danger" onClick={() => { const reason = prompt('Reason for cancelling?'); if (reason !== null) act.mutate({ path: 'cancel', body: { reason } }); }}>Cancel subscription</Button>}
          </div>
        </div>
      )}
    </Modal>
  );
}

function NewSub({ onClose, onCreated }: { onClose: () => void; onCreated: (id: number) => void }) {
  const { data: plans } = useQuery({ queryKey: ['admin', 'plans'], queryFn: () => api.get<{ plans: Plan[] }>('/admin/plans').then((r) => r.plans) });
  const { data: settings } = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api.get('/admin/settings').then((r) => r.settings) });
  const { data: meta } = useQuery({ queryKey: ['admin', 'meta'], queryFn: () => api.get('/admin/meta') });
  const [customer, setCustomer] = useState<FarmCustomer | null>(null);
  const [address, setAddress] = useState<Address>(emptyAddress());
  const [f, setF] = useState({ plan_id: 0, delivery_weekday: 0, payment_method: 'upi', notes: '', greens: 'rotate' });
  const { data: greens } = useQuery({ queryKey: ['plans-public'], queryFn: () => api.get('/shop/plans').then((r) => r.greens as { box_label: string; products: { product_id: number; name: string }[] }) });
  const create = useMutation({
    mutationFn: () => api.post('/admin/subscriptions', { customer_id: customer!.id, plan_id: f.plan_id || plans![0].id, delivery_weekday: f.delivery_weekday || settings.subscriptions.weekdays[0], address, payment_method: f.payment_method, notes: f.notes || null, channel: 'whatsapp', greens_choice: f.greens || null }),
    onSuccess: (r) => { toast.success(`Created ${r.subscription.code}`); onCreated(r.subscription.id); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Modal open onClose={onClose} title="New subscription (WhatsApp / phone)" wide>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
        <CustomerPicker value={customer} onChange={(c) => { setCustomer(c); if (c) setAddress({ ...emptyAddress(c.name, (c.phone ?? '').replace(/\D/g, '').slice(-10)), line1: c.delivery_address ?? '' }); }} />
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Plan"><Select value={f.plan_id} onChange={(e) => setF({ ...f, plan_id: Number(e.target.value) })}>{plans?.map((p) => <option key={p.id} value={p.id}>{p.name} · {inr(p.price)}</option>)}</Select></Field>
          <Field label="Delivery day"><Select value={f.delivery_weekday} onChange={(e) => setF({ ...f, delivery_weekday: Number(e.target.value) })}>{settings?.subscriptions.weekdays.map((d: number) => <option key={d} value={d}>{WEEKDAYS[d]}</option>)}</Select></Field>
          <Field label="Payment"><Select value={f.payment_method} onChange={(e) => setF({ ...f, payment_method: e.target.value })}>{meta?.payment_methods.map((m: string) => <option key={m} value={m}>{label(m)}</option>)}</Select></Field>
        </div>
        <Field label="Greens" hint={greens ? `One ${greens.box_label} box each week` : undefined}>
          <Select value={f.greens} onChange={(e) => setF({ ...f, greens: e.target.value })}>
            <option value="rotate">Rotate weekly (a different variety each week)</option>
            {greens?.products.map((g) => <option key={g.product_id} value={`product:${g.product_id}`}>{g.name}</option>)}
            <option value="">Plan's default box (set in Plans)</option>
          </Select>
        </Field>
        <AddressFields value={address} onChange={setAddress} />
        <Field label="Notes"><Textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        <Button type="submit" loading={create.isPending} disabled={!customer}>Create (then activate when paid)</Button>
      </form>
    </Modal>
  );
}
