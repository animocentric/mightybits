import { useState } from 'react';
import { NavLink, Navigate, Route, Routes, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { LayoutDashboard, Package, Truck, Repeat, Leaf, Users, Settings, LogOut, Boxes, ExternalLink, ShieldCheck, Store, MessageSquare } from 'lucide-react';
import { api, errMsg } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Button, Card, Field, Input, Spinner } from '@/components/ui';
import { Logo } from '@/components/Layout';
import { OtpStep } from '../Auth';
import Dashboard from './Dashboard';
import Orders from './Orders';
import OrderView from './OrderView';
import NewOrder from './NewOrder';
import Products from './Products';
import ProductEdit from './ProductEdit';
import Plans from './Plans';
import Subscriptions from './Subscriptions';
import Customers from './Customers';
import Stock from './Stock';
import SettingsPage from './Settings';
import Messages from './Messages';

export interface AdminMe { admin: { id: number; name: string; email: string; role: string; permissions: string[] } | null; otp_required: boolean; farm_app_url: string | null }
export const useAdminMe = () => useQuery({ queryKey: ['admin', 'me'], queryFn: () => api.get<AdminMe>('/admin/auth/me'), staleTime: 60_000 });
export const can = (me: AdminMe['admin'] | null | undefined, p: string) => !!me && (me.permissions.includes('*') || me.permissions.includes(p));

function AdminLogin() {
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [challenge, setChallenge] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const login = async () => {
    const r = await api.post('/admin/auth/login', { email, password });
    if (r.otp_required) setChallenge(r.challenge);
    else qc.invalidateQueries({ queryKey: ['admin'] });
  };
  return (
    <div className="grid min-h-dvh place-items-center bg-sage p-4">
      <Card className="w-full max-w-sm p-7">
        <Logo />
        <h1 className="mt-6 flex items-center gap-2 text-2xl font-bold"><ShieldCheck className="size-6 text-leaf" />Store admin</h1>
        <p className="mt-1 text-sm text-ink-soft">Sign in with your farm-app account.</p>
        <div className="mt-6">
          {challenge ? (
            <OtpStep email={email} busy={busy} onResend={login} onSubmit={async (code) => {
              setBusy(true);
              try { await api.post('/admin/auth/verify', { challenge, code }); qc.invalidateQueries({ queryKey: ['admin'] }); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
            }} />
          ) : (
            <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await login(); } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); } }}>
              <Field label="Email"><Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" /></Field>
              <Field label="Password"><Input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></Field>
              <Button type="submit" className="w-full" size="lg" loading={busy}>Continue</Button>
            </form>
          )}
        </div>
      </Card>
    </div>
  );
}

const NAV = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/orders', label: 'Orders', icon: Package },
  { to: '/admin/shipments', label: 'Shipments', icon: Truck },
  { to: '/admin/subscriptions', label: 'Subscriptions', icon: Repeat },
  { to: '/admin/products', label: 'Products', icon: Leaf },
  { to: '/admin/plans', label: 'Plans', icon: Boxes },
  { to: '/admin/stock', label: 'Harvest stock', icon: Store },
  { to: '/admin/customers', label: 'Customers', icon: Users },
  { to: '/admin/messages', label: 'Messages', icon: MessageSquare },
  { to: '/admin/settings', label: 'Site settings', icon: Settings },
];

export default function AdminApp() {
  const { data, isLoading } = useAdminMe();
  const qc = useQueryClient();
  if (isLoading) return <Spinner className="py-40" />;
  if (!data?.admin) return <AdminLogin />;
  const me = data.admin;
  if (!can(me, 'orders.manage')) return <div className="p-10 text-center">Your account has no store access.</div>;
  return (
    <div className="min-h-dvh bg-[#f6f7f3] lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="border-b border-line bg-paper lg:sticky lg:top-0 lg:h-dvh lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between p-4 lg:block">
          <Logo />
          <p className="mt-1 hidden text-xs font-semibold uppercase tracking-wider text-ink-soft lg:block">Store admin</p>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-visible">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cn('flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium', isActive ? 'bg-leaf text-white' : 'text-ink-soft hover:bg-sage hover:text-ink')}>
              <n.icon className="size-4" />{n.label}
            </NavLink>
          ))}
        </nav>
        <div className="hidden space-y-2 border-t border-line p-4 text-sm lg:absolute lg:bottom-0 lg:block lg:w-full">
          <Link to="/" target="_blank" className="flex items-center gap-2 text-ink-soft hover:text-ink"><ExternalLink className="size-4" />View store</Link>
          {data.farm_app_url && <a href={data.farm_app_url} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-ink-soft hover:text-ink"><ExternalLink className="size-4" />Farm app</a>}
          <p className="truncate pt-2 font-medium">{me.name}</p>
          <button className="flex items-center gap-2 text-ink-soft hover:text-danger" onClick={async () => { await api.post('/admin/auth/logout'); qc.invalidateQueries({ queryKey: ['admin'] }); }}><LogOut className="size-4" />Sign out</button>
        </div>
      </aside>
      <main className="min-w-0 p-4 sm:p-6 lg:p-8">
        <Routes>
          <Route index element={<Dashboard />} />
          <Route path="orders" element={<Orders />} />
          <Route path="orders/new" element={<NewOrder />} />
          <Route path="orders/:id" element={<OrderView />} />
          <Route path="shipments" element={<Orders shipments />} />
          <Route path="subscriptions" element={<Subscriptions />} />
          <Route path="products" element={<Products />} />
          <Route path="products/:id" element={<ProductEdit />} />
          <Route path="plans" element={<Plans />} />
          <Route path="stock" element={<Stock />} />
          <Route path="customers" element={<Customers />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="messages" element={<Messages />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export function PageHeader({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="font-sans text-2xl font-bold tracking-tight">{title}</h1>{sub && <p className="text-sm text-ink-soft">{sub}</p>}</div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}
