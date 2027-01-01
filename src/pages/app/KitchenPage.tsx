import { useEffect, useMemo, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { CalendarDays, ChefHat, FileText, Plus } from 'lucide-react';
import { toast } from 'sonner';
import type { Order, OrderFiltersState, OrderStatus } from '@/types';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/shared/Button';
import { ConfirmationDialog } from '@/components/shared/ConfirmationDialog';
import { EmptyState } from '@/components/shared/EmptyState';
import { OrderBoard } from '@/components/kitchen/OrderBoard';
import { EightySixedBoard } from '@/components/kitchen/EightySixedBoard';
import { RescueRail } from '@/components/kitchen/RescueRail';
import { ThePass } from '@/components/kitchen/ThePass';
import { BlockOrderModal } from '@/components/kitchen/BlockOrderModal';
import { Comments } from '@/components/club/order/Comments';
import { OrderWork } from '@/components/club/order/OrderWork';
import { OrderFilters } from '@/components/orders/OrderFilters';
import { OrderFormModal } from '@/components/orders/OrderFormModal';
import { OrderDetailModal } from '@/components/orders/OrderDetailModal';
import { EventDetailsModal } from '@/components/events/EventDetailsModal';
import { ZReportModal } from '@/components/reports/ZReportModal';
import { useKitchenStore } from '@/store/useKitchenStore';
import { useRights } from '@/store/clubContext';
import { filterAndSortOrders } from '@/utils/calculations';
import { openWaits } from '@/utils/eventWork';

const DEFAULT_FILTERS: Omit<OrderFiltersState, 'projectId'> = {
  search: '',
  assigneeId: 'all',
  priority: 'all',
  status: 'all',
  overdueOnly: false,
  sortBy: 'deadline-asc',
};

export function KitchenPage() {
  const projects = useKitchenStore((state) => state.projects);
  const orders = useKitchenStore((state) => state.orders);
  const crew = useKitchenStore((state) => state.crew);
  const selectedProjectId = useKitchenStore((state) => state.selectedProjectId);
  const setSelectedProjectId = useKitchenStore((state) => state.setSelectedProjectId);
  const rights = useRights();
  const updateOrder = useKitchenStore((state) => state.updateOrder);
  const moveOrder = useKitchenStore((state) => state.moveOrder);
  const unblockOrder = useKitchenStore((state) => state.unblockOrder);
  const deleteOrder = useKitchenStore((state) => state.deleteOrder);

  const [localFilters, setLocalFilters] = useState(DEFAULT_FILTERS);
  const [formOpen, setFormOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  // The open order is in the address, so a notice or a friend can point straight at it
  const [params, setParams] = useSearchParams();
  const inspectingOrderId = params.get('order');
  const setInspectingOrderId = (id: string | null) => setParams(id ? { order: id } : {}, { replace: true });
  const [blockingOrder, setBlockingOrder] = useState<Order | null>(null);
  const [deletingOrder, setDeletingOrder] = useState<Order | null>(null);
  const [zReportOpen, setZReportOpen] = useState(false);
  const [eventOpen, setEventOpen] = useState(false);

  const filters: OrderFiltersState = useMemo(
    () => ({
      ...localFilters,
      projectId: selectedProjectId,
    }),
    [localFilters, selectedProjectId],
  );

  const filteredOrders = useMemo(
    () => filterAndSortOrders(orders, filters, projects, crew),
    [orders, filters, projects, crew],
  );

  const inClub = rights.me !== null;
  const stations = useKitchenStore((state) => state.workspace.stations);
  const onPass = filteredOrders.filter((order) => order.atPass);
  const factsOf = (order: Order): string[] => {
    const checks = order.checks ?? [];
    const waits = openWaits(order, orders);
    return [
      stations?.find((station) => station.id === order.stationId)?.name ?? '',
      checks.length > 0 ? `${checks.filter((check) => check.done).length} of ${checks.length} done` : '',
      waits.length === 1 ? `Waits for ${waits[0].title}` : waits.length > 1 ? `Waits for ${waits.length} orders` : '',
    ].filter(Boolean);
  };
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);

  const blockedOrders = useMemo(() => {
    return orders.filter(
      (o) =>
        o.status !== 'served' &&
        Boolean(o.isBlocked) &&
        (selectedProjectId === 'all' || o.projectId === selectedProjectId),
    );
  }, [orders, selectedProjectId]);

  const selectedProject = useMemo(
    () =>
      selectedProjectId === 'all'
        ? null
        : projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId],
  );

  const inspectingOrder = useMemo(
    () => (inspectingOrderId ? orders.find((o) => o.id === inspectingOrderId) ?? null : null),
    [inspectingOrderId, orders],
  );

  const handleFiltersChange = (next: OrderFiltersState) => {
    if (next.projectId !== selectedProjectId) {
      setSelectedProjectId(next.projectId);
    }
    setLocalFilters({
      search: next.search,
      assigneeId: next.assigneeId,
      priority: next.priority,
      status: next.status,
      overdueOnly: next.overdueOnly,
      stationId: next.stationId,
      sortBy: next.sortBy,
    });
  };

  const handleResetFilters = () => {
    setSelectedProjectId('all');
    setLocalFilters(DEFAULT_FILTERS);
  };

  const handleMoveOrder = (orderId: string, status: OrderStatus) => {
    const target = orders.find((o) => o.id === orderId);
    if (!target || target.status === status) return;
    if (status === 'served' && target.needsCheck && !rights.runs(target.projectId)) {
      updateOrder(orderId, { status: 'in-progress', atPass: true });
      toast.success(`${target.ticketNumber} is on The Pass for a second look.`);
      return;
    }
    moveOrder(orderId, status);
    const label = status === 'todo' ? 'To Do' : status === 'in-progress' ? 'In Progress' : 'Served';
    toast.success(`Moved ${target.ticketNumber} to ${label}.`);
  };

  const handleAssign = (order: Order, memberId: string | null) => {
    updateOrder(order.id, memberId ? { assigneeId: memberId, isOffered: false } : { assigneeId: null });
    toast.success(memberId ? `${order.ticketNumber} is yours.` : `${order.ticketNumber} is free again.`);
  };

  return (
    <div>
      <PageHeader
        eyebrow="Station 02"
        title="Kitchen"
        description="Every order, every deadline, every chef. Drag tickets across the line or update statuses directly."
        actions={
          <>
            {selectedProject && (
              <Button
                variant="outline"
                size="md"
                leftIcon={<CalendarDays className="h-4 w-4" />}
                onClick={() => setEventOpen(true)}
              >
                Event details
              </Button>
            )}
            <Button
              variant="outline"
              size="md"
              leftIcon={<FileText className="h-4 w-4" />}
              onClick={() => setZReportOpen(true)}
            >
              Z-Report
            </Button>
            <Button
              variant="primary"
              size="md"
              leftIcon={<Plus className="h-4 w-4" />}
              disabled={projects.length === 0}
              onClick={() => {
                setEditingOrder(null);
                setFormOpen(true);
              }}
            >
              New Order
            </Button>
          </>
        }
      />

      {projects.length === 0 ? (
        <EmptyState
          icon={<ChefHat className="h-5 w-5" />}
          title="No projects in the Kitchen yet"
          description="Every order belongs to a project. Create a project on the Overview page before adding orders."
        />
      ) : (
        <>
          <OrderFilters
            filters={filters}
            projects={projects}
            crew={crew}
            onChange={handleFiltersChange}
            onReset={handleResetFilters}
          />

          {inClub && (
            <ThePass
              orders={onPass}
              projects={projects}
              crew={crew}
              onInspect={(order) => setInspectingOrderId(order.id)}
            />
          )}

          {filteredOrders.length === 0 ? (
            <EmptyState
              icon={<ChefHat className="h-5 w-5" />}
              title="No matching orders"
              description="Try clearing a filter or create a new order for this project."
              action={
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <Button variant="outline" size="sm" onClick={handleResetFilters}>
                    Clear all filters
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setEditingOrder(null);
                      setFormOpen(true);
                    }}
                  >
                    New Order
                  </Button>
                </div>
              }
            />
          ) : (
            <OrderBoard
              orders={onPass.length > 0 ? filteredOrders.filter((order) => !order.atPass) : filteredOrders}
              projects={projects}
              crew={crew}
              onMoveOrder={handleMoveOrder}
              onInspectOrder={(order) => setInspectingOrderId(order.id)}
              onTakeOrder={rights.me ? (order) => handleAssign(order, rights.me) : undefined}
              factsOf={inClub ? factsOf : undefined}
              focusStatus={filters.status}
            />
          )}

          {inClub && (
            <RescueRail
              orders={filteredOrders}
              projects={projects}
              crew={crew}
              onInspect={(order) => setInspectingOrderId(order.id)}
              onBlock={setBlockingOrder}
            />
          )}

          <EightySixedBoard
            blockedOrders={blockedOrders}
            projects={projects}
            crew={crew}
            onUnblock={(orderId) => {
              unblockOrder(orderId);
              toast.success('Order unblocked and restored to the active line.');
            }}
            onInspectOrder={(order) => setInspectingOrderId(order.id)}
          />
        </>
      )}

      <OrderFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        order={editingOrder}
        defaultProjectId={selectedProjectId}
      />

      <OrderDetailModal
        order={inspectingOrder}
        project={
          inspectingOrder
            ? projects.find((p) => p.id === inspectingOrder.projectId)
            : undefined
        }
        assignee={
          inspectingOrder?.assigneeId
            ? crew.find((c) => c.id === inspectingOrder.assigneeId)
            : undefined
        }
        onClose={() => setInspectingOrderId(null)}
        onEdit={(order) => {
          setInspectingOrderId(null);
          setEditingOrder(order);
          setFormOpen(true);
        }}
        onDelete={(order) => {
          setInspectingOrderId(null);
          setDeletingOrder(order);
        }}
        onMoveStatus={handleMoveOrder}
        onAssign={rights.me ? handleAssign : undefined}
        onBlock={(order) => {
          setInspectingOrderId(null);
          setBlockingOrder(order);
        }}
        onUnblock={(orderId) => {
          unblockOrder(orderId);
          toast.success('Order unblocked and restored to the active line.');
        }}
      >
        {inClub && inspectingOrder && (
          <>
            <OrderWork order={inspectingOrder} onOpen={setInspectingOrderId} />
            <Comments key={inspectingOrder.id} orderId={inspectingOrder.id} />
          </>
        )}
      </OrderDetailModal>

      <BlockOrderModal order={blockingOrder} onClose={() => setBlockingOrder(null)} />

      <EventDetailsModal
        projectId={eventOpen && selectedProject ? selectedProject.id : null}
        onClose={() => setEventOpen(false)}
      />

      <ZReportModal
        open={zReportOpen}
        onClose={() => setZReportOpen(false)}
        project={selectedProject}
      />

      <ConfirmationDialog
        open={Boolean(deletingOrder)}
        onClose={() => setDeletingOrder(null)}
        onConfirm={() => {
          if (!deletingOrder) return;
          deleteOrder(deletingOrder.id);
          toast.success(`Deleted ${deletingOrder.ticketNumber}.`);
        }}
        title="Delete Order?"
        description={
          deletingOrder
            ? `Are you sure you want to delete ${deletingOrder.ticketNumber} ("${deletingOrder.title}")? This cannot be undone.`
            : ''
        }
        confirmLabel="Delete Order"
      />
    </div>
  );
}
