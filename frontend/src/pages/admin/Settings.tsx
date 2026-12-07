import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, errMsg } from '@/lib/api';
import { WEEKDAYS, label } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button, Card, Field, Input, Spinner, Textarea } from '@/components/ui';
import ImageUpload from './ImageUpload';
import { can, PageHeader, useAdminMe } from './AdminApp';

function Days({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {[1, 2, 3, 4, 5, 6, 7].map((d) => <button type="button" key={d} onClick={() => onChange(value.includes(d) ? value.filter((x) => x !== d) : [...value, d].sort())} className={cn('rounded-full border px-3 py-1 text-xs font-semibold', value.includes(d) ? 'border-leaf bg-leaf text-white' : 'border-line')}>{WEEKDAYS[d].slice(0, 3)}</button>)}
    </div>
  );
}

function SectionCard({ title, sub, children, editable, saving, onSave }: { title: string; sub?: string; children: React.ReactNode; editable: boolean; saving: boolean; onSave: () => void }) {
  return (
    <Card className="space-y-4 p-5">
      <div className="flex items-start justify-between gap-3"><div><h2 className="font-sans font-semibold">{title}</h2>{sub && <p className="text-sm text-ink-soft">{sub}</p>}</div>{editable && <Button size="sm" loading={saving} onClick={onSave}>Save</Button>}</div>
      {children}
    </Card>
  );
}

export default function Settings() {
  const qc = useQueryClient();
  const { data: me } = useAdminMe();
  const { data: meta } = useQuery({ queryKey: ['admin', 'meta'], queryFn: () => api.get('/admin/meta') });
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api.get('/admin/settings').then((r) => r.settings) });
  const [s, setS] = useState<any>(null);
  useEffect(() => { if (data) setS(structuredClone(data)); }, [data]);
  const save = useMutation({
    mutationFn: (key: string) => api.put(`/admin/settings/${key}`, s[key]),
    onSuccess: (r) => { qc.setQueryData(['admin', 'settings'], r.settings); qc.invalidateQueries({ queryKey: ['config'] }); toast.success('Saved. The website shows the change right away.'); },
    onError: (e) => toast.error(errMsg(e)),
  });
  if (isLoading || !s) return <Spinner />;
  const editable = can(me?.admin, 'settings.manage');
  const set = (k: string, patch: any) => setS({ ...s, [k]: { ...s[k], ...patch } });
  // SectionCard is a stable top-level component, so inputs keep focus while typing.
  const sp = (k: string) => ({ editable, saving: save.isPending && save.variables === k, onSave: () => save.mutate(k) });
  return (
    <>
      <PageHeader title="Site settings" sub={editable ? 'Brand, home page, delivery and payment options.' : 'You need the "settings.manage" permission to change these.'} />
      <div className="grid gap-5 xl:grid-cols-2">
        <SectionCard {...sp("store")} title="Brand & contact">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Store name"><Input value={s.store.name} onChange={(e) => set('store', { name: e.target.value })} /></Field>
            <Field label="Tagline"><Input value={s.store.tagline} onChange={(e) => set('store', { tagline: e.target.value })} /></Field>
            <Field label="Email"><Input value={s.store.email} onChange={(e) => set('store', { email: e.target.value })} /></Field>
            <Field label="Phone"><Input value={s.store.phone} onChange={(e) => set('store', { phone: e.target.value })} /></Field>
            <Field label="WhatsApp number" hint="Country code + number, digits only"><Input value={s.store.whatsapp} onChange={(e) => set('store', { whatsapp: e.target.value.replace(/\D/g, '') })} /></Field>
            <Field label="Instagram URL"><Input value={s.store.instagram} onChange={(e) => set('store', { instagram: e.target.value })} /></Field>
            <Field label="Address" className="sm:col-span-2"><Input value={s.store.address} onChange={(e) => set('store', { address: e.target.value })} /></Field>
          </div>
        </SectionCard>
        <SectionCard {...sp("home")} title="Home page">
          <Field label="Announcement bar"><Input value={s.home.announcement} onChange={(e) => set('home', { announcement: e.target.value })} /></Field>
          <Field label="Headline"><Input value={s.home.hero_title} onChange={(e) => set('home', { hero_title: e.target.value })} /></Field>
          <Field label="Intro"><Textarea value={s.home.hero_subtitle} onChange={(e) => set('home', { hero_subtitle: e.target.value })} /></Field>
          <Field label="Hero photo"><ImageUpload className="aspect-[2/1] w-full" value={s.home.hero_image_key} url={s.home.hero_image_key ? `/api/media/${s.home.hero_image_key}` : null} onChange={(k) => set('home', { hero_image_key: k })} /></Field>
          <Field label="About title"><Input value={s.home.about_title} onChange={(e) => set('home', { about_title: e.target.value })} /></Field>
          <Field label="About text"><Textarea rows={4} value={s.home.about_text} onChange={(e) => set('home', { about_text: e.target.value })} /></Field>
        </SectionCard>
        <SectionCard {...sp("pages")} title="About us & Contact us pages">
          <Field label="About heading"><Input value={s.pages.about_heading} onChange={(e) => set('pages', { about_heading: e.target.value })} /></Field>
          <Field label="About intro"><Textarea value={s.pages.about_intro} onChange={(e) => set('pages', { about_intro: e.target.value })} /></Field>
          <Field label="Our story"><Textarea rows={6} value={s.pages.about_story} onChange={(e) => set('pages', { about_story: e.target.value })} /></Field>
          <Field label="Mission"><Input value={s.pages.mission} onChange={(e) => set('pages', { mission: e.target.value })} /></Field>
          <Field label="Values" hint="One per line as: Title | description">
            <Textarea rows={4} value={s.pages.values.map((v: any) => `${v.title} | ${v.text}`).join('\n')} onChange={(e) => set('pages', { values: e.target.value.split('\n').filter((l: string) => l.trim()).map((l: string) => { const [title, ...rest] = l.split('|'); return { title: title.trim(), text: rest.join('|').trim() }; }) })} />
          </Field>
          <Field label="Contact page intro"><Textarea value={s.pages.contact_intro} onChange={(e) => set('pages', { contact_intro: e.target.value })} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Opening hours"><Input value={s.pages.hours} onChange={(e) => set('pages', { hours: e.target.value })} /></Field>
            <Field label="Map location" hint="Address or place name for the Google map"><Input value={s.pages.map_query} onChange={(e) => set('pages', { map_query: e.target.value })} /></Field>
          </div>
        </SectionCard>
        <SectionCard {...sp("delivery")} title="Delivery (one-off orders)">
          <Field label="Delivery days"><Days value={s.delivery.weekdays} onChange={(v) => set('delivery', { weekdays: v })} /></Field>
          <Field label="Time slots (one per line)"><Textarea value={s.delivery.windows.join('\n')} onChange={(e) => set('delivery', { windows: e.target.value.split('\n').filter((x: string) => x.trim()) })} /></Field>
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="Order ahead (days)"><Input type="number" min={0} value={s.delivery.lead_days} onChange={(e) => set('delivery', { lead_days: Number(e.target.value) })} /></Field>
            <Field label="Bookable for (days)"><Input type="number" min={1} value={s.delivery.max_days_ahead} onChange={(e) => set('delivery', { max_days_ahead: Number(e.target.value) })} /></Field>
            <Field label="Delivery fee ₹"><Input type="number" min={0} value={s.delivery.fee} onChange={(e) => set('delivery', { fee: Number(e.target.value) })} /></Field>
            <Field label="Free above ₹"><Input type="number" min={0} value={s.delivery.free_above} onChange={(e) => set('delivery', { free_above: Number(e.target.value) })} /></Field>
          </div>
          <Field label="Serviceable PIN codes" hint="Comma separated. Leave empty to accept every PIN code."><Input value={s.delivery.pincodes.join(', ')} onChange={(e) => set('delivery', { pincodes: e.target.value.split(/[\s,]+/).filter(Boolean) })} /></Field>
        </SectionCard>
        <SectionCard {...sp("payments")} title="Payment options at checkout">
          {s.payments.methods.map((m: any, i: number) => (
            <div key={i} className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-[auto_1fr]">
              <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="accent-leaf" checked={m.enabled} onChange={(e) => set('payments', { methods: s.payments.methods.map((x: any, j: number) => (j === i ? { ...x, enabled: e.target.checked } : x)) })} />{label(m.code)}</label>
              <div className="grid gap-2">
                <Input value={m.label} onChange={(e) => set('payments', { methods: s.payments.methods.map((x: any, j: number) => (j === i ? { ...x, label: e.target.value } : x)) })} />
                <Input value={m.instructions ?? ''} placeholder="Instructions shown at checkout" onChange={(e) => set('payments', { methods: s.payments.methods.map((x: any, j: number) => (j === i ? { ...x, instructions: e.target.value } : x)) })} />
              </div>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">{meta?.payment_methods.filter((c: string) => !s.payments.methods.some((m: any) => m.code === c)).map((c: string) => <Button key={c} size="sm" variant="outline" onClick={() => set('payments', { methods: [...s.payments.methods, { code: c, label: label(c), enabled: false }] })}>+ {label(c)}</Button>)}</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="UPI ID"><Input value={s.payments.upi_id} onChange={(e) => set('payments', { upi_id: e.target.value })} placeholder="mightybits@upi" /></Field>
            <Field label="UPI name"><Input value={s.payments.upi_name} onChange={(e) => set('payments', { upi_name: e.target.value })} /></Field>
          </div>
        </SectionCard>
        <SectionCard {...sp("subscriptions")} title="Subscriptions" sub="The farm app creates each weekly order a few days before delivery.">
          <Field label="Days subscribers can choose"><Days value={s.subscriptions.weekdays} onChange={(v) => set('subscriptions', { weekdays: v })} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="First delivery at least (days after activation)"><Input type="number" min={0} value={s.subscriptions.start_lead_days} onChange={(e) => set('subscriptions', { start_lead_days: Number(e.target.value) })} /></Field>
            <Field label="Create weekly order (days before delivery)"><Input type="number" min={0} value={s.subscriptions.order_lead_days} onChange={(e) => set('subscriptions', { order_lead_days: Number(e.target.value) })} /></Field>
          </div>
          <Field label="Payment methods offered"><div className="flex flex-wrap gap-1.5">{meta?.payment_methods.map((c: string) => <button type="button" key={c} onClick={() => set('subscriptions', { payment_methods: s.subscriptions.payment_methods.includes(c) ? s.subscriptions.payment_methods.filter((x: string) => x !== c) : [...s.subscriptions.payment_methods, c] })} className={cn('rounded-full border px-3 py-1 text-xs font-semibold', s.subscriptions.payment_methods.includes(c) ? 'border-leaf bg-leaf text-white' : 'border-line')}>{label(c)}</button>)}</div></Field>
        </SectionCard>
      </div>
    </>
  );
}
