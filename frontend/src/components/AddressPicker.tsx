import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Field, Input } from './ui';

export interface Address { name: string; phone: string; line1: string; line2?: string; area?: string; landmark?: string; city: string; pincode: string }
export const emptyAddress = (name = '', phone = '', city = 'Hyderabad'): Address => ({ name, phone, line1: '', line2: '', area: '', landmark: '', city, pincode: '' });

export function AddressFields({ value, onChange }: { value: Address; onChange: (a: Address) => void }) {
  const set = (k: keyof Address) => (e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...value, [k]: e.target.value });
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Full name"><Input required value={value.name} onChange={set('name')} autoComplete="name" /></Field>
      <Field label="Mobile number"><Input required value={value.phone} onChange={set('phone')} inputMode="tel" autoComplete="tel" placeholder="10-digit mobile" /></Field>
      <Field label="Flat / house no., building" className="sm:col-span-2"><Input required value={value.line1} onChange={set('line1')} autoComplete="address-line1" /></Field>
      <Field label="Street / colony"><Input value={value.line2 ?? ''} onChange={set('line2')} autoComplete="address-line2" /></Field>
      <Field label="Area"><Input value={value.area ?? ''} onChange={set('area')} placeholder="e.g. KPHB" /></Field>
      <Field label="Landmark"><Input value={value.landmark ?? ''} onChange={set('landmark')} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="City"><Input required value={value.city} onChange={set('city')} /></Field>
        <Field label="PIN code"><Input required value={value.pincode} onChange={set('pincode')} inputMode="numeric" maxLength={6} autoComplete="postal-code" /></Field>
      </div>
    </div>
  );
}

/** Saved addresses (when signed in) plus a "new address" form. */
export default function AddressPicker({ value, onChange, defaults }: { value: Address; onChange: (a: Address, isNew: boolean) => void; defaults: { name: string; phone: string; city: string } }) {
  const { data } = useQuery({ queryKey: ['account', 'addresses'], queryFn: () => api.get<{ addresses: (Address & { id: number; label: string | null; is_default: boolean })[] }>('/account/addresses').then((r) => r.addresses) });
  const [sel, setSel] = useState<number | 'new' | null>(null);
  useEffect(() => {
    if (sel !== null || !data) return;
    const d = data.find((a) => a.is_default) ?? data[0];
    if (d) { setSel(d.id); onChange(strip(d), false); } else { setSel('new'); onChange(emptyAddress(defaults.name, defaults.phone, defaults.city), true); }
  }, [data, sel, onChange, defaults]);
  const strip = (a: any): Address => ({ name: a.name, phone: a.phone, line1: a.line1, line2: a.line2 ?? '', area: a.area ?? '', landmark: a.landmark ?? '', city: a.city, pincode: a.pincode });
  return (
    <div className="space-y-3">
      {!!data?.length && (
        <div className="grid gap-2 sm:grid-cols-2">
          {data.map((a) => (
            <button type="button" key={a.id} onClick={() => { setSel(a.id); onChange(strip(a), false); }} className={cn('rounded-xl border-2 p-3 text-left text-sm', sel === a.id ? 'border-leaf bg-leaf-soft/50' : 'border-line hover:border-leaf/40')}>
              <span className="font-semibold">{a.label ?? 'Address'} · {a.name}</span>
              <span className="mt-0.5 block text-ink-soft">{[a.line1, a.line2, a.area, a.city, a.pincode].filter(Boolean).join(', ')}</span>
            </button>
          ))}
          <button type="button" onClick={() => { setSel('new'); onChange(emptyAddress(defaults.name, defaults.phone, defaults.city), true); }} className={cn('rounded-xl border-2 border-dashed p-3 text-sm font-semibold', sel === 'new' ? 'border-leaf text-leaf' : 'border-line text-ink-soft')}>+ New address</button>
        </div>
      )}
      {sel === 'new' && <AddressFields value={value} onChange={(a) => onChange(a, true)} />}
    </div>
  );
}
