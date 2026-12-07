import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Search } from 'lucide-react';
import { api, errMsg } from '@/lib/api';
import { date, inr } from '@/lib/format';
import { Badge, Button, Card, Empty, Input, Spinner } from '@/components/ui';
import { PageHeader } from './AdminApp';

export default function Customers() {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'customers', q], queryFn: () => api.get(`/admin/customers?q=${encodeURIComponent(q)}`).then((r) => r.customers as any[]) });
  const toggle = useMutation({ mutationFn: (c: any) => api.patch(`/admin/customers/${c.id}`, { is_active: !c.is_active }), onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'customers'] }); toast.success('Updated'); }, onError: (e) => toast.error(errMsg(e)) });
  return (
    <>
      <PageHeader title="Website customers" sub="Accounts created on the website. Each one is linked to a customer record in the farm app." />
      <div className="relative mb-4 w-72"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-soft" /><Input className="pl-9" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {isLoading ? <Spinner /> : !data?.length ? <Card><Empty title="No customers yet" /></Card> : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-line text-left text-xs uppercase tracking-wider text-ink-soft"><tr><th className="p-3">Name</th><th className="p-3">Contact</th><th className="p-3">Joined</th><th className="p-3 text-right">Orders</th><th className="p-3 text-right">Spent</th><th className="p-3">Subscriptions</th><th className="p-3" /></tr></thead>
            <tbody className="divide-y divide-line">
              {data.map((c) => (
                <tr key={c.id}>
                  <td className="p-3 font-semibold">{c.name} {!c.email_verified_at && <Badge tone="amber">Unverified</Badge>} {!c.is_active && <Badge tone="red">Blocked</Badge>}</td>
                  <td className="p-3">{c.email}<p className="text-xs text-ink-soft">{c.phone}</p></td>
                  <td className="p-3">{date(c.created_at)}<p className="text-xs text-ink-soft">last seen {date(c.last_login_at)}</p></td>
                  <td className="p-3 text-right tabular">{c.orders}</td>
                  <td className="p-3 text-right tabular">{inr(c.spent)}</td>
                  <td className="p-3">{c.active_subscriptions ? <Badge tone="green">{c.active_subscriptions} active</Badge> : '—'}</td>
                  <td className="p-3 text-right"><Button size="sm" variant="ghost" onClick={() => toggle.mutate(c)}>{c.is_active ? 'Block' : 'Unblock'}</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
