// Prompt tab — what the assistant is called, what it handles, and how a reply
// is capped or handed on. There is no model to choose: answering is local.
//
// A save sends every field at once. The API treats an absent field as "leave
// it" and an empty one as "clear it", so a partial body would make those two
// indistinguishable.
import { useEffect, useMemo, useState } from 'react';
import { Loader2, Save } from 'lucide-react';

import { Field, INPUT, SELECT, TEXTAREA } from '../../../components/whatsapp/ui';
import { saveAssistant, readError } from '../api';

const CAPS = [500, 900, 1200, 1600];

export function AgentForm({ assistant, onSaved, onError, onNotice }) {
  const [name, setName] = useState(assistant.name || '');
  const [description, setDescription] = useState(assistant.description || '');
  const [instructions, setInstructions] = useState(assistant.system_prompt || '');
  const [cap, setCap] = useState(Number(assistant.max_reply_chars) || 900);
  const [keywords, setKeywords] = useState((assistant.escalate_keywords || []).join(', '));
  const [saving, setSaving] = useState(false);

  // A save elsewhere on the screen (activation, reply mode) answers with the
  // whole state, and the parent replaces `assistant` from it. Re-seeding here
  // would overwrite what is being typed, so the draft is seeded once per id —
  // the panel is keyed by the assistant on the screen above.
  useEffect(() => {
    setName(assistant.name || '');
    setDescription(assistant.description || '');
    setInstructions(assistant.system_prompt || '');
    setCap(Number(assistant.max_reply_chars) || 900);
    setKeywords((assistant.escalate_keywords || []).join(', '));
  }, [assistant.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const payload = useMemo(() => ({
    name: name.trim(),
    description: description.trim(),
    system_prompt: instructions.trim(),
    max_reply_chars: cap,
    escalate_keywords: keywords
      .split(',')
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0)
      .slice(0, 20),
  }), [name, description, instructions, cap, keywords]);

  /** Nothing typed, or typed back to what is stored. */
  const dirty =
    payload.name !== (assistant.name || '') ||
    payload.description !== (assistant.description || '') ||
    payload.system_prompt !== (assistant.system_prompt || '') ||
    payload.max_reply_chars !== Number(assistant.max_reply_chars) ||
    payload.escalate_keywords.join(',') !== (assistant.escalate_keywords || []).join(',');

  const blocked = payload.name.length === 0;

  const save = async (event) => {
    event.preventDefault();
    if (saving || !dirty || blocked) return;

    setSaving(true);
    try {
      onSaved(await saveAssistant(payload));
      onNotice('Saved — the next reply uses these settings.');
    } catch (caught) {
      onError(readError(caught, 'The assistant could not be updated.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="gl-stack" style={{ gap: 18 }} onSubmit={save}>
      <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        <Field label="Name" help="Shown beside a reply in the Inbox. Customers never see it.">
          <input
            className={INPUT}
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={80}
            placeholder="Front desk"
            spellCheck={false}
            disabled={saving}
          />
        </Field>

        <Field label="Description" help="For your team. One line is enough.">
          <input
            className={INPUT}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={300}
            placeholder="Answers prices, hours and delivery questions"
            disabled={saving}
          />
        </Field>
      </div>

      <Field
        label="Instructions"
        help="Optional. How to speak — tone, what to avoid, what to do when unsure. The facts come from Training, never from here."
      >
        <textarea
          className={TEXTAREA}
          rows={4}
          value={instructions}
          onChange={(event) => setInstructions(event.target.value)}
          maxLength={8000}
          placeholder="Be brief and warm. Never quote a discount. If the material does not answer it, say a person will follow up."
          spellCheck={false}
          disabled={saving}
        />
      </Field>

      <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        <Field label="Longest reply" help="A longer reply is cut at the last full sentence.">
          <select
            className={SELECT}
            value={cap}
            onChange={(event) => setCap(Number(event.target.value))}
            disabled={saving}
          >
            {CAPS.map((value) => (
              <option key={value} value={value}>{value.toLocaleString('en-IN')} characters</option>
            ))}
          </select>
        </Field>

        <Field
          label="Escalate on these words"
          help="Comma separated. A match hands the thread to a person without asking anything else."
        >
          <input
            className={INPUT}
            value={keywords}
            onChange={(event) => setKeywords(event.target.value)}
            placeholder="refund, complaint, lawyer"
            spellCheck={false}
            disabled={saving}
          />
        </Field>
      </div>

      <div className="gl-row" style={{ justifyContent: 'space-between', gap: 12, borderTop: '1px solid var(--gl-line)', paddingTop: 16 }}>
        <p className={blocked ? 'gl-error-text' : 'gl-help'} style={{ margin: 0 }}>
          {blocked ? 'A name is required.' : dirty ? 'Unsaved changes.' : 'All changes saved.'}
        </p>
        <button type="submit" className="gl-btn gl-btn-primary" disabled={!dirty || blocked || saving}>
          {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Save
        </button>
      </div>
    </form>
  );
}
