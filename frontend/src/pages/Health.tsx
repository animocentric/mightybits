import { Link } from 'react-router-dom';
import { HeartPulse, Pill, Baby, Wheat, Droplets, Syringe, ShieldAlert, Stethoscope } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useStoreConfig } from '@/lib/store';
import { waLink } from '@/lib/format';
import { Button } from '@/components/ui';
import { WhatsAppIcon } from '@/components/Layout';

/** Who should be careful with microgreens (text from the original mightybits.in health note). */
const NOTES: { icon: LucideIcon; title: string; text: string; applies: string }[] = [
  { icon: Pill, title: 'People on blood thinners', text: 'Microgreens are rich in vitamin K, which affects medicines like warfarin. Speak to your doctor first, and keep the amount you eat steady instead of suddenly eating a lot.', applies: 'Most varieties, especially broccoli, pea, mustard, methi, basil and amaranth' },
  { icon: Baby, title: 'Pregnancy, infants, elderly and weak immunity', text: 'Microgreens are usually eaten raw, and any raw produce can carry bacteria such as Listeria or Salmonella. Wash them well, eat them fresh, or add them to hot cooked food. People on chemotherapy or after a transplant should ask their doctor.', applies: 'All varieties' },
  { icon: ShieldAlert, title: 'People with food allergies', text: 'A seed allergy usually carries over to its microgreen. Pea shoots and methi are legumes, which can trouble people allergic to peas, peanuts or chickpeas.', applies: 'Mustard, sunflower, pea shoots, methi, and the MightyBits Mix' },
  { icon: Droplets, title: 'Kidney stones or kidney disease', text: 'Red amaranth is high in oxalates, and most microgreens are high in potassium. If you follow a low-oxalate or low-potassium diet, check with your doctor or dietitian.', applies: 'Red amaranth especially; all varieties for potassium' },
  { icon: Syringe, title: 'Diabetes medicines or pregnancy, with methi', text: 'Fenugreek can lower blood sugar, which adds to the effect of diabetes medicines. Large amounts are not advised in pregnancy. Normal kitchen amounts are generally fine.', applies: 'Fenugreek (methi)' },
  { icon: Wheat, title: 'Thyroid conditions and coeliac disease', text: 'Very large raw amounts of cabbage-family greens may affect an underactive thyroid; normal portions are fine. Wheatgrass is cut before it forms grain, but it grows from wheat seed, so people with coeliac disease may prefer to avoid it.', applies: 'Broccoli, radish, mustard; wheatgrass' },
];

export default function Health() {
  const { data: cfg } = useStoreConfig();
  return (
    <div className="container-x py-12">
      <div className="mx-auto max-w-2xl text-center">
        <p className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-leaf"><HeartPulse className="size-4" />Health note</p>
        <h1 className="mt-2 text-4xl font-bold sm:text-5xl">Who should be careful with microgreens</h1>
        <p className="mt-4 text-lg text-ink-soft">Microgreens are safe and healthy for most people. A few groups should check first or eat them with care.</p>
      </div>
      <div className="mx-auto mt-10 grid max-w-5xl gap-4 md:grid-cols-2">
        {NOTES.map((n) => (
          <div key={n.title} className="rounded-3xl border border-line bg-paper p-6">
            <div className="flex items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-leaf-soft text-leaf"><n.icon className="size-5" /></span><h2 className="text-lg font-semibold leading-snug">{n.title}</h2></div>
            <p className="mt-3 text-ink-soft">{n.text}</p>
            <p className="mt-3 text-sm"><span className="font-semibold text-leaf-dark">Applies to:</span> {n.applies}</p>
          </div>
        ))}
      </div>
      <div className="mx-auto mt-8 flex max-w-5xl flex-col items-start gap-4 rounded-3xl bg-sage p-6 sm:flex-row sm:items-center">
        <Stethoscope className="size-8 shrink-0 text-leaf" />
        <p className="flex-1 text-sm text-ink-soft"><b className="text-ink">This is general information, not medical advice.</b> If you have a health condition or take regular medicines, check with your doctor before adding microgreens to your diet.</p>
        <div className="flex flex-wrap gap-2">
          <a href={waLink(cfg?.store.whatsapp ?? '918247620741', 'Hi MightyBits! I have a question about your microgreens.')} target="_blank" rel="noreferrer"><Button variant="whatsapp" size="sm"><WhatsAppIcon className="size-4" />Ask us</Button></a>
          <Link to="/shop"><Button size="sm">Shop microgreens</Button></Link>
        </div>
      </div>
    </div>
  );
}
