import { useEffect, useState } from 'react';
import { Check, Loader2, Search, X } from 'lucide-react';

import {
  addRecipients, createCampaign, fetchAudience, readError, updateCampaign,
} from '../api';
import { normalisePhone } from '../recipients';
import { IST_LABEL, istInput, istInstant, istIso } from '../time';
import { CampaignPreview } from './campaign-preview';
import { RecipientEditor } from './recipient-editor';

/** Typing a tag is not a reason to query; settling on one is. */
const AUDIENCE_DELAY_MS = 350;

const FIELD = {
  height: 40,
  fontSize: 13.5,
  padding: '0 12px',
};

const SECTION = {
  margin: '0 0 8px',
  fontSize: 13,
  fontWeight: 700,
  color: 'var(--gl-ink-strong)',
};

const HELP = {
  margin: 0,
  fontSize: 11.5,
  lineHeight: 1.6,
  color: 'var(--gl-ink-muted)',
};

/**
 * The create and edit panel.
 *
 * A campaign is one approved template sent once to a segment, so the form
 * collects exactly that: which template, who, how each `{{token}}` is filled,
 * and when. Every rule it enforces is the server's rule, restated so the
 * button explains itself before the request is made.
 *
 * Editing keeps the template: a campaign is one template sent once, and
 * changing it would be a new campaign wearing the old one's counts.
 */
export function CampaignForm({
  options, editing, onClose, onSaved,
}) {
  const [name, setName] = useState(editing?.name ?? '');
  const [templateId, setTemplateId] = useState(editing?.template.id ?? '');
  const [audienceSource, setAudienceSource] = useState(editing?.audienceSource ?? 'LIST');
  const [recipients, setRecipients] = useState([]);
  const [tags, setTags] = useState(editing?.audienceTags ?? []);
  const [bindings, setBindings] = useState(editing?.variables ?? {});
  const [buttonUrls, setButtonUrls] = useState(editing?.buttonUrls ?? {});
  // The picker speaks Indian time whatever the browser's own zone is.
  const [schedule, setSchedule] = useState(
    editing?.scheduledAt ? istInput(editing.scheduledAt) : '',
  );
  const [optIn, setOptIn] = useState(editing?.optInConfirmed ?? false);
  const [query, setQuery] = useState('');
  const [audience, setAudience] = useState(null);
  const [audienceLoading, setAudienceLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const template = options.templates.find((entry) => entry.id === templateId) ?? null;
  const shape = template?.shape ?? null;
  const marketing = template?.category === 'MARKETING';

  // The audience is measured on the server, never from a client count: the
  // number on screen has to be the list that will be sent to.
  const tagKey = tags.join('\u0000');

  useEffect(() => {
    // A list campaign is measured from its own rows, so the tag segment is not
    // even asked for.
    if (audienceSource !== 'SEGMENT') return undefined;

    let active = true;
    const requested = tagKey ? tagKey.split('\u0000') : [];
    const timer = setTimeout(() => {
      setAudienceLoading(true);

      fetchAudience(requested)
        .then((next) => {
          if (active) setAudience(next);
        })
        .catch(() => {
          if (active) setAudience(null);
        })
        .finally(() => {
          if (active) setAudienceLoading(false);
        });
    }, AUDIENCE_DELAY_MS);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [tagKey, audienceSource]);

  function chooseTemplate(id) {
    const next = options.templates.find((entry) => entry.id === id);

    setTemplateId(id);
    setButtonUrls({});

    // A new template asks for different tokens, so the old answers would be
    // values for questions nobody asked.
    setBindings(
      Object.fromEntries(
        (next?.shape.tokens ?? []).map((token) => [token, { kind: 'static', value: '' }]),
      ),
    );
  }

  function toggleTag(tag) {
    setTags((current) => (
      current.includes(tag)
        ? current.filter((entry) => entry !== tag)
        : [...current, tag]
    ));
  }

  // A list campaign is measured from its own rows, so the tag count is not in
  // the answer: the numbers on screen are the ones that will be sent to.
  const listTotal =
    (editing?.audienceSource === 'LIST' ? editing.counts.total : 0) + recipients.length;

  // Numbers already saved on this campaign are its audience; sending by tag
  // instead would run twice over the same people, so the switch is refused.
  const hasNumbers = editing?.audienceSource === 'LIST' && editing.counts.total > 0;

  const problems = problemsInForm({
    name,
    template,
    shape,
    bindings,
    buttonUrls,
    marketing,
    optIn,
    audienceSource,
    listTotal,
    schedule,
  });

  const sample = audienceSource === 'LIST'
    ? sampleOf(recipients[0])
    : (audience?.sample[0] ?? null);
  const needle = query.trim().toLowerCase();
  const templates = options.templates.filter(
    (entry) => needle.length === 0
      || entry.name.toLowerCase().includes(needle)
      || entry.category.toLowerCase().includes(needle),
  );

  async function submit(event) {
    event.preventDefault();

    if (!template || problems.length > 0) return;

    setSubmitting(true);
    setError(null);

    try {
      const draft = {
        name: name.trim(),
        audienceSource,
        audienceTags: audienceSource === 'SEGMENT' ? tags : [],
        variables: bindings,
        buttonUrls,
        optInConfirmed: optIn,
        // The picker's text is Indian time; the instant is what travels.
        scheduledAt: schedule ? istIso(schedule) : null,
      };

      if (editing) {
        const saved = await updateCampaign(editing.id, draft);

        // The numbers are added after the campaign is saved: they are their
        // own rows, and the import reports what it had to drop.
        if (audienceSource === 'LIST' && recipients.length > 0) {
          const added = await addRecipients(editing.id, rowsOf(recipients));

          onSaved(added.campaign, added.recipients);
          return;
        }

        onSaved(saved.campaign);
        return;
      }

      const created = await createCampaign({
        ...draft,
        templateId: template.id,
        ...(audienceSource === 'LIST' ? { recipients: rowsOf(recipients) } : {}),
      });

      onSaved(created.campaign, created.recipients);
    } catch (caught) {
      setError(readError(caught, 'The campaign could not be saved.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="gl-panel">
      <div className="gl-panel-head">
        <div style={{ minWidth: 0 }}>
          <span className="gl-eyebrow">{editing ? 'Editing' : 'New campaign'}</span>
          <h3 className="gl-h3" style={{ margin: 0 }}>{editing ? 'Edit campaign' : 'New campaign'}</h3>
          <p className="gl-muted" style={{ margin: '4px 0 0', fontSize: 12.5, maxWidth: 640 }}>
            {editing
              ? 'Only a draft or a scheduled campaign can change. The template stays the one Meta approved for this send.'
              : 'One approved template, sent to a segment through the connected number.'}
          </p>
        </div>
        <button className="gl-btn gl-btn-ghost gl-btn-sm" onClick={onClose} type="button">
          <X size={14} />
          Close
        </button>
      </div>

      <form onSubmit={submit}>
        <div className="gl-stack" style={{ gap: 22 }}>
          <section>
            <label className="gl-label" htmlFor="campaign-name">Name</label>
            <input
              className="gl-input"
              id="campaign-name"
              maxLength={120}
              onChange={(event) => setName(event.target.value)}
              placeholder="Diwali offer"
              spellCheck={false}
              style={FIELD}
              value={name}
            />
            <p style={{ ...HELP, marginTop: 6 }}>
              Only your team sees this. It is not part of the message.
            </p>
          </section>

          <section>
            <h3 style={SECTION}>Template</h3>

            {editing ? (
              <p style={{ ...HELP, marginBottom: 8 }}>
                The template cannot change once the campaign exists: these
                counts belong to the message Meta approved for this send.
              </p>
            ) : null}

            {options.templates.length > 6 ? (
              <div style={{ position: 'relative', marginBottom: 8 }}>
                <Search
                  aria-hidden="true"
                  size={16}
                  style={{
                    position: 'absolute',
                    top: '50%',
                    left: 12,
                    transform: 'translateY(-50%)',
                    color: 'var(--gl-ink-muted)',
                    pointerEvents: 'none',
                  }}
                />
                <input
                  aria-label="Search approved templates"
                  className="gl-input"
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search by name or category"
                  spellCheck={false}
                  style={{ ...FIELD, paddingLeft: 36 }}
                  type="search"
                  value={query}
                />
              </div>
            ) : null}

            <div
              aria-label="Approved templates"
              className="gl-stack"
              role="group"
              style={{
                gap: 4,
                maxHeight: 224,
                overflowY: 'auto',
                border: '1px solid var(--gl-line)',
                borderRadius: 'var(--gl-r-md)',
                background: 'var(--gl-surface)',
                padding: 8,
              }}
            >
              {templates.length === 0 ? (
                <p className="gl-muted" style={{ margin: 0, padding: '6px 8px', fontSize: 12.5 }}>
                  No approved template matches that search.
                </p>
              ) : (
                templates.map((entry) => {
                  const chosen = entry.id === templateId;

                  return (
                    <button
                      aria-pressed={chosen}
                      disabled={Boolean(editing)}
                      key={entry.id}
                      onClick={() => chooseTemplate(entry.id)}
                      style={{
                        display: 'flex',
                        width: '100%',
                        alignItems: 'center',
                        gap: 8,
                        border: 'none',
                        borderRadius: 'var(--gl-r-sm)',
                        background: chosen ? 'var(--gl-surface-sunken)' : 'transparent',
                        padding: '6px 10px',
                        fontFamily: 'inherit',
                        textAlign: 'left',
                        cursor: editing ? 'not-allowed' : 'pointer',
                        opacity: editing && !chosen ? 0.6 : 1,
                      }}
                      type="button"
                    >
                      <span style={{ minWidth: 0, flex: 1 }}>
                        <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 13, fontWeight: 600, color: 'var(--gl-ink-strong)' }}>
                          {entry.name}
                        </span>
                        <span className="gl-muted" style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 11.5 }}>
                          {entry.category.toLowerCase()} · {entry.language}
                          {entry.shape.tokens.length > 0
                            ? ` · ${entry.shape.tokens.length} value${entry.shape.tokens.length === 1 ? '' : 's'}`
                            : ' · no values'}
                        </span>
                      </span>
                      {chosen ? <Check size={16} style={{ flexShrink: 0, color: 'var(--gl-accent)' }} /> : null}
                    </button>
                  );
                })
              )}
            </div>
          </section>

          <section>
            <h3 style={SECTION}>Audience</h3>

            <div style={{ display: 'grid', gap: 6, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
              <SourceOption
                active={audienceSource === 'LIST'}
                detail="Numbers you add here, or import from an Excel sheet or CSV."
                onClick={() => setAudienceSource('LIST')}
                title="Recipient list"
              />
              <SourceOption
                active={audienceSource === 'SEGMENT'}
                // Those rows are the audience it sends to, so the switch is
                // refused until they are removed on the campaign page.
                detail={
                  hasNumbers
                    ? 'Remove this campaign\u2019s numbers on its page before sending by tag.'
                    : 'Every contact carrying the tags below, counted when it sends.'
                }
                disabled={hasNumbers}
                onClick={() => setAudienceSource('SEGMENT')}
                title="Contact tags"
              />
            </div>

            {audienceSource === 'LIST' ? (
              <div style={{ marginTop: 8 }}>
                {editing && editing.counts.total > 0 ? (
                  <p style={{ ...HELP, marginBottom: 8 }}>
                    This campaign already has {editing.counts.total} number
                    {editing.counts.total === 1 ? '' : 's'}. Numbers added here
                    are saved when the form is saved, and duplicates are removed
                    for you.
                  </p>
                ) : (
                  <p style={{ ...HELP, marginBottom: 8 }}>
                    A row each: name, email, phone with the country code, and an
                    identity of your own. Only the phone number is needed to
                    send — two rows with the same number are kept once.
                  </p>
                )}

                <RecipientEditor onChange={setRecipients} rows={recipients} />
              </div>
            ) : (
              <div style={{ marginTop: 8 }}>
                <div className="gl-row" style={{ flexWrap: 'wrap', gap: 6 }}>
                  <TagChip active={tags.length === 0} label="Everyone" onClick={() => setTags([])} />
                  {options.tags.map((tag) => (
                    <TagChip
                      active={tags.includes(tag)}
                      key={tag}
                      label={tag}
                      onClick={() => toggleTag(tag)}
                    />
                  ))}
                </div>

                <p aria-live="polite" className="gl-muted" style={{ margin: '8px 0 0', fontSize: 12.5 }}>
                  {audienceLoading && !audience ? (
                    'Counting the contacts this reaches…'
                  ) : audience ? (
                    <>
                      <strong style={{ color: 'var(--gl-ink-strong)' }}>
                        {audience.total} contact{audience.total === 1 ? '' : 's'}
                      </strong>{' '}
                      {tags.length === 0
                        ? '— every contact in this workspace.'
                        : `tagged ${tags.join(', ')}.`}
                      {sample
                        ? ` First: ${sample.profileName ?? sample.phoneDisplay ?? sample.waId}.`
                        : ''}
                    </>
                  ) : (
                    'The audience could not be counted. The campaign still sends to whatever matches when it starts.'
                  )}
                </p>
              </div>
            )}
          </section>

          {shape && shape.tokens.length > 0 ? (
            <section>
              <h3 style={SECTION}>Values</h3>
              <p style={{ ...HELP, marginBottom: 8 }}>
                A value is either the same text for everyone or read from each
                recipient. A name always needs a fallback, because Meta refuses
                an empty parameter.
              </p>

              <div className="gl-stack" style={{ gap: 8 }}>
                {shape.tokens.map((token) => (
                  <TokenRow
                    binding={bindings[token] ?? { kind: 'static', value: '' }}
                    key={token}
                    onChange={(next) => setBindings((current) => ({ ...current, [token]: next }))}
                    token={token}
                  />
                ))}
              </div>
            </section>
          ) : null}

          {shape && shape.urlButtons.some((button) => button.hasVariable) ? (
            <section>
              <h3 style={SECTION}>Button links</h3>

              {shape.urlButtons
                .filter((button) => button.hasVariable)
                .map((button) => (
                  <div key={button.index} style={{ marginBottom: 8 }}>
                    <label className="gl-label" htmlFor={`campaign-url-${button.index}`}>
                      {button.text ?? 'Open link'} — {button.url}
                    </label>
                    <input
                      className="gl-input"
                      id={`campaign-url-${button.index}`}
                      onChange={(event) => setButtonUrls((current) => ({
                        ...current,
                        [String(button.index)]: event.target.value,
                      }))}
                      placeholder="https://example.com/offer"
                      spellCheck={false}
                      style={FIELD}
                      value={buttonUrls[String(button.index)] ?? ''}
                    />
                  </div>
                ))}
            </section>
          ) : null}

          <section>
            <label className="gl-label" htmlFor="campaign-schedule">
              Schedule — {IST_LABEL}
            </label>
            <input
              className="gl-input"
              id="campaign-schedule"
              onChange={(event) => setSchedule(event.target.value)}
              style={{ ...FIELD, width: 'auto', maxWidth: '100%' }}
              type="datetime-local"
              value={schedule}
            />
            <p style={{ ...HELP, marginTop: 6 }}>
              Optional. The time is Indian Standard Time, not this computer's
              zone. An empty schedule saves a draft you can start by hand. A
              campaign sends in the order of the contacts, at the pace the
              server sets.
            </p>
          </section>

          {marketing ? (
            <section
              style={{
                borderRadius: 'var(--gl-r-md)',
                border: '1px solid rgba(217,119,6,0.4)',
                background: 'var(--gl-warning-soft)',
                padding: '10px 12px',
              }}
            >
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12.5, lineHeight: 1.6, color: 'var(--gl-ink)' }}>
                <input
                  checked={optIn}
                  onChange={(event) => setOptIn(event.target.checked)}
                  style={{ marginTop: 2, accentColor: 'var(--gl-accent)' }}
                  type="checkbox"
                />
                <span>
                  These contacts agreed to receive marketing messages. Meta
                  requires opt-in for a marketing template and can restrict the
                  number when recipients report it.
                </span>
              </label>
            </section>
          ) : null}

          <section>
            <h3 style={SECTION}>Preview</h3>
            {shape ? (
              <CampaignPreview
                bindings={bindings}
                buttonUrls={buttonUrls}
                sample={sample ? { name: sample.profileName, waId: sample.waId } : null}
                shape={shape}
              />
            ) : (
              <p className="gl-muted" style={{ margin: 0, fontSize: 12.5 }}>
                Choose a template to preview the message.
              </p>
            )}
          </section>
        </div>

        <div
          style={{
            marginTop: 20,
            borderTop: '1px solid var(--gl-line)',
            paddingTop: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          {error ? (
            <p
              role="alert"
              style={{
                margin: 0,
                borderRadius: 'var(--gl-r-md)',
                border: '1px solid rgba(220,38,38,0.35)',
                background: 'var(--gl-error-soft)',
                padding: '8px 12px',
                fontSize: 12.5,
                lineHeight: 1.55,
                color: 'var(--gl-ink)',
              }}
            >
              {error}
            </p>
          ) : null}

          <div className="gl-row" style={{ flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 8 }}>
            <button className="gl-btn gl-btn-ghost" onClick={onClose} type="button">
              Cancel
            </button>
            <button
              className="gl-btn gl-btn-primary"
              disabled={submitting || problems.length > 0}
              type="submit"
            >
              {submitting ? <Loader2 size={15} className="animate-spin" /> : null}
              {editing ? 'Save changes' : schedule ? 'Schedule campaign' : 'Save draft'}
            </button>
          </div>

          {problems.length > 0 ? (
            <p className="gl-muted" style={{ margin: 0, textAlign: 'right', fontSize: 11.5 }}>
              {problems[0]}
            </p>
          ) : null}
        </div>
      </form>
    </div>
  );
}

function TagChip({ label, active, onClick }) {
  return (
    <button
      aria-pressed={active}
      className={`gl-chip gl-chip--interactive${active ? ' is-active' : ''}`}
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
  );
}

function TokenRow({ token, binding, onChange }) {
  const fromContact = binding.kind === 'contact';

  return (
    <div
      style={{
        border: '1px solid var(--gl-line)',
        borderRadius: 'var(--gl-r-md)',
        background: 'var(--gl-surface)',
        padding: 10,
      }}
    >
      <div className="gl-row" style={{ flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <code
          style={{
            borderRadius: 'var(--gl-r-xs)',
            background: 'var(--gl-surface-sunken)',
            padding: '2px 6px',
            fontSize: 12,
            fontWeight: 600,
            color: 'var(--gl-ink-strong)',
          }}
        >
          {`{{${token}}}`}
        </code>

        <div
          aria-label={`How {{${token}}} is filled`}
          role="group"
          style={{ display: 'flex', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-sm)', padding: 2 }}
        >
          <ModeButton active={!fromContact} label="Same for all" onClick={() => onChange({ kind: 'static', value: '' })} />
          <ModeButton
            active={fromContact}
            label="From contact"
            onClick={() => onChange({ kind: 'contact', field: 'name', fallback: '' })}
          />
        </div>
      </div>

      {binding.kind === 'static' ? (
        <input
          aria-label={`Text for {{${token}}}`}
          className="gl-input"
          onChange={(event) => onChange({ kind: 'static', value: event.target.value })}
          placeholder="The text every recipient reads"
          style={{ ...FIELD, marginTop: 8 }}
          value={binding.value}
        />
      ) : (
        <div className="gl-row" style={{ flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
          <select
            aria-label={`Contact field for {{${token}}}`}
            className="gl-select"
            onChange={(event) => onChange({
              ...binding,
              field: event.target.value === 'waId' ? 'waId' : 'name',
            })}
            style={{ ...FIELD, width: 'auto' }}
            value={binding.field}
          >
            <option value="name">Contact name</option>
            <option value="waId">WhatsApp number</option>
          </select>

          {binding.field === 'name' ? (
            <input
              aria-label={`Fallback name for {{${token}}}`}
              className="gl-input"
              onChange={(event) => onChange({ ...binding, fallback: event.target.value })}
              placeholder="Used when a contact has no saved name"
              style={{ ...FIELD, minWidth: 160, flex: 1 }}
              value={binding.fallback ?? ''}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}

function ModeButton({ label, active, onClick }) {
  return (
    <button
      aria-pressed={active}
      onClick={onClick}
      style={{
        border: 'none',
        borderRadius: 'var(--gl-r-xs)',
        background: active ? 'var(--gl-surface-sunken)' : 'transparent',
        padding: '4px 8px',
        fontFamily: 'inherit',
        fontSize: 11.5,
        fontWeight: 600,
        color: active ? 'var(--gl-ink-strong)' : 'var(--gl-ink-muted)',
        cursor: 'pointer',
      }}
      type="button"
    >
      {label}
    </button>
  );
}

/** One of the two audiences a campaign can have. They exclude each other. */
function SourceOption({
  title, detail, active, disabled = false, onClick,
}) {
  return (
    <button
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      style={{
        borderRadius: 'var(--gl-r-md)',
        border: `1px solid ${active ? 'var(--gl-accent-line)' : 'var(--gl-line)'}`,
        background: active ? 'var(--gl-accent-soft)' : 'var(--gl-surface)',
        padding: '8px 10px',
        fontFamily: 'inherit',
        textAlign: 'left',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.6 : 1,
      }}
      type="button"
    >
      <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: 'var(--gl-ink-strong)' }}>
        {title}
        {active ? <Check size={14} style={{ color: 'var(--gl-accent)' }} /> : null}
      </span>
      <span className="gl-muted" style={{ display: 'block', marginTop: 2, fontSize: 11.5, lineHeight: 1.45 }}>
        {detail}
      </span>
    </button>
  );
}

/** A staged row, described the way the audience count describes a contact. */
function sampleOf(row) {
  if (!row) return null;

  const waId = normalisePhone(row.phone);

  if (!waId) return null;

  return {
    profileName: row.name.trim() || null,
    waId,
    phoneDisplay: row.phone.trim() || null,
  };
}

/** The staged rows, in the shape the endpoint reads. */
function rowsOf(rows) {
  return rows.map((row) => ({
    phone: row.phone,
    name: row.name.trim() || undefined,
    email: row.email.trim() || undefined,
    identity: row.identity.trim() || undefined,
  }));
}

/**
 * The server's rules, restated. The list is also the button's explanation: the
 * first sentence is what to fix next, so a disabled button is never silent.
 */
function problemsInForm({
  name, template, shape, bindings, buttonUrls, marketing, optIn, audienceSource, listTotal, schedule,
}) {
  const problems = [];

  if (!name.trim()) problems.push('Give the campaign a name.');
  if (!template) problems.push('Choose an approved template.');

  // A list campaign sends to its rows and to nobody else, so an empty list has
  // nobody to send to.
  if (audienceSource === 'LIST' && listTotal === 0) {
    problems.push('Add at least one number to the audience.');
  }

  for (const token of shape?.tokens ?? []) {
    const binding = bindings[token];

    if (!binding) {
      problems.push(`Fill in {{${token}}}.`);
    } else if (binding.kind === 'static') {
      if (!binding.value.trim()) problems.push(`Fill in {{${token}}}.`);
    } else if (binding.field === 'name' && !(binding.fallback ?? '').trim()) {
      problems.push(`Give {{${token}}} a fallback for contacts with no name.`);
    }
  }

  for (const button of shape?.urlButtons ?? []) {
    if (!button.hasVariable) continue;

    const address = buttonUrls[String(button.index)]?.trim() ?? '';

    if (!address) {
      problems.push(`Fill in the link for the “${button.url}” button.`);
    } else if (!/^https?:\/\//i.test(address)) {
      problems.push('A button link needs to start with http:// or https://.');
    }
  }

  if (marketing && !optIn) {
    problems.push('Confirm that these contacts agreed to marketing messages.');
  }

  // The server refuses a schedule that is not in the future, and it is the
  // server that answers 400. Checking here keeps a doomed payload from being
  // sent: a time picked a minute ago is a draft, not an error.
  if (schedule) {
    const at = istInstant(schedule);

    if (!at) {
      problems.push('Give the schedule a valid date and time.');
    } else if (at.getTime() <= Date.now()) {
      problems.push('A schedule has to be in the future.');
    }
  }

  return problems;
}
