import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, errMsg } from '@/lib/api';
import { Button, Field, Input } from '@/components/ui';

export interface FarmCustomer { id: number; name: string; phone: string | null; email: string | null; delivery_address: string | null }

/** Search the farm customer list, or add a new WhatsApp customer by name + phone. */
export default function CustomerPicker({ value, onChange }: { value: FarmCustomer | null; onChange: (c: FarmCustomer | null) => void }) {
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const [nc, setNc] = useState({ name: '', phone: '', email: '' });
  const { data } = useQuery({ queryKey: ['admin', 'farm-customers', q], queryFn: () => api.get<{ customers: FarmCustomer[] }>(`/admin/farm-customers?q=${encodeURIComponent(q)}`).then((r) => r.customers), enabled: !value });
  if (value) return (
    <div className="flex items-center justify-between rounded-xl border border-leaf bg-leaf-soft/40 p-3 text-sm">
      <span><b>{value.name}</b> · {value.phone ?? 'no phone'}{value.email ? ` · ${value.email}` : ''}</span>
      <button type="button" className="font-medium text-leaf" onClick={() => onChange(null)}>Change</button>
    </div>
  );
  if (creating) return (
    <div className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-3">
      <Field label="Name"><Input value={nc.name} onChange={(e) => setNc({ ...nc, name: e.target.value })} /></Field>
      <Field label="WhatsApp / mobile"><Input value={nc.phone} onChange={(e) => setNc({ ...nc, phone: e.target.value })} /></Field>
      <Field label="Email (optional)"><Input value={nc.email} onChange={(e) => setNc({ ...nc, email: e.target.value })} /></Field>
      <div className="flex gap-2 sm:col-span-3">
        <Button type="button" size="sm" onClick={async () => {
          try {
            const r = await api.post('/admin/farm-customers', nc);
            if (r.existing) toast.info('A customer with this phone already exists. Using that record.');
            onChange({ id: r.id, name: nc.name, phone: nc.phone, email: nc.email || null, delivery_address: null });
            setCreating(false);
          } catch (e) { toast.error(errMsg(e)); }
        }}>Add customer</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setCreating(false)}>Back to search</Button>
      </div>
    </div>
  );
  return (
    <div className="space-y-2">
      <div className="flex gap-2"><Input placeholder="Search name, phone or email" value={q} onChange={(e) => setQ(e.target.value)} /><Button type="button" variant="outline" onClick={() => setCreating(true)}>+ New</Button></div>
      <div className="max-h-56 divide-y divide-line overflow-y-auto rounded-xl border border-line">
        {data?.map((c) => <button type="button" key={c.id} onClick={() => onChange(c)} className="block w-full px-3 py-2 text-left text-sm hover:bg-sage"><b>{c.name}</b> <span className="text-ink-soft">· {c.phone ?? '—'} {c.email ? `· ${c.email}` : ''}</span></button>)}
        {!data?.length && <p className="p-3 text-sm text-ink-soft">No customers found. Add a new one.</p>}
      </div>
    </div>
  );
}
