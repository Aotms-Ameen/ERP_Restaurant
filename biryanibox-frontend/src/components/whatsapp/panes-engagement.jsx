// Automation → Templates, Campaigns, Chat Bots.
// Each pane is a list plus an inline editor panel: no modal, so the form stays
// usable on a phone and never fights the dashboard's z-index.
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot, Megaphone, Plus, Send, Trash2, Pencil, X, MessageSquare, Users, RefreshCw, Copy, CheckCircle2,
} from 'lucide-react';
import { whatsappAutomationAPI } from '../../services/api';
import {
  Pane, Field, INPUT, SELECT, TEXTAREA, Status, Empty, Loading, Toggle, timeAgo, when, prettyPhone,
  useLoader, useAction, Flash, Busy, useNow, countdown,
} from './ui';

// ── Templates ───────────────────────────────────────────────────────────────

const emptyTemplate = {
  name: '', category: 'MARKETING', language: 'en',
  header_type: 'NONE', header: '', body: '', footer: '',
  variables: '', body_examples: ['', '', ''], buttons: [], status: 'draft',
};

const countPlaceholders = (body) => (String(body).match(/\{\{\s*\d+\s*\}\}/g) || []).length;

const BUTTON_TYPES = [
  { value: 'QUICK_REPLY', label: 'Quick reply' },
  { value: 'URL', label: 'Open a link' },
  { value: 'PHONE_NUMBER', label: 'Call a number' },
];

const HEADER_TYPES = [
  { value: 'NONE', label: 'No header' },
  { value: 'TEXT', label: 'Text' },
  { value: 'IMAGE', label: 'Image' },
  { value: 'VIDEO', label: 'Video' },
  { value: 'DOCUMENT', label: 'Document' },
];

const MEDIA_HEADERS = ['IMAGE', 'VIDEO', 'DOCUMENT'];

/** `{{1}}` becomes the sample the operator typed, so the preview reads like a phone. */
const fillSamples = (text, samples) => String(text || '').replace(/\{\{\s*(\d+)\s*\}\}/g, (whole, index) => {
  const value = String((samples || [])[Number(index) - 1] || '').trim();
  return value || whole;
});

/** A phone-shaped preview: same order Meta renders — header, body, footer, buttons. */
const TemplateBubble = ({ draft, imageUrl }) => {
  const samples = draft.body_examples || [];
  const media = MEDIA_HEADERS.includes(draft.header_type);

  return (
    <div style={BUBBLE.wrap}>
      {draft.header_type === 'TEXT' && draft.header && (
        <div style={BUBBLE.head}>{fillSamples(draft.header, samples)}</div>
      )}
      {media && (imageUrl
        ? <img src={imageUrl} alt="" style={BUBBLE.img} />
        : <div style={BUBBLE.mediaEmpty}>{draft.header_type.toLowerCase()} header</div>)}
      <div style={BUBBLE.body}>{fillSamples(draft.body, samples) || 'Your message appears here.'}</div>
      {draft.footer && <div style={BUBBLE.foot}>{draft.footer}</div>}
      {(draft.buttons || []).length > 0 && (
        <div style={BUBBLE.buttons}>
          {(draft.buttons || []).map((button, index) => (
            <div key={index} style={BUBBLE.button}>
              {button.text || 'Button'}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const BUBBLE = {
  wrap: {
    maxWidth: 320, border: '1px solid var(--gl-line)', borderRadius: 12, background: '#FFFFFF',
    padding: 12, fontSize: 13, color: 'var(--gl-ink)', boxShadow: '0 1px 2px rgba(15,23,42,0.06)',
  },
  head: { fontWeight: 700, fontSize: 14, marginBottom: 6, color: 'var(--gl-ink-strong)' },
  img: { width: '100%', borderRadius: 8, display: 'block', marginBottom: 8 },
  mediaEmpty: {
    border: '1px dashed var(--gl-line)', borderRadius: 8, padding: '24px 8px', textAlign: 'center',
    fontSize: 11, color: 'var(--gl-muted)', marginBottom: 8, textTransform: 'capitalize',
  },
  body: { whiteSpace: 'pre-wrap', lineHeight: 1.5 },
  foot: { marginTop: 8, fontSize: 11, color: 'var(--gl-muted)' },
  buttons: { marginTop: 10, borderTop: '1px solid var(--gl-line)', paddingTop: 6 },
  button: { textAlign: 'center', fontSize: 12, fontWeight: 600, color: 'var(--gl-accent)', padding: '6px 0' },
};

/** One label/value line, shared by the viewer and the editor's right rail. */
const InfoRow = ({ label, value }) => (
  <div className="gl-row" style={{ justifyContent: 'space-between', gap: 12, padding: '5px 0', borderBottom: '1px solid var(--gl-line)' }}>
    <span className="gl-muted" style={{ fontSize: 11.5 }}>{label}</span>
    <span style={{ fontSize: 12, fontWeight: 600, textAlign: 'right', color: 'var(--gl-ink-strong)' }}>{value}</span>
  </div>
);

/**
 * A template has no price of its own — Meta bills the conversation. The only
 * honest number here is the rate the operator set, so it is labelled as their
 * estimate and points at the screen that owns it.
 */
const CostCard = ({ rate, category }) => {
  const per = Number(rate || 0);
  return (
    <div style={{ marginTop: 12, border: '1px solid var(--gl-line)', borderRadius: 12, padding: 12, background: '#FFFFFF' }}>
      <span className="gl-eyebrow">Cost</span>
      {per > 0 ? (
        <>
          <div className="gl-row" style={{ justifyContent: 'space-between', marginTop: 4 }}>
            <span className="gl-muted" style={{ fontSize: 11.5 }}>Per accepted conversation</span>
            <strong style={{ fontSize: 13, color: 'var(--gl-ink-strong)' }}>{rupees(per)}</strong>
          </div>
          <div className="gl-row" style={{ justifyContent: 'space-between' }}>
            <span className="gl-muted" style={{ fontSize: 11.5 }}>100 contacts</span>
            <strong style={{ fontSize: 13, color: 'var(--gl-ink-strong)' }}>{rupees(per * 100)}</strong>
          </div>
        </>
      ) : (
        <p className="gl-help" style={{ marginTop: 4 }}>No rate yet — set it in Campaigns → Cost per conversation.</p>
      )}
      <p className="gl-help" style={{ marginTop: 6 }}>
        {String(category || 'MARKETING')} rate, your own estimate. Meta bills each 24-hour conversation,
        so the final invoice can differ.
      </p>
    </div>
  );
};

export const TemplatesPane = ({ connected }) => {
  const { data, loading, error, reload } = useLoader(() => whatsappAutomationAPI.templates.list());
  const { busy, flash, setFlash, run } = useAction();
  const [draft, setDraft] = useState(null);
  // The server answers every violation at once, and each one names its field.
  const [issues, setIssues] = useState([]);
  const [previewUrl, setPreviewUrl] = useState('');
  // Clicking a row opens a read-only preview; the editor stays behind its pencil.
  const [viewingId, setViewingId] = useState(null);
  const [viewingImage, setViewingImage] = useState('');
  // The rate the operator has priced a conversation at, so the preview can say
  // what a send costs instead of hiding the number one pane away.
  const settings = useLoader(() => whatsappAutomationAPI.getSettings());
  const rate = Number(settings.data?.cost_per_message || 0);

  const rows = data || [];
  const viewing = viewingId ? rows.find((row) => row._id === viewingId) || null : null;

  useEffect(() => {
    if (!viewing?.has_header_media) { setViewingImage(''); return undefined; }
    let cancelled = false;
    whatsappAutomationAPI.templates.headerMedia(viewing._id)
      .then((answer) => { if (!cancelled) setViewingImage(answer?.data?.url || ''); })
      .catch(() => { if (!cancelled) setViewingImage(''); });
    return () => { cancelled = true; };
  }, [viewing?._id, viewing?.has_header_media]);

  /**
   * Templates are authored in Meta's own panel, so an empty library on a
   * connected number means "not pulled yet", not "none exist". The button
   * below pulls on demand; the effect after it pulls once on open.
   */
  const sync = async () => {
    const answer = await run(async () => {
      const response = await whatsappAutomationAPI.templates.sync();
      await reload(true);
      return response;
    });
    if (answer?.message) setFlash({ tone: 'ok', text: answer.message });
  };

  const pulled = useRef(false);
  useEffect(() => {
    if (!connected || pulled.current || loading || error || rows.length > 0) return;
    pulled.current = true;
    sync();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected, loading, error, rows.length]);

  // One panel at a time: opening a preview puts the editor away, and the pencil
  // in the preview puts the editor back.
  const openPreview = (id) => {
    setDraft(null);
    setViewingId(id);
  };

  const startNew = () => {
    setIssues([]);
    setPreviewUrl('');
    setViewingId(null);
    setDraft({ ...emptyTemplate, buttons: [], body_examples: ['', '', ''] });
  };

  const startEdit = (row) => {
    setIssues([]);
    setPreviewUrl('');
    setViewingId(null);

    const examples = Array.isArray(row.body_examples) ? row.body_examples : [];
    setDraft({
      id: row._id,
      name: row.name || '',
      category: row.category || 'MARKETING',
      language: row.language || 'en',
      header_type: row.header_type || 'NONE',
      header: row.header || '',
      body: row.body || '',
      footer: row.footer || '',
      variables: (row.variables || []).join(', '),
      // Three empty slots are always offered, so a new placeholder has a box.
      body_examples: [...examples, '', '', ''].slice(0, Math.max(3, examples.length)),
      buttons: Array.isArray(row.buttons) ? row.buttons : [],
      status: row.status || 'draft',
      meta_status: row.meta_status || null,
      rejected_reason: row.rejected_reason || null,
      has_header_media: Boolean(row.has_header_media),
    });

    if (row.has_header_media) {
      whatsappAutomationAPI.templates.headerMedia(row._id)
        .then((answer) => setPreviewUrl(answer?.data?.url || ''))
        .catch(() => setPreviewUrl(''));
    }
  };

  const errorFor = (field) => (issues.find((issue) => issue.field === field) || {}).message || '';

  const payloadOf = (value) => ({
    name: value.name.trim(),
    category: value.category,
    language: value.language.trim() || 'en',
    header_type: value.header_type,
    // A media header has no words of its own, so the column carries its format.
    header: value.header_type === 'TEXT'
      ? value.header
      : (MEDIA_HEADERS.includes(value.header_type) ? `[${value.header_type}]` : ''),
    body: value.body,
    footer: value.footer,
    variables: value.variables.split(',').map((part) => part.trim()).filter(Boolean),
    body_examples: (value.body_examples || []).slice(0, Math.max(1, countPlaceholders(value.body))),
    buttons: (value.buttons || []).filter((button) => String(button.text || '').trim()),
  });

  /** Saves and answers the stored row, so Validate and Submit act on what is on screen. */
  const persist = async () => {
    const payload = payloadOf(draft);
    if (!payload.name || !payload.body) {
      setFlash({ tone: 'bad', text: 'A template needs a name and a body' });
      return null;
    }

    try {
      const answer = draft.id
        ? await whatsappAutomationAPI.templates.update(draft.id, payload)
        : await whatsappAutomationAPI.templates.create(payload);

      const saved = answer?.data;
      if (saved) {
        setDraft((current) => ({
          ...current,
          id: saved._id,
          status: saved.status || current.status,
          meta_status: saved.meta_status || current.meta_status,
        }));
      }
      await reload(true);
      return saved || null;
    } catch (err) {
      setFlash({ tone: 'bad', text: err.message || 'Could not save the template' });
      return null;
    }
  };

  /** Saving keeps the builder open: Validate and Submit are right beside it. */
  const save = async () => {
    const saved = await persist();
    if (saved) setFlash({ tone: 'ok', text: draft.id ? 'Template updated' : 'Draft saved' });
  };

  const validate = async () => {
    const saved = await persist();
    if (!saved) return;

    try {
      const answer = await whatsappAutomationAPI.templates.validate(saved._id);
      const list = Array.isArray(answer?.data?.errors) ? answer.data.errors : [];
      setIssues(list);
      setFlash(list.length
        ? { tone: 'bad', text: `${list.length} thing${list.length === 1 ? '' : 's'} to fix before Meta will accept it` }
        : { tone: 'ok', text: 'Meta should accept this template' });
    } catch (err) {
      setFlash({ tone: 'bad', text: err.message || 'Could not validate' });
    }
  };

  const submit = async () => {
    const saved = await persist();
    if (!saved) return;

    try {
      const answer = await whatsappAutomationAPI.templates.submit(saved._id);
      setIssues([]);
      setFlash({ tone: 'ok', text: answer?.message || 'Submitted to Meta for review' });
      await reload(true);
    } catch (err) {
      // The refusal carries the same field list the Validate button produces.
      const list = Array.isArray(err?.data?.errors) ? err.data.errors : [];
      setIssues(list);
      setFlash({ tone: 'bad', text: err.message || 'Meta refused the template' });
    }
  };

  const syncStatus = async (row) => {
    const answer = await run(() => whatsappAutomationAPI.templates.syncStatus(row._id));
    if (answer) {
      setFlash({ tone: 'ok', text: answer.message || 'Checked with Meta' });
      await reload(true);
    }
  };

  /** The only way out of an approved template: a fresh draft under a new name. */
  const duplicate = async (row) => {
    try {
      const answer = await whatsappAutomationAPI.templates.duplicate(row._id);
      await reload(true);
      if (answer?.data) startEdit(answer.data);
      setFlash({ tone: 'ok', text: answer?.message || 'Duplicated as a draft' });
    } catch (err) {
      setFlash({ tone: 'bad', text: err.message || 'Could not duplicate' });
    }
  };

  const uploadHeader = async (file) => {
    if (!file) return;
    if (!draft?.id) {
      setFlash({ tone: 'bad', text: 'Save the template once, then attach the file' });
      return;
    }

    try {
      const answer = await whatsappAutomationAPI.templates.uploadHeader(draft.id, file);
      setPreviewUrl(answer?.data?.url || '');
      setDraft((current) => ({
        ...current,
        has_header_media: true,
        header_type: current.header_type === 'NONE' ? 'IMAGE' : current.header_type,
      }));
      setFlash({ tone: 'ok', text: 'Header file attached' });
    } catch (err) {
      setFlash({ tone: 'bad', text: err.message || 'The file could not be uploaded' });
    }
  };

  const setButton = (index, patch) => setDraft({
    ...draft,
    buttons: (draft.buttons || []).map((button, position) => (position === index ? { ...button, ...patch } : button)),
  });

  const addButton = () => setDraft({
    ...draft,
    buttons: [...(draft.buttons || []), { type: 'QUICK_REPLY', text: '' }],
  });

  const removeButton = (index) => setDraft({
    ...draft,
    buttons: (draft.buttons || []).filter((_, position) => position !== index),
  });

  // Deleting at Meta cannot be undone, so it is asked for explicitly.
  const remove = (row, remote = false) => run(async () => {
    await whatsappAutomationAPI.templates.remove(row._id, remote);
    setDraft(null);
    await reload(true);
  }, remote ? 'Deleted here and at Meta' : 'Template deleted');

  const placeholders = draft ? countPlaceholders(draft.body) : 0;
  // Meta never edits an approved template — it is frozen, so the builder can only
  // offer a duplicate. The server refuses the write too; this keeps the screen
  // from offering a button that is certain to fail.
  const locked = draft ? draft.status === 'approved' : false;

  return (
    <Pane
      eyebrow="Message library"
      title="Templates"
      description="Reusable WhatsApp messages. Meta reviews a template before it can be sent to customers, so the library here is pulled from your WhatsApp account."
      actions={
        <div className="gl-row" style={{ gap: 8 }}>
          <button
            type="button"
            className="gl-btn gl-btn-secondary"
            onClick={sync}
            disabled={busy || !connected}
            title={connected ? 'Pull the templates saved in your WhatsApp account' : 'Connect the WhatsApp number first'}
          >
            {busy ? <Busy busy /> : <RefreshCw size={15} />} Sync from Meta
          </button>
          <button type="button" className="gl-btn gl-btn-primary" onClick={startNew}><Plus size={15} /> New template</button>
        </div>
      }
    >
      <Flash flash={flash} onDismiss={() => setFlash(null)} />

      {viewing && (
        <div className="gl-panel" style={{ marginBottom: 12 }}>
          <div className="gl-panel-head">
            <div>
              <span className="gl-eyebrow">Template preview</span>
              <h4 className="gl-h3" style={{ fontSize: 15 }}>{viewing.name || 'Untitled template'}</h4>
            </div>
            <div className="gl-row" style={{ gap: 6 }}>
              <Status value={viewing.status} />
              <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => setViewingId(null)}><X size={14} /> Close</button>
            </div>
          </div>

          <div className="gl-row" style={{ gap: 20, alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 320px', minWidth: 0 }}>
              <InfoRow label="Category" value={viewing.category || 'MARKETING'} />
              <InfoRow label="Language" value={viewing.language || 'en'} />
              <InfoRow
                label="Header"
                value={viewing.header_type === 'NONE' || !viewing.header_type
                  ? 'None'
                  : (viewing.header_type === 'TEXT' ? (viewing.header || 'Text') : `${viewing.header_type} file`)}
              />
              <InfoRow label="Placeholders" value={countPlaceholders(viewing.body)} />
              <InfoRow label="Buttons" value={(viewing.buttons || []).length} />
              <InfoRow label="Variable names" value={(viewing.variables || []).join(', ') || '—'} />
              <InfoRow label="Meta status" value={viewing.meta_status || viewing.status || 'draft'} />
              <InfoRow label="Last synced" value={viewing.synced_at ? timeAgo(viewing.synced_at) : 'never'} />
              {viewing.rejected_reason && (
                <p className="gl-help" style={{ color: 'var(--gl-error)', marginTop: 8 }}>Meta rejected this: {viewing.rejected_reason}</p>
              )}

              <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                <button type="button" className="gl-btn gl-btn-primary gl-btn-sm" onClick={() => startEdit(viewing)}>
                  <Pencil size={14} /> Edit template
                </button>
                <button type="button" className="gl-btn gl-btn-secondary gl-btn-sm" onClick={() => duplicate(viewing)} disabled={busy}>
                  <Copy size={14} /> Duplicate as draft
                </button>
              </div>
            </div>

            <div style={{ flex: '0 0 320px', maxWidth: '100%' }}>
              <span className="gl-eyebrow">Preview</span>
              <div style={{ marginTop: 8 }}>
                <TemplateBubble draft={viewing} imageUrl={viewingImage} />
              </div>
              <CostCard rate={rate} category={viewing.category} />
            </div>
          </div>
        </div>
      )}

      {draft && (
        <div className="gl-panel">
          <div className="gl-panel-head">
            <div>
              <span className="gl-eyebrow">{draft.id ? 'Editing' : 'New template'}</span>
              <h4 className="gl-h3" style={{ fontSize: 15 }}>{draft.name || 'Untitled template'}</h4>
              {draft.rejected_reason && (
                <p className="gl-help" style={{ color: 'var(--gl-error)', marginTop: 4 }}>
                  Meta rejected this: {draft.rejected_reason}
                </p>
              )}
            </div>
            <div className="gl-row" style={{ gap: 6 }}>
              <Status value={draft.status} />
              {draft.meta_status && <span className="gl-muted" style={{ fontSize: 11 }}>Meta: {draft.meta_status}</span>}
              <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => setDraft(null)}><X size={14} /> Close</button>
            </div>
          </div>

          {/* One disabled fieldset freezes every control at once: an approved
              template is a record of what Meta holds, not a form to type in. */}
          <fieldset disabled={locked} className="gl-row" style={{ gap: 20, alignItems: 'flex-start', flexWrap: 'wrap', border: 0, margin: 0, padding: 0, minWidth: 0 }}>
            <div style={{ flex: '1 1 320px', minWidth: 0 }}>
              <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
                <Field label="Template name" help={errorFor('name') || 'Lowercase with underscores, e.g. weekend_offer'}>
                  <input className={INPUT} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="weekend_offer" />
                </Field>
                <Field label="Category" help={errorFor('category') || undefined}>
                  <select className={SELECT} value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>
                    <option value="MARKETING">Marketing</option>
                    <option value="UTILITY">Utility</option>
                    <option value="AUTHENTICATION">Authentication</option>
                  </select>
                </Field>
                <Field label="Language" help={errorFor('language') || 'en, en_US, hi'}>
                  <input className={INPUT} value={draft.language} onChange={(e) => setDraft({ ...draft, language: e.target.value })} placeholder="en" />
                </Field>
              </div>

              <Field label="Header" help={errorFor('header') || errorFor('header_type') || 'Text, a picture, a video or a document.'}>
                <div className="gl-row" style={{ gap: 8 }}>
                  <select
                    className={SELECT}
                    style={{ maxWidth: 150 }}
                    value={draft.header_type}
                    onChange={(e) => setDraft({ ...draft, header_type: e.target.value })}
                  >
                    {HEADER_TYPES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                  {draft.header_type === 'TEXT' && (
                    <input className={INPUT} value={draft.header} onChange={(e) => setDraft({ ...draft, header: e.target.value })} placeholder="Biryani Box" />
                  )}
                  {MEDIA_HEADERS.includes(draft.header_type) && (
                    <label className="gl-btn gl-btn-secondary gl-btn-sm" style={{ cursor: 'pointer' }}>
                      {draft.has_header_media ? 'Replace file' : 'Attach file'}
                      <input
                        type="file"
                        hidden
                        accept={draft.header_type === 'IMAGE' ? 'image/*' : draft.header_type === 'VIDEO' ? 'video/*' : undefined}
                        onChange={(e) => uploadHeader(e.target.files?.[0])}
                      />
                    </label>
                  )}
                </div>
              </Field>
              {errorFor('header_media_path') && <p className="gl-help" style={{ color: 'var(--gl-error)' }}>{errorFor('header_media_path')}</p>}
              {!draft.id && MEDIA_HEADERS.includes(draft.header_type) && !draft.has_header_media && (
                <p className="gl-help">Save once, then attach the file — Meta needs a stored copy to mint the header handle.</p>
              )}

              <Field label="Body" help={errorFor('body') || 'Use {{1}}, {{2}} for values filled at send time.'}>
                <textarea className={TEXTAREA} rows={5} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} placeholder={'Hi {{1}}, our weekend biryani offer is live.'} />
              </Field>
              <div className="gl-row" style={{ gap: 6, marginTop: -8, marginBottom: 12 }}>
                <span className="gl-muted" style={{ fontSize: 11 }}>Insert</span>
                {Array.from({ length: Math.max(1, placeholders + 1) }, (_, index) => index + 1).slice(0, 6).map((number) => (
                  <button
                    key={number}
                    type="button"
                    className="gl-btn gl-btn-ghost gl-btn-sm"
                    onClick={() => setDraft({ ...draft, body: `${draft.body}{{${number}}}` })}
                  >
                    {`{{${number}}}`}
                  </button>
                ))}
              </div>

              {placeholders > 0 && (
                <Field label="Sample values" help={errorFor('body_examples') || 'One per placeholder — Meta rejects a template without them.'}>
                  <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
                    {Array.from({ length: placeholders }, (_, index) => (
                      <input
                        key={index}
                        className={INPUT}
                        value={(draft.body_examples || [])[index] || ''}
                        onChange={(e) => {
                          const next = [...(draft.body_examples || [])];
                          next[index] = e.target.value;
                          setDraft({ ...draft, body_examples: next });
                        }}
                        placeholder={`{{${index + 1}}} sample`}
                      />
                    ))}
                  </div>
                </Field>
              )}

              <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
                <Field label="Variable names" help={errorFor('variables') || "Filled in order. 'name' is the contact's name."}>
                  <input className={INPUT} value={draft.variables} onChange={(e) => setDraft({ ...draft, variables: e.target.value })} placeholder="name, order_id" />
                </Field>
                <Field label="Footer" help={errorFor('footer') || 'No placeholders here.'}>
                  <input className={INPUT} value={draft.footer} onChange={(e) => setDraft({ ...draft, footer: e.target.value })} placeholder="Reply STOP to opt out" />
                </Field>
              </div>

              <Field label="Buttons" help={errorFor('buttons') || 'Up to 10, of which at most 3 quick replies.'}>
                <div style={{ display: 'grid', gap: 8 }}>
                  {(draft.buttons || []).map((button, index) => (
                    <div className="gl-row" key={index} style={{ gap: 8 }}>
                      <select
                        className={SELECT}
                        style={{ maxWidth: 150 }}
                        value={button.type || 'QUICK_REPLY'}
                        onChange={(e) => setButton(index, { type: e.target.value })}
                      >
                        {BUTTON_TYPES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                      </select>
                      <input className={INPUT} value={button.text || ''} onChange={(e) => setButton(index, { text: e.target.value })} placeholder="Order now" />
                      {button.type === 'URL' && (
                        <input className={INPUT} value={button.url || ''} onChange={(e) => setButton(index, { url: e.target.value })} placeholder="https://…" />
                      )}
                      {button.type === 'PHONE_NUMBER' && (
                        <input className={INPUT} value={button.phone || ''} onChange={(e) => setButton(index, { phone: e.target.value })} placeholder="+91…" />
                      )}
                      <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => removeButton(index)} aria-label="Remove button">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                  {(draft.buttons || []).length < 10 && (
                    <button type="button" className="gl-btn gl-btn-secondary gl-btn-sm" onClick={addButton} style={{ justifySelf: 'start' }}>
                      <Plus size={13} /> Add button
                    </button>
                  )}
                </div>
              </Field>
            </div>

            <div style={{ flex: '0 0 300px' }}>
              <span className="gl-eyebrow">Preview</span>
              <div style={{ marginTop: 8 }}>
                <TemplateBubble draft={draft} imageUrl={previewUrl} />
              </div>
              <p className="gl-help" style={{ marginTop: 8 }}>
                Placeholders show their sample values, so this is what the first customer sees.
              </p>
              <div style={{ marginTop: 10 }}>
                <InfoRow label="Category" value={draft.category} />
                <InfoRow label="Placeholders" value={placeholders} />
                <InfoRow label="Buttons" value={(draft.buttons || []).length} />
                <InfoRow label="Cost per conversation" value={rate > 0 ? rupees(rate) : 'not priced'} />
              </div>
              <p className="gl-help" style={{ marginTop: 8 }}>
                {rate > 0
                  ? `A send to 100 contacts costs about ${rupees(rate * 100)} at the rate set in Campaigns.`
                  : 'Set Cost per conversation in Campaigns to see what a send would cost.'}
              </p>
            </div>
          </fieldset>

          <div className="gl-row" style={{ gap: 8, justifyContent: 'flex-end', marginTop: 16, flexWrap: 'wrap' }}>
            <button type="button" className="gl-btn gl-btn-secondary" onClick={() => setDraft(null)}>Close</button>
            {locked && (
              <button type="button" className="gl-btn gl-btn-secondary" onClick={() => duplicate({ _id: draft.id })} disabled={busy}>
                <Copy size={14} /> Duplicate as draft
              </button>
            )}
            <button type="button" className="gl-btn gl-btn-secondary" onClick={validate} disabled={busy}>
              <CheckCircle2 size={14} /> Validate
            </button>
            <button type="button" className="gl-btn gl-btn-secondary" onClick={save} disabled={busy || locked} title={locked ? 'An approved template is immutable at Meta' : 'Save without sending to Meta'}>
              <Busy busy={busy} /> Save draft
            </button>
            <button type="button" className="gl-btn gl-btn-primary" onClick={submit} disabled={busy || locked} title={locked ? 'An approved template is immutable at Meta' : 'Send this template to Meta for review'}>
              <Send size={14} /> Submit for approval
            </button>
          </div>
          {locked && (
            <p className="gl-help" style={{ textAlign: 'right', marginTop: 6 }}>
              Meta does not allow an approved template to change. Duplicate it to make a new version.
            </p>
          )}
        </div>
      )}

      {loading && !rows.length ? <Loading /> : error ? (
        <Empty icon={MessageSquare} title="Could not load templates" body={error} />
      ) : rows.length === 0 && !draft ? (
        <Empty
          icon={MessageSquare}
          title={connected ? 'No templates yet' : 'Connect WhatsApp to load templates'}
          body={connected
            ? 'Templates are written in Meta’s own panel. Press Sync from Meta and they appear here, without retyping them.'
            : 'Save your first template, then attach it to a campaign.'}
          action={
            <div className="gl-row" style={{ gap: 8, justifyContent: 'center' }}>
              {connected && (
                <button type="button" className="gl-btn gl-btn-primary gl-btn-sm" onClick={sync} disabled={busy}>
                  {busy ? <Busy busy /> : <RefreshCw size={14} />} Sync from Meta
                </button>
              )}
              <button type="button" className="gl-btn gl-btn-secondary gl-btn-sm" onClick={startNew}><Plus size={14} /> New template</button>
            </div>
          }
        />
      ) : (
        <div className="gl-table-wrap">
          <table className="gl-table">
            <thead>
              <tr>
                <th>Template</th>
                <th>Category</th>
                <th>Language</th>
                <th>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row._id}
                  onClick={() => openPreview(row._id)}
                  tabIndex={0}
                  title={`Preview ${row.name}`}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter' && event.key !== ' ') return;
                    event.preventDefault();
                    openPreview(row._id);
                  }}
                  style={{ cursor: 'pointer', background: viewingId === row._id ? 'var(--gl-accent-soft, rgba(249,115,22,0.06))' : undefined }}
                >
                  <td>
                    <div style={{ fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{row.name}</div>
                    <div className="gl-muted" style={{ fontSize: 11, marginTop: 2, maxWidth: 420, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {row.body}
                    </div>
                    {row.rejected_reason && (
                      <div style={{ fontSize: 11, marginTop: 2, color: 'var(--gl-error)', maxWidth: 420 }}>
                        {row.rejected_reason}
                      </div>
                    )}
                  </td>
                  <td className="gl-muted" style={{ fontSize: 12 }}>{row.category}</td>
                  <td className="gl-mono" style={{ fontSize: 12 }}>{row.language}</td>
                  <td>
                    <Status value={row.status} />
                    {row.meta_status && row.meta_status !== String(row.status).toUpperCase() && (
                      <div className="gl-muted" style={{ fontSize: 10, marginTop: 2 }}>Meta: {row.meta_status}</div>
                    )}
                  </td>
                  <td onClick={(event) => event.stopPropagation()}>
                    <div className="gl-row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                      {(row.status === 'submitted' || row.status === 'pending') && (
                        <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => syncStatus(row)} disabled={busy} title="Ask Meta for the verdict">
                          <RefreshCw size={13} />
                        </button>
                      )}
                      {row.status === 'rejected' && (
                        <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => duplicate(row)} disabled={busy} title="Fix and resubmit as a new draft">
                          <Copy size={13} />
                        </button>
                      )}
                      <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => startEdit(row)} aria-label={`Edit ${row.name}`}><Pencil size={13} /></button>
                      <button
                        type="button"
                        className="gl-btn gl-btn-ghost gl-btn-sm"
                        onClick={() => remove(row, row.meta_status === 'APPROVED' && !window.confirm('Also delete it at Meta? That cannot be undone.'))}
                        aria-label={`Delete ${row.name}`}
                      >
                        <Trash2 size={13} style={{ color: 'var(--gl-error)' }} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Pane>
  );
};

// ── Campaigns ───────────────────────────────────────────────────────────────

const emptyCampaign = { name: '', template_id: '', audience_tag: '', scheduled_at: '' };

/**
 * `scheduled_at` arrives as a UTC ISO string. A datetime-local input speaks wall
 * time, so slicing the ISO would show (and then re-save) the schedule shifted by
 * the browser's offset — every edit would move the send earlier.
 */
const toLocalInput = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (part) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/**
 * The list answers with the campaign's own columns; the detail read answers
 * with the same numbers under the names this screen reads. One reader for both,
 * so the bar in the table and the bar in the panel cannot disagree.
 */
const campaignNumbers = (row) => {
  const total = Number(row?.total ?? row?.recipients ?? 0);
  const sent = Number(row?.sent || 0);
  const delivered = Number(row?.delivered || 0);
  const failed = Number(row?.failed || 0);
  const skipped = Number(row?.skipped || 0);
  const read = Number(row?.read ?? row?.read_count ?? 0);
  const queued = Number(row?.queued || 0);
  const done = sent + failed + skipped;
  return {
    total, sent, delivered, failed, skipped, read, queued, done,
    pct: total ? Math.min(100, Math.round((done / total) * 100)) : 0,
  };
};

/** An estimate rounded to whole rupees: a paisa-exact guess is still a guess. */
const rupees = (value) => `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

const ProgressBar = ({ row }) => {
  const n = campaignNumbers(row);
  if (!n.total) return <span className="gl-muted" style={{ fontSize: 12 }}>Not queued</span>;

  const tone = n.failed && !n.sent
    ? 'var(--gl-error)'
    : n.done >= n.total ? 'var(--gl-success)' : 'var(--gl-accent)';

  return (
    <div style={{ minWidth: 140 }}>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={n.pct}
        aria-label={`${n.done} of ${n.total} processed`}
        style={{ height: 6, borderRadius: 'var(--gl-r-pill)', background: 'var(--gl-line)', overflow: 'hidden' }}
      >
        <div style={{ width: `${n.pct}%`, height: '100%', background: tone, transition: 'width var(--gl-normal) var(--gl-ease)' }} />
      </div>
      <div className="gl-muted" style={{ fontSize: 11, marginTop: 4 }}>
        {n.done}/{n.total} · {n.delivered} delivered{n.read ? ` · ${n.read} read` : ''}
      </div>
    </div>
  );
};

const RECIPIENT_FILTERS = [
  { value: '', label: 'All' },
  { value: 'failed', label: 'Failed' },
  { value: 'queued', label: 'Waiting' },
  { value: 'sent', label: 'Sent' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'read', label: 'Read' },
  { value: 'skipped', label: 'Skipped' },
];

/**
 * Who got what, and why the rest did not. The row list is the reason the
 * campaign engine exists: before it, a half-failed run could only report a
 * number, never a name.
 */
const CampaignDetail = ({ id, onClose }) => {
  const [filter, setFilter] = useState('');
  const detail = useLoader(() => whatsappAutomationAPI.campaigns.get(id), []);
  const people = useLoader(() => whatsappAutomationAPI.campaigns.recipients(id, filter), [filter]);

  const campaign = detail.data;
  const numbers = campaignNumbers(campaign || {});
  const recipients = people.data?.rows || [];
  const sending = campaign?.status === 'sending';

  // Same rhythm as the table: ask again while the runner is working.
  useEffect(() => {
    if (!sending) return undefined;
    const timer = setInterval(() => {
      detail.reload(true);
      people.reload(true);
    }, 3000);
    return () => clearInterval(timer);
  }, [sending, detail.reload, people.reload]);

  const stats = [
    ['Total', numbers.total, false],
    ['Waiting', numbers.queued, false],
    ['Sent', numbers.sent, false],
    ['Delivered', numbers.delivered, false],
    ['Read', numbers.read, false],
    ['Failed', numbers.failed, true],
  ];
  // Only priced when the operator has set a rate; otherwise there is no number.
  if (campaign?.spend != null) stats.push(['Est. spend', rupees(campaign.spend), false]);

  return (
    <div className="gl-panel">
      <div className="gl-panel-head">
        <div>
          <span className="gl-eyebrow">Recipients · {campaign?.template_name || 'campaign'}</span>
          <h4 className="gl-h3" style={{ fontSize: 15 }}>{campaign?.name || 'Campaign'}</h4>
        </div>
        <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={onClose}><X size={14} /> Close</button>
      </div>

      {(detail.error || people.error) && (
        <p className="gl-help" style={{ color: 'var(--gl-error)' }}>{detail.error || people.error}</p>
      )}

      <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))' }}>
        {stats.map(([label, value, alarm]) => (
          <div key={label}>
            <span className="gl-eyebrow">{label}</span>
            <div style={{ fontSize: 20, fontWeight: 800, color: alarm && value ? 'var(--gl-error)' : 'var(--gl-ink-strong)' }}>{value}</div>
          </div>
        ))}
      </div>

      <ProgressBar row={campaign || {}} />

      {campaign?.last_error ? (
        <p className="gl-help" style={{ color: 'var(--gl-error)' }}>{campaign.last_error}</p>
      ) : null}

      <div className="gl-row" style={{ gap: 6, flexWrap: 'wrap' }}>
        {RECIPIENT_FILTERS.map((option) => (
          <button
            key={option.value || 'all'}
            type="button"
            className={`gl-btn gl-btn-sm ${filter === option.value ? 'gl-btn-primary' : 'gl-btn-ghost'}`}
            onClick={() => setFilter(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>

      {people.loading && !recipients.length ? <Loading /> : recipients.length === 0 ? (
        <Empty icon={Users} title="Nobody in this group" body="Nothing has been queued yet, or nothing matches this filter." />
      ) : (
        <div className="gl-table-wrap">
          <table className="gl-table">
            <thead>
              <tr>
                <th>Contact</th>
                <th>Status</th>
                <th>Detail</th>
                <th>Last change</th>
              </tr>
            </thead>
            <tbody>
              {recipients.map((row) => (
                <tr key={row._id}>
                  <td>
                    <div style={{ fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{row.name || 'Unnamed'}</div>
                    <div className="gl-muted" style={{ fontSize: 11 }}>{prettyPhone(row.phone)}</div>
                  </td>
                  <td><Status value={row.status} /></td>
                  <td className="gl-muted" style={{ fontSize: 12 }}>
                    {row.error || (row.sent_at ? `Sent ${when(row.sent_at)}` : '—')}
                  </td>
                  <td className="gl-muted" style={{ fontSize: 11 }}>{timeAgo(row.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};


export const CampaignsPane = ({ templates, connected }) => {
  const { data, loading, error, reload } = useLoader(() => whatsappAutomationAPI.campaigns.list());
  const settings = useLoader(() => whatsappAutomationAPI.getSettings());
  const { busy, flash, setFlash, run } = useAction();
  const [draft, setDraft] = useState(null);
  const [confirmSend, setConfirmSend] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [rate, setRate] = useState('');

  const rows = data || [];
  const approved = (templates || []).filter((row) => row.status === 'approved');
  const selectable = approved.length ? approved : (templates || []);
  const sendingCount = rows.filter((row) => row.status === 'sending').length;
  const scheduledCount = rows.filter((row) => row.status === 'scheduled').length;
  // A parked campaign is read in seconds; an idle list does not need a tick.
  const now = useNow(scheduledCount ? 1000 : 60000);
  const savedRate = String(settings.data?.cost_per_message ?? '');

  useEffect(() => {
    if (settings.data) setRate(savedRate);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.data]);

  /**
   * The run happens in the server, not in this tab, so the counters move whether
   * or not this screen is open. While anything is sending, ask again: slowly
   * enough to stay quiet, often enough to look alive.
   */
  useEffect(() => {
    if (!sendingCount) return undefined;
    const timer = setInterval(() => reload(true), 3000);
    return () => clearInterval(timer);
  }, [sendingCount, reload]);

  const startNew = () => setDraft({ ...emptyCampaign, template_id: selectable[0]?._id || '' });
  const startEdit = (row) => setDraft({
    id: row._id,
    name: row.name || '',
    template_id: row.template_id || '',
    audience_tag: row.audience_tag || '',
    scheduled_at: toLocalInput(row.scheduled_at),
  });

  const save = async () => {
    if (!draft.name.trim()) { setFlash({ tone: 'bad', text: 'Give the campaign a name' }); return; }
    const payload = {
      name: draft.name.trim(),
      template_id: draft.template_id || null,
      audience_tag: draft.audience_tag.trim(),
      scheduled_at: draft.scheduled_at ? new Date(draft.scheduled_at).toISOString() : null,
    };
    const result = await run(
      () => (draft.id ? whatsappAutomationAPI.campaigns.update(draft.id, payload) : whatsappAutomationAPI.campaigns.create(payload)),
      draft.id ? 'Campaign updated' : 'Campaign created',
    );
    if (result) { setDraft(null); reload(true); }
  };

  /**
   * Preview, then queue. The preview is what makes the confirm honest: it says
   * how many contacts the tag selects and whether the template is in a state
   * Meta will accept, before anything is written.
   */
  const send = async (row) => {
    setConfirmSend(null);

    const check = await run(() => whatsappAutomationAPI.campaigns.preview(row._id));
    const info = check?.data;
    if (!info) return;

    if (!info.audience && !info.already_queued) {
      setFlash({
        tone: 'bad',
        text: `No contact matches ${row.audience_tag ? `the tag "${row.audience_tag}"` : 'this audience'}`,
      });
      return;
    }

    const answer = await run(() => whatsappAutomationAPI.campaigns.send(row._id));
    if (!answer) return;

    setFlash({
      tone: info.warning ? 'bad' : 'ok',
      text: info.warning ? `${answer.message} — ${info.warning}` : (answer.message || 'Queued'),
    });
    reload(true);
  };

  const cancel = async (row) => {
    const answer = await run(() => whatsappAutomationAPI.campaigns.cancel(row._id));
    if (answer) {
      setFlash({ tone: 'ok', text: answer.message || 'Campaign stopped' });
      reload(true);
    }
  };

  /** The only per-campaign setting: what one accepted conversation costs. */
  const saveRate = async () => {
    const value = Number(rate === '' ? 0 : rate);
    if (!Number.isFinite(value) || value < 0) {
      setFlash({ tone: 'bad', text: 'Cost per conversation must be zero or more' });
      return;
    }
    const answer = await run(() => whatsappAutomationAPI.updateSettings({ cost_per_message: value }), 'Cost per conversation saved');
    if (answer) {
      await settings.reload(true);
      reload(true);
    }
  };

  const retry = async (row) => {
    const answer = await run(() => whatsappAutomationAPI.campaigns.retry(row._id));
    if (answer) {
      setFlash({ tone: 'ok', text: answer.message || 'Retrying' });
      reload(true);
    }
  };

  const remove = (row) => run(async () => {
    await whatsappAutomationAPI.campaigns.remove(row._id);
    await reload(true);
  }, 'Campaign deleted');

  return (
    <Pane
      eyebrow="Outbound"
      title="Campaigns"
      description="Send one approved template to a group of contacts. The send is queued and drained in the background, so you can watch it land — and stop it — without holding this screen open."
      actions={<button type="button" className="gl-btn gl-btn-primary" onClick={startNew}><Plus size={15} /> New campaign</button>}
    >
      <Flash flash={flash} onDismiss={() => setFlash(null)} />

      <div className="gl-row" style={{ gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <Field label="Cost per conversation (₹)" help="Used only to price a campaign before it is sent. Zero hides the estimate.">
          <input
            className={INPUT}
            type="number"
            min="0"
            step="0.01"
            style={{ maxWidth: 160 }}
            value={rate}
            onChange={(e) => setRate(e.target.value)}
          />
        </Field>
        <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={saveRate} disabled={busy || rate === savedRate}>
          <Busy busy={busy} /> Save rate
        </button>
      </div>

      {!connected && (
        <p className="gl-help" style={{ color: '#b45309' }}>
          WhatsApp is not connected — campaigns can be prepared now and sent after the number is verified.
        </p>
      )}

      {draft && (
        <div className="gl-panel">
          <div className="gl-panel-head">
            <div>
              <span className="gl-eyebrow">{draft.id ? 'Editing' : 'New campaign'}</span>
              <h4 className="gl-h3" style={{ fontSize: 15 }}>{draft.name || 'Untitled campaign'}</h4>
            </div>
            <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => setDraft(null)}><X size={14} /> Close</button>
          </div>

          <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            <Field label="Campaign name">
              <input className={INPUT} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Diwali offer" />
            </Field>
            <Field label="Template" help={selectable.length ? undefined : 'Save a template first.'}>
              <select className={SELECT} value={draft.template_id} onChange={(e) => setDraft({ ...draft, template_id: e.target.value })}>
                <option value="">— none —</option>
                {selectable.map((row) => (
                  <option key={row._id} value={row._id}>{row.name} · {row.status}</option>
                ))}
              </select>
            </Field>
            <Field label="Audience tag" help="Leave blank to reach every saved contact.">
              <input className={INPUT} value={draft.audience_tag} onChange={(e) => setDraft({ ...draft, audience_tag: e.target.value })} placeholder="vip" />
            </Field>
            <Field label="Schedule (optional)">
              <input className={INPUT} type="datetime-local" value={draft.scheduled_at} onChange={(e) => setDraft({ ...draft, scheduled_at: e.target.value })} />
            </Field>
          </div>

          <div className="gl-row" style={{ gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" className="gl-btn gl-btn-secondary" onClick={() => setDraft(null)}>Cancel</button>
            <button type="button" className="gl-btn gl-btn-primary" onClick={save} disabled={busy}><Busy busy={busy} /> Save campaign</button>
          </div>
        </div>
      )}

      {openId && <CampaignDetail id={openId} onClose={() => setOpenId(null)} />}

      {loading && !rows.length ? <Loading /> : error ? (
        <Empty icon={Megaphone} title="Could not load campaigns" body={error} />
      ) : rows.length === 0 && !draft ? (
        <Empty
          icon={Megaphone}
          title="No campaigns yet"
          body="Create one, attach a template and send it to your contact list."
          action={<button type="button" className="gl-btn gl-btn-primary gl-btn-sm" onClick={startNew}><Plus size={14} /> New campaign</button>}
        />
      ) : (
        <div className="gl-table-wrap">
          <table className="gl-table">
            <thead>
              <tr>
                <th>Campaign</th>
                <th>Template</th>
                <th>Progress</th>
                <th className="is-num">Spend</th>
                <th className="is-num">Failed</th>
                <th>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row._id}>
                  <td>
                    <div style={{ fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{row.name}</div>
                    <div className="gl-muted" style={{ fontSize: 11, marginTop: 2 }}>
                      {row.audience_tag ? `Tag: ${row.audience_tag}` : 'All contacts'} · {timeAgo(row.created_at)}
                      {row.status === 'scheduled' && row.scheduled_at
                        ? ` · sends in ${countdown(new Date(row.scheduled_at).getTime() - now)}`
                        : ''}
                    </div>
                  </td>
                  <td className="gl-muted" style={{ fontSize: 12 }}>{row.template_name || '—'}</td>
                  <td><ProgressBar row={row} /></td>
                  <td
                    className="is-num gl-muted"
                    style={{ fontSize: 12 }}
                    title={row.spend == null ? 'Set a cost per conversation to price this campaign' : `${rupees(row.cost_per_message)} × ${row.recipients || 0} contacts`}
                  >
                    {row.spend == null ? '—' : rupees(row.spend)}
                  </td>
                  <td className="is-num" style={{ color: row.failed ? 'var(--gl-error)' : undefined }}>{row.failed}</td>
                  <td>
                    <Status value={row.status} />
                    {row.status === 'scheduled' && row.scheduled_at && (
                      <div className="gl-muted" style={{ fontSize: 11, marginTop: 2 }}>{when(row.scheduled_at)}</div>
                    )}
                  </td>
                  <td>
                    <div className="gl-row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                      {confirmSend === row._id ? (
                        <>
                          <button type="button" className="gl-btn gl-btn-primary gl-btn-sm" onClick={() => send(row)} disabled={busy}>
                            <Busy busy={busy} /> Confirm
                          </button>
                          <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => setConfirmSend(null)}>No</button>
                        </>
                      ) : row.status === 'sending' || row.status === 'scheduled' ? (
                        <button
                          type="button"
                          className="gl-btn gl-btn-ghost gl-btn-sm"
                          onClick={() => cancel(row)}
                          disabled={busy}
                          title={row.status === 'scheduled' ? 'Take this campaign off the schedule' : 'Stop this campaign'}
                        >
                          <X size={13} /> {row.status === 'scheduled' ? 'Unschedule' : 'Stop'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="gl-btn gl-btn-ghost gl-btn-sm"
                          onClick={() => setConfirmSend(row._id)}
                          disabled={!row.template_id}
                          title={row.template_id ? 'Queue this campaign now' : 'Attach a template first'}
                        >
                          <Send size={13} /> Send
                        </button>
                      )}
                      {row.status !== 'sending' && (row.failed || 0) > 0 && (
                        <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => retry(row)} disabled={busy} title="Retry the failed recipients" aria-label={`Retry the failed recipients of ${row.name}`}>
                          <RefreshCw size={13} />
                        </button>
                      )}
                      <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => setOpenId(row._id)} title="Who received this" aria-label={`Who received ${row.name}`}>
                        <Users size={13} />
                      </button>
                      <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => startEdit(row)} disabled={row.status === 'sending'} aria-label={`Edit ${row.name}`}><Pencil size={13} /></button>
                      <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => remove(row)} aria-label={`Delete ${row.name}`}><Trash2 size={13} style={{ color: 'var(--gl-error)' }} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Pane>
  );
};

// ── Chat bots ───────────────────────────────────────────────────────────────

const emptyBot = { name: '', trigger_type: 'keyword', keyword: '', reply: '', enabled: true };

const TRIGGERS = [
  { value: 'keyword', label: 'Keyword match' },
  { value: 'any', label: 'Any message (fallback)' },
  { value: 'new_contact', label: 'First message from a new contact' },
];

export const ChatBotsPane = () => {
  const { data, loading, error, reload } = useLoader(() => whatsappAutomationAPI.bots.list());
  const { busy, flash, setFlash, run } = useAction();
  const [draft, setDraft] = useState(null);

  const rows = data || [];
  const enabledCount = useMemo(() => rows.filter((row) => row.enabled).length, [rows]);

  const startNew = () => setDraft({ ...emptyBot });
  const startEdit = (row) => setDraft({ ...emptyBot, ...row, id: row._id });

  const save = async () => {
    if (!draft.name.trim() || !draft.reply.trim()) {
      setFlash({ tone: 'bad', text: 'A bot needs a name and a reply' });
      return;
    }
    const payload = {
      name: draft.name.trim(),
      trigger_type: draft.trigger_type,
      keyword: draft.keyword.trim(),
      reply: draft.reply,
      enabled: Boolean(draft.enabled),
    };
    const result = await run(
      () => (draft.id ? whatsappAutomationAPI.bots.update(draft.id, payload) : whatsappAutomationAPI.bots.create(payload)),
      draft.id ? 'Bot updated' : 'Bot created',
    );
    if (result) { setDraft(null); reload(true); }
  };

  const toggle = (row) => run(async () => {
    await whatsappAutomationAPI.bots.update(row._id, { enabled: !row.enabled });
    await reload(true);
  });

  const remove = (row) => run(async () => {
    await whatsappAutomationAPI.bots.remove(row._id);
    await reload(true);
  }, 'Bot deleted');

  return (
    <Pane
      eyebrow="Replies"
      title="Chat bots"
      description="Deterministic replies that run before the AI assistant. A keyword bot answers whenever the message contains its keyword."
      actions={<button type="button" className="gl-btn gl-btn-primary" onClick={startNew}><Plus size={15} /> New bot</button>}
    >
      <Flash flash={flash} onDismiss={() => setFlash(null)} />

      <p className="gl-help">{enabledCount} of {rows.length} bots active. Bots only fire while auto-reply is on and WhatsApp is connected.</p>

      {draft && (
        <div className="gl-panel">
          <div className="gl-panel-head">
            <div>
              <span className="gl-eyebrow">{draft.id ? 'Editing' : 'New bot'}</span>
              <h4 className="gl-h3" style={{ fontSize: 15 }}>{draft.name || 'Untitled bot'}</h4>
            </div>
            <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => setDraft(null)}><X size={14} /> Close</button>
          </div>

          <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            <Field label="Bot name">
              <input className={INPUT} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Opening hours" />
            </Field>
            <Field label="When">
              <select className={SELECT} value={draft.trigger_type} onChange={(e) => setDraft({ ...draft, trigger_type: e.target.value })}>
                {TRIGGERS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </Field>
            {draft.trigger_type === 'keyword' && (
              <Field label="Keyword" help="Matched case-insensitively anywhere in the message.">
                <input className={INPUT} value={draft.keyword} onChange={(e) => setDraft({ ...draft, keyword: e.target.value })} placeholder="timing" />
              </Field>
            )}
          </div>

          <Field label="Reply">
            <textarea className={TEXTAREA} rows={3} value={draft.reply} onChange={(e) => setDraft({ ...draft, reply: e.target.value })} placeholder="We are open 11:00 to 23:00 every day." />
          </Field>

          <Toggle
            checked={Boolean(draft.enabled)}
            onChange={(next) => setDraft({ ...draft, enabled: next })}
            label="Bot is active"
            help="Turn off to keep the reply without firing it."
          />

          <div className="gl-row" style={{ gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" className="gl-btn gl-btn-secondary" onClick={() => setDraft(null)}>Cancel</button>
            <button type="button" className="gl-btn gl-btn-primary" onClick={save} disabled={busy}><Busy busy={busy} /> Save bot</button>
          </div>
        </div>
      )}

      {loading && !rows.length ? <Loading /> : error ? (
        <Empty icon={Bot} title="Could not load bots" body={error} />
      ) : rows.length === 0 && !draft ? (
        <Empty
          icon={Bot}
          title="No chat bots yet"
          body="A keyword bot is the cheapest way to answer “what are your timings?” instantly."
          action={<button type="button" className="gl-btn gl-btn-primary gl-btn-sm" onClick={startNew}><Plus size={14} /> New bot</button>}
        />
      ) : (
        <div className="gl-stack" style={{ gap: 8 }}>
          {rows.map((row) => (
            <div key={row._id} className="gl-card" style={{ padding: 14 }}>
              <div className="gl-row" style={{ justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
                <div style={{ minWidth: 0 }}>
                  <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 800, color: 'var(--gl-ink-strong)', fontSize: 14 }}>{row.name}</span>
                    <Status value={row.enabled ? 'active' : 'closed'} />
                    {row.trigger_type === 'keyword' && row.keyword && (
                      <span className="gl-badge gl-badge--info">“{row.keyword}”</span>
                    )}
                    {row.trigger_type !== 'keyword' && (
                      <span className="gl-badge gl-badge--neutral">{TRIGGERS.find((t) => t.value === row.trigger_type)?.label || row.trigger_type}</span>
                    )}
                  </div>
                  <p className="gl-muted" style={{ fontSize: 12.5, marginTop: 6, whiteSpace: 'pre-wrap' }}>{row.reply}</p>
                  <p className="gl-muted" style={{ fontSize: 11, marginTop: 6 }}>
                    <Users size={11} style={{ display: 'inline', marginRight: 4 }} />
                    {row.hits} {row.hits === 1 ? 'reply' : 'replies'} sent
                  </p>
                </div>
                <div className="gl-row" style={{ gap: 4, flexShrink: 0 }}>
                  <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => toggle(row)}>
                    {row.enabled ? 'Pause' : 'Activate'}
                  </button>
                  <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => startEdit(row)} aria-label={`Edit ${row.name}`}><Pencil size={13} /></button>
                  <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => remove(row)} aria-label={`Delete ${row.name}`}><Trash2 size={13} style={{ color: 'var(--gl-error)' }} /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Pane>
  );
};
