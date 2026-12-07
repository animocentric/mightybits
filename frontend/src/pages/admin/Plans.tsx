import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Plus, Trash2 } from 'lucide-react';
import { api, errMsg } from '@/lib/api';
import type { Plan, Product } from '@/lib/store';
import { grams, inr } from '@/lib/format';
import { Badge, Button, Card, Field, Input, Modal, Select, Spinner, Textarea } from '@/components/ui';
import ImageUpload from './ImageUpload';
import { PageHeader } from './AdminApp';

type Edit = { id?: number; name: string; slug: string; duration_months: number; deliveries: number; price: number; mrp: number | null; tagline: string; description: string; features: string[]; image_key: string | null; image_url: string | null; is_popular: boolean; is_active: boolean; sort_order: number; items: { variant_id: number; quantity: number }[] };

export default function Plans() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'plans'], queryFn: () => api.get<{ plans: Plan[] }>('/admin/plans').then((r) => r.plans) });
  const { data: products } = useQuery({ queryKey: ['admin', 'products'], queryFn: () => api.get<{ products: Product[] }>('/admin/products').then((r) => r.products) });
  const [edit, setEdit] = useState<Edit | null>(null);
  const variants = (products ?? []).flatMap((p) => p.variants.map((v) => ({ ...v, name: `${p.name} · ${v.label}` })));
  const save = useMutation({
    mutationFn: () => (edit!.id ? api.put(`/admin/plans/${edit!.id}`, edit) : api.post('/admin/plans', edit)),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'plans'] }); qc.invalidateQueries({ queryKey: ['plans'] }); setEdit(null); toast.success('Plan saved'); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({ mutationFn: (id: number) => api.del(`/admin/plans/${id}`), onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'plans'] }); setEdit(null); toast.success('Deleted'); }, onError: (e) => toast.error(errMsg(e)) });
  const open = (p?: Plan) => setEdit(p ? { ...p, slug: p.slug, tagline: p.tagline ?? '', description: p.description ?? '', items: p.items.map((i) => ({ variant_id: i.variant_id, quantity: i.quantity })) }
    : { name: '', slug: '', duration_months: 1, deliveries: 4, price: 1000, mrp: null, tagline: '', description: '', features: [], image_key: null, image_url: null, is_popular: false, is_active: true, sort_order: (data?.length ?? 0) + 1, items: [] });
  const weekly = edit ? edit.items.reduce((a, i) => a + (variants.find((v) => v.id === i.variant_id)?.weight_g ?? 0) * i.quantity, 0) : 0;

  return (
    <>
      <PageHeader title="Subscription plans" sub="Price, length, number of weekly deliveries and what goes in each box. Changes apply to new subscribers; existing ones keep their terms.">
        <Button onClick={() => open()}><Plus className="size-4" />Add plan</Button>
      </PageHeader>
      {isLoading ? <Spinner /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {data?.map((p) => (
            <Card key={p.id} className="flex flex-col gap-3 p-5">
              <div className="flex items-start justify-between"><p className="text-lg font-bold">{p.name}</p><div className="flex gap-1">{p.is_popular && <Badge tone="amber">Popular</Badge>}{!p.is_active && <Badge>Hidden</Badge>}</div></div>
              <p className="text-3xl font-bold">{inr(p.price)}</p>
              <p className="text-sm text-ink-soft">{p.duration_months} month{p.duration_months === 1 ? '' : 's'} · {p.deliveries} weekly deliveries · {inr(p.per_delivery)}/box</p>
              <div className="rounded-xl bg-sage p-3 text-sm"><p className="font-semibold">Weekly box ({grams(p.weekly_grams)})</p>{p.items.length ? p.items.map((i) => <p key={i.id}>{i.product_name} {i.label} × {i.quantity}</p>) : <p className="text-warn">No items yet</p>}</div>
              <Button variant="outline" className="mt-auto" onClick={() => open(p)}>Edit</Button>
            </Card>
          ))}
        </div>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? `Edit ${edit.name}` : 'New plan'} wide>
        {edit && (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name"><Input required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
              <Field label="Tagline"><Input value={edit.tagline} onChange={(e) => setEdit({ ...edit, tagline: e.target.value })} placeholder="4 weekly deliveries" /></Field>
              <Field label="Length (months)"><Input type="number" min={0.5} step={0.5} required value={edit.duration_months} onChange={(e) => setEdit({ ...edit, duration_months: Number(e.target.value) })} /></Field>
              <Field label="Weekly deliveries included"><Input type="number" min={1} required value={edit.deliveries} onChange={(e) => setEdit({ ...edit, deliveries: Number(e.target.value) })} /></Field>
              <Field label="Price ₹" hint={edit.deliveries ? `${inr(edit.price / edit.deliveries)} per box` : undefined}><Input type="number" min={0} required value={edit.price} onChange={(e) => setEdit({ ...edit, price: Number(e.target.value) })} /></Field>
              <Field label="Strike-through price ₹ (optional)"><Input type="number" min={0} value={edit.mrp ?? ''} onChange={(e) => setEdit({ ...edit, mrp: e.target.value ? Number(e.target.value) : null })} /></Field>
            </div>
            <div className="space-y-2 rounded-xl border border-line p-3">
              <p className="text-sm font-semibold">Weekly box · {grams(weekly)}</p>
              {edit.items.map((it, i) => (
                <div key={i} className="flex gap-2">
                  <Select value={it.variant_id} onChange={(e) => setEdit({ ...edit, items: edit.items.map((x, j) => (j === i ? { ...x, variant_id: Number(e.target.value) } : x)) })}>{variants.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</Select>
                  <Input type="number" min={1} className="w-20" value={it.quantity} onChange={(e) => setEdit({ ...edit, items: edit.items.map((x, j) => (j === i ? { ...x, quantity: Number(e.target.value) } : x)) })} />
                  <button type="button" className="p-2 text-ink-soft hover:text-danger" onClick={() => setEdit({ ...edit, items: edit.items.filter((_, j) => j !== i) })} aria-label="Remove"><Trash2 className="size-4" /></button>
                </div>
              ))}
              <Button type="button" size="sm" variant="outline" disabled={!variants.length} onClick={() => setEdit({ ...edit, items: [...edit.items, { variant_id: variants[0].id, quantity: 1 }] })}>+ Add to box</Button>
            </div>
            <Field label="Features (one per line)"><Textarea value={edit.features.join('\n')} onChange={(e) => setEdit({ ...edit, features: e.target.value.split('\n') })} /></Field>
            <Field label="Description"><Textarea value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
            <ImageUpload className="aspect-[3/1] w-full" value={edit.image_key} url={edit.image_url} onChange={(k, u) => setEdit({ ...edit, image_key: k, image_url: u })} />
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" className="accent-leaf" checked={edit.is_active} onChange={(e) => setEdit({ ...edit, is_active: e.target.checked })} />Show on website</label>
              <label className="flex items-center gap-2"><input type="checkbox" className="accent-leaf" checked={edit.is_popular} onChange={(e) => setEdit({ ...edit, is_popular: e.target.checked })} />Highlight as most popular</label>
              <label className="flex items-center gap-2">Order <Input type="number" className="w-20" value={edit.sort_order} onChange={(e) => setEdit({ ...edit, sort_order: Number(e.target.value) })} /></label>
            </div>
            <div className="flex justify-between gap-2">
              <Button type="submit" loading={save.isPending}>Save plan</Button>
              {edit.id && <Button type="button" variant="ghost" className="text-danger" onClick={() => confirm('Delete this plan?') && del.mutate(edit.id!)}>Delete</Button>}
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
