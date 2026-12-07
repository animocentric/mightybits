export const inr = (n: number | null | undefined, decimals = 0) =>
  n == null ? '—' : '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: 2 });

export const grams = (g: number) => (g >= 1000 ? `${(g / 1000).toLocaleString('en-IN', { maximumFractionDigits: 2 })} kg` : `${Math.round(g)} g`);

export function date(d: string | Date | null | undefined, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) {
  if (!d) return '—';
  const v = typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(d + 'T00:00:00') : new Date(d);
  return v.toLocaleDateString('en-IN', opts);
}
export const dateTime = (d: string | Date | null | undefined) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—');

export const WEEKDAYS = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const label = (s: string | null | undefined) => (s ?? '').replace(/_/g, ' ');

export const STAGES = [
  { key: 'confirmed', label: 'Order confirmed' },
  { key: 'harvesting', label: 'Harvesting & packing' },
  { key: 'packed', label: 'Packed' },
  { key: 'out_for_delivery', label: 'Out for delivery' },
  { key: 'delivered', label: 'Delivered' },
];

export function waLink(number: string, text: string) {
  return `https://wa.me/${number.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
}
