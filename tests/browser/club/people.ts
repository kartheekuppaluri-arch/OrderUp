import { test as base, type Browser, type BrowserContext, type BrowserContextOptions, type Page } from '@playwright/test';
import { localSupabase, person, type Person } from '../../localSupabase';
import { stayOffline } from '../offline';

const SUPABASE = '127.0.0.1:54321';

const inUse = new Set<BrowserContext>();

/** Puts every device away after its test. Left open, they keep working and slow down the tests after them. */
export const test = base.extend<{ putAway: void }>({
  putAway: [
    async ({}, use) => {
      await use();
      await Promise.all([...inUse].map((context) => context.close()));
      inUse.clear();
    },
    { auto: true },
  ],
});

/** A fresh device: nothing stored, nobody signed in. */
export async function device(browser: Browser, options: BrowserContextOptions = {}): Promise<Page> {
  const context = await browser.newContext({ locale: 'en-IN', timezoneId: 'Asia/Kolkata', reducedMotion: 'reduce', ...options });
  inUse.add(context);
  const page = await context.newPage();
  await stayOffline(page, [SUPABASE]);
  return page;
}

/** A device where this person has signed in before. */
export async function deviceOf(browser: Browser, who: Person, options: BrowserContextOptions = {}): Promise<Page> {
  const page = await device(browser, options);
  const { data } = await who.db.auth.getSession();
  await page.goto('/');
  await page.evaluate((session) => localStorage.setItem('sb-127-auth-token', session), JSON.stringify(data.session));
  return page;
}

interface Mail { link: string; code: string }

/** Reads the newest email to this address from the local mailbox. */
export async function mailTo(address: string): Promise<Mail> {
  const { MAILPIT_URL } = localSupabase();
  for (let i = 0; i < 40; i++) {
    const found = (await (await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${address}"`)}`)).json()) as { messages: Array<{ ID: string }> };
    if (found.messages.length > 0) {
      const { HTML } = (await (await fetch(`${MAILPIT_URL}/api/v1/message/${found.messages[0].ID}`)).json()) as { HTML: string };
      return {
        link: HTML.match(/href="([^"]+)"/)![1].replaceAll('&amp;', '&'),
        code: HTML.match(/>(\d{6})</)![1],
      };
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`No email reached ${address}`);
}

export interface TestClub { id: string; slug: string; owner: Person; project: string }

/** A club with one project and one order, made through the same functions the app uses. */
export async function clubWithOrder(title = 'Book the hall'): Promise<TestClub> {
  const owner = await person('Olivia');
  const slug = `club-${crypto.randomUUID().slice(0, 8)}`;
  const made = await owner.db.rpc('create_club', { p_name: 'Robotics Club', p_slug: slug, p_your_name: 'Olivia Owner' });
  if (made.error) throw made.error;
  const { id } = made.data as { id: string };
  const project = crypto.randomUUID();
  const { error } = await owner.db.rpc('apply_changes', {
    p_club: id, p_request: crypto.randomUUID(),
    p_changes: [
      { entity: 'project', id: project, op: 'create', set: { name: 'HackNight', description: 'All night', category: 'Event', start_date: '2027-02-01', deadline: '2099-02-10' } },
      { entity: 'order', id: crypto.randomUUID(), op: 'create', set: { title, project_id: project } },
    ],
  });
  if (error) throw error;
  return { id, slug, owner, project };
}

export async function joined(club: TestClub, name: string): Promise<Person & { member: string }> {
  const who = await person(name);
  const made = await club.owner.db.rpc('create_invitation', { p_club: club.id });
  if (made.error) throw made.error;
  const { error } = await who.db.rpc('accept_invitation', { p_token: (made.data as { token: string }).token, p_name: name });
  if (error) throw error;
  const { data } = await who.db.from('members').select('id').eq('club_id', club.id).eq('user_id', who.id).single();
  return { ...who, member: data!.id as string };
}
