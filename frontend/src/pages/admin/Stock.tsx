import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { date, dateTime, grams } from '@/lib/format';
import { Badge, Card, Empty, Spinner } from '@/components/ui';
import { PageHeader } from './AdminApp';

export default function Stock() {
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'stock'], queryFn: () => api.get('/admin/stock'), refetchInterval: 60_000 });
  const v = useQuery({ queryKey: ['admin', 'varieties'], queryFn: () => api.get('/admin/varieties').then((r) => r.varieties as any[]) });
  return (
    <>
      <PageHeader title="Harvest stock" sub="Read-only view of harvested product lots from the farm app. Record harvests there; the website updates straight away." />
      {isLoading ? <Spinner /> : (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {v.data?.map((x) => (
              <Card key={x.id} className="p-4">
                <p className="text-sm text-ink-soft">{x.crop_name} · {x.name}</p>
                <p className="mt-1 text-2xl font-bold tabular">{grams(x.available_g)}</p>
                <p className="text-xs text-ink-soft">{x.available_g > 0 ? 'available to sell' : x.next_harvest ? `next harvest ~${date(x.next_harvest)}` : 'nothing growing'}</p>
              </Card>
            ))}
          </div>
          {!data.lots.length ? <Card><Empty title="No harvested stock on hand" /></Card> : (
            <Card className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-line text-left text-xs uppercase tracking-wider text-ink-soft"><tr><th className="p-3">Lot</th><th className="p-3">Variety</th><th className="p-3">Harvested</th><th className="p-3">Best before</th><th className="p-3 text-right">On hand</th><th className="p-3 text-right">Reserved</th><th className="p-3">State</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {data.lots.map((l: any) => (
                    <tr key={l.id}>
                      <td className="p-3 font-mono text-xs">{l.lot_code} <Badge>{l.grade}</Badge></td>
                      <td className="p-3">{l.crop_name} · {l.variety_name}</td>
                      <td className="p-3">{dateTime(l.harvested_at)}</td>
                      <td className="p-3">{date(l.best_before)}</td>
                      <td className="p-3 text-right tabular">{grams(l.on_hand_g)}</td>
                      <td className="p-3 text-right tabular">{grams(l.reserved_g)}</td>
                      <td className="p-3">{l.quarantined ? <Badge tone="red">Quarantined</Badge> : l.expired ? <Badge tone="amber">Expired</Badge> : <Badge tone="green">Sellable</Badge>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      )}
    </>
  );
}
