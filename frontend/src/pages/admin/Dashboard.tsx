import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Package, Repeat, Truck, Users, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { date, inr, label } from '@/lib/format';
import { Badge, Button, Card, Spinner } from '@/components/ui';
import { STAGE_LABEL, STAGE_TONE } from '../account/Account';
import { PageHeader } from './AdminApp';

export default function Dashboard() {
  const { data: d, isLoading } = useQuery({ queryKey: ['admin', 'dashboard'], queryFn: () => api.get('/admin/dashboard'), refetchInterval: 60_000 });
  if (isLoading || !d) return <Spinner />;
  const rev = d.revenue_30d.reduce((a: number, r: any) => a + r.total, 0);
  const tiles = [
    { label: 'Open orders', value: d.open_orders, icon: Package, to: '/admin/orders?status=open' },
    { label: "Today's deliveries", value: `${d.today_deliveries.pending} to go`, sub: `${d.today_deliveries.delivered} of ${d.today_deliveries.total} delivered`, icon: Truck, to: '/admin/shipments' },
    { label: 'Active subscriptions', value: d.active_subscriptions, sub: d.pending_subscriptions ? `${d.pending_subscriptions} awaiting payment` : undefined, icon: Repeat, to: '/admin/subscriptions' },
    { label: 'Website customers', value: d.customers, icon: Users, to: '/admin/customers' },
  ];
  return (
    <>
      <PageHeader title="Dashboard" sub={`Today is ${date(d.today, { weekday: 'long', day: 'numeric', month: 'long' })}`}>
        <Link to="/admin/orders/new"><Button><Plus className="size-4" />WhatsApp / phone order</Button></Link>
      </PageHeader>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((t) => (
          <Link key={t.label} to={t.to}><Card className="h-full p-5 transition-shadow hover:shadow-md">
            <div className="flex items-center justify-between text-ink-soft"><span className="text-sm font-medium">{t.label}</span><t.icon className="size-5" /></div>
            <p className="mt-3 text-3xl font-bold tabular">{t.value}</p>
            {t.sub && <p className="mt-1 text-xs text-warn">{t.sub}</p>}
          </Card></Link>
        ))}
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_360px]">
        <Card>
          <div className="flex items-center justify-between border-b border-line p-4"><h2 className="font-sans font-semibold">Latest orders</h2><Link to="/admin/orders" className="text-sm font-medium text-leaf">All orders</Link></div>
          <div className="divide-y divide-line">
            {d.recent.map((o: any) => (
              <Link key={o.id} to={`/admin/orders/${o.id}`} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-sage/40">
                <span className="w-36 font-semibold">{o.order_number}</span>
                <span className="flex-1 truncate">{o.customer_name}</span>
                <span className="hidden text-ink-soft sm:block">{label(o.channel)}</span>
                <span className="hidden w-28 text-ink-soft md:block">{date(o.delivery_date)}</span>
                <Badge tone={STAGE_TONE[o.stage]}>{STAGE_LABEL[o.stage]}</Badge>
                <span className="w-20 text-right font-semibold tabular">{inr(o.total)}</span>
              </Link>
            ))}
            {!d.recent.length && <p className="p-6 text-center text-sm text-ink-soft">No orders yet.</p>}
          </div>
        </Card>
        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="font-sans font-semibold">Last 30 days</h2>
            <p className="mt-2 text-3xl font-bold tabular">{inr(rev)}</p>
            <div className="mt-3 space-y-1.5 text-sm">
              {d.revenue_30d.map((r: any) => <div key={r.channel} className="flex justify-between"><span className="capitalize text-ink-soft">{label(r.channel)} · {r.orders} orders</span><span className="tabular">{inr(r.total)}</span></div>)}
            </div>
          </Card>
          <Card className="p-5">
            <h2 className="flex items-center gap-2 font-sans font-semibold"><AlertTriangle className="size-4 text-warn" />Sold out on the website</h2>
            {d.out_of_stock.length ? (
              <ul className="mt-3 space-y-1.5 text-sm">{d.out_of_stock.map((p: any) => <li key={p.id} className="flex justify-between gap-2"><span>{p.name}</span><span className="text-ink-soft">{p.next_harvest ? `harvest ~${date(p.next_harvest)}` : 'no batch growing'}</span></li>)}</ul>
            ) : <p className="mt-2 text-sm text-ink-soft">Everything is in stock.</p>}
            <p className="mt-3 text-xs text-ink-soft">Stock comes from harvests recorded in the farm app.</p>
          </Card>
        </div>
      </div>
    </>
  );
}
