import { useState } from 'react';
import { Copy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { Button } from '@/components/shared/Button';
import { changeForm, loadSignUps } from '@/data-layer/guests';
import { useClub, useRights } from '@/store/clubContext';
import type { Project } from '@/types';
import { useDesk } from '../useDesk';
import { FormEditor } from './FormEditor';

export const useSignUps = (wanted = true) => useDesk(loadSignUps, null, wanted);
export const signUpLink = (address: string) => `${window.location.origin}/s/${address}`;
const LINK = 'tap font-semibold text-[#B03227] underline';
const SAYS = { closed: 'Not open yet. Nobody outside the club can see it.', open: 'Open.', waiting: 'Full. New people join the waiting list.', full: 'Full, and nobody can wait.', over: 'Over.' };

/** Guests of one event: numbers for everyone, the form for whoever runs it, names only behind the key. */
export function SignUpSection({ project }: { project: Project }) {
  const club = useClub()!;
  const path = useKitchenPath();
  const runs = useRights().runs(project.id);
  const desk = useSignUps();
  const [editing, setEditing] = useState(false);
  const holds = club.me.keys.includes('guest_list');
  const form = desk.data?.forms.find((one) => one.project_id === project.id);
  const past = desk.data?.past.find((one) => one.project_id === project.id);
  return (
    <section aria-labelledby="guests-heading">
      <h2 id="guests-heading" className="mb-1 font-editorial text-2xl">Guests</h2>
      {!desk.data && <p role="status" className="text-sm text-[#54514C]">{desk.problem ?? 'Looking it up'}</p>}
      {desk.data && !desk.data.on && (
        <p className="text-sm text-[#54514C]">Sign-up and tickets are built but switched off, until there is legal advice on guests under 18. Use a sign-up link from elsewhere for now.</p>
      )}
      {desk.data?.on && (
        <div className="space-y-3 text-sm">
          {form ? (
            <p>
              {SAYS[form.state]} {form.going} of {form.capacity} places taken{form.waiting > 0 && `, ${form.waiting} waiting`}{form.inside > 0 && `, ${form.inside} inside`}.
            </p>
          ) : !past && <p className="text-[#54514C]">No sign-up of our own yet.</p>}
          {past && <p>{past.signed_up - past.cancelled} signed up and {past.came} came. Their details are erased.</p>}
          {form?.is_open && form.state !== 'over' && (
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <a href={signUpLink(form.address)} target="_blank" rel="noreferrer" className={`${LINK} break-all`}>{signUpLink(form.address)}</a>
              <Button variant="outline" size="sm" leftIcon={<Copy className="h-3.5 w-3.5" />} onClick={() => void navigator.clipboard.writeText(signUpLink(form.address)).then(() => toast.success('Link copied.'), () => toast.error('Could not copy. Select the link instead.'))}>Copy link</Button>
            </p>
          )}
          <div className="flex flex-wrap gap-2.5">
            {runs && <Button variant="outline" size="sm" onClick={() => setEditing(true)}>{form ? 'Change the form' : 'Set up a sign-up'}</Button>}
            {runs && form && (
              <Button size="sm" variant={form.is_open ? 'outline' : 'primary'} onClick={() => void desk.act(() => changeForm(form, { is_open: !form.is_open }), form.is_open ? 'Closed. Tickets stay valid.' : 'Open. Anyone with the link can sign up.')}>
                {form.is_open ? 'Close it' : 'Open it'}
              </Button>
            )}
            {holds && form && <Link to={path(`/app/events/${project.id}/guests`)}><Button variant="outline" size="sm">Guest list and door</Button></Link>}
          </div>
        </div>
      )}
      {editing && <FormEditor desk={desk} project={project} form={form} onClose={() => setEditing(false)} />}
    </section>
  );
}
