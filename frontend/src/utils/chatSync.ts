export type SyncMessage = {
  id: string | number;
  client_id?: string | null;
  timestamp: string;
  localStatus?: 'sending' | 'failed' | 'sent';
};

/** Events merge; snapshots replace the refreshed window while preserving older loaded pages. */
export function mergeMessages<T extends SyncMessage>(incoming: T[], existing: T[], mode: 'events' | 'snapshot' = 'events', preserveBeforeId?: number): T[] {
  const keep = mode === 'events' ? existing : existing.filter((message) =>
    message.localStatus === 'sending' || message.localStatus === 'failed' ||
    (preserveBeforeId !== undefined && typeof message.id === 'number' && message.id < preserveBeforeId));
  const byId = new Map<string | number, T>(keep.map((message) => [message.id, message]));
  for (const message of incoming) {
    if (message.client_id) {
      for (const [id, previous] of byId) {
        if (id !== message.id && previous.client_id === message.client_id) byId.delete(id);
      }
    }
    byId.set(message.id, { ...message, localStatus: 'sent' });
  }
  return [...byId.values()].sort((a, b) =>
    new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime() || String(a.id).localeCompare(String(b.id), undefined, { numeric: true }));
}
