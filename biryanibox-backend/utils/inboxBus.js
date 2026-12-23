/**
 * Fan-out for inbox change notices.
 *
 * The inbox is also polled, but a poll can sit a whole interval behind. Every
 * write that moves a thread — an inbound webhook, a delivery receipt, a reply
 * from another operator — also announces itself here, and any browser holding
 * the stream open re-reads that conversation immediately.
 *
 * In memory mode the fan-out is a module-level set of responses (one API
 * process). With SHARED_STATE_DRIVER=postgres a publish also lands in the
 * shared_events table and every instance's poller replays it to its own
 * listeners, so an operator connected to instance A hears about a message that
 * instance B received — within one poll tick (SHARED_EVENTS_POLL_MS).
 */
const sharedState = require('./sharedState');

const CHANNEL = 'inbox:change';
const clients = new Set();
let unsubscribeShared = null;

/** Writes an SSE `change` frame to every locally connected inbox. */
const deliver = (payload) => {
  if (!clients.size) return;
  const conversationId = payload && payload.conversation_id ? payload.conversation_id : null;
  const frame = `event: change\ndata: ${JSON.stringify({ conversation_id: conversationId })}\n\n`;

  for (const res of clients) {
    try {
      res.write(frame);
    } catch {
      // A dead connection is dropped here and cleaned up by the route's own
      // close handler; a failed write must never fail the message that caused it.
      clients.delete(res);
    }
  }
};

/** Registers a response as a listener. The returned function removes it. */
const subscribe = (res) => {
  clients.add(res);
  if (!unsubscribeShared) {
    unsubscribeShared = sharedState.subscribe(CHANNEL, deliver);
  }
  return () => {
    clients.delete(res);
    // Stop polling the shared event log once this instance has no open inbox.
    if (clients.size === 0 && unsubscribeShared) {
      unsubscribeShared();
      unsubscribeShared = null;
    }
  };
};

/**
 * Tells every open inbox (on every instance) that one conversation moved. A
 * null id means "look at the list" — used when the change is not tied to a
 * single thread.
 */
const publish = (conversationId = null) => {
  const payload = { conversation_id: conversationId || null };
  sharedState.publish(CHANNEL, payload).catch((err) => {
    console.error('[InboxBus] publish failed:', err.message);
  });
};

const listeners = () => clients.size;

/** Ends every open stream at shutdown so the load balancer can drain cleanly. */
const closeAll = () => {
  for (const res of [...clients]) {
    try { res.end(); } catch { /* already gone */ }
    clients.delete(res);
  }
  if (unsubscribeShared) {
    unsubscribeShared();
    unsubscribeShared = null;
  }
};

module.exports = { subscribe, publish, listeners, closeAll };
