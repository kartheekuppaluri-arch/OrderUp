import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Plus, RotateCcw, Search, UserPlus, Users } from 'lucide-react';
import { toast } from 'sonner';
import type { CrewMember } from '@/types';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/shared/Button';
import { ConfirmationDialog } from '@/components/shared/ConfirmationDialog';
import { EmptyState } from '@/components/shared/EmptyState';
import { CrewCard } from '@/components/crew/CrewCard';
import { CrewFormModal } from '@/components/crew/CrewFormModal';
import { CrewDetailModal } from '@/components/crew/CrewDetailModal';
import { useKitchenStore } from '@/store/useKitchenStore';
import { useKitchenPath } from '@/components/layout/kitchenPath';
import { useRights } from '@/store/clubContext';
import { calculateChefWorkload } from '@/utils/calculations';
import { cn } from '@/utils/cn';
import { settle, useCalmMotion } from '@/utils/motion';

type CrewQuickFilter = 'all' | 'overdue' | 'available';
type CrewSortOption = 'default' | 'workload-asc' | 'workload-desc';

export function CrewPage() {
  const path = useKitchenPath();
  const rights = useRights();
  const navigate = useNavigate();
  const calm = useCalmMotion();
  const crew = useKitchenStore((state) => state.crew);
  const orders = useKitchenStore((state) => state.orders);
  const projects = useKitchenStore((state) => state.projects);
  const deleteCrewMember = useKitchenStore((state) => state.deleteCrewMember);
  const setCrewAvailability = useKitchenStore((state) => state.setCrewAvailability);
  const setSelectedProjectId = useKitchenStore((state) => state.setSelectedProjectId);

  const [formOpen, setFormOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<CrewMember | null>(null);
  const [inspectingMember, setInspectingMember] = useState<CrewMember | null>(null);
  const [deletingMember, setDeletingMember] = useState<CrewMember | null>(null);

  const [search, setSearch] = useState('');
  const [quickFilter, setQuickFilter] = useState<CrewQuickFilter>('all');
  const [sortBy, setSortBy] = useState<CrewSortOption>('default');

  const workloadsByMember = useMemo(() => {
    const map = new Map<string, ReturnType<typeof calculateChefWorkload>>();
    for (const member of crew) {
      map.set(member.id, calculateChefWorkload(member.id, orders));
    }
    return map;
  }, [crew, orders]);

  const summaryStats = useMemo(() => {
    let totalActiveAssigned = 0;
    let totalOverdueAssigned = 0;
    for (const workload of workloadsByMember.values()) {
      totalActiveAssigned += workload.activeCount;
      totalOverdueAssigned += workload.overdueCount;
    }
    return {
      crewCount: crew.length,
      activeOrdersCount: totalActiveAssigned,
      overdueOrdersCount: totalOverdueAssigned,
    };
  }, [crew.length, workloadsByMember]);

  const filteredCrew = useMemo(() => {
    const query = search.trim().toLowerCase();

    const filtered = crew.filter((member) => {
      const workload = workloadsByMember.get(member.id)!;

      if (quickFilter === 'overdue' && workload.overdueCount === 0) {
        return false;
      }
      if (quickFilter === 'available' && (member.isAvailable === false || workload.activeCount > 2)) {
        return false;
      }

      if (query) {
        const matchesName = member.name.toLowerCase().includes(query);
        const matchesRole = member.role.toLowerCase().includes(query);
        const matchesSkill = member.skills.some((s) => s.toLowerCase().includes(query));
        if (!matchesName && !matchesRole && !matchesSkill) {
          return false;
        }
      }

      return true;
    });

    if (sortBy === 'workload-asc') {
      return [...filtered].sort(
        (a, b) =>
          (workloadsByMember.get(a.id)?.activeCount ?? 0) -
          (workloadsByMember.get(b.id)?.activeCount ?? 0),
      );
    }

    if (sortBy === 'workload-desc') {
      return [...filtered].sort(
        (a, b) =>
          (workloadsByMember.get(b.id)?.activeCount ?? 0) -
          (workloadsByMember.get(a.id)?.activeCount ?? 0),
      );
    }

    return filtered;
  }, [crew, workloadsByMember, search, quickFilter, sortBy]);

  const hasActiveFilters =
    search.trim() !== '' || quickFilter !== 'all' || sortBy !== 'default';

  const handleOpenAddChef = () => {
    setEditingMember(null);
    setFormOpen(true);
  };

  const handleClearFilters = () => {
    setSearch('');
    setQuickFilter('all');
    setSortBy('default');
  };

  const padTwo = (n: number) => String(n).padStart(2, '0');

  return (
    <div>
      <PageHeader
        eyebrow="Station 03"
        title="Crew"
        description="See who is on the line, track active workloads, and keep club responsibilities balanced."
        actions={
          rights.organiser && (
          <Button
            variant="primary"
            size="md"
            leftIcon={<UserPlus className="h-4 w-4" />}
            onClick={handleOpenAddChef}
          >
            Add Chef
          </Button>
          )
        }
      />

      {/* Compact Crew Summary Strip */}
      <div
        aria-label="Crew summary statistics"
        className="mb-5 inline-flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[6px] border border-[#292827]/20 bg-[#FAF6EC] px-4 py-2.5 font-mono text-xs tabular-nums shadow-[2px_2px_0px_rgba(41,40,39,0.12)]"
      >
        <span className="font-semibold text-[#292827]">
          {padTwo(summaryStats.crewCount)} CREW
        </span>
        <span className="text-[#292827]/30" aria-hidden="true">
          ·
        </span>
        <span className="font-semibold text-[#292827]">
          {padTwo(summaryStats.activeOrdersCount)} ACTIVE ORDER
          {summaryStats.activeOrdersCount === 1 ? '' : 'S'}
        </span>
        <span className="text-[#292827]/30" aria-hidden="true">
          ·
        </span>
        <span
          className={cn(
            'font-semibold',
            summaryStats.overdueOrdersCount > 0 ? 'text-[#C83E32]' : 'text-[#22543A]',
          )}
        >
          {padTwo(summaryStats.overdueOrdersCount)} OVERDUE
        </span>
      </div>

      {crew.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="No crew members yet"
          description="Add your club leads and coordinators so orders can be assigned and balanced."
          action={
            rights.organiser && (
              <Button variant="primary" size="sm" onClick={handleOpenAddChef}>
                Add First Chef
              </Button>
            )
          }
        />
      ) : (
        <>
          {/* Lightweight Search, Quick Filters & Sort Bar */}
          <div className="mb-6 rounded-[8px] border border-[#292827]/18 bg-[#FAF6EC] p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 min-w-0 md:max-w-sm">
              <label htmlFor="crew-search" className="sr-only">
                Search crew by name, role, or skill
              </label>
              <Search
                className="h-4 w-4 text-[#66625C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="crew-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, role, or skill..."
                className="w-full rounded-[5px] border border-[#292827]/25 bg-[#F5EEDC] pl-9 pr-3 py-1.5 text-sm text-[#292827] placeholder:text-[#66625C] focus:border-[#C83E32]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div
                className="inline-flex max-sm:w-full items-center rounded-[5px] border border-[#292827]/20 bg-[#F5EEDC] p-0.5"
                role="group"
                aria-label="Filter crew by status"
              >
                {(['all', 'overdue', 'available'] as const).map((filterKey) => {
                  const active = quickFilter === filterKey;
                  const label =
                    filterKey === 'all'
                      ? 'ALL'
                      : filterKey === 'overdue'
                        ? 'OVERDUE'
                        : 'AVAILABLE';
                  return (
                    <button
                      key={filterKey}
                      type="button"
                      onClick={() => setQuickFilter(filterKey)}
                      aria-pressed={active}
                      className={cn(
                        'tap press max-sm:flex-1 rounded-[4px] px-2.5 py-1 font-mono text-[11px] font-semibold tracking-wider cursor-pointer',
                        active
                          ? 'bg-[#292827] text-[#F5EEDC]'
                          : 'text-[#54514C] hover:text-[#292827]',
                      )}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5">
                <label htmlFor="crew-sort" className="sr-only">
                  Sort crew members
                </label>
                <select
                  id="crew-sort"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as CrewSortOption)}
                  className="rounded-[5px] border border-[#292827]/25 bg-[#F5EEDC] px-2.5 py-1.5 text-xs font-medium text-[#292827] focus:border-[#C83E32]"
                >
                  <option value="default">Default order</option>
                  <option value="workload-asc">Lowest workload first</option>
                  <option value="workload-desc">Highest workload first</option>
                </select>
              </div>

              {hasActiveFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleClearFilters}
                  leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                >
                  Clear
                </Button>
              )}
            </div>
          </div>

          {filteredCrew.length === 0 ? (
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title="No matching crew members"
              description="No chefs match your current search or filter."
              action={
                <Button variant="outline" size="sm" onClick={handleClearFilters}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredCrew.map((member) => {
                const workload = workloadsByMember.get(member.id)!;
                return (
                  <motion.div
                    key={member.id}
                    layout={calm ? false : 'position'}
                    transition={settle}
                  >
                  <CrewCard
                    selected={inspectingMember?.id === member.id}
                    member={member}
                    workload={workload}
                    canEdit={rights.organiser || member.id === rights.me}
                    canRemove={rights.organiser && member.id !== rights.me}
                    onInspect={(m) => setInspectingMember(m)}
                    onEdit={(m) => {
                      setEditingMember(m);
                      setFormOpen(true);
                    }}
                    onDelete={(m) => setDeletingMember(m)}
                    onToggleAvailability={(m) => {
                      const nextAvailable = m.isAvailable === false;
                      setCrewAvailability(m.id, nextAvailable);
                      toast.success(
                        nextAvailable
                          ? `${m.name} is back on the line.`
                          : `Marked ${m.name} as temporarily unavailable.`,
                      );
                    }}
                  />
                  </motion.div>
                );
              })}

              {/* Dashed + ADD CHEF Ghost Card */}
              {rights.organiser && (
              <button
                type="button"
                onClick={handleOpenAddChef}
                className="group press min-h-[120px] sm:min-h-[220px] rounded-[2px] border-2 border-dashed border-[#292827]/30 bg-[#FAF6EC]/50 hover:bg-[#FAF6EC] hover:border-[#C83E32] p-6 flex flex-col items-center justify-center gap-2.5 text-center transition-colors cursor-pointer"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#292827]/30 bg-[#F5EEDC] text-[#292827] group-hover:border-[#C83E32] group-hover:bg-[#C83E32] group-hover:text-[#F5EEDC] transition-colors">
                  <Plus className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#292827] group-hover:text-[#C83E32]">
                  + ADD CHEF
                </span>
                <span className="text-xs text-[#66625C] max-w-[200px]">
                  Add a club member to assign orders and track workload.
                </span>
              </button>
              )}
            </div>
          )}
        </>
      )}

      <CrewFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        member={editingMember}
      />

      <CrewDetailModal
        member={inspectingMember}
        workload={inspectingMember ? workloadsByMember.get(inspectingMember.id) ?? null : null}
        orders={orders}
        projects={projects}
        onClose={() => setInspectingMember(null)}
        onOpenOrderInKitchen={(order) => {
          setInspectingMember(null);
          setSelectedProjectId(order.projectId);
          navigate(path('/app/kitchen'));
        }}
      />

      <ConfirmationDialog
        open={Boolean(deletingMember)}
        onClose={() => setDeletingMember(null)}
        onConfirm={() => {
          if (!deletingMember) return;
          deleteCrewMember(deletingMember.id);
          toast.success(`Removed ${deletingMember.name} from the crew.`);
        }}
        title="Remove Crew Member?"
        description={
          deletingMember
            ? `Removing ${deletingMember.name} will unassign their active and served orders—no orders will be deleted.`
            : ''
        }
        confirmLabel="Remove Chef"
      />
    </div>
  );
}
