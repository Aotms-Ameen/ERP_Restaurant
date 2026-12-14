// Keyword rules: which words open which card.
//
// A rule is committed when the field is left rather than on every keystroke,
// because a comma is how one rule carries several triggers and "biry, biryani"
// is briefly "biry" while it is being typed. An empty rule is refused at save,
// so the field says so here first.
import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';

import { Field, SELECT } from '../../../components/whatsapp/ui';
import { cardLabel, namedCards, triggerText, triggersFromText, emptyRule } from '../model';

export function RulesPanel({ flow, onChange }) {
  const cards = namedCards(flow);

  const update = (id, change) => onChange({
    ...flow,
    rules: flow.rules.map((rule) => (rule.id === id ? { ...rule, ...change } : rule)),
  });

  const add = () => onChange({
    ...flow,
    rules: [...flow.rules, emptyRule(cards[0]?.id || '')],
  });

  const remove = (id) => onChange({ ...flow, rules: flow.rules.filter((rule) => rule.id !== id) });

  return (
    <div className="gl-panel">
      <div className="gl-panel-head">
        <div>
          <span className="gl-eyebrow">Opening words</span>
          <h4 className="gl-h3" style={{ fontSize: 15 }}>Rules ({flow.rules.length})</h4>
        </div>
        <button
          type="button"
          className="gl-btn gl-btn-secondary gl-btn-sm"
          onClick={add}
          disabled={flow.cards.length === 0}
        >
          <Plus size={14} /> Add rule
        </button>
      </div>

      <p className="gl-help" style={{ marginTop: 0 }}>
        The first rule that matches answers, so put the specific ones first. Words are matched whole,
        so “hi” does not fire inside “this”; commas separate alternative words.
      </p>

      {flow.rules.length === 0 ? (
        <p className="gl-help" style={{ margin: 0 }}>
          No rules yet. Without one, only a tap on a button or the entry card answers a message.
        </p>
      ) : (
        <div className="gl-stack" style={{ gap: 8 }}>
          {flow.rules.map((rule, index) => (
            <RuleRow
              key={rule.id}
              rule={rule}
              cards={cards}
              position={index}
              flow={flow}
              onChange={(change) => update(rule.id, change)}
              onRemove={() => remove(rule.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function RuleRow({ rule, cards, flow, position, onChange, onRemove }) {
  const [text, setText] = useState(() => triggerText(rule));

  // A rule replaced from outside (a card deleted, the flow reloaded) has to win
  // over whatever was half-typed here.
  useEffect(() => {
    setText(triggerText(rule));
  }, [rule.id, rule.triggers]);

  const commit = () => {
    const triggers = triggersFromText(text);
    if (triggers.join(',') !== rule.triggers.join(',')) onChange({ triggers });
  };

  const cardGone = rule.replyCardId && !flow.cards.some((card) => card.id === rule.replyCardId);

  return (
    <div
      className="gl-stack"
      style={{
        gap: 8,
        padding: 10,
        borderRadius: 'var(--gl-r-md)',
        border: '1px solid var(--gl-line)',
        background: 'var(--gl-surface)',
        opacity: rule.enabled ? 1 : 0.65,
      }}
    >
      <div className="gl-row" style={{ gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 220px', minWidth: 0 }}>
          <Field label={`Rule ${position + 1} — when the message contains`}>
            <input
              className="gl-input"
              value={text}
              onChange={(event) => setText(event.target.value)}
              onBlur={commit}
              onKeyDown={(event) => { if (event.key === 'Enter') { event.currentTarget.blur(); } }}
              placeholder="menu, card, price"
            />
          </Field>
        </div>

        <div style={{ flex: '1 1 170px', minWidth: 0 }}>
          <Field label="Reply with">
            <select
              className={SELECT}
              value={rule.replyCardId}
              onChange={(event) => onChange({ replyCardId: event.target.value })}
            >
              <option value="">Pick a card</option>
              {cards.map((card) => (
                <option key={card.id} value={card.id}>{card.label}</option>
              ))}
            </select>
          </Field>
        </div>

        <div className="gl-row" style={{ gap: 6, flexShrink: 0, paddingBottom: 2 }}>
          <label className="gl-row" style={{ gap: 6, fontSize: 12, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={rule.enabled}
              onChange={(event) => onChange({ enabled: event.target.checked })}
            />
            On
          </label>
          <button
            type="button"
            className="gl-btn gl-btn-ghost gl-btn-sm"
            onClick={onRemove}
            aria-label={`Remove rule ${position + 1}`}
          >
            <Trash2 size={13} style={{ color: 'var(--gl-error)' }} />
          </button>
        </div>
      </div>

      {triggersFromText(text).length === 0 && (
        <span className="gl-help" style={{ color: 'var(--gl-error)' }}>
          No trigger — this rule can never answer, and the save will refuse it.
        </span>
      )}
      {cardGone && (
        <span className="gl-help" style={{ color: 'var(--gl-error)' }}>
          The card this rule replied with was deleted. Pick another.
        </span>
      )}
      {!cardGone && rule.replyCardId && (
        <span className="gl-help">
          Answers with “{cardLabel(flow.cards.find((card) => card.id === rule.replyCardId))}”.
        </span>
      )}
    </div>
  );
}
