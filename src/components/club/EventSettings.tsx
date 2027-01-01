import { useState, type FormEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { Card } from '@/components/shared/Card';
import { useRights } from '@/store/clubContext';
import { useKitchenStore } from '@/store/useKitchenStore';

/** How a club organises its work: the teams it has, and whether people may make promises. */
export function EventSettings() {
  const { organiser } = useRights();
  const workspace = useKitchenStore((state) => state.workspace);
  const updateClub = useKitchenStore((state) => state.updateClub);
  const [name, setName] = useState('');
  const stations = workspace.stations ?? [];
  if (!organiser) return null;

  const taken = stations.some((station) => station.name.toLowerCase() === name.trim().toLowerCase());
  const add = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || taken) return;
    updateClub({ stations: [...stations, { id: crypto.randomUUID(), name: name.trim() }] });
    setName('');
  };
  return (
    <Card variant="editorial" className="p-5">
      <h2 className="font-editorial text-xl text-[#292827]">Stations</h2>
      <p className="mt-1 text-sm text-[#54514C]">
        The teams behind an event, such as Stage, Food or Sign-ups. Orders can belong to one, and the prep
        sheet is laid out by them.
      </p>
      {stations.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {stations.map((station) => (
            <li
              key={station.id}
              className="inline-flex items-center gap-1 rounded-[4px] border border-[#292827]/30 bg-[#F5EEDC] pl-3 text-sm"
            >
              {station.name}
              <button
                type="button"
                aria-label={`Remove ${station.name}`}
                onClick={() => updateClub({ stations: stations.filter((one) => one.id !== station.id) })}
                className="tap inline-flex h-8 w-8 cursor-pointer items-center justify-center text-[#66625C] hover:text-[#B03227]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="mt-3 flex max-w-sm gap-2">
        <input
          value={name}
          maxLength={40}
          onChange={(event) => setName(event.target.value)}
          aria-label="New station"
          placeholder="New station"
          className="w-full min-w-0 rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm focus:border-[#C83E32]"
        />
        <Button type="submit" variant="outline" size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />}>
          Add
        </Button>
      </form>
      {taken && name.trim() && <p className="mt-1.5 text-xs text-[#B03227]">There is a station with that name.</p>}

      <h2 className="mt-6 font-editorial text-xl text-[#292827]">Promises</h2>
      <label className="mt-2 flex cursor-pointer items-start gap-2.5 text-sm">
        <input
          type="checkbox"
          checked={Boolean(workspace.promisesOn)}
          onChange={(event) => updateClub({ promisesOn: event.target.checked })}
          className="mt-0.5 h-4 w-4 shrink-0 accent-[#C83E32]"
        />
        <span>
          Let people promise something small in case their order burns
          <span className="mt-1 block text-xs text-[#54514C]">
            Only the person who has the order can write one, and they can drop it without a reason. Promises
            are never about money, never counted, and seen only by the crew. Do not pressure anyone into
            one: colleges treat forced forfeits as ragging. Switching this off deletes them all.
          </span>
        </span>
      </label>
    </Card>
  );
}
