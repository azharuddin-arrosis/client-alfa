// Pengirim entri outbox. Dipakai halaman Sinkronisasi dan banner offline global.
import { api } from '../api'
import type { OutboxEntry } from './outbox'

export async function sendOutboxEntry(entry: OutboxEntry): Promise<void> {
  if (entry.type === 'order') {
    await api.pos.createOrder({
      ...(entry.payload as Record<string, unknown>),
      client_uuid: entry.client_uuid,
    })
    return
  }

  const payload = entry.payload as { order_id?: number } & Record<string, unknown>
  if (typeof payload.order_id !== 'number') {
    throw new Error('Pembayaran menunggu order_id dari server.')
  }

  await api.pos.payOrder(payload.order_id, { ...payload, client_uuid: entry.client_uuid })
}
