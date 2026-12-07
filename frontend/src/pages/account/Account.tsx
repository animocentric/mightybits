import { useState } from 'react';
import { Link, NavLink, Navigate, Outlet } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ChevronRight, LogOut, MapPin, Package, Pencil, Repeat, Trash2, User } from 'lucide-react';
import { api, errMsg } from '@/lib/api';
import { useLogout, useMe, useStoreConfig } from '@/lib/store';
import { date, inr, label, waLink } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Badge, Button, Card, Empty, Field, Input, Modal, Spinner } from '@/components/ui';
import { AddressFields, emptyAddress, type Address } from '@/components/AddressPicker';

export const STAGE_TONE: Record<string, 'green' | 'gray' | 'amber' | 'red' | 'blue'> = {
  confirmed: 'blue', harvesting: 'amber', packed: 'amber', out_for_delivery: 'amber', delivered: 'green', cancelled: 'red', delivery_failed: 'red',
};
export const STAGE_LABEL: Record<string, string> = {
  confirmed: 'Confirmed', harvesting: 'Harvesting', packed: 'Packed', out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled', delivery_failed: 'Delivery missed',
};

export default function AccountLayout() {
  const { data: me, isLoading } = useMe();
  const logout = useLogout();
  if (isLoading) return <Spinner className="py-40" />;
  if (!me) return <Navigate to="/login?next=/account" replace />;
  const tabs = [
    { to: '/account', label: 'Orders', icon: Package, end: true },
    { to: '/account/subscriptions', label: 'Subscriptions', icon: Repeat },
    { to: '/account/addresses', label: 'Addresses', icon: MapPin },
    { to: '/account/profile', label: 'Profile', icon: User },
  ];
  return (
    <div className="container-x py-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-sm text-ink-soft">Hello,</p><h1 className="text-4xl font-bold">{me.name}</h1></div>
        <Button variant="ghost" size="sm" onClick={async () => { await logout(); toast.success('Signed out'); }}><LogOut className="size-4" />Sign out</Button>
      </div>
      <div className="mb-6 flex gap-1 overflow-x-auto border-b border-line">
        {tabs.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => cn('-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-3 text-sm font-semibold', isActive ? 'border-leaf text-leaf' : 'border-transparent text-ink-soft hover:text-ink')}>
            <t.icon className="size-4" />{t.label}
          </NavLink>
        ))}
      </div>
      <Outlet />
    </div>
  );
}

interface OrderRow { id: number; order_number: string; order_date: string; delivery_date: string | null; delivery_window: string | null; status: string; stage: string; payment_status: string; channel: string; total: number; item_count: number; recurring_order_id: number | null }

export function Orders() {
  const { data, isLoading } = useQuery({ queryKey: ['account', 'orders'], queryFn: () => api.get<{ orders: OrderRow[] }>('/account/orders').then((r) => r.orders) });
  if (isLoading) return <Spinner />;
  if (!data?.length) return <Empty title="No orders yet" icon={<Package className="size-6" />}><Link to="/shop"><Button className="mt-2">Start shopping</Button></Link></Empty>;
  return (
    <Card className="divide-y divide-line">
      {data.map((o) => (
        <Link key={o.id} to={`/account/orders/${o.order_number}`} className="flex items-center gap-4 p-4 hover:bg-sage/50">
          <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-sage text-leaf">{o.recurring_order_id ? <Repeat className="size-5" /> : <Package className="size-5" />}</div>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{o.order_number} {o.recurring_order_id && <span className="text-xs font-normal text-ink-soft">· subscription box</span>}</p>
            <p className="text-sm text-ink-soft">{o.item_count} item{o.item_count === 1 ? '' : 's'} · delivery {date(o.delivery_date)}{o.delivery_window ? `, ${o.delivery_window}` : ''}</p>
          </div>
          <div className="text-right">
            <Badge tone={STAGE_TONE[o.stage]}>{STAGE_LABEL[o.stage]}</Badge>
            <p className="mt-1 text-sm font-semibold tabular">{inr(o.total)}</p>
          </div>
          <ChevronRight className="size-4 text-ink-soft" />
        </Link>
      ))}
    </Card>
  );
}

export function Subscriptions() {
  const qc = useQueryClient();
  const { data: cfg } = useStoreConfig();
  const { data, isLoading } = useQuery({ queryKey: ['account', 'subs'], queryFn: () => api.get<{ subscriptions: any[] }>('/account/subscriptions').then((r) => r.subscriptions) });
  const act = useMutation({
    mutationFn: ({ id, action }: { id: number; action: string }) => api.post(`/account/subscriptions/${id}/${action}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['account'] }); toast.success('Subscription updated'); },
    onError: (e) => toast.error(errMsg(e)),
  });
  if (isLoading) return <Spinner />;
  if (!data?.length) return <Empty title="No subscriptions yet" icon={<Repeat className="size-6" />}><Link to="/subscriptions"><Button className="mt-2">See plans</Button></Link></Empty>;
  const tone: Record<string, any> = { pending_payment: 'amber', active: 'green', paused: 'gray', completed: 'blue', cancelled: 'red' };
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {data.map((s) => (
        <Card key={s.id} className="space-y-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <div><p className="font-display text-xl font-semibold">{s.plan_snapshot.name}</p><p className="text-sm text-ink-soft">{s.code} · every {s.weekday_name}</p></div>
            <Badge tone={tone[s.status]}>{label(s.status)}</Badge>
          </div>
          {s.status === 'pending_payment' && (
            <div className="rounded-xl bg-warn-soft p-3 text-sm text-warn">
              Waiting for payment of <b>{inr(s.price)}</b> ({label(s.payment_method)}). {cfg?.payments.upi_id && s.payment_method === 'upi' && <>Pay to <b>{cfg.payments.upi_id}</b> with reference <b>{s.code}</b>. </>}Deliveries are scheduled once we confirm.
            </div>
          )}
          {s.start_date && (
            <div className="grid grid-cols-3 gap-2 text-center text-sm">
              <div className="rounded-xl bg-sage p-2"><p className="text-xs text-ink-soft">Delivered</p><p className="font-bold">{s.delivered} / {s.plan_snapshot.deliveries}</p></div>
              <div className="rounded-xl bg-sage p-2"><p className="text-xs text-ink-soft">Next box</p><p className="font-bold">{s.status === 'active' ? date(s.next_delivery_date ?? s.start_date) : '—'}</p></div>
              <div className="rounded-xl bg-sage p-2"><p className="text-xs text-ink-soft">Ends</p><p className="font-bold">{date(s.end_date)}</p></div>
            </div>
          )}
          <p className="text-sm text-ink-soft">Each box: {s.plan_snapshot.items.map((i: any) => `${i.product_name} ${i.label}${i.quantity > 1 ? ` × ${i.quantity}` : ''}`).join(', ')}</p>
          <div className="flex flex-wrap gap-2">
            {s.status === 'active' && <Button size="sm" variant="outline" loading={act.isPending} onClick={() => act.mutate({ id: s.id, action: 'pause' })}>Pause deliveries</Button>}
            {s.status === 'paused' && <Button size="sm" loading={act.isPending} onClick={() => act.mutate({ id: s.id, action: 'resume' })}>Resume</Button>}
            {s.status === 'pending_payment' && <Button size="sm" variant="ghost" loading={act.isPending} onClick={() => confirm('Cancel this subscription?') && act.mutate({ id: s.id, action: 'cancel' })}>Cancel</Button>}
            {['active', 'paused'].includes(s.status) && <a href={waLink(cfg?.store.whatsapp ?? '918247620741', `Hi MightyBits! About my subscription ${s.code}:`)} target="_blank" rel="noreferrer"><Button size="sm" variant="ghost">Need a change? Message us</Button></a>}
          </div>
        </Card>
      ))}
    </div>
  );
}

export function Addresses() {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const { data, isLoading } = useQuery({ queryKey: ['account', 'addresses'], queryFn: () => api.get<{ addresses: any[] }>('/account/addresses').then((r) => r.addresses) });
  const [edit, setEdit] = useState<{ id?: number; a: Address & { label?: string } } | null>(null);
  const save = useMutation({
    mutationFn: () => (edit!.id ? api.put(`/account/addresses/${edit!.id}`, edit!.a) : api.post('/account/addresses', edit!.a)),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['account', 'addresses'] }); setEdit(null); toast.success('Address saved'); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({ mutationFn: (id: number) => api.del(`/account/addresses/${id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ['account', 'addresses'] }) });
  if (isLoading) return <Spinner />;
  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        {data?.map((a) => (
          <Card key={a.id} className="p-5">
            <div className="flex justify-between gap-2"><p className="font-semibold">{a.label ?? 'Address'} {a.is_default && <Badge tone="green">Default</Badge>}</p>
              <div className="flex gap-1">
                <button className="rounded-full p-1.5 text-ink-soft hover:bg-sage" onClick={() => setEdit({ id: a.id, a: { ...a, line2: a.line2 ?? '', area: a.area ?? '', landmark: a.landmark ?? '' } })} aria-label="Edit"><Pencil className="size-4" /></button>
                <button className="rounded-full p-1.5 text-ink-soft hover:bg-danger-soft hover:text-danger" onClick={() => confirm('Delete this address?') && del.mutate(a.id)} aria-label="Delete"><Trash2 className="size-4" /></button>
              </div>
            </div>
            <p className="mt-1 text-sm text-ink-soft">{a.name} · {a.phone}<br />{[a.line1, a.line2, a.area, a.landmark, a.city, a.pincode].filter(Boolean).join(', ')}</p>
          </Card>
        ))}
        <button onClick={() => setEdit({ a: { ...emptyAddress(me?.name, me?.phone ?? ''), label: 'Home' } })} className="rounded-2xl border-2 border-dashed border-line p-5 font-semibold text-ink-soft hover:border-leaf hover:text-leaf">+ Add address</button>
      </div>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit address' : 'New address'} wide>
        {edit && (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
            <Field label="Label"><Input value={edit.a.label ?? ''} onChange={(e) => setEdit({ ...edit, a: { ...edit.a, label: e.target.value } })} placeholder="Home, Office…" /></Field>
            <AddressFields value={edit.a} onChange={(a) => setEdit({ ...edit, a: { ...edit.a, ...a } })} />
            <Button type="submit" loading={save.isPending}>Save address</Button>
          </form>
        )}
      </Modal>
    </>
  );
}

export function Profile() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [f, setF] = useState({ name: me?.name ?? '', phone: me?.phone ?? '', current_password: '', new_password: '' });
  const save = useMutation({
    mutationFn: () => api.patch('/auth/profile', { name: f.name, phone: f.phone, ...(f.new_password ? { current_password: f.current_password, new_password: f.new_password } : {}) }),
    onSuccess: (r) => { qc.setQueryData(['me'], r.customer); setF({ ...f, current_password: '', new_password: '' }); toast.success('Profile updated'); },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Card className="max-w-lg p-6">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <Field label="Email"><Input value={me?.email ?? ''} disabled /></Field>
        <Field label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Mobile number"><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <div className="border-t border-line pt-4"><p className="mb-3 text-sm font-semibold">Change password</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {me?.has_password && <Field label="Current password"><Input type="password" value={f.current_password} onChange={(e) => setF({ ...f, current_password: e.target.value })} autoComplete="current-password" /></Field>}
            <Field label="New password"><Input type="password" minLength={8} value={f.new_password} onChange={(e) => setF({ ...f, new_password: e.target.value })} autoComplete="new-password" /></Field>
          </div>
        </div>
        <Button type="submit" loading={save.isPending}>Save changes</Button>
      </form>
    </Card>
  );
}
