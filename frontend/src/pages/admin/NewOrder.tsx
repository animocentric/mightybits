import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { api, errMsg } from '@/lib/api';
import type { Product } from '@/lib/store';
import { inr, label } from '@/lib/format';
import { Button, Card, Field, Input, Select, Textarea } from '@/components/ui';
import { AddressFields, emptyAddress, type Address } from '@/components/AddressPicker';
import CustomerPicker, { type FarmCustomer } from './CustomerPicker';
import { PageHeader } from './AdminApp';

export default function NewOrder() {
  const nav = useNavigate();
  const { data: products } = useQuery({ queryKey: ['admin', 'products'], queryFn: () => api.get<{ products: Product[] }>('/admin/products').then((r) => r.products) });
  const { data: meta } = useQuery({ queryKey: ['admin', 'meta'], queryFn: () => api.get('/admin/meta') });
  const { data: cfg } = useQuery({ queryKey: ['config'], queryFn: () => api.get('/shop/config') });
  const [customer, setCustomer] = useState<FarmCustomer | null>(null);
  const [items, setItems] = useState<{ variant_id: number; quantity: number }[]>([]);
  const [address, setAddress] = useState<Address>(emptyAddress());
  const [f, setF] = useState({ channel: 'whatsapp', delivery_date: '', delivery_window: '', payment_method: 'cash', paid_amount: '', payment_reference: '', delivery_fee: '', discount: '', notes: '', allow_without_stock: false });
  const variants = (products ?? []).flatMap((p) => p.variants.filter((v) => v.is_active).map((v) => ({ ...v, product: p })));
  const subtotal = items.reduce((a, i) => a + (variants.find((v) => v.id === i.variant_id)?.price ?? 0) * i.quantity, 0);
  const create = useMutation({
    mutationFn: () => api.post('/admin/orders', {
      customer_id: customer!.id, items, address, channel: f.channel, delivery_date: f.delivery_date, delivery_window: f.delivery_window || null, payment_method: f.payment_method, notes: f.notes || null,
      allow_without_stock: f.allow_without_stock, delivery_fee: f.delivery_fee === '' ? null : Number(f.delivery_fee), discount: f.discount === '' ? null : Number(f.discount),
      paid_amount: f.paid_amount ? Number(f.paid_amount) : undefined, payment_reference: f.payment_reference || null,
    }),
    onSuccess: (r) => { toast.success(`Order ${r.order.order_number} created (${label(r.order.status)})`); nav(`/admin/orders/${r.order.id}`); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const pick = (c: FarmCustomer | null) => {
    setCustomer(c);
    if (c) setAddress({ ...emptyAddress(c.name, (c.phone ?? '').replace(/\D/g, '').slice(-10)), line1: c.delivery_address ?? '' });
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
      <PageHeader title="New order" sub="For orders taken on WhatsApp or by phone. Stock is reserved straight away from the harvest." />
      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          <Card className="space-y-3 p-5"><h2 className="font-sans font-semibold">Customer</h2><CustomerPicker value={customer} onChange={pick} /></Card>
          <Card className="space-y-3 p-5">
            <h2 className="font-sans font-semibold">Items</h2>
            {items.map((it, idx) => {
              const v = variants.find((x) => x.id === it.variant_id);
              return (
                <div key={idx} className="flex items-center gap-2">
                  <Select value={it.variant_id} onChange={(e) => setItems(items.map((x, i) => (i === idx ? { ...x, variant_id: Number(e.target.value) } : x)))}>
                    {variants.map((x) => <option key={x.id} value={x.id}>{x.product.name} · {x.label} · {inr(x.price)} ({x.available_qty} in stock)</option>)}
                  </Select>
                  <Input type="number" min={1} className="w-24" value={it.quantity} onChange={(e) => setItems(items.map((x, i) => (i === idx ? { ...x, quantity: Math.max(1, Number(e.target.value)) } : x)))} />
                  <span className="w-20 text-right text-sm font-semibold">{inr((v?.price ?? 0) * it.quantity)}</span>
                  <button type="button" className="p-2 text-ink-soft hover:text-danger" onClick={() => setItems(items.filter((_, i) => i !== idx))} aria-label="Remove"><Trash2 className="size-4" /></button>
                </div>
              );
            })}
            <Button type="button" size="sm" variant="outline" disabled={!variants.length} onClick={() => setItems([...items, { variant_id: variants[0].id, quantity: 1 }])}>+ Add item</Button>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-leaf" checked={f.allow_without_stock} onChange={(e) => setF({ ...f, allow_without_stock: e.target.checked })} />If stock is short, save as confirmed (reserve later in the farm app)</label>
          </Card>
          <Card className="space-y-3 p-5"><h2 className="font-sans font-semibold">Delivery address</h2><AddressFields value={address} onChange={setAddress} /></Card>
        </div>
        <Card className="h-fit space-y-3 p-5 xl:sticky xl:top-6">
          <Field label="Channel"><Select value={f.channel} onChange={(e) => setF({ ...f, channel: e.target.value })}>{['whatsapp', 'phone', 'direct'].map((c) => <option key={c} value={c}>{label(c)}</option>)}</Select></Field>
          <Field label="Delivery date"><Input type="date" required value={f.delivery_date} onChange={(e) => setF({ ...f, delivery_date: e.target.value })} /></Field>
          <Field label="Time slot"><Select value={f.delivery_window} onChange={(e) => setF({ ...f, delivery_window: e.target.value })}><option value="">Any time</option>{cfg?.delivery.windows.map((w: string) => <option key={w}>{w}</option>)}</Select></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Delivery fee" hint={`Default ${inr(cfg?.delivery.fee)}`}><Input type="number" min={0} value={f.delivery_fee} onChange={(e) => setF({ ...f, delivery_fee: e.target.value })} placeholder="auto" /></Field>
            <Field label="Discount ₹"><Input type="number" min={0} value={f.discount} onChange={(e) => setF({ ...f, discount: e.target.value })} /></Field>
          </div>
          <Field label="Payment method"><Select value={f.payment_method} onChange={(e) => setF({ ...f, payment_method: e.target.value })}>{meta?.payment_methods.map((m: string) => <option key={m} value={m}>{label(m)}</option>)}</Select></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Already paid ₹"><Input type="number" min={0} value={f.paid_amount} onChange={(e) => setF({ ...f, paid_amount: e.target.value })} /></Field>
            <Field label="Reference"><Input value={f.payment_reference} onChange={(e) => setF({ ...f, payment_reference: e.target.value })} /></Field>
          </div>
          <Field label="Notes"><Textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
          <div className="flex justify-between border-t border-line pt-3 font-semibold"><span>Items subtotal</span><span>{inr(subtotal)}</span></div>
          <Button type="submit" className="w-full" size="lg" loading={create.isPending} disabled={!customer || !items.length || !f.delivery_date}>Create order</Button>
        </Card>
      </div>
    </form>
  );
}
