import { Link } from 'react-router-dom';
import { Button, Empty } from '@/components/ui';

export default function NotFound() {
  return (
    <div className="container-x py-16">
      <Empty title="This page wandered off">
        <p className="mb-4">The link may be old, or the product is no longer listed.</p>
        <Link to="/shop"><Button>Browse microgreens</Button></Link>
      </Empty>
    </div>
  );
}
