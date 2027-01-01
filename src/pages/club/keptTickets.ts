/** Tickets taken on this device, so the guest finds them again. Losing them loses nothing for the club. */
export interface KeptTicket {
  address: string;
  secret: string;
  event: string;
}
const KEY = 'orderup:tickets';

export function keptTickets(): KeptTicket[] {
  try {
    const found: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(found) ? found.filter((one): one is KeptTicket => typeof one?.secret === 'string' && typeof one?.address === 'string') : [];
  } catch {
    return [];
  }
}
const write = (tickets: KeptTicket[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(tickets.slice(-20)));
  } catch {
    // A private window may refuse. The page tells people to save the link anyway
  }
};
export const keepTicket = (ticket: KeptTicket) => write([...keptTickets().filter((one) => one.secret !== ticket.secret), ticket]);
export const dropTicket = (secret: string) => write(keptTickets().filter((one) => one.secret !== secret));
