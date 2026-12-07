import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCircle2, Clock, Mail, MapPin, Phone, Store } from 'lucide-react';
import { api, errMsg } from '@/lib/api';
import { useMe, useStoreConfig } from '@/lib/store';
import { waLink } from '@/lib/format';
import { Button, Card, Field, Input, Select, Spinner, Textarea } from '@/components/ui';
import { WhatsAppIcon } from '@/components/Layout';

const TOPICS = [
  { v: 'general', l: 'General question' },
  { v: 'order', l: 'Help with an order' },
  { v: 'subscription', l: 'Subscriptions' },
  { v: 'bulk', l: 'Bulk / café / restaurant supply' },
  { v: 'feedback', l: 'Feedback' },
];

export default function Contact() {
  const { data: cfg } = useStoreConfig();
  const { data: me } = useMe();
  const [f, setF] = useState({ name: me?.name ?? '', email: me?.email ?? '', phone: me?.phone ?? '', topic: 'general', message: '', website: '' });
  const [sent, setSent] = useState(false);
  const send = useMutation({ mutationFn: () => api.post('/shop/contact', f), onSuccess: () => setSent(true), onError: (e) => toast.error(errMsg(e)) });
  if (!cfg) return <Spinner className="py-40" />;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const wa = cfg.store.whatsapp;
  const items = [
    { icon: Phone, label: 'Call us', value: `+91 ${cfg.store.phone}`, href: `tel:+91${cfg.store.phone}` },
    { icon: WhatsAppIcon, label: 'WhatsApp', value: 'Chat with us', href: waLink(wa, 'Hi MightyBits!') },
    { icon: Mail, label: 'Email', value: cfg.store.email, href: `mailto:${cfg.store.email}` },
    { icon: Clock, label: 'Hours', value: cfg.pages.hours },
  ];

  return (
    <>
      <section className="bg-sage">
        <div className="container-x py-16 text-center">
          <p className="text-sm font-semibold uppercase tracking-wider text-leaf">Contact us</p>
          <h1 className="mt-3 text-4xl font-bold sm:text-5xl">Let's talk greens</h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-ink-soft">{cfg.pages.contact_intro}</p>
        </div>
      </section>

      <section className="container-x grid gap-8 py-16 lg:grid-cols-[1fr_1.2fr]">
        <div className="space-y-4">
          {items.map((i) => {
            const inner = (
              <Card className="flex items-center gap-4 p-5 transition-shadow hover:shadow-md">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-leaf-soft text-leaf"><i.icon className="size-5" /></span>
                <span><span className="block text-sm text-ink-soft">{i.label}</span><span className="font-semibold">{i.value}</span></span>
              </Card>
            );
            return i.href ? <a key={i.label} href={i.href} target={i.href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" className="block">{inner}</a> : <div key={i.label}>{inner}</div>;
          })}
          <Card className="overflow-hidden">
            <div className="flex items-start gap-3 p-5"><MapPin className="mt-0.5 size-5 shrink-0 text-leaf" /><div><p className="font-semibold">Visit the farm</p><p className="text-sm text-ink-soft">{cfg.store.address}</p></div></div>
            {cfg.pages.map_query && (
              <iframe title="MightyBits location" className="h-64 w-full border-0" loading="lazy" referrerPolicy="no-referrer-when-downgrade"
                src={`https://www.google.com/maps?q=${encodeURIComponent(cfg.pages.map_query)}&output=embed`} />
            )}
          </Card>
        </div>

        <Card className="p-6 sm:p-8">
          {sent ? (
            <div className="flex flex-col items-center gap-4 py-12 text-center">
              <CheckCircle2 className="size-14 text-leaf" />
              <h2 className="text-2xl font-bold">Thanks, {f.name.split(' ')[0]}!</h2>
              <p className="max-w-sm text-ink-soft">We've received your message and will get back to you soon. For anything urgent, message us on WhatsApp.</p>
              <div className="flex flex-wrap justify-center gap-3">
                <Link to="/shop"><Button><Store className="size-4" />Shop now</Button></Link>
                <Button variant="outline" onClick={() => { setSent(false); setF({ ...f, message: '' }); }}>Send another</Button>
              </div>
            </div>
          ) : (
            <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); send.mutate(); }}>
              <h2 className="text-2xl font-bold">Send us a message</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Your name"><Input required minLength={2} value={f.name} onChange={set('name')} autoComplete="name" /></Field>
                <Field label="Topic"><Select value={f.topic} onChange={set('topic')}>{TOPICS.map((t) => <option key={t.v} value={t.v}>{t.l}</option>)}</Select></Field>
                <Field label="Email"><Input type="email" value={f.email} onChange={set('email')} autoComplete="email" /></Field>
                <Field label="Mobile number"><Input inputMode="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" placeholder="10-digit mobile" /></Field>
              </div>
              <Field label="Message"><Textarea required minLength={5} rows={6} value={f.message} onChange={set('message')} placeholder="How can we help?" /></Field>
              {/* Honeypot for bots: hidden from people */}
              <input tabIndex={-1} autoComplete="off" className="hidden" value={f.website} onChange={set('website')} aria-hidden />
              <p className="text-xs text-ink-soft">Give us an email or a phone number so we can reply.</p>
              <Button type="submit" size="lg" loading={send.isPending}>Send message</Button>
            </form>
          )}
        </Card>
      </section>
    </>
  );
}
