import { LeadSkeleton } from '@/components/b2b/LeadSkeleton';

export default function RootLoading() {
  return (
    <div className="py-2">
      <LeadSkeleton count={3} />
    </div>
  );
}
