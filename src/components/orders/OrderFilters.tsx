import { RotateCcw, Search } from 'lucide-react';
import type {
  CrewMember,
  OrderFiltersState,
  OrderPriority,
  OrderSortOption,
  OrderStatus,
  Project,
} from '@/types';
import { Button } from '@/components/shared/Button';
import { Badge } from '@/components/shared/Badge';

interface OrderFiltersProps {
  filters: OrderFiltersState;
  projects: Project[];
  crew: CrewMember[];
  onChange: (next: OrderFiltersState) => void;
  onReset: () => void;
}

export function OrderFilters({
  filters,
  projects,
  crew,
  onChange,
  onReset,
}: OrderFiltersProps) {
  const activeFilterCount =
    (filters.search.trim() !== '' ? 1 : 0) +
    (filters.projectId !== 'all' ? 1 : 0) +
    (filters.assigneeId !== 'all' ? 1 : 0) +
    (filters.priority !== 'all' ? 1 : 0) +
    (filters.status !== 'all' ? 1 : 0) +
    (filters.overdueOnly ? 1 : 0);

  return (
    <div className="rounded-[8px] border border-[#292827]/18 bg-[#FAF6EC] p-4 mb-6 space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        {/* Search */}
        <div className="md:col-span-4 relative">
          <label htmlFor="order-search" className="sr-only">
            Search orders
          </label>
          <Search
            className="h-4 w-4 text-[#76726C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="order-search"
            type="search"
            value={filters.search}
            onChange={(e) => onChange({ ...filters, search: e.target.value })}
            placeholder="Search title, #ORD, project, or chef..."
            className="w-full rounded-[5px] border border-[#292827]/25 bg-[#F5EEDC] pl-9 pr-3 py-2 text-sm text-[#292827] placeholder:text-[#76726C] focus:border-[#C83E32] focus:outline-none"
          />
        </div>

        {/* Project filter */}
        <div className="md:col-span-2">
          <label htmlFor="filter-project" className="sr-only">
            Filter by project
          </label>
          <select
            id="filter-project"
            value={filters.projectId}
            onChange={(e) => onChange({ ...filters, projectId: e.target.value })}
            className="w-full rounded-[5px] border border-[#292827]/25 bg-[#F5EEDC] px-2.5 py-2 text-xs sm:text-sm text-[#292827] focus:border-[#C83E32] focus:outline-none"
          >
            <option value="all">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        {/* Chef filter */}
        <div className="md:col-span-2">
          <label htmlFor="filter-chef" className="sr-only">
            Filter by chef
          </label>
          <select
            id="filter-chef"
            value={filters.assigneeId}
            onChange={(e) => onChange({ ...filters, assigneeId: e.target.value })}
            className="w-full rounded-[5px] border border-[#292827]/25 bg-[#F5EEDC] px-2.5 py-2 text-xs sm:text-sm text-[#292827] focus:border-[#C83E32] focus:outline-none"
          >
            <option value="all">All Chefs</option>
            <option value="unassigned">Unassigned</option>
            {crew.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {/* Priority filter */}
        <div className="md:col-span-2">
          <label htmlFor="filter-priority" className="sr-only">
            Filter by priority
          </label>
          <select
            id="filter-priority"
            value={filters.priority}
            onChange={(e) =>
              onChange({ ...filters, priority: e.target.value as OrderPriority | 'all' })
            }
            className="w-full rounded-[5px] border border-[#292827]/25 bg-[#F5EEDC] px-2.5 py-2 text-xs sm:text-sm text-[#292827] focus:border-[#C83E32] focus:outline-none"
          >
            <option value="all">All Priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>

        {/* Sort */}
        <div className="md:col-span-2">
          <label htmlFor="sort-orders" className="sr-only">
            Sort orders
          </label>
          <select
            id="sort-orders"
            value={filters.sortBy}
            onChange={(e) =>
              onChange({ ...filters, sortBy: e.target.value as OrderSortOption })
            }
            className="w-full rounded-[5px] border border-[#292827]/25 bg-[#F5EEDC] px-2.5 py-2 text-xs sm:text-sm text-[#292827] focus:border-[#C83E32] focus:outline-none"
          >
            <option value="deadline-asc">Deadline: Earliest</option>
            <option value="priority-desc">Priority: Urgent first</option>
            <option value="created-desc">Recently created</option>
            <option value="updated-desc">Recently updated</option>
          </select>
        </div>
      </div>

      {/* Second row: Status filter + Overdue toggle + Active filter summary */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <label htmlFor="filter-status" className="font-mono text-[11px] uppercase text-[#76726C]">
              Status:
            </label>
            <select
              id="filter-status"
              value={filters.status}
              onChange={(e) =>
                onChange({ ...filters, status: e.target.value as OrderStatus | 'all' })
              }
              className="rounded-[4px] border border-[#292827]/20 bg-[#F5EEDC] px-2 py-1 text-xs text-[#292827] focus:border-[#C83E32] focus:outline-none"
            >
              <option value="all">All</option>
              <option value="todo">To Do</option>
              <option value="in-progress">In Progress</option>
              <option value="served">Served</option>
            </select>
          </div>

          <label className="inline-flex items-center gap-2 rounded-[4px] border border-[#292827]/20 bg-[#F5EEDC] px-2.5 py-1 text-xs font-medium text-[#292827] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={filters.overdueOnly}
              onChange={(e) => onChange({ ...filters, overdueOnly: e.target.checked })}
              className="h-3.5 w-3.5 accent-[#C83E32]"
            />
            <span>Overdue only</span>
          </label>
        </div>

        <div className="flex items-center gap-2">
          {activeFilterCount > 0 && (
            <>
              <Badge variant="tomato" mono>
                {activeFilterCount} active
              </Badge>
              <Button
                variant="ghost"
                size="sm"
                onClick={onReset}
                leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              >
                Clear filters
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
