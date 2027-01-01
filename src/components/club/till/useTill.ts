import { loadTill } from '@/data-layer/till';
import type { Till } from '@/utils/till';
import { useDesk, type Desk } from '../useDesk';

export interface TillDesk extends Omit<Desk<Till>, 'data'> {
  till: Till | null;
  event: (id: string | null) => string;
}

export function useTill(wanted = true): TillDesk {
  const { data: till, ...desk } = useDesk(loadTill, 'till', wanted);
  return { ...desk, till, event: (which) => till?.events.find((one) => one.id === which)?.name ?? 'The whole club' };
}
