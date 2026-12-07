import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';

// ------------------------------------------------------------------ types
export interface Variant { id: number; label: string; weight_g: number; price: number; mrp: number | null; max_per_order: number; is_active: boolean; available_qty: number; sort_order: number; pack_size_id: number | null }
export interface Product {
  id: number; slug: string; name: string; variety_id: number; variety_name: string; crop_name: string; short_description: string | null; description: string | null;
  highlights: string[]; how_to_use: string | null; taste: string | null; good_for: string | null; image_credit: string | null; image_key: string | null; image_url: string | null; badge: string | null; is_active: boolean; is_featured: boolean; sort_order: number;
  available_g: number; in_stock: boolean; next_harvest: string | null; price_from: number | null; variants: Variant[];
}
export interface PlanItem { id: number; variant_id: number; quantity: number; label: string; weight_g: number; price: number; product_name: string; product_slug: string; image_url: string | null; available: boolean }
export interface Plan {
  id: number; slug: string; name: string; duration_months: number; deliveries: number; price: number; mrp: number | null; tagline: string | null; description: string | null;
  features: string[]; image_key: string | null; image_url: string | null; is_popular: boolean; is_active: boolean; sort_order: number; items: PlanItem[];
  weekly_grams: number; weekly_value: number; per_delivery: number; retail_value: number;
}
export interface PaymentMethod { code: string; label: string; enabled: boolean; instructions?: string }
export interface StoreConfig {
  store: { name: string; tagline: string; email: string; phone: string; whatsapp: string; address: string; instagram: string; logo_url: string | null };
  home: { hero_title: string; hero_subtitle: string; hero_image_url: string | null; announcement: string; about_title: string; about_text: string };
  pages: { about_heading: string; about_intro: string; about_story: string; mission: string; values: { title: string; text: string }[]; contact_intro: string; hours: string; map_query: string };
  delivery: { fee: number; free_above: number; city: string; weekdays: number[]; windows: string[]; pincodes: string[] };
  payments: { methods: PaymentMethod[]; upi_id: string; upi_name: string };
  subscriptions: { payment_methods: string[] };
}
export interface Customer { id: number; email: string; name: string; phone: string | null; has_password: boolean }

// ------------------------------------------------------------------ config
export function useStoreConfig() {
  return useQuery({ queryKey: ['config'], queryFn: () => api.get<StoreConfig>('/shop/config'), staleTime: 5 * 60_000 });
}

// ------------------------------------------------------------------ customer session
export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: () => api.get<{ customer: Customer | null }>('/auth/me').then((r) => r.customer), staleTime: 60_000 });
}
export function useLogout() {
  const qc = useQueryClient();
  return async () => {
    await api.post('/auth/logout');
    qc.setQueryData(['me'], null);
    qc.removeQueries({ queryKey: ['account'] });
  };
}

// ------------------------------------------------------------------ cart (localStorage; prices always re-quoted by the server)
export interface CartLine { variant_id: number; quantity: number; name: string; label: string; price: number; image_url: string | null; slug: string; max: number }
interface CartCtx { lines: CartLine[]; count: number; add: (l: Omit<CartLine, 'quantity'>, qty?: number) => void; setQty: (variantId: number, qty: number) => void; remove: (variantId: number) => void; clear: () => void }
const Ctx = createContext<CartCtx | null>(null);
const KEY = 'mb_cart_v1';

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>(() => {
    try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; }
  });
  useEffect(() => localStorage.setItem(KEY, JSON.stringify(lines)), [lines]);
  const add = useCallback((l: Omit<CartLine, 'quantity'>, qty = 1) => setLines((cur) => {
    const ex = cur.find((c) => c.variant_id === l.variant_id);
    if (ex) return cur.map((c) => (c.variant_id === l.variant_id ? { ...c, ...l, quantity: Math.min(l.max, c.quantity + qty) } : c));
    return [...cur, { ...l, quantity: Math.min(l.max, qty) }];
  }), []);
  const setQty = useCallback((id: number, qty: number) => setLines((cur) => cur.map((c) => (c.variant_id === id ? { ...c, quantity: Math.max(1, Math.min(c.max, qty)) } : c))), []);
  const remove = useCallback((id: number) => setLines((cur) => cur.filter((c) => c.variant_id !== id)), []);
  const clear = useCallback(() => setLines([]), []);
  const value = useMemo(() => ({ lines, count: lines.reduce((a, l) => a + l.quantity, 0), add, setQty, remove, clear }), [lines, add, setQty, remove, clear]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export function useCart() {
  const c = useContext(Ctx);
  if (!c) throw new Error('CartProvider missing');
  return c;
}

export interface QuoteLine { variant_id: number; product_name: string; slug: string; label: string; quantity: number; unit_price: number; mrp: number | null; line_total: number; in_stock: boolean; weight_g: number }
export interface Quote { lines: QuoteLine[]; subtotal: number; delivery_fee: number; total: number; all_in_stock: boolean; free_delivery_above: number }
