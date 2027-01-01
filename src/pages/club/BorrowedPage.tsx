import { Borrowed, useService } from '@/components/club/service/sections';
import { PageHeader } from '@/components/layout/PageHeader';

export function BorrowedPage() {
  const desk = useService();
  return (
    <div>
      <PageHeader eyebrow="Equipment" title="Borrowed" description="What belongs to somebody else, who has it, and when it goes back." />
      <Borrowed desk={desk} />
    </div>
  );
}
