import { create } from 'zustand';

/**
 * Things that just happened to an order, so the board can animate them once.
 * Kept apart from the kitchen data on purpose: never saved, exported or restored, which is why
 * a reload, a navigation or an import can never replay a stamp or a printed ticket.
 */
interface PrintQueueState {
  printQueue: string[];
}

export const usePrintQueue = create<PrintQueueState>(() => ({ printQueue: [] }));

const MOMENT_MS = 1500;
const printed = new Set<string>();
const served = new Map<string, number>();
const dropped = new Map<string, number>();

const isRecent = (at: number | undefined) => at !== undefined && Date.now() - at < MOMENT_MS;

/** New orders wait here until the Kitchen board has shown them coming out of the printer. */
export function queuePrint(orderIds: string[]): void {
  usePrintQueue.setState((state) => ({ printQueue: [...state.printQueue, ...orderIds] }));
}

/** The board is showing these tickets now; a board opened later must not print them again. */
export function markPrinted(orderIds: string[]): void {
  orderIds.forEach((id) => printed.add(id));
}

export const wasPrinted = (orderId: string) => printed.has(orderId);

export function finishPrinting(orderIds: string[]): void {
  const done = new Set(orderIds);
  usePrintQueue.setState((state) => ({
    printQueue: state.printQueue.filter((id) => !done.has(id)),
  }));
  orderIds.forEach((id) => printed.delete(id));
}

export const markServed = (orderId: string) => void served.set(orderId, Date.now());
export const wasJustServed = (orderId: string) => isRecent(served.get(orderId));
export const forgetServed = (orderId: string) => void served.delete(orderId);

export const markDropped = (orderId: string) => void dropped.set(orderId, Date.now());
export const wasJustDropped = (orderId: string) => isRecent(dropped.get(orderId));
export const forgetDropped = (orderId: string) => void dropped.delete(orderId);

/** Replacing the whole workspace is not something that happened to any one order. */
export function clearOrderMoments(): void {
  printed.clear();
  served.clear();
  dropped.clear();
  usePrintQueue.setState({ printQueue: [] });
}
