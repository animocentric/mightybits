import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Mail, Phone } from 'lucide-react';
import { api } from '@/lib/api';
import { dateTime, label, waLink } from '@/lib/format';
import { Badge, Button, Card, Empty, Spinner } from '@/components/ui';
import { WhatsAppIcon } from '@/components/Layout';
import { cn } from '@/lib/utils';
import { PageHeader } from './AdminApp';

const TONE: Record<string, any> = { new: 'amber', replied: 'green', closed: 'gray' };

export default function Messages() {
  const qc = useQueryClient();
  const [status, setStatus] = useState('new');
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'messages', status], queryFn: () => api.get(`/admin/messages?status=${status}`) });
  const set = useMutation({ mutationFn: ({ id, s }: { id: number; s: string }) => api.patch(`/admin/messages/${id}`, { status: s }), onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'messages'] }) });
  return (
    <>
      <PageHeader title="Messages" sub="Sent from the Contact us page. Each one is also emailed to the store email." />
      <div className="mb-4 flex gap-1">
        {['new', 'replied', 'closed', ''].map((s) => (
          <button key={s} onClick={() => setStatus(s)} className={cn('rounded-full px-4 py-1.5 text-sm font-medium', status === s ? 'bg-leaf text-white' : 'bg-paper text-ink-soft hover:bg-sage')}>
            {s ? label(s) : 'All'}{s && data?.counts?.[s] ? ` (${data.counts[s]})` : ''}
          </button>
        ))}
      </div>
      {isLoading ? <Spinner /> : !data?.messages.length ? <Card><Empty title="No messages here" /></Card> : (
        <div className="space-y-3">
          {data.messages.map((m: any) => (
            <Card key={m.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{m.name} <Badge tone={TONE[m.status]}>{m.status}</Badge> <Badge tone="blue">{label(m.topic)}</Badge></p>
                  <p className="text-xs text-ink-soft">{dateTime(m.created_at)}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {m.status !== 'replied' && <Button size="sm" variant="outline" onClick={() => set.mutate({ id: m.id, s: 'replied' })}>Mark replied</Button>}
                  {m.status !== 'closed' && <Button size="sm" variant="ghost" onClick={() => set.mutate({ id: m.id, s: 'closed' })}>Close</Button>}
                  {m.status !== 'new' && <Button size="sm" variant="ghost" onClick={() => set.mutate({ id: m.id, s: 'new' })}>Reopen</Button>}
                </div>
              </div>
              <p className="mt-3 whitespace-pre-line text-sm">{m.message}</p>
              <div className="mt-3 flex flex-wrap gap-4 text-sm">
                {m.email && <a className="flex items-center gap-1 text-leaf" href={`mailto:${m.email}?subject=${encodeURIComponent('Re: your message to MightyBits')}`}><Mail className="size-4" />{m.email}</a>}
                {m.phone && <a className="flex items-center gap-1 text-leaf" href={`tel:${m.phone}`}><Phone className="size-4" />{m.phone}</a>}
                {m.phone && <a className="flex items-center gap-1 text-[#1ebe5b]" href={waLink('91' + m.phone, `Hi ${m.name}, this is MightyBits replying to your message.`)} target="_blank" rel="noreferrer"><WhatsAppIcon className="size-4" />WhatsApp</a>}
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
