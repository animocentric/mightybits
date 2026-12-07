import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, ShoppingBag, User, X, MapPin, Phone, Mail, AtSign, Store } from 'lucide-react';
import { useCart, useMe, useStoreConfig } from '@/lib/store';
import { waLink } from '@/lib/format';
import { cn } from '@/lib/utils';

/** MightyBits brand logo (M mark + wordmark). `light` = white version for dark backgrounds. */
export function Logo({ light, size = 'md' }: { light?: boolean; size?: 'md' | 'lg' }) {
  const sfx = light ? '-white' : '';
  return (
    <Link to="/" className="flex shrink-0 items-center gap-2.5" aria-label="MightyBits home">
      <img src={`/brand/logo-mark${sfx}.png`} alt="" className={size === 'lg' ? 'h-12 w-auto' : 'h-9 w-auto'} />
      <img src={`/brand/logo-wordmark${sfx}.png`} alt="MightyBits" className={size === 'lg' ? 'h-8 w-auto' : 'h-6 w-auto'} />
    </Link>
  );
}

export function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden><path d="M17.47 14.38c-.3-.15-1.75-.86-2.02-.96-.27-.1-.47-.15-.67.15-.2.3-.77.96-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.79-1.47-1.76-1.65-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.75-.72 2-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35zM12.04 21.5h-.01a9.4 9.4 0 0 1-4.8-1.32l-.34-.2-3.57.94.95-3.48-.22-.36a9.43 9.43 0 0 1-1.44-5.03c0-5.2 4.24-9.44 9.45-9.44 2.52 0 4.89.99 6.67 2.77a9.38 9.38 0 0 1 2.76 6.68c0 5.21-4.24 9.44-9.45 9.44zm8.04-17.49A11.3 11.3 0 0 0 12.04.67C5.77.67.67 5.77.67 12.03c0 2 .52 3.96 1.52 5.68L.57 23.33l5.75-1.51a11.33 11.33 0 0 0 5.72 1.46c6.26 0 11.36-5.1 11.36-11.36 0-3.03-1.18-5.89-3.32-8.03z" /></svg>
  );
}

const NAV = [
  { to: '/', label: 'Home', end: true },
  { to: '/about', label: 'About us' },
  { to: '/subscriptions', label: 'Subscriptions' },
  { to: '/health', label: 'Health note' },
  { to: '/contact', label: 'Contact us' },
];

export default function Layout() {
  const { data: cfg } = useStoreConfig();
  const { data: me } = useMe();
  const { count } = useCart();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => {
    setOpen(false);
    if (loc.hash) document.getElementById(loc.hash.slice(1))?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [loc.pathname, loc.hash]);
  const wa = cfg?.store.whatsapp ?? '918247620741';

  return (
    <div className="flex min-h-dvh flex-col">
      {cfg?.home.announcement && <div className="bg-leaf-dark px-4 py-2 text-center text-xs font-medium text-leaf-soft sm:text-sm">{cfg.home.announcement}</div>}
      <header className="sticky top-0 z-40 border-b border-line/70 bg-white/95 backdrop-blur">
        <div className="container-x flex h-16 items-center justify-between gap-4">
          <Logo />
          <nav className="hidden items-center gap-1 md:flex">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => cn('rounded-full px-4 py-2 text-sm font-medium text-ink-soft hover:bg-sage hover:text-ink', isActive && 'bg-sage text-ink')}>{n.label}</NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-1">
            <Link to={me ? '/account' : '/login'} className="flex items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-ink-soft hover:bg-sage hover:text-ink" aria-label="Account">
              <User className="size-5" /><span className="hidden sm:inline">{me ? me.name.split(' ')[0] : 'Sign in'}</span>
            </Link>
            <Link to="/cart" className="relative rounded-full p-2.5 text-ink hover:bg-sage" aria-label={`Cart, ${count} items`}>
              <ShoppingBag className="size-5" />
              {count > 0 && <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-leaf px-1 text-[11px] font-bold text-white">{count}</span>}
            </Link>
            <Link to="/shop" className="ml-1 hidden sm:block"><span className="inline-flex h-10 items-center gap-2 rounded-full bg-leaf px-5 text-sm font-semibold text-white shadow-sm hover:bg-leaf-dark"><Store className="size-4" />Shop now</span></Link>
            <button className="rounded-full p-2.5 md:hidden" onClick={() => setOpen((o) => !o)} aria-label="Menu">{open ? <X className="size-5" /> : <Menu className="size-5" />}</button>
          </div>
        </div>
        {open && (
          <nav className="border-t border-line bg-white px-4 pb-4 pt-2 md:hidden">
            {NAV.map((n) => <Link key={n.to} to={n.to} className="block rounded-xl px-3 py-3 font-medium hover:bg-sage">{n.label}</Link>)}
            <Link to="/shop" className="mt-2 flex items-center justify-center gap-2 rounded-full bg-leaf px-5 py-3 font-semibold text-white"><Store className="size-4" />Shop now</Link>
          </nav>
        )}
      </header>

      <main className="flex-1"><Outlet /></main>

      <footer className="mt-16 bg-leaf-dark text-leaf-soft">
        <div className="container-x grid gap-10 py-12 md:grid-cols-[1.4fr_1fr_1fr]">
          <div className="space-y-3">
            <Logo light size="lg" />
            <p className="max-w-sm text-sm text-leaf-soft/80">{cfg?.store.tagline}. Grown indoors in Hyderabad, harvested on delivery day.</p>
            <a href={waLink(wa, 'Hi MightyBits! I would like to order microgreens.')} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full bg-[#25D366] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1ebe5b]"><WhatsAppIcon className="size-4" />Order on WhatsApp</a>
          </div>
          <div className="space-y-2 text-sm">
            <p className="font-semibold text-white">Explore</p>
            <Link className="block hover:text-white" to="/about">About us</Link>
            <Link className="block hover:text-white" to="/contact">Contact us</Link>
            <Link className="block hover:text-white" to="/shop">Shop microgreens</Link>
            <Link className="block hover:text-white" to="/subscriptions">Weekly subscriptions</Link>
            <Link className="block hover:text-white" to="/health">Health note</Link>
            <Link className="block hover:text-white" to="/account">My orders</Link>
          </div>
          <div className="space-y-2.5 text-sm">
            <p className="font-semibold text-white">Contact</p>
            <p className="flex gap-2"><MapPin className="mt-0.5 size-4 shrink-0" />{cfg?.store.address}</p>
            <a className="flex gap-2 hover:text-white" href={`tel:+91${cfg?.store.phone ?? ''}`}><Phone className="size-4" />+91 {cfg?.store.phone}</a>
            <a className="flex gap-2 hover:text-white" href={`mailto:${cfg?.store.email}`}><Mail className="size-4" />{cfg?.store.email}</a>
            {cfg?.store.instagram && <a className="flex gap-2 hover:text-white" href={cfg.store.instagram} target="_blank" rel="noreferrer"><AtSign className="size-4" />Instagram</a>}
          </div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-xs text-leaf-soft/60">© {new Date().getFullYear()} MightyBits · Mighty in every byte. · <Link to="/credits" className="hover:text-white">Photo credits</Link></div>
      </footer>

      <a href={waLink(wa, 'Hi MightyBits! I have a question.')} target="_blank" rel="noreferrer" aria-label="Chat on WhatsApp"
        className="fixed bottom-5 right-5 z-40 grid size-14 place-items-center rounded-full bg-[#25D366] text-white shadow-lg shadow-black/20 transition-transform hover:scale-105">
        <WhatsAppIcon className="size-7" />
      </a>
    </div>
  );
}
