import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api } from '@/lib/api';
import type { Product } from '@/lib/store';
import { date, grams, inr } from '@/lib/format';
import { Badge, Button, Card, Empty, ProductImage, Spinner } from '@/components/ui';
import { PageHeader } from './AdminApp';

export default function Products() {
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'products'], queryFn: () => api.get<{ products: Product[] }>('/admin/products').then((r) => r.products) });
  return (
    <>
      <PageHeader title="Products" sub="What the website sells. Each product is linked to a farm variety, so its stock follows your harvests.">
        <Link to="/admin/products/new"><Button><Plus className="size-4" />Add product</Button></Link>
      </PageHeader>
      {isLoading ? <Spinner /> : !data?.length ? <Card><Empty title="No products yet" /></Card> : (
        <Card className="divide-y divide-line">
          {data.map((p) => (
            <Link key={p.id} to={`/admin/products/${p.id}`} className="flex items-center gap-4 p-4 hover:bg-sage/40">
              <ProductImage src={p.image_url} alt={p.name} className="size-16 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{p.name} {!p.is_active && <Badge>Hidden</Badge>} {p.is_featured && <Badge tone="green">Featured</Badge>}</p>
                <p className="text-sm text-ink-soft">{p.crop_name} · {p.variety_name}</p>
                <p className="mt-1 text-sm">{p.variants.filter((v) => v.is_active).map((v) => `${v.label} ${inr(v.price)}`).join(' · ')}</p>
              </div>
              <div className="text-right text-sm">
                {p.available_g > 0 ? <Badge tone="green">{grams(p.available_g)} available</Badge> : <Badge tone="amber">Sold out</Badge>}
                {p.next_harvest && <p className="mt-1 text-xs text-ink-soft">Next harvest ~{date(p.next_harvest)}</p>}
              </div>
            </Link>
          ))}
        </Card>
      )}
    </>
  );
}
