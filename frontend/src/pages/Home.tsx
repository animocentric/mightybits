import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Sprout, Scissors, Truck, ShieldCheck, Leaf, Repeat, Store, HeartPulse, Zap, Salad, Droplets, Phone } from 'lucide-react';
import { api } from '@/lib/api';
import { useStoreConfig, type Plan, type Product } from '@/lib/store';
import { inr, waLink } from '@/lib/format';
import { Button, ProductImage } from '@/components/ui';
import { WhatsAppIcon } from '@/components/Layout';

/** Brand landing page (mightybits.in). The e-commerce store lives at /shop. */
export default function Home() {
  const { data: cfg } = useStoreConfig();
  const products = useQuery({ queryKey: ['products'], queryFn: () => api.get<{ products: Product[] }>('/shop/products').then((r) => r.products) });
  const plans = useQuery({ queryKey: ['plans'], queryFn: () => api.get<{ plans: Plan[] }>('/shop/plans').then((r) => r.plans) });
  const greens = (products.data ?? []).slice(0, 4);
  const cheapest = (plans.data ?? []).reduce<Plan | null>((a, p) => (!a || p.per_delivery < a.per_delivery ? p : a), null);
  const wa = cfg?.store.whatsapp ?? '918247620741';

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-leaf-dark text-white">
        <div className="absolute inset-0 opacity-40 [background:radial-gradient(circle_at_85%_20%,#4d9a3a_0%,transparent_45%),radial-gradient(circle_at_10%_90%,#2f7a32_0%,transparent_40%)]" />
        <div className="container-x relative grid items-center gap-12 py-16 md:grid-cols-[1.1fr_1fr] md:py-24">
          <div className="space-y-7">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-lime ring-1 ring-white/15"><Sprout className="size-3.5" />Indoor microgreens farm · Kukatpally, Hyderabad</span>
            <h1 className="text-4xl font-bold leading-[1.05] sm:text-5xl lg:text-6xl">Small greens.<br /><span className="text-lime">Mighty</span> nutrition.</h1>
            <p className="max-w-xl text-lg text-leaf-soft/90">{cfg?.home.hero_subtitle ?? 'Fresh microgreens grown indoors and harvested on the day we deliver them to you.'}</p>
            <div className="flex flex-wrap gap-3">
              <Link to="/shop"><Button size="lg" className="bg-lime text-ink hover:bg-[#b5f04f]"><Store className="size-4" />Shop now<ArrowRight className="size-4" /></Button></Link>
              <Link to="/about"><Button size="lg" variant="outline" className="border-white/30 bg-transparent text-white hover:bg-white/10">Our story</Button></Link>
            </div>
            <div className="grid max-w-lg grid-cols-3 gap-4 border-t border-white/15 pt-6 text-sm">
              <div><p className="font-display text-2xl font-bold text-white">7–14</p><p className="text-leaf-soft/80">days from seed to harvest</p></div>
              <div><p className="font-display text-2xl font-bold text-white">0</p><p className="text-leaf-soft/80">pesticides, ever</p></div>
              <div><p className="font-display text-2xl font-bold text-white">Same day</p><p className="text-leaf-soft/80">harvest & delivery</p></div>
            </div>
          </div>
          <div className="relative mx-auto w-full max-w-md">
            <div className="aspect-[4/5] overflow-hidden rounded-[2.5rem] shadow-2xl shadow-black/30 ring-1 ring-white/10">
              <ProductImage src={cfg?.home.hero_image_url ?? greens[0]?.image_url ?? null} alt="Fresh MightyBits microgreens" className="size-full" />
            </div>
            <div className="absolute -bottom-6 -left-4 flex items-center gap-3 rounded-2xl bg-paper p-3 pr-5 text-ink shadow-xl sm:-left-8">
              <span className="grid size-11 place-items-center rounded-xl bg-leaf-soft text-leaf"><Scissors className="size-5" /></span>
              <span><span className="block text-xs text-ink-soft">Harvested</span><span className="font-semibold">the morning you receive it</span></span>
            </div>
          </div>
        </div>
      </section>

      {/* Why microgreens */}
      <section className="container-x py-20">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-semibold uppercase tracking-wider text-leaf">Why microgreens</p>
          <h2 className="mt-2 text-3xl font-bold sm:text-4xl">A handful a day, packed with goodness</h2>
          <p className="mt-3 text-ink-soft">Microgreens are young vegetable greens harvested just after their first leaves appear. They're tender, full of flavour, and easy to add to almost any meal.</p>
        </div>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: HeartPulse, t: 'Nutrient dense', d: 'Young greens concentrate vitamins, minerals and antioxidants into every bite.' },
            { icon: Zap, t: 'Big, bright flavour', d: 'From nutty sunflower to peppery radish: a little goes a long way.' },
            { icon: Salad, t: 'Effortless to use', d: 'No chopping. Top salads, sandwiches, eggs, dosas, smoothies and bowls.' },
            { icon: Droplets, t: 'Grown sustainably', d: 'Indoor trays use a fraction of the water and land of field farming.' },
          ].map((b) => (
            <div key={b.t} className="rounded-3xl border border-line bg-paper p-6">
              <span className="grid size-12 place-items-center rounded-2xl bg-leaf-soft text-leaf"><b.icon className="size-6" /></span>
              <h3 className="mt-5 text-xl font-semibold">{b.t}</h3>
              <p className="mt-2 text-sm text-ink-soft">{b.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Our greens */}
      {!!greens.length && (
        <section className="bg-sage py-20">
          <div className="container-x">
            <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
              <div><p className="text-sm font-semibold uppercase tracking-wider text-leaf">Our greens</p><h2 className="mt-2 text-3xl font-bold sm:text-4xl">Grown fresh every week</h2></div>
              <Link to="/shop"><Button><Store className="size-4" />Shop now</Button></Link>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {greens.map((p) => (
                <Link key={p.id} to={`/shop/${p.slug}`} className="group overflow-hidden rounded-3xl bg-paper">
                  <div className="aspect-square overflow-hidden"><ProductImage src={p.image_url} alt={p.name} className="size-full transition-transform duration-500 group-hover:scale-105" /></div>
                  <div className="p-5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-leaf">{p.crop_name}</p>
                    <p className="mt-1 font-display text-lg font-semibold">{p.name}</p>
                    <p className="mt-1 text-sm text-ink-soft">{p.price_from != null ? `From ${inr(p.price_from)}` : ''}{p.in_stock ? '' : ' · back soon'}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* How we grow */}
      <section className="container-x py-20">
        <h2 className="text-center text-3xl font-bold sm:text-4xl">From our trays to your table</h2>
        <div className="mt-12 grid gap-6 md:grid-cols-4">
          {[
            { icon: Sprout, t: 'Sown indoors', d: 'Quality seeds sown on food-safe media in a clean, climate-controlled grow room.' },
            { icon: ShieldCheck, t: 'Grown with care', d: 'Watered, checked and logged daily. Every batch is traceable by its own ID.' },
            { icon: Scissors, t: 'Harvested to order', d: 'We cut on delivery day, so nothing sits in storage.' },
            { icon: Truck, t: 'Delivered fresh', d: 'Packed and delivered across Hyderabad in your chosen time slot.' },
          ].map((s, i) => (
            <div key={s.t} className="relative rounded-3xl border border-line bg-paper p-6">
              <span className="absolute right-5 top-4 font-display text-5xl font-bold text-leaf-soft">0{i + 1}</span>
              <span className="grid size-11 place-items-center rounded-full bg-leaf text-white"><s.icon className="size-5" /></span>
              <h3 className="mt-5 text-lg font-semibold">{s.t}</h3>
              <p className="mt-1 text-sm text-ink-soft">{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Subscriptions */}
      <section className="container-x">
        <div className="grid items-center gap-8 rounded-[2rem] bg-leaf-soft p-8 md:grid-cols-[1.4fr_1fr] md:p-12">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-paper px-3 py-1 text-xs font-semibold text-leaf"><Repeat className="size-3.5" />Weekly subscriptions</span>
            <h2 className="mt-4 text-3xl font-bold sm:text-4xl">Fresh greens every week, without reordering</h2>
            <p className="mt-3 text-ink-soft">Choose a 1, 2, 3 or 6-month plan and get a freshly harvested box at your door every week. Pause whenever you travel.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/subscriptions"><Button size="lg">See plans<ArrowRight className="size-4" /></Button></Link>
              <Link to="/shop"><Button size="lg" variant="outline">Buy a single pack</Button></Link>
            </div>
          </div>
          {cheapest && (
            <div className="rounded-3xl bg-paper p-6 text-center shadow-sm">
              <p className="text-sm text-ink-soft">Weekly boxes from</p>
              <p className="font-display text-5xl font-bold text-leaf-dark">{inr(cheapest.per_delivery)}</p>
              <p className="text-sm text-ink-soft">per week · delivery included</p>
            </div>
          )}
        </div>
      </section>

      {/* About + contact teaser */}
      <section className="container-x grid gap-6 py-20 md:grid-cols-2">
        <div className="rounded-3xl bg-leaf-dark p-8 text-leaf-soft md:p-10">
          <Leaf className="size-8 text-lime" />
          <h2 className="mt-4 text-3xl font-bold text-white">{cfg?.home.about_title ?? 'Small greens, mighty nutrition'}</h2>
          <p className="mt-3 line-clamp-5 text-leaf-soft/90">{cfg?.pages.about_intro ?? cfg?.home.about_text}</p>
          <Link to="/about" className="mt-6 inline-flex items-center gap-1 font-semibold text-lime hover:underline">Read our story<ArrowRight className="size-4" /></Link>
        </div>
        <div className="flex flex-col justify-between rounded-3xl border border-line bg-paper p-8 md:p-10">
          <div>
            <h2 className="text-3xl font-bold">Cafés, restaurants & bulk orders</h2>
            <p className="mt-3 text-ink-soft">We supply chefs and kitchens across Hyderabad with consistent, fresh-cut microgreens. Tell us what you need.</p>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/contact"><Button variant="outline"><Phone className="size-4" />Contact us</Button></Link>
            <a href={waLink(wa, 'Hi MightyBits! I would like to know about bulk supply.')} target="_blank" rel="noreferrer"><Button variant="whatsapp"><WhatsAppIcon className="size-4" />WhatsApp</Button></a>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="container-x">
        <div className="flex flex-col items-center gap-5 rounded-[2rem] bg-gradient-to-br from-leaf to-leaf-dark px-6 py-14 text-center text-white">
          <h2 className="max-w-2xl text-3xl font-bold sm:text-4xl">Ready to taste the difference fresh makes?</h2>
          <p className="max-w-xl text-leaf-soft/90">Order today and we'll harvest your greens on the morning of delivery.</p>
          <Link to="/shop"><Button size="lg" className="bg-lime text-ink hover:bg-[#b5f04f]"><Store className="size-4" />Shop now</Button></Link>
        </div>
      </section>
    </>
  );
}
