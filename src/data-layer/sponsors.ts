import type { Company, Contact, Sponsors, Sponsorship, SponsorPromise } from '@/utils/sponsors';
import { answer, ClubError } from './errors';
import { supabase } from './supabase';
import { dropReceipts, uploadReceipt } from './till';

export const loadSponsors = (club: string) => answer(supabase().rpc('get_sponsors', { p_club: club })) as Promise<Sponsors>;

type Table = 'companies' | 'contacts' | 'sponsorships' | 'promises';
type Record_ = Company | Contact | Sponsorship | SponsorPromise;

/** The id is chosen before the first try, so sending again after a lost reply adds nothing twice. */
const add = (table: Table | 'touches' | 'sponsor_files', row: Record<string, unknown>) =>
  answer(supabase().from(table).upsert(row, { onConflict: 'id', ignoreDuplicates: true }));

/** Only if it is still what the person saw when they began. */
async function change(table: Table, was: Record_, set: object): Promise<void> {
  const rows = (await answer(
    supabase().from(table).update(set).eq('id', was.id).eq('revision', was.revision).select('id'),
  )) as unknown[];
  if (rows.length === 0) throw new ClubError('refused', 'Somebody changed this meanwhile. It now shows their version, so look again.');
}

export const addCompany = (club: string, id: string, set: Omit<Company, 'id' | 'revision'>) => add('companies', { id, club_id: club, ...set });
export const changeCompany = (was: Company, set: Partial<Company>) => change('companies', was, set);
export const addContact = (club: string, id: string, set: Omit<Contact, 'id' | 'revision'>) => add('contacts', { id, club_id: club, ...set });
export const changeContact = (was: Contact, set: Partial<Contact>) => change('contacts', was, set);
export const forgetContact = (id: string) => answer(supabase().from('contacts').delete().eq('id', id));
export const addSponsorship = (club: string, id: string, set: Omit<Sponsorship, 'id' | 'revision'>) =>
  add('sponsorships', { id, club_id: club, ...set });
export const changeSponsorship = (was: Sponsorship, set: Partial<Sponsorship>) => change('sponsorships', was, set);
export const remove = (table: 'companies' | 'sponsorships' | 'promises', was: Company | Sponsorship | SponsorPromise) =>
  change(table, was, { deleted_at: new Date().toISOString() });

/** With an event, a new order is made for it. Without, `order` is one that exists. */
export const addPromise = (sponsorship: string, id: string, text: string, due: string | null, order: string, project: string | null) =>
  answer(supabase().rpc('add_promise', { p_sponsorship: sponsorship, p_id: id, p_text: text, p_order: order, p_project: project, p_due: due }));
export const changePromise = (was: SponsorPromise, set: Partial<SponsorPromise>) => change('promises', was, set);

export const addTouch = (club: string, id: string, company: string, on: string, body: string) =>
  add('touches', { id, club_id: club, company_id: company, happened_on: on, body });

export async function addSponsorFile(club: string, sponsorship: string, promise: string | null, file: Blob, name: string) {
  const path = `${club}/${sponsorship}/${crypto.randomUUID()}.${file.type === 'application/pdf' ? 'pdf' : 'jpg'}`;
  await uploadReceipt(path, file, 'sponsors');
  await add('sponsor_files', { id: crypto.randomUUID(), club_id: club, sponsorship_id: sponsorship, promise_id: promise, path, name });
}
export async function removeSponsorFile(file: { id: string; path: string }) {
  await answer(supabase().from('sponsor_files').delete().eq('id', file.id));
  await dropReceipts([file.path], 'sponsors');
}
