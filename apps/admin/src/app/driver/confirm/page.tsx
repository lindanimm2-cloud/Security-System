import { Suspense } from 'react';
import { DriverConfirm } from './DriverConfirm';

export const metadata = { title: 'Confirm you are at the vehicle · 4DS' };

export default function DriverConfirmPage() {
  return (
    <Suspense fallback={<main className="nx-confirm" />}>
      <DriverConfirm />
    </Suspense>
  );
}
