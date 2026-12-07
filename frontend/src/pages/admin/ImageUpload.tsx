import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { ImagePlus, X } from 'lucide-react';
import { api, errMsg } from '@/lib/api';
import { ProductImage } from '@/components/ui';

/** Uploads to Cloudflare R2 (through the API) and returns the storage key. */
export default function ImageUpload({ value, url, onChange, className = 'aspect-[4/3] w-full' }: { value: string | null; url?: string | null; onChange: (key: string | null, url: string | null) => void; className?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(url ?? null);
  return (
    <div className={`relative overflow-hidden rounded-2xl border border-line ${className}`}>
      <ProductImage src={value ? preview : null} alt="Image" className="size-full" />
      <div className="absolute inset-x-0 bottom-0 flex gap-2 bg-gradient-to-t from-black/50 to-transparent p-3">
        <button type="button" disabled={busy} onClick={() => ref.current?.click()} className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold shadow"><ImagePlus className="size-3.5" />{busy ? 'Uploading…' : value ? 'Replace' : 'Upload image'}</button>
        {value && <button type="button" onClick={() => { onChange(null, null); setPreview(null); }} className="flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-semibold shadow"><X className="size-3.5" />Remove</button>}
      </div>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp,image/avif" hidden onChange={async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        const fd = new FormData();
        fd.append('file', file);
        setBusy(true);
        try { const r = await api.post<{ key: string; url: string }>('/admin/uploads', fd); setPreview(r.url); onChange(r.key, r.url); } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
      }} />
    </div>
  );
}
