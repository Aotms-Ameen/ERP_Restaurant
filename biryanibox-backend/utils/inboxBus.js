/**
 * Fan-out for inbox change notices.
 *
 * The inbox is also polled, but a poll can sit a whole interval behind. Every
 * write that moves a thread — an inbound webhook, a delivery receipt, a reply
 * from another operator — also announces itself here, and any browser holding
 * the stream open re-reads that conversation immediately.
 *
 * Kept in-process on purpose: the API runs as one Render instance, so a
 * module-level set of responses is the entire fan-out. A second instance would
 * need Redis or Postgres LISTEN/NOTIFY to reach the other one's listeners.
 */
const clients = new Set();

/** Registers a response as a listener. The returned function removes it. */
const subscribe = (res) => {
  clients.add(res);
  return () => clients.delete(res);
};

/**
 * Tells every open inbox that one conversation moved. A null id means "look at
 * the list" — used when the change is not tied to a single thread.
 */
const publish = (conversationId = null) => {
  if (!clients.size) return;
  const frame = `event: change\ndata: ${JSON.stringify({ conversation_id: conversationId || null })}\n\n`;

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

const listeners = () => clients.size;

module.exports = { subscribe, publish, listeners };
