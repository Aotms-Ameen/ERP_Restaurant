// The line a brand-new number reads before anything else.
//
// It sits above the tabs, beside the reply-mode switch, because it is a fact
// about the number rather than about the assistant. It is one greeting for the
// workspace — the Chat bots screen edits the same value — so a customer who
// writes for the first time is never greeted twice.
import { useState } from 'react';
import { Loader2, Save } from 'lucide-react';

import { TEXTAREA } from '../../../components/whatsapp/ui';
import { saveGreeting, readError } from '../api';

/** The server's cap on this column, repeated here only to refuse earlier. */
const MAX_CHARS = 500;

export function GreetingCard({ initial, onError, onNotice }) {
  const [text, setText] = useState(initial || '');
  const [saved, setSaved] = useState(initial || '');
  const [saving, setSaving] = useState(false);

  const dirty = text.trim() !== saved.trim();
  const note = !dirty
    ? saved.trim()
      ? 'Saved. A new contact reads this before the first answer.'
      : 'Nothing extra is sent today — the first answer opens the conversation.'
    : 'Unsaved changes.';

  const save = async () => {
    if (saving || !dirty) return;

    setSaving(true);
    try {
      const settings = await saveGreeting(text.trim());
      const stored = String(settings?.greeting || '');

      // The answer, not the request: the server trims nothing, so what was
      // stored is what the next save has to compare against.
      setText(stored);
      setSaved(stored);

      onNotice(stored
        ? 'Greeting saved — it goes out once, when a number writes for the first time.'
        : 'Greeting cleared — nothing extra is sent before the first answer.');
    } catch (caught) {
      onError(readError(caught, 'The greeting could not be saved.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="gl-panel" style={{ padding: '16px 18px' }}>
      <div style={{ minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>
          Greeting message
        </p>
        <p className="gl-muted" style={{ margin: '4px 0 0', fontSize: 11.5, maxWidth: 620 }}>
          Sent as its own message when a number writes for the first time — before the assistant
          answers, and before the Chat bot&apos;s welcome card when that answers instead. The Chat
          bots screen edits the same line.
        </p>
      </div>

      <label
        className="gl-label"
        htmlFor="assistant-greeting"
        style={{ display: 'block', marginTop: 10 }}
      >
        Greeting message
      </label>
      <textarea
        className={TEXTAREA}
        id="assistant-greeting"
        maxLength={MAX_CHARS}
        onChange={(event) => setText(event.target.value)}
        placeholder="Hi! Welcome to Biryani Box. How can we help you today?"
        rows={3}
        spellCheck={false}
        value={text}
        disabled={saving}
      />

      <div
        className="gl-row"
        style={{ justifyContent: 'space-between', gap: 12, marginTop: 10, borderTop: '1px solid var(--gl-line)', paddingTop: 10 }}
      >
        <p className={dirty ? 'gl-help' : 'gl-help'} style={{ margin: 0 }} role="status">
          {note}
        </p>
        <button
          type="button"
          className="gl-btn gl-btn-primary gl-btn-sm"
          onClick={save}
          disabled={saving || !dirty}
        >
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save greeting
        </button>
      </div>
    </section>
  );
}
