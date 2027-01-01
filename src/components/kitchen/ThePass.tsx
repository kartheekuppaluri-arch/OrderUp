import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BellRing, Check } from 'lucide-react';
import { toast } from 'sonner';
import type { CrewMember, Order, Project } from '@/types';
import { Button } from '@/components/shared/Button';
import { DialogActions, Modal } from '@/components/shared/Modal';
import { addComment } from '@/data-layer/clubs';
import { messageOf } from '@/data-layer/errors';
import { useClub, useRights } from '@/store/clubContext';
import { useKitchenStore } from '@/store/useKitchenStore';
import { DURATION, EASE_PAPER, useCalmMotion } from '@/utils/motion';

interface ThePassProps {
  orders: Order[];
  projects: Project[];
  crew: CrewMember[];
  onInspect: (order: Order) => void;
}

/** A steel shelf above the board: finished work that someone else looks at before it counts as served. */
export function ThePass({ orders, projects, crew, onInspect }: ThePassProps) {
  const rights = useRights();
  const calm = useCalmMotion();
  const updateOrder = useKitchenStore((state) => state.updateOrder);
  const moveOrder = useKitchenStore((state) => state.moveOrder);
  const [returning, setReturning] = useState<Order | null>(null);
  if (orders.length === 0) return null;

  return (
    <section
      id="the-pass"
      aria-labelledby="the-pass-heading"
      className="mb-4 scroll-mt-4 rounded-[6px] border border-steel-dark border-b-[5px] bg-steel p-3 text-[#1C1B1A] sm:p-4 lg:mb-5"
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h2 id="the-pass-heading" className="inline-flex items-center gap-2 font-editorial text-xl">
          <BellRing className="h-4 w-4 self-center" aria-hidden="true" />
          The Pass
        </h2>
        <p className="text-xs">Finished, and waiting for a second look.</p>
      </div>
      <ul className="mt-3 flex flex-col gap-2">
        <AnimatePresence initial={false}>
          {orders.map((order) => {
            const chef = crew.find((one) => one.id === order.assigneeId)?.name;
            const project = projects.find((one) => one.id === order.projectId)?.name;
            return (
              <motion.li
                key={order.id}
                initial={calm ? false : { opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: calm ? 0 : 24 }}
                transition={{ duration: calm ? 0 : DURATION.quick, ease: EASE_PAPER }}
                className="paper-slip flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[3px] border border-[#292827] px-3.5 py-2.5"
              >
                <button
                  type="button"
                  onClick={() => onInspect(order)}
                  className="min-w-0 flex-1 basis-52 cursor-pointer text-left hover:text-[#B03227]"
                >
                  <span className="block text-sm font-semibold break-words">{order.title}</span>
                  <span className="block text-xs text-[#54514C]">
                    {[order.ticketNumber, project, chef && `by ${chef}`].filter(Boolean).join(' · ')}
                  </span>
                </button>
                {rights.runs(order.projectId) ? (
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      leftIcon={<Check className="h-3.5 w-3.5" />}
                      onClick={() => {
                        moveOrder(order.id, 'served');
                        toast.success(`Served ${order.ticketNumber}.`);
                      }}
                    >
                      Serve it<span className="sr-only">: {order.title}</span>
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setReturning(order)}>
                      Send back<span className="sr-only">: {order.title}</span>
                    </Button>
                  </div>
                ) : (
                  rights.work(order) && (
                    <Button variant="outline" size="sm" onClick={() => updateOrder(order.id, { atPass: false })}>
                      Take it back<span className="sr-only">: {order.title}</span>
                    </Button>
                  )
                )}
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
      <SendBack order={returning} onClose={() => setReturning(null)} />
    </section>
  );
}

function SendBack({ order, onClose }: { order: Order | null; onClose: () => void }) {
  return (
    <Modal open={order !== null} onClose={onClose} title="Send it back" subtitle={order?.title}>
      {order && <SendBackForm key={order.id} order={order} onDone={onClose} />}
    </Modal>
  );
}

function SendBackForm({ order, onDone }: { order: Order; onDone: () => void }) {
  const club = useClub()!;
  const updateOrder = useKitchenStore((state) => state.updateOrder);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [id] = useState(() => crypto.randomUUID());

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        try {
          // The reason first: an order that comes back without one helps nobody
          if (note.trim()) await addComment(club.id, order.id, note.trim(), id);
          updateOrder(order.id, { atPass: false });
          onDone();
        } catch (error) {
          setProblem(messageOf(error));
          setBusy(false);
        }
      }}
    >
      <label htmlFor="send-back-note" className="text-sm font-semibold">
        What should change?
      </label>
      <textarea
        id="send-back-note"
        rows={3}
        maxLength={2000}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        className="mt-1.5 w-full rounded-[5px] border border-[#292827]/30 bg-[#F5EEDC] px-3 py-2 text-sm focus:border-[#C83E32]"
      />
      <p className="mt-1 text-xs text-[#54514C]">Saved as a comment on the order, so its chef can read it.</p>
      {problem && (
        <p role="alert" className="mt-2 text-xs font-medium text-[#B03227]">
          {problem}
        </p>
      )}
      <DialogActions>
        <Button variant="outline" size="sm" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" size="sm" loading={busy}>
          Send back
        </Button>
      </DialogActions>
    </form>
  );
}
