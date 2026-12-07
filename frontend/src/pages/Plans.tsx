import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Check, Package, CalendarDays } from 'lucide-react';
import { api } from '@/lib/api';
import type { Plan } from '@/lib/store';
import { grams, inr } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button, Spinner, Empty } from '@/components/ui';

export default function Plans() {
  const { data, isLoading } = useQuery({ queryKey: ['plans'], queryFn: () => api.get<{ plans: Plan[]; weekdays: { weekday: number; name: string }[] }>('/shop/plans') });
  if (isLoading) return <Spinner className="py-40" />;
  const plans = data?.plans ?? [];
  const box = plans[0]?.items ?? [];
  return (
    <div className="container-x py-12">
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-sm font-semibold uppercase tracking-wider text-leaf">Weekly subscriptions</p>
        <h1 className="mt-2 text-4xl font-bold sm:text-5xl">Fresh greens on your doorstep every week</h1>
        <p className="mt-4 text-lg text-ink-soft">Choose a plan, pick your delivery day{data?.weekdays.length ? ` (${data.weekdays.map((w) => w.name).join(' / ')})` : ''}, and we'll deliver a freshly harvested box every week for the whole period.</p>
      </div>
      {!plans.length ? <Empty title="Plans coming soon" /> : (
        <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {plans.map((p) => (
            <div key={p.id} className={cn('relative flex flex-col rounded-3xl border p-6', p.is_popular ? 'border-leaf bg-leaf text-white shadow-xl shadow-leaf/20 lg:-translate-y-3' : 'border-line bg-paper')}>
              {p.is_popular && <span className="absolute -top-3 left-6 rounded-full bg-sun px-3 py-0.5 text-xs font-bold text-ink">Most popular</span>}
              <h2 className="text-2xl font-bold">{p.name}</h2>
              <p className={cn('text-sm', p.is_popular ? 'text-leaf-soft' : 'text-ink-soft')}>{p.tagline}</p>
              <div className="my-5">
                <span className="font-display text-4xl font-bold">{inr(p.price)}</span>
                {p.mrp && p.mrp > p.price && <span className="ml-2 line-through opacity-60">{inr(p.mrp)}</span>}
                <p className={cn('mt-1 text-sm', p.is_popular ? 'text-leaf-soft' : 'text-ink-soft')}>{inr(p.per_delivery)} per box · {p.deliveries} deliveries</p>
                {p.retail_value > p.price && <p className={cn('mt-1 text-xs font-semibold', p.is_popular ? 'text-lime' : 'text-leaf')}>Save {inr(p.retail_value - p.price)} vs buying packs</p>}
              </div>
              <ul className="mb-6 space-y-2 text-sm">
                {p.features.map((f) => <li key={f} className="flex gap-2"><Check className={cn('mt-0.5 size-4 shrink-0', p.is_popular ? 'text-lime' : 'text-leaf')} />{f}</li>)}
              </ul>
              <Link to={`/subscribe/${p.slug}`} className="mt-auto"><Button className="w-full" variant={p.is_popular ? 'secondary' : 'primary'}>Choose {p.name}</Button></Link>
            </div>
          ))}
        </div>
      )}
      {!!box.length && (
        <div className="mx-auto mt-14 max-w-3xl rounded-3xl bg-sage p-6 sm:p-8">
          <h2 className="flex items-center gap-2 text-2xl font-bold"><Package className="size-6 text-leaf" />What's in the weekly box</h2>
          <p className="mt-1 text-sm text-ink-soft">About {grams(plans[0].weekly_grams)} of microgreens each week. We may swap a variety for another if a crop isn't ready.</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {box.map((i) => <div key={i.id} className="rounded-2xl bg-paper p-4"><p className="font-semibold">{i.product_name}</p><p className="text-sm text-ink-soft">{i.label} × {i.quantity}</p></div>)}
          </div>
          <p className="mt-5 flex items-center gap-2 text-sm text-ink-soft"><CalendarDays className="size-4" />Deliveries start after we confirm your payment.</p>
        </div>
      )}
    </div>
  );
}
