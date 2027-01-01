import type { Till } from '@/utils/till';
import { answer, ClubError } from './errors';
import { supabase } from './supabase';

// Money is never changed ahead of the server: each of these waits for its answer. Every new record
// gets its id here, so pressing again after a lost reply cannot record it twice.

const ask = <T>(name: string, args: Record<string, unknown>) => answer(supabase().rpc(name, args)) as Promise<T>;

export const loadTill = (club: string) => ask<Till>('get_till', { p_club: club });

export interface ExpenseDraft {
  member_id: string;
  project_id: string | null;
  amount_paise: number;
  spent_on: string;
  description: string;
  vendor: string;
  from_club: boolean;
  receipts: string[];
}
/** `revision` is the version being corrected, or null for a new expense. */
export const saveExpense = (club: string, id: string, draft: ExpenseDraft, revision: number | null) =>
  ask<void>('save_expense', { p_club: club, p_id: id, p_data: draft, p_revision: revision });
export const withdrawExpense = (id: string) => ask<void>('withdraw_expense', { p_expense: id });
export const approveExpense = (id: string, revision: number, line: string | null, entry: string) =>
  ask<void>('decide_expense', { p_expense: id, p_revision: revision, p_approve: true, p_line: line, p_entry: entry });
export const rejectExpense = (id: string, revision: number, note: string) =>
  ask<void>('decide_expense', { p_expense: id, p_revision: revision, p_approve: false, p_note: note });
export const recordRepayment = (expense: string, id: string, paise: number, on: string, note: string) =>
  ask<void>('record_repayment', { p_expense: expense, p_id: id, p_amount_paise: paise, p_on: on, p_note: note });
export const recordIncome = (club: string, id: string, paise: number, on: string, text: string, project: string | null, sponsorship: string | null) =>
  ask<void>('record_income', { p_club: club, p_id: id, p_amount_paise: paise, p_on: on, p_text: text, p_project: project, p_sponsorship: sponsorship });
/** Names only: whoever writes money down has to say which pledge it is for. */
export const openPledges = (club: string) => ask<Array<{ id: string; name: string; project_id: string | null }>>('open_pledges', { p_club: club });
export const reverseEntry = (entry: string, id: string, reason: string) =>
  ask<void>('reverse_entry', { p_entry: entry, p_id: id, p_reason: reason });
export const saveBudgetLine = (club: string, id: string, name: string, paise: number, project: string | null, revision: number | null) =>
  ask<void>('save_budget_line', { p_club: club, p_id: id, p_name: name, p_planned_paise: paise, p_project: project, p_revision: revision });
export const removeBudgetLine = (id: string) => ask<void>('remove_budget_line', { p_line: id });
export const setOwnApproval = (club: string, on: boolean) => ask<void>('set_own_approval', { p_club: club, p_on: on });

// Receipts

/** Sponsor files are kept and read the same way, in a place of their own. */
export type Bucket = 'receipts' | 'sponsors';
const TYPES: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf' };
const LONGEST_SIDE = 1600;
const MOST_BYTES = 5 * 1024 * 1024;

/**
 * Photos become readable but small, which the free storage needs. Drawing them again also leaves
 * out what a phone hides inside, such as where the photo was taken.
 */
export async function prepareReceipt(file: File): Promise<Blob> {
  if (file.type === 'application/pdf') {
    if (file.size > MOST_BYTES) throw new ClubError('refused', 'That PDF is larger than 5 MB.');
    return file;
  }
  const picture = await createImageBitmap(file).catch(() => null);
  if (!picture) throw new ClubError('refused', 'This file cannot be read. Use a JPEG or PNG photo, or a PDF.');
  const scale = Math.min(1, LONGEST_SIDE / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  const small = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.82));
  if (!small) throw new ClubError('refused', 'This picture could not be prepared. Try another one.');
  return small;
}

export const receiptPath = (club: string, me: string, expense: string, file: Blob) =>
  `${club}/${me}/${expense}/${crypto.randomUUID()}.${file.type === 'application/pdf' ? 'pdf' : 'jpg'}`;

export async function uploadReceipt(path: string, file: Blob, bucket: Bucket = 'receipts'): Promise<void> {
  const { error } = await supabase().storage.from(bucket).upload(path, file, { contentType: file.type });
  if (!error) return;
  const status = Number((error as { statusCode?: string; status?: number }).statusCode ?? (error as { status?: number }).status ?? 0);
  if (status === 409) return; // It arrived the first time, only the answer got lost
  throw new ClubError(
    status >= 400 && status < 500 ? 'refused' : 'offline',
    status >= 400 && status < 500 ? 'The receipt was not accepted.' : 'The receipt could not be sent. Check your connection and try again.',
  );
}

/** Takes back files no expense uses. If it fails they stay private and unused, so nothing is said. */
export const dropReceipts = async (paths: string[], bucket: Bucket = 'receipts') => {
  if (paths.length > 0) await supabase().storage.from(bucket).remove(paths);
};

/**
 * Reads a receipt with the reader's own sign-in, into this tab only. No link is made, so there is
 * nothing that could be passed on.
 */
export async function openReceipt(path: string, bucket: Bucket = 'receipts'): Promise<{ url: string; isPdf: boolean }> {
  const { data, error } = await supabase().storage.from(bucket).download(path);
  if (error) throw new ClubError('refused', 'The receipt could not be opened.');
  const type = TYPES[path.split('.').pop() ?? ''] ?? 'application/octet-stream';
  return { url: URL.createObjectURL(new Blob([data], { type })), isPdf: type === 'application/pdf' };
}
