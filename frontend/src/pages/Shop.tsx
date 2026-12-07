import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { api } from '@/lib/api';
import type { Product } from '@/lib/store';
import { Empty, Input, Spinner } from '@/components/ui';
import ProductCard from '@/components/ProductCard';

export default function Shop() {
  const { data, isLoading } = useQuery({ queryKey: ['products'], queryFn: () => api.get<{ products: Product[] }>('/shop/products').then((r) => r.products) });
  const [q, setQ] = useState('');
  const [inStock, setInStock] = useState(false);
  const list = useMemo(() => (data ?? []).filter((p) => (!inStock || p.in_stock) && (!q || `${p.name} ${p.crop_name} ${p.variety_name}`.toLowerCase().includes(q.toLowerCase()))), [data, q, inStock]);
  return (
    <div className="container-x py-10">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-4xl font-bold">Shop microgreens</h1>
          <p className="mt-2 text-ink-soft">Stock updates live from our harvests. When a variety sells out, we show when the next trays are ready.</p>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-ink-soft"><input type="checkbox" className="size-4 accent-leaf" checked={inStock} onChange={(e) => setInStock(e.target.checked)} />In stock</label>
          <div className="relative w-56"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-soft" /><Input className="pl-9" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        </div>
      </div>
      {isLoading ? <Spinner /> : list.length ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{list.map((p) => <ProductCard key={p.id} p={p} />)}</div>
      ) : <Empty title="Nothing matches">Try another search, or message us on WhatsApp.</Empty>}
    </div>
  );
}
