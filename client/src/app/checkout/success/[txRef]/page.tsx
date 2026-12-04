'use client';

import { Suspense, useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { useWalletStore } from '@/store/useWalletStore';

function CheckoutSuccessInner() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const txRef = params?.txRef as string;
  const returnTo = searchParams.get('returnTo') || '/';
  const { verifyDeposit } = useWalletStore();

  const [status, setStatus] = useState<'VERIFYING' | 'SUCCESS' | 'FAILED'>('VERIFYING');
  const [message, setMessage] = useState('Confirming Chapa payment...');

  useEffect(() => {
    let active = true;
    const run = async () => {
      if (!txRef) {
        setStatus('FAILED');
        setMessage('Missing transaction reference.');
        return;
      }

      const result = await verifyDeposit(txRef);
      if (!active) return;

      if (result.success) {
        setStatus('SUCCESS');
        setMessage(result.message || 'Wallet credited.');
        toast.success(result.message || 'Wallet topped up');
      } else {
        setStatus('FAILED');
        setMessage(result.message || 'Payment verification failed.');
        toast.error(result.message || 'Payment verification failed.');
      }
    };

    run();
    return () => {
      active = false;
    };
  }, [txRef, verifyDeposit]);

  return (
    <main className="mx-auto flex min-h-screen max-w-[480px] flex-col justify-center px-4 py-10">
      <div className="rounded-[20px] border border-buna bg-surface p-6">
        <h1 className="text-[23px] font-bold text-buna">
          {status === 'VERIFYING'
            ? 'Checking Chapa payment'
            : status === 'SUCCESS'
              ? 'Wallet topped up'
              : 'Payment not confirmed'}
        </h1>
        <p className="mt-2 text-[16px] text-buna-muted">{message}</p>

        {status !== 'VERIFYING' ? (
          <button
            type="button"
            onClick={() => router.push(returnTo)}
            className="mt-6 min-h-[44px] w-full rounded-[8px] bg-taxi-blue px-4 text-[16px] font-semibold text-white"
          >
            Continue
          </button>
        ) : null}
      </div>
    </main>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-screen max-w-[480px] flex-col justify-center px-4 py-10">
          <div className="rounded-[20px] border border-buna bg-surface p-6">
            <p className="text-[16px] text-buna-muted">Confirming Chapa payment...</p>
          </div>
        </main>
      }
    >
      <CheckoutSuccessInner />
    </Suspense>
  );
}
