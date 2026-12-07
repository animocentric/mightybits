import { Link } from 'react-router-dom';
import { ArrowRight, Check, Leaf, MapPin, Store, Target } from 'lucide-react';
import { useStoreConfig } from '@/lib/store';
import { Button, ProductImage, Spinner } from '@/components/ui';

export default function About() {
  const { data: cfg } = useStoreConfig();
  if (!cfg) return <Spinner className="py-40" />;
  const p = cfg.pages;
  return (
    <>
      <section className="bg-sage">
        <div className="container-x py-16 text-center md:py-20">
          <p className="text-sm font-semibold uppercase tracking-wider text-leaf">About us</p>
          <h1 className="mx-auto mt-3 max-w-3xl text-4xl font-bold sm:text-5xl">{p.about_heading}</h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-ink-soft">{p.about_intro}</p>
        </div>
      </section>

      <section className="container-x grid items-center gap-12 py-20 md:grid-cols-2">
        <div className="aspect-[4/3] overflow-hidden rounded-[2rem]">
          <ProductImage src={cfg.home.hero_image_url} alt="Inside the MightyBits grow room" className="size-full" />
        </div>
        <div>
          <h2 className="text-3xl font-bold">Our story</h2>
          <p className="mt-4 whitespace-pre-line text-ink-soft">{p.about_story}</p>
          <p className="mt-6 flex items-start gap-2 text-sm text-ink-soft"><MapPin className="mt-0.5 size-4 shrink-0 text-leaf" />{cfg.store.address}</p>
        </div>
      </section>

      <section className="container-x">
        <div className="flex flex-col gap-4 rounded-[2rem] bg-leaf-dark p-8 text-white md:flex-row md:items-center md:p-12">
          <Target className="size-12 shrink-0 text-lime" />
          <div>
            <p className="text-sm font-semibold uppercase tracking-wider text-lime">Our mission</p>
            <p className="mt-2 font-display text-2xl font-semibold leading-snug sm:text-3xl">{p.mission}</p>
          </div>
        </div>
      </section>

      {!!p.values.length && (
        <section className="container-x py-20">
          <h2 className="text-center text-3xl font-bold sm:text-4xl">What we stand for</h2>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {p.values.map((v) => (
              <div key={v.title} className="rounded-3xl border border-line bg-paper p-6">
                <span className="grid size-10 place-items-center rounded-full bg-leaf-soft text-leaf"><Check className="size-5" /></span>
                <h3 className="mt-4 text-lg font-semibold">{v.title}</h3>
                <p className="mt-1 text-sm text-ink-soft">{v.text}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="container-x">
        <div className="flex flex-col items-center gap-5 rounded-[2rem] bg-leaf-soft px-6 py-12 text-center">
          <Leaf className="size-8 text-leaf" />
          <h2 className="text-3xl font-bold">Taste what we grow</h2>
          <div className="flex flex-wrap justify-center gap-3">
            <Link to="/shop"><Button size="lg"><Store className="size-4" />Shop now</Button></Link>
            <Link to="/contact"><Button size="lg" variant="outline">Get in touch<ArrowRight className="size-4" /></Button></Link>
          </div>
        </div>
      </section>
    </>
  );
}
