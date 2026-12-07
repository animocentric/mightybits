import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ChevronLeft, Trash2 } from 'lucide-react';
import { api, errMsg } from '@/lib/api';
import type { Product } from '@/lib/store';
import { grams } from '@/lib/format';
import { Button, Card, Field, Input, Select, Spinner, Textarea } from '@/components/ui';
import ImageUpload from './ImageUpload';
import { PageHeader } from './AdminApp';

interface V { id?: number; label: string; weight_g: number | ''; price: number | ''; mrp: number | '' | null; max_per_order: number; is_active: boolean; sort_order: number }
const blank = { name: '', slug: '', variety_id: 0, short_description: '', description: '', highlights: [] as string[], how_to_use: '', taste: '', good_for: '', image_credit: '', image_key: null as string | null, image_url: null as string | null, badge: '', is_active: true, is_featured: false, sort_order: 0, variants: [{ label: '100 g', weight_g: 100, price: 110, mrp: null, max_per_order: 10, is_active: true, sort_order: 0 }] as V[] };

export default function ProductEdit() {
  const { id } = useParams();
  const isNew = id === 'new';
  const nav = useNavigate();
  const qc = useQueryClient();
  const { data: varieties } = useQuery({ queryKey: ['admin', 'varieties'], queryFn: () => api.get('/admin/varieties').then((r) => r.varieties as any[]) });
  const { data: p, isLoading } = useQuery({ queryKey: ['admin', 'product', id], queryFn: () => api.get<{ product: Product }>(`/admin/products/${id}`).then((r) => r.product), enabled: !isNew });
  const [f, setF] = useState(blank);
  useEffect(() => {
    if (p) setF({ ...p, slug: p.slug, short_description: p.short_description ?? '', description: p.description ?? '', how_to_use: p.how_to_use ?? '', taste: p.taste ?? '', good_for: p.good_for ?? '', image_credit: p.image_credit ?? '', badge: p.badge ?? '', variants: p.variants.map((v) => ({ ...v })) });
  }, [p]);
  useEffect(() => { if (isNew && varieties?.length && !f.variety_id) setF((x) => ({ ...x, variety_id: varieties[0].id })); }, [isNew, varieties, f.variety_id]);
  const save = useMutation({
    mutationFn: () => {
      const body = { ...f, slug: f.slug || null, highlights: f.highlights.filter(Boolean), badge: f.badge || null, variants: f.variants.map((v, i) => ({ ...v, weight_g: Number(v.weight_g), price: Number(v.price), mrp: v.mrp === '' || v.mrp == null ? null : Number(v.mrp), sort_order: i })) };
      return isNew ? api.post('/admin/products', body) : api.put(`/admin/products/${id}`, body);
    },
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ['admin'] }); qc.invalidateQueries({ queryKey: ['products'] }); toast.success('Product saved'); if (isNew) nav(`/admin/products/${r.id}`, { replace: true }); },
    onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({ mutationFn: () => api.del(`/admin/products/${id}`), onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin'] }); nav('/admin/products'); toast.success('Deleted'); }, onError: (e) => toast.error(errMsg(e)) });
  if (!isNew && isLoading) return <Spinner />;
  const setV = (i: number, patch: Partial<V>) => setF({ ...f, variants: f.variants.map((v, j) => (j === i ? { ...v, ...patch } : v)) });
  const variety = varieties?.find((v) => v.id === f.variety_id);

  return (
    <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <Link to="/admin/products" className="mb-3 inline-flex items-center gap-1 text-sm text-ink-soft hover:text-ink"><ChevronLeft className="size-4" />Products</Link>
      <PageHeader title={isNew ? 'New product' : f.name}>
        {!isNew && <Button type="button" variant="ghost" className="text-danger" onClick={() => confirm('Delete this product? (Deactivate it instead if it was ever sold.)') && del.mutate()}>Delete</Button>}
        <Button type="submit" loading={save.isPending}>Save</Button>
      </PageHeader>
      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Card className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Name" className="sm:col-span-2"><Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
            <Field label="Farm variety" hint={variety ? `Stock now: ${grams(variety.available_g)}${variety.next_harvest ? ` · next harvest ~${variety.next_harvest}` : ''}` : 'Stock comes from harvests of this variety'}>
              <Select value={f.variety_id} onChange={(e) => setF({ ...f, variety_id: Number(e.target.value) })}>{varieties?.map((v) => <option key={v.id} value={v.id}>{v.crop_name} · {v.name}</option>)}</Select>
            </Field>
            <Field label="Web address" hint={`mightybits.in/shop/${f.slug || '(from name)'}`}><Input value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value })} placeholder="auto" /></Field>
            <Field label="Taste" hint="e.g. Nutty, crunchy, juicy"><Input maxLength={160} value={f.taste} onChange={(e) => setF({ ...f, taste: e.target.value })} /></Field>
            <Field label="Great for" hint="e.g. Salads, wraps, snacking"><Input maxLength={160} value={f.good_for} onChange={(e) => setF({ ...f, good_for: e.target.value })} /></Field>
            <Field label="Short description" className="sm:col-span-2"><Input maxLength={255} value={f.short_description} onChange={(e) => setF({ ...f, short_description: e.target.value })} /></Field>
            <Field label="Description" className="sm:col-span-2"><Textarea rows={5} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
            <Field label="Highlights" hint="One per line, e.g. 'Rich in vitamin K'" className="sm:col-span-2"><Textarea value={f.highlights.join('\n')} onChange={(e) => setF({ ...f, highlights: e.target.value.split('\n') })} /></Field>
            <Field label="How to enjoy" className="sm:col-span-2"><Textarea value={f.how_to_use} onChange={(e) => setF({ ...f, how_to_use: e.target.value })} /></Field>
          </Card>
          <Card className="space-y-3 p-5">
            <div><h2 className="font-sans font-semibold">Sizes & prices</h2><p className="text-sm text-ink-soft">The weight decides how much harvested stock each pack uses. Available packs = stock ÷ weight.</p></div>
            <div className="hidden grid-cols-[1fr_90px_90px_90px_80px_60px_32px] gap-2 text-xs font-semibold uppercase text-ink-soft md:grid"><span>Label</span><span>Weight g</span><span>Price ₹</span><span>MRP ₹</span><span>Max/order</span><span>On</span><span /></div>
            {f.variants.map((v, i) => (
              <div key={i} className="grid grid-cols-2 gap-2 md:grid-cols-[1fr_90px_90px_90px_80px_60px_32px] md:items-center">
                <Input required value={v.label} onChange={(e) => setV(i, { label: e.target.value })} placeholder="100 g" />
                <Input required type="number" min={1} step="0.01" value={v.weight_g} onChange={(e) => setV(i, { weight_g: e.target.value === '' ? '' : Number(e.target.value) })} />
                <Input required type="number" min={0} step="0.01" value={v.price} onChange={(e) => setV(i, { price: e.target.value === '' ? '' : Number(e.target.value) })} />
                <Input type="number" min={0} step="0.01" value={v.mrp ?? ''} onChange={(e) => setV(i, { mrp: e.target.value === '' ? null : Number(e.target.value) })} placeholder="—" />
                <Input type="number" min={1} value={v.max_per_order} onChange={(e) => setV(i, { max_per_order: Number(e.target.value) })} />
                <input type="checkbox" className="size-5 accent-leaf" checked={v.is_active} onChange={(e) => setV(i, { is_active: e.target.checked })} aria-label="Active" />
                <button type="button" className="p-1 text-ink-soft hover:text-danger" disabled={f.variants.length === 1} onClick={() => setF({ ...f, variants: f.variants.filter((_, j) => j !== i) })} aria-label="Remove"><Trash2 className="size-4" /></button>
              </div>
            ))}
            <Button type="button" size="sm" variant="outline" onClick={() => setF({ ...f, variants: [...f.variants, { label: '', weight_g: '', price: '', mrp: null, max_per_order: 10, is_active: true, sort_order: f.variants.length }] })}>+ Add size</Button>
          </Card>
        </div>
        <div className="space-y-5">
          <Card className="space-y-3 p-5">
            <h2 className="font-sans font-semibold">Photo</h2>
            <ImageUpload value={f.image_key} url={f.image_url} onChange={(key, url) => setF({ ...f, image_key: key, image_url: url })} />
            <Field label="Photo credit" hint="Only for photos you didn't take, e.g. 'Photo by Pannet, CC BY 4.0'. Listed on the Photo credits page."><Input maxLength={255} value={f.image_credit} onChange={(e) => setF({ ...f, image_credit: e.target.value })} /></Field>
          </Card>
          <Card className="space-y-3 p-5">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-leaf" checked={f.is_active} onChange={(e) => setF({ ...f, is_active: e.target.checked })} />Show on website</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-leaf" checked={f.is_featured} onChange={(e) => setF({ ...f, is_featured: e.target.checked })} />Feature on home page</label>
            <Field label="Badge" hint="e.g. New, Bestseller"><Input maxLength={40} value={f.badge} onChange={(e) => setF({ ...f, badge: e.target.value })} /></Field>
            <Field label="Sort order"><Input type="number" value={f.sort_order} onChange={(e) => setF({ ...f, sort_order: Number(e.target.value) })} /></Field>
          </Card>
        </div>
      </div>
    </form>
  );
}
