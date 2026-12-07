import { Link, useParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { useStoreConfig } from '@/lib/store';
import { waLink } from '@/lib/format';
import { Button, Card } from '@/components/ui';
import { WhatsAppIcon } from '@/components/Layout';

export default function OrderPlaced() {
  const { number } = useParams();
  const { data: cfg } = useStoreConfig();
  return (
    <div className="container-x max-w-xl py-16 text-center">
      <CheckCircle2 className="mx-auto size-16 text-leaf" />
      <h1 className="mt-4 text-4xl font-bold">Thank you!</h1>
      <p className="mt-2 text-lg text-ink-soft">Order <b className="text-ink">{number}</b> is confirmed and your greens are reserved from this week's harvest. We've emailed you a confirmation.</p>
      {cfg?.payments.upi_id && (
        <Card className="mt-6 p-5 text-left text-sm">
          <p className="font-semibold">Paying by UPI?</p>
          <p className="mt-1 text-ink-soft">Send the amount to <b className="text-ink">{cfg.payments.upi_id}</b> ({cfg.payments.upi_name}) with reference <b className="text-ink">{number}</b>, or pay on delivery.</p>
        </Card>
      )}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link to={`/account/orders/${number}`}><Button size="lg">Track order</Button></Link>
        <a href={waLink(cfg?.store.whatsapp ?? '918247620741', `Hi MightyBits! About my order ${number}:`)} target="_blank" rel="noreferrer"><Button size="lg" variant="whatsapp"><WhatsAppIcon className="size-4" />Message us</Button></a>
      </div>
    </div>
  );
}
