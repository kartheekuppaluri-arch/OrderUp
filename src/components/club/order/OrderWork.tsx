import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { Plus, X } from 'lucide-react';
import type { Order, OrderCheck } from '@/types';
import { Button } from '@/components/shared/Button';
import { useClub, useRights } from '@/store/clubContext';
import { useKitchenStore } from '@/store/useKitchenStore';
import { cn } from '@/utils/cn';
import { heldUpBy, openWaits, wouldCircle } from '@/utils/eventWork';

const FIELD =
  'w-full min-w-0 rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm text-[#292827] focus:border-[#C83E32] max-lg:min-h-11';

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 font-mono text-[11px] tracking-wider text-[#66625C] uppercase">{title}</h3>
      {children}
    </section>
  );
}

const Remove = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button
    type="button"
    aria-label={label}
    onClick={onClick}
    className="tap inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[4px] text-[#66625C] hover:bg-[#EAE0C8] hover:text-[#292827]"
  >
    <X className="h-3.5 w-3.5" aria-hidden="true" />
  </button>
);

/** What an order needs when several people work on an event: its steps, its team, and what it waits for. */
export function OrderWork({ order, onOpen }: { order: Order; onOpen: (orderId: string) => void }) {
  const rights = useRights();
  const mayWork = rights.work(order);
  return (
    <>
      <Checklist order={order} mayWork={mayWork} />
      <WaitsFor order={order} mayWork={mayWork} onOpen={onOpen} />
      <TeamAndLook order={order} mayWork={mayWork} />
      <OwnPromise order={order} />
    </>
  );
}

function Checklist({ order, mayWork }: { order: Order; mayWork: boolean }) {
  const updateOrder = useKitchenStore((state) => state.updateOrder);
  const [text, setText] = useState('');
  const checks = order.checks ?? [];
  const save = (next: OrderCheck[]) => updateOrder(order.id, { checks: next });
  if (!mayWork && checks.length === 0) return null;

  const add = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    save([...checks, { id: crypto.randomUUID(), text: text.trim(), done: false }]);
    setText('');
  };
  const done = checks.filter((check) => check.done).length;
  return (
    <Part title={checks.length > 0 ? `Checklist, ${done} of ${checks.length} done` : 'Checklist'}>
      <ul>
        {checks.map((check) => (
          <li key={check.id} className="flex items-center gap-1 border-b border-dashed border-[#292827]/20">
            <label className="flex min-h-9 min-w-0 flex-1 cursor-pointer items-center gap-2.5 py-1 text-sm max-lg:min-h-11">
              <input
                type="checkbox"
                checked={check.done}
                disabled={!mayWork}
                onChange={(event) =>
                  save(checks.map((one) => (one.id === check.id ? { ...one, done: event.target.checked } : one)))
                }
                className="h-4 w-4 shrink-0 accent-[#2F6F4E]"
              />
              <span className={cn('min-w-0 break-words', check.done && 'text-[#66625C] line-through')}>
                {check.text}
              </span>
            </label>
            {mayWork && (
              <Remove
                label={`Remove ${check.text}`}
                onClick={() => save(checks.filter((one) => one.id !== check.id))}
              />
            )}
          </li>
        ))}
      </ul>
      {mayWork && (
        <form onSubmit={add} className="mt-2 flex gap-2">
          <input
            value={text}
            maxLength={200}
            onChange={(event) => setText(event.target.value)}
            aria-label="New checklist line"
            placeholder="Add a step"
            className={FIELD}
          />
          <Button type="submit" variant="outline" size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />}>
            Add
          </Button>
        </form>
      )}
    </Part>
  );
}

function WaitsFor({
  order,
  mayWork,
  onOpen,
}: {
  order: Order;
  mayWork: boolean;
  onOpen: (orderId: string) => void;
}) {
  const orders = useKitchenStore((state) => state.orders);
  const projects = useKitchenStore((state) => state.projects);
  const updateOrder = useKitchenStore((state) => state.updateOrder);
  const waits = order.waitsFor ?? [];
  const waiting = waits.flatMap((wait) => {
    const other = orders.find((one) => one.id === wait.orderId);
    return other ? [{ wait, other }] : [];
  });
  const behind = heldUpBy(order, orders);
  const choices = orders.filter(
    (one) =>
      one.status !== 'served' &&
      one.id !== order.id &&
      !waits.some((wait) => wait.orderId === one.id) &&
      !wouldCircle(order, one, orders),
  );
  const mayAdd = mayWork && order.status !== 'served' && choices.length > 0;
  if (waiting.length === 0 && behind.length === 0 && !mayAdd) return null;

  const still = openWaits(order, orders).length;
  const name = (other: Order) => (
    <button
      type="button"
      onClick={() => onOpen(other.id)}
      className="min-h-9 min-w-0 flex-1 cursor-pointer text-left text-sm break-words text-[#292827] underline decoration-[#292827]/30 underline-offset-2 hover:text-[#B03227] max-lg:min-h-11"
    >
      {other.title}
    </button>
  );
  return (
    <Part title="Waiting on">
      {waiting.length > 0 && (
        <>
          <ul>
            {waiting.map(({ wait, other }) => (
              <li key={wait.id} className="flex items-center gap-2 border-b border-dashed border-[#292827]/20">
                {name(other)}
                <span className="shrink-0 font-mono text-[11px] text-[#54514C]">
                  {other.status === 'served' ? 'Served' : other.status === 'todo' ? 'To Do' : 'In Progress'}
                </span>
                {mayWork && (
                  <Remove
                    label={`Stop waiting for ${other.title}`}
                    onClick={() => updateOrder(order.id, { waitsFor: waits.filter((one) => one.id !== wait.id) })}
                  />
                )}
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-xs text-[#54514C]">
            {still === 0 ? 'All of it is served, so this can go on.' : `${still} still to be served first.`}
          </p>
        </>
      )}
      {mayAdd && (
        <select
          aria-label="Add an order this one waits for"
          value=""
          onChange={(event) =>
            updateOrder(order.id, {
              waitsFor: [...waits, { id: crypto.randomUUID(), orderId: event.target.value }],
            })
          }
          className={cn(FIELD, 'mt-2')}
        >
          <option value="">Add an order this one waits for</option>
          {projects.map((project) => {
            const inside = choices.filter((one) => one.projectId === project.id);
            return inside.length === 0 ? null : (
              <optgroup key={project.id} label={project.name}>
                {inside.map((one) => (
                  <option key={one.id} value={one.id}>
                    {one.title}
                  </option>
                ))}
              </optgroup>
            );
          })}
        </select>
      )}
      {behind.length > 0 && (
        <div className="mt-3">
          <p className="text-xs text-[#54514C]">Waiting for this one:</p>
          <ul>
            {behind.map((one) => (
              <li key={one.id} className="flex">
                {name(one)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Part>
  );
}

function TeamAndLook({ order, mayWork }: { order: Order; mayWork: boolean }) {
  const rights = useRights();
  const id = useId();
  const stations = useKitchenStore((state) => state.workspace.stations) ?? [];
  const updateOrder = useKitchenStore((state) => state.updateOrder);
  const station = stations.find((one) => one.id === order.stationId);
  // Anyone who works on it may ask for a second look. Only whoever gives those may skip it.
  const mayAsk = mayWork && order.status !== 'served' && (!order.needsCheck || rights.runs(order.projectId));
  return (
    <div className="grid items-end gap-3 sm:grid-cols-2">
      {stations.length > 0 && (
        <div>
          <label htmlFor={id} className="mb-1.5 block font-mono text-[11px] tracking-wider text-[#66625C] uppercase">
            Station
          </label>
          <select
            id={id}
            disabled={!mayWork}
            value={station?.id ?? ''}
            onChange={(event) => updateOrder(order.id, { stationId: event.target.value })}
            className={FIELD}
          >
            <option value="">No station</option>
            {stations.map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <label className="flex min-h-10 items-center gap-2.5 text-sm max-lg:min-h-11">
        <input
          type="checkbox"
          checked={Boolean(order.needsCheck)}
          disabled={!mayAsk}
          onChange={(event) => updateOrder(order.id, { needsCheck: event.target.checked })}
          className="h-4 w-4 shrink-0 accent-[#C83E32]"
        />
        <span>Needs a second look before it is served</span>
      </label>
    </div>
  );
}

/** Off unless the club allows it. Never suggested to anyone else, never counted, dropped without a reason. */
function OwnPromise({ order }: { order: Order }) {
  const club = useClub();
  const allowed = useKitchenStore((state) => state.workspace.promisesOn);
  const updateOrder = useKitchenStore((state) => state.updateOrder);
  const [text, setText] = useState('');
  if (!club || !allowed || order.status === 'served') return null;
  const mine = order.assigneeId === club.me.id && !order.isOffered;
  if (!mine && !order.promise) return null;

  return (
    <Part title={mine ? 'Your promise, if you want one' : 'Promise'}>
      {order.promise ? (
        <div className="flex items-center gap-2">
          <p className="min-w-0 flex-1 text-sm break-words">If this burns: {order.promise}</p>
          {mine && (
            <Button variant="ghost" size="sm" onClick={() => updateOrder(order.id, { promise: '' })}>
              Drop it
            </Button>
          )}
        </div>
      ) : (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (text.trim()) updateOrder(order.id, { promise: text.trim() });
            setText('');
          }}
        >
          <input
            value={text}
            maxLength={120}
            onChange={(event) => setText(event.target.value)}
            aria-label="If this burns, I will"
            placeholder="If this burns, I will…"
            className={FIELD}
          />
          <Button type="submit" variant="outline" size="sm">
            Promise
          </Button>
        </form>
      )}
      {mine && (
        <p className="mt-1.5 text-xs text-[#54514C]">
          Yours to make or leave out. Never about money. The crew can see it, and you can drop it at any time.
        </p>
      )}
    </Part>
  );
}
