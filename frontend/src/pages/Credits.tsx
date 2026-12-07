import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Product } from '@/lib/store';
import { ProductImage, Spinner } from '@/components/ui';

/** Photo credits for product photos used under open licences (set per product in the store admin). */
export default function Credits() {
  const { data, isLoading } = useQuery({ queryKey: ['products'], queryFn: () => api.get<{ products: Product[] }>('/shop/products').then((r) => r.products) });
  const credited = (data ?? []).filter((p) => p.image_credit);
  return (
    <div className="container-x max-w-3xl py-12">
      <h1 className="text-4xl font-bold">Photo credits</h1>
      <p className="mt-3 text-ink-soft">Some product photos are illustrative and used under open licences. Thank you to the photographers.</p>
      {isLoading ? <Spinner className="py-20" /> : !credited.length ? <p className="mt-8 text-ink-soft">All photos on this site are our own.</p> : (
        <ul className="mt-8 divide-y divide-line rounded-3xl border border-line bg-paper">
          {credited.map((p) => (
            <li key={p.id} className="flex items-center gap-4 p-4">
              <ProductImage src={p.image_url} alt={p.name} className="size-14 shrink-0 rounded-xl" />
              <div><Link to={`/shop/${p.slug}`} className="font-semibold hover:text-leaf">{p.name}</Link><p className="text-sm text-ink-soft">{p.image_credit}</p></div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
