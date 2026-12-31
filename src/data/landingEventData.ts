import type { ScheduleContext } from '@/utils/schedule';

/**
 * A sample month for the landing page: TurnShift's real January 2027 holidays for Tamil Nadu, plus an
 * invented exam week. Fixed, so the page needs no network and never changes under a visitor.
 */
export const SAMPLE_TODAY = '2027-01-04';
export const SAMPLE_EVENT_DATE = '2027-01-23';
export const SAMPLE_MONTH = { label: 'January 2027', days: 31, blanks: 4, prefix: '2027-01-' };

export const SAMPLE_CONTEXT: ScheduleContext = {
  holidays: [
    { date: '2027-01-15', name: 'Pongal', nationwide: true },
    { date: '2027-01-16', name: 'Thiruvalluvar Day', nationwide: true },
    { date: '2027-01-17', name: 'Uzhavar Thirunal', nationwide: true },
    { date: '2027-01-26', name: 'Republic Day', nationwide: true },
  ],
  closedDates: [
    { id: 'sample-exams', label: 'Exam week', kind: 'exams', startDate: '2027-01-18', endDate: '2027-01-21' },
  ],
};
