import { supabase } from './supabase';

/**
 * Calls back when something in the club changed. The signal is empty on purpose: what changed is
 * then read with the person's own rights. Returns how to stop.
 */
export function listenToClub(
  club: string,
  onChange: () => void,
  onConnection: (live: boolean) => void,
): () => void {
  const client = supabase();
  const channel = client.channel(`club:${club}`, { config: { private: true } });
  let stopped = false;
  // The channel checks who is asking, so it needs the sign-in before it opens
  void client.realtime.setAuth().then(() => {
    if (stopped) return;
    channel
      .on('broadcast', { event: 'changed' }, onChange)
      .subscribe((status) => onConnection(status === 'SUBSCRIBED'));
  });
  return () => {
    stopped = true;
    void client.removeChannel(channel);
  };
}
