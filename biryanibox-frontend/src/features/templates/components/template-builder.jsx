// The builder.
//
// It is one form because Meta takes one submission: name, category, language,
// content, examples and buttons arrive together, and a template is either
// created or not. Client validation mirrors the API's rules so the counters
// turn red as you type, but the API stays the judge — its refusal is rendered
// verbatim, because it is the only text that explains a Meta rejection.
//
// Given an `editing` seed it is the same form for an existing template: the
// content starts filled in, and the three things Meta fixes at creation are
// shown as facts rather than fields.
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, ImageIcon, LoaderCircle, Save, Send, TriangleAlert } from 'lucide-react';

import { createTemplate, updateTemplate, uploadTemplateMedia } from '../api';
import { draftOf } from '../edit-draft';
import { variablesOf } from '../format';
import { IMAGE_LIMITS, LIMITS, problemsIn } from '../rules';
import { ButtonList } from './button-list';
import { ExampleFields } from './example-fields';
import { LanguageSelect } from './language-select';
import { TemplatePreview } from './template-preview';

const CATEGORIES = [
  {
    value: 'MARKETING',
    label: 'Marketing',
    hint: 'Offers, launches and re-engagement. Meta reads these strictly for promotional wording.',
  },
  {
    value: 'UTILITY',
    label: 'Utility',
    hint: 'Order updates, receipts and reminders — messages tied to something the customer did.',
  },
  {
    value: 'AUTHENTICATION',
    label: 'Authentication',
    hint: 'Passcodes. Meta fixes the wording, so build these in WhatsApp Manager; a custom body is usually rejected.',
  },
];

const FORMATS = [
  {
    value: 'POSITIONAL',
    label: 'Positional',
    hint: '{{1}}, {{2}} — filled in order.',
    sample: '{{1}}',
  },
  {
    value: 'NAMED',
    label: 'Named',
    hint: '{{first_name}} — mapped by name.',
    sample: '{{first_name}}',
  },
];

/**
 * The header kinds Meta documents. Video and document are listed rather than
 * omitted so the choice is visibly coming, not silently missing.
 */
const HEADER_KINDS = [
  { value: 'TEXT', label: 'Text' },
  { value: 'IMAGE', label: 'Image' },
  { value: 'VIDEO', label: 'Video' },
  { value: 'DOCUMENT', label: 'Document' },
];

const INITIAL = {
  name: '',
  // No category: Meta files, prices and reviews each one differently, so a
  // pre-checked tile would be this screen deciding that for the customer.
  category: '',
  language: 'en_US',
  parameterFormat: 'POSITIONAL',
  headerFormat: 'TEXT',
  header: '',
  mediaPath: '',
  body: '',
  footer: '',
  examples: {},
};

const TILE = {
  display: 'block',
  cursor: 'pointer',
  borderRadius: 'var(--gl-r-md)',
  border: '1px solid var(--gl-line)',
  background: 'var(--gl-surface)',
  padding: 12,
};

const TILE_ON = {
  ...TILE,
  borderColor: 'var(--gl-accent-line)',
  background: 'var(--gl-accent-soft)',
};

const HIDDEN_INPUT = { position: 'absolute', opacity: 0, width: 1, height: 1, pointerEvents: 'none' };

/**
 * The image on screen: a file just chosen, or the sample an existing template
 * already stores. The second has no measured size — the number lives on the
 * row, not in this screen, and fetching it would be a request for a caption.
 */
export function TemplateBuilder({ editing, onCancelled, onFinished, notify }) {
  // The seed is read once, when the form mounts: from then on this screen owns
  // the state, and the row it came from only supplies what Meta fixed.
  const [values, setValues] = useState(() => (editing ? draftOf(editing.facts).values : INITIAL));
  const [buttons, setButtons] = useState(() => (editing ? draftOf(editing.facts).buttons : []));
  const [problems, setProblems] = useState([]);
  const [refusal, setRefusal] = useState(null);
  const [pending, setPending] = useState(false);
  const [sample, setSample] = useState(() =>
    editing?.imageUrl ? { previewUrl: editing.imageUrl, size: null, width: null, height: null } : null,
  );
  const [uploading, setUploading] = useState(false);
  const [imageProblem, setImageProblem] = useState(null);
  const [dragging, setDragging] = useState(false);
  const problemsRef = useRef(null);
  const fileRef = useRef(null);

  // The card only exists after the refusal renders, so it is scrolled to from
  // an effect rather than from the handler that produced it.
  useEffect(() => {
    if (problems.length === 0 && !refusal) return;

    problemsRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [problems, refusal]);

  const tokens = variablesOf(values.header, values.body);
  const headerTokens = variablesOf(values.header);
  const format = FORMATS.find((entry) => entry.value === values.parameterFormat) ?? FORMATS[0];

  // Meta keys a template on name + language and will not switch its parameter
  // format after creation, so an edit shows those three as facts, not fields.
  const fenced = editing !== undefined;
  // An approved template's category is the one change Meta refuses outright.
  const categoryLocked = editing?.facts.status === 'APPROVED';

  function update(key, value) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function setExample(token, value) {
    setValues((current) => ({
      ...current,
      examples: { ...current.examples, [token]: value },
    }));
  }

  /**
   * Sends the chosen file to our own bucket first, and only then to the form.
   * The template itself is created on submit — the file has to exist before
   * Meta can be handed a copy of it.
   */
  async function chooseImage(file) {
    if (!file) return;

    if (!IMAGE_LIMITS.mimes.includes(file.type)) {
      setImageProblem('Use a JPEG, PNG or static WebP image.');
      return;
    }

    if (file.size > IMAGE_LIMITS.maxBytes) {
      setImageProblem('Images are limited to 5 MB.');
      return;
    }

    setImageProblem(null);
    setUploading(true);

    try {
      const uploaded = await uploadTemplateMedia(file, values.name);

      setSample(uploaded);
      update('mediaPath', uploaded.path);
    } catch (error) {
      setImageProblem(error?.message || 'The image could not be uploaded. Try again.');
    } finally {
      setUploading(false);
    }
  }

  async function submit(event) {
    event.preventDefault();

    const found = problemsIn(values, buttons);

    // The empty-category arm duplicates `problemsIn` for the type only: it lets
    // `payloadOf` see a chosen category, which is what Meta requires.
    if (found.length > 0 || !values.category) {
      setProblems(found);
      setRefusal(null);

      return;
    }

    setProblems([]);
    setRefusal(null);
    setPending(true);

    try {
      // The guard above narrowed `values.category`; rebuilding the object is
      // what carries that narrowing into `payloadOf`, which requires one.
      const draft = payloadOf({ ...values, category: values.category }, buttons);

      if (editing) {
        const saved = await updateTemplate(editing.facts.id, contentOf(draft));

        notify?.({
          tone: 'ok',
          text: `Changes sent to Meta. ${saved.name} goes back to Meta for review. This screen follows its status, so the change is visible as soon as Meta answers.`,
        });

        onFinished?.(saved);
      } else {
        const created = await createTemplate(draft);

        notify?.({
          tone: 'ok',
          text: `Sent to Meta. ${created.name} is in review. Meta answers with a status update, which this list follows automatically.`,
        });

        onFinished?.(created);
      }
    } catch (error) {
      // A refusal is rendered verbatim: Meta's sentence is the only text that
      // explains why the content was rejected.
      const unchanged = editing ? 'The template was not changed' : 'The template was not created';

      setRefusal({
        title:
          error?.code === 'TEMPLATE_INVALID'
            ? 'The draft was refused'
            : error?.code === 'META_REFUSED'
              ? 'Meta refused the template'
              : unchanged,
        detail: error?.message || 'Something interrupted the request. Try again.',
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]" noValidate onSubmit={submit}>
      <div className="min-w-0 space-y-5">
        {problems.length > 0 || refusal ? (
          <div
            ref={problemsRef}
            role="alert"
            style={{
              borderRadius: 'var(--gl-r-lg)',
              border: '1px solid rgba(220,38,38,0.35)',
              background: 'var(--gl-error-soft)',
              padding: 16,
            }}
          >
            <h2
              style={{
                margin: 0,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 13.5,
                fontWeight: 600,
                color: 'var(--gl-ink-strong)',
              }}
            >
              <TriangleAlert size={16} aria-hidden="true" style={{ color: 'var(--gl-error)' }} />
              {refusal ? refusal.title : 'Fix these before submitting'}
            </h2>

            {refusal ? (
              <p style={{ margin: '6px 0 0', fontSize: 13, lineHeight: 1.6, color: 'var(--gl-ink)' }}>
                {refusal.detail}
              </p>
            ) : null}

            {problems.length > 0 ? (
              <ul style={{ margin: '6px 0 0', paddingLeft: 20, fontSize: 13, lineHeight: 1.6, color: 'var(--gl-ink)' }}>
                {problems.map((problem) => (
                  <li key={problem} style={{ marginTop: 4 }}>
                    {problem}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        <Section description="How Meta files the template, and how code will refer to it." step={1} title="Details">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
                <label htmlFor="template-name" className="gl-label" style={{ marginBottom: 0 }}>
                  Name
                </label>
                <Counter max={LIMITS.nameMax} value={values.name.trim().length} />
              </div>
              <input
                autoCapitalize="off"
                autoComplete="off"
                className="gl-input gl-mono"
                id="template-name"
                onChange={(event) =>
                  update('name', event.target.value.toLowerCase().replace(/[^a-z0-9_]+/g, '_'))
                }
                placeholder="order_update"
                readOnly={fenced}
                spellCheck={false}
                style={{
                  marginTop: 6,
                  height: 44,
                  background: fenced ? 'var(--gl-surface-sunken)' : 'var(--gl-surface)',
                  color: fenced ? 'var(--gl-ink-muted)' : 'var(--gl-ink)',
                }}
                type="text"
                value={values.name}
              />
              <p style={{ margin: '6px 0 0', fontSize: 12.5, lineHeight: 1.55, color: 'var(--gl-ink-muted)' }}>
                {fenced
                  ? 'Meta keys a template on its name and language, so neither can change after creation. A copy is a new template.'
                  : 'Lowercase letters, numbers and underscores. It is not unique: the same name may exist once per language.'}
              </p>
            </div>

            <div>
              <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--gl-ink)' }} id="template-category">
                Category
              </span>
              <div
                aria-labelledby="template-category"
                className="sm:grid-cols-3"
                role="radiogroup"
                style={{ marginTop: 6, display: 'grid', gap: 8 }}
              >
                {CATEGORIES.map((entry) => {
                  const active = values.category === entry.value;

                  return (
                    <label
                      key={entry.value}
                      className="focus-within:shadow-[var(--gl-focus)]"
                      style={{
                        ...(active ? TILE_ON : TILE),
                        cursor: categoryLocked ? 'not-allowed' : 'pointer',
                        opacity: categoryLocked ? 0.6 : 1,
                      }}
                    >
                      <input
                        checked={active}
                        disabled={categoryLocked}
                        name="template-category"
                        onChange={() => update('category', entry.value)}
                        style={HIDDEN_INPUT}
                        type="radio"
                        value={entry.value}
                      />
                      <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <span style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--gl-ink-strong)' }}>
                          {entry.label}
                        </span>
                        <span
                          style={{
                            display: 'grid',
                            placeItems: 'center',
                            width: 16,
                            height: 16,
                            flexShrink: 0,
                            borderRadius: '50%',
                            border: `1px solid ${active ? 'var(--gl-accent)' : 'var(--gl-line-strong)'}`,
                            background: active ? 'var(--gl-accent)' : 'transparent',
                            color: '#ffffff',
                          }}
                        >
                          {active ? <Check size={10} aria-hidden="true" /> : null}
                        </span>
                      </span>
                      <span
                        style={{
                          marginTop: 4,
                          display: 'block',
                          fontSize: 12,
                          lineHeight: 1.4,
                          color: 'var(--gl-ink-muted)',
                        }}
                      >
                        {entry.hint}
                      </span>
                    </label>
                  );
                })}
              </div>
              <p style={{ margin: '8px 0 0', fontSize: 12.5, lineHeight: 1.55, color: 'var(--gl-ink-muted)' }}>
                {categoryLocked
                  ? 'An approved template keeps its category — Meta refuses the change. A copy under another category is a new template.'
                  : 'Nothing is preselected: Meta prices and reviews by category, so the choice is yours to make.'}
              </p>
            </div>

            <div className="sm:grid-cols-2" style={{ display: 'grid', gap: 16 }}>
              <div>
                <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--gl-ink)' }}>Language</span>
                <LanguageSelect
                  disabled={fenced}
                  onChange={(code) => update('language', code)}
                  value={values.language}
                />
                <p style={{ margin: '6px 0 0', fontSize: 12.5, lineHeight: 1.55, color: 'var(--gl-ink-muted)' }}>
                  The language the text is written in. One template per language.
                </p>
              </div>

              <div>
                <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--gl-ink)' }} id="template-format">
                  Parameters
                </span>
                <div
                  aria-labelledby="template-format"
                  role="radiogroup"
                  style={{ marginTop: 6, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}
                >
                  {FORMATS.map((entry) => {
                    const active = values.parameterFormat === entry.value;

                    return (
                      <label
                        key={entry.value}
                        className="focus-within:shadow-[var(--gl-focus)]"
                        style={{
                          ...(active ? TILE_ON : TILE),
                          padding: '10px 12px',
                          cursor: fenced ? 'not-allowed' : 'pointer',
                          opacity: fenced ? 0.6 : 1,
                        }}
                      >
                        <input
                          checked={active}
                          disabled={fenced}
                          name="template-format"
                          onChange={() => update('parameterFormat', entry.value)}
                          style={HIDDEN_INPUT}
                          type="radio"
                          value={entry.value}
                        />
                        <span style={{ display: 'block', fontSize: 13.5, fontWeight: 500, color: 'var(--gl-ink-strong)' }}>
                          {entry.label}
                        </span>
                        <span
                          style={{
                            marginTop: 2,
                            display: 'block',
                            fontSize: 11.5,
                            lineHeight: 1.4,
                            color: 'var(--gl-ink-muted)',
                          }}
                        >
                          {entry.hint}
                        </span>
                      </label>
                    );
                  })}
                </div>
                {fenced ? (
                  <p style={{ margin: '6px 0 0', fontSize: 12.5, lineHeight: 1.55, color: 'var(--gl-ink-muted)' }}>
                    Meta cannot switch a template between named and positional parameters after it is created.
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </Section>

        <Section description="The body is the only required part. Header and footer are optional." step={2} title="Content">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--gl-ink)' }} id="template-header">
                Header
              </span>

              <div
                aria-labelledby="template-header"
                role="radiogroup"
                style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}
              >
                {HEADER_KINDS.map((kind) => {
                  const available = kind.value === 'TEXT' || kind.value === 'IMAGE';
                  const active = values.headerFormat === kind.value;

                  return (
                    <button
                      aria-checked={active}
                      disabled={!available}
                      key={kind.value}
                      onClick={() => {
                        if (kind.value === 'TEXT' || kind.value === 'IMAGE') {
                          update('headerFormat', kind.value);
                        }
                      }}
                      role="radio"
                      title={available ? undefined : 'Video and document headers are not supported yet.'}
                      type="button"
                      style={{
                        borderRadius: 'var(--gl-r-pill)',
                        border: `1px solid ${active ? 'var(--gl-accent-line)' : 'var(--gl-line)'}`,
                        background: active ? 'var(--gl-accent-soft)' : 'var(--gl-surface-sunken)',
                        color: active
                          ? 'var(--gl-accent-hover)'
                          : available
                            ? 'var(--gl-ink-muted)'
                            : 'var(--gl-ink-faint)',
                        padding: '4px 10px',
                        fontSize: 11.5,
                        fontWeight: 600,
                        fontFamily: 'inherit',
                        cursor: available ? 'pointer' : 'not-allowed',
                      }}
                    >
                      {kind.label}
                    </button>
                  );
                })}
              </div>

              {values.headerFormat === 'IMAGE' ? (
                // The two branches are keyed apart on purpose: without a key
                // React reuses the DOM node and the text input turns into the
                // file input in place, which reads as controlled → uncontrolled.
                <div key="header-image" style={{ marginTop: 12 }}>
                  {sample ? (
                    <div
                      style={{
                        overflow: 'hidden',
                        borderRadius: 'var(--gl-r-md)',
                        border: '1px solid var(--gl-line)',
                      }}
                    >
                      <img
                        alt="The header image for this template"
                        src={sample.previewUrl}
                        style={{
                          aspectRatio: '1.91 / 1',
                          width: '100%',
                          background: 'var(--gl-surface-sunken)',
                          objectFit: 'cover',
                          display: 'block',
                        }}
                      />
                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          borderTop: '1px solid var(--gl-line)',
                          padding: '8px 12px',
                        }}
                      >
                        <p style={{ margin: 0, fontSize: 12, color: 'var(--gl-ink-muted)' }}>
                          {sample.size !== null ? `${Math.max(1, Math.round(sample.size / 1024))} KB` : 'Stored sample'}
                          {sample.width && sample.height ? ` · ${sample.width}×${sample.height}` : ''}
                        </p>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <button
                            className="gl-btn gl-btn-ghost gl-btn-sm"
                            onClick={() => fileRef.current?.click()}
                            type="button"
                          >
                            Replace
                          </button>
                          <button
                            className="gl-btn gl-btn-ghost gl-btn-sm"
                            onClick={() => {
                              setSample(null);
                              update('mediaPath', '');
                              setImageProblem(null);
                            }}
                            type="button"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <button
                      disabled={uploading}
                      onClick={() => fileRef.current?.click()}
                      onDragLeave={() => setDragging(false)}
                      onDragOver={(event) => {
                        event.preventDefault();
                        setDragging(true);
                      }}
                      onDrop={(event) => {
                        event.preventDefault();
                        setDragging(false);
                        void chooseImage(event.dataTransfer.files?.[0]);
                      }}
                      type="button"
                      style={{
                        display: 'grid',
                        placeItems: 'center',
                        gap: 6,
                        width: '100%',
                        borderRadius: 'var(--gl-r-md)',
                        border: `1px dashed ${dragging ? 'var(--gl-accent)' : 'var(--gl-line-strong)'}`,
                        background: dragging ? 'var(--gl-accent-soft)' : 'var(--gl-surface-subtle)',
                        padding: '24px 16px',
                        textAlign: 'center',
                        fontFamily: 'inherit',
                        cursor: uploading ? 'progress' : 'pointer',
                      }}
                    >
                      {uploading ? (
                        <LoaderCircle size={16} className="animate-spin" aria-hidden="true" style={{ color: 'var(--gl-ink-muted)' }} />
                      ) : (
                        <ImageIcon size={16} aria-hidden="true" style={{ color: 'var(--gl-ink-muted)' }} />
                      )}
                      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--gl-ink-strong)' }}>
                        {uploading ? 'Uploading…' : 'Drop an image here, or browse'}
                      </span>
                      <span style={{ fontSize: 11.5, color: 'var(--gl-ink-muted)' }}>
                        JPEG, PNG or static WebP · up to 5 MB · 1.91:1 recommended
                      </span>
                    </button>
                  )}

                  <input
                    accept={IMAGE_LIMITS.mimes.join(',')}
                    className="sr-only"
                    onChange={(event) => void chooseImage(event.target.files?.[0])}
                    onClick={(event) => {
                      // Clearing on open, not after the change, is what lets the
                      // same file be chosen twice — and keeps React from seeing
                      // the value reset inside its own event handler.
                      event.currentTarget.value = '';
                    }}
                    ref={fileRef}
                    type="file"
                  />

                  {imageProblem ? (
                    <p
                      style={{
                        margin: '6px 0 0',
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 6,
                        fontSize: 12.5,
                        lineHeight: 1.4,
                        color: 'var(--gl-error)',
                      }}
                    >
                      <TriangleAlert size={14} aria-hidden="true" style={{ marginTop: 1, flexShrink: 0 }} />
                      {imageProblem}
                    </p>
                  ) : (
                    <p style={{ margin: '6px 0 0', fontSize: 12.5, lineHeight: 1.55, color: 'var(--gl-ink-muted)' }}>
                      Meta renders this above the body. The original stays in this workspace's private storage; Meta
                      receives a copy when you submit.
                    </p>
                  )}
                </div>
              ) : (
                <div key="header-text" style={{ marginTop: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
                    <label htmlFor="template-header-text" className="gl-label" style={{ marginBottom: 0 }}>
                      Header text
                    </label>
                    <Counter max={LIMITS.headerMax} value={values.header.trim().length} />
                  </div>
                  <input
                    autoComplete="off"
                    className="gl-input"
                    id="template-header-text"
                    onChange={(event) => update('header', event.target.value)}
                    placeholder="Order update"
                    style={{ marginTop: 6, height: 44 }}
                    type="text"
                    value={values.header}
                  />
                  <p style={{ margin: '6px 0 0', fontSize: 12.5, lineHeight: 1.55, color: 'var(--gl-ink-muted)' }}>
                    {headerTokens.length > 0
                      ? 'A header carries at most one variable.'
                      : `One line, ${LIMITS.headerMax} characters. A variable would look like ${format.sample}.`}
                  </p>
                </div>
              )}
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
                <label htmlFor="template-body" className="gl-label" style={{ marginBottom: 0 }}>
                  Body
                </label>
                <Counter max={LIMITS.bodyMax} value={values.body.trim().length} />
              </div>
              <textarea
                className="gl-textarea"
                id="template-body"
                onChange={(event) => update('body', event.target.value)}
                placeholder="Hi! Your order has shipped and arrives on Tuesday."
                rows={6}
                style={{ marginTop: 6, minHeight: 128, paddingTop: 10, lineHeight: 1.6 }}
                value={values.body}
              />
              <p style={{ margin: '6px 0 0', fontSize: 12.5, lineHeight: 1.55, color: 'var(--gl-ink-muted)' }}>
                Line breaks are kept. Personalise with <span className="gl-mono" style={{ color: 'var(--gl-ink)' }}>{format.sample}</span> — every
                variable needs an example below.
              </p>
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
                <label htmlFor="template-footer" className="gl-label" style={{ marginBottom: 0 }}>
                  Footer
                </label>
                <Counter max={LIMITS.footerMax} value={values.footer.trim().length} />
              </div>
              <input
                autoComplete="off"
                className="gl-input"
                id="template-footer"
                onChange={(event) => update('footer', event.target.value)}
                placeholder="Reply STOP to opt out"
                style={{ marginTop: 6, height: 44 }}
                type="text"
                value={values.footer}
              />
              <p style={{ margin: '6px 0 0', fontSize: 12.5, lineHeight: 1.55, color: 'var(--gl-ink-muted)' }}>
                Small grey line under the body. No variables here.
              </p>
            </div>
          </div>
        </Section>

        <Section
          description="Meta checks each variable against a real sample before it renders the message."
          step={3}
          title="Examples"
        >
          {tokens.length > 0 ? (
            <ExampleFields
              examples={values.examples}
              format={values.parameterFormat}
              onChange={setExample}
              tokens={tokens}
            />
          ) : (
            <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6, color: 'var(--gl-ink-muted)' }}>
              No variables yet. Add <span className="gl-mono" style={{ color: 'var(--gl-ink)' }}>{format.sample}</span> to the
              header or body and it appears here.
            </p>
          )}
        </Section>

        <Section description="A tap, a link, a call or a code. Optional, up to ten." step={4} title="Buttons">
          <ButtonList buttons={buttons} onChange={setButtons} />
        </Section>

        <div
          className="sm:flex-row sm:items-center sm:justify-between"
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            borderTop: '1px solid var(--gl-line)',
            paddingTop: 20,
          }}
        >
          <button className="gl-btn gl-btn-ghost" onClick={onCancelled} type="button">
            <ArrowLeft size={15} aria-hidden="true" />
            Cancel
          </button>

          <button className="gl-btn gl-btn-primary gl-btn-lg" disabled={pending} type="submit">
            {pending ? (
              <>
                <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
                {editing ? 'Saving at Meta…' : 'Sending to Meta…'}
              </>
            ) : editing ? (
              <>
                <Save size={16} aria-hidden="true" />
                Save changes
              </>
            ) : (
              <>
                <Send size={16} aria-hidden="true" />
                Submit for review
              </>
            )}
          </button>
        </div>
      </div>

      <aside className="min-w-0 lg:sticky lg:top-6 lg:self-start">
        <TemplatePreview
          body={values.body}
          buttons={buttons}
          examples={values.examples}
          footer={values.footer}
          header={values.header}
          headerFormat={values.headerFormat}
          imageUrl={sample?.previewUrl ?? null}
        />
      </aside>
    </form>
  );
}

/**
 * Strips what Meta should not receive: blank fields, and this screen's keys.
 *
 * The category is intersected with its chosen type because `submit` only calls
 * this once `problemsIn` has accepted the form, and an empty category never
 * survives that check.
 */
function payloadOf(values, buttons) {
  const examples = {};

  for (const token of variablesOf(values.headerFormat === 'IMAGE' ? '' : values.header, values.body)) {
    examples[token] = values.examples[token]?.trim() ?? '';
  }

  const clean = buttons.map((button) => {
    const next = { type: button.type };

    if (button.text?.trim()) next.text = button.text.trim();
    if (button.url?.trim()) next.url = button.url.trim();
    if (button.urlExample?.trim()) next.urlExample = button.urlExample.trim();
    if (button.phoneNumber?.trim()) next.phoneNumber = button.phoneNumber.trim();
    if (button.codeExample?.trim()) next.codeExample = button.codeExample.trim();

    return next;
  });

  // An image header and a text header are exclusive: Meta receives the stored
  // sample's path, or the words, never both.
  const header =
    values.headerFormat === 'IMAGE' ? {} : values.header.trim() ? { header: values.header.trim() } : {};
  const media = values.headerFormat === 'IMAGE' && values.mediaPath ? { mediaPath: values.mediaPath } : {};

  return {
    name: values.name.trim(),
    category: values.category,
    language: values.language,
    parameterFormat: values.parameterFormat,
    headerFormat: values.headerFormat,
    body: values.body.trim(),
    ...header,
    ...media,
    ...(values.footer.trim() ? { footer: values.footer.trim() } : {}),
    ...(clean.length > 0 ? { buttons: clean } : {}),
    ...(Object.keys(examples).length > 0 ? { examples } : {}),
  };
}

/**
 * Drops what Meta fixed at creation. Name and language are the template's
 * identity, so an edit sends the content half and the API fills the rest in
 * from the stored row — which is also what makes a rename impossible by
 * accident.
 */
function contentOf(draft) {
  // Listed field by field on purpose: a spread would carry the name and the
  // language along, and those are exactly what an edit may not send.
  return {
    category: draft.category,
    parameterFormat: draft.parameterFormat,
    headerFormat: draft.headerFormat,
    header: draft.header,
    mediaPath: draft.mediaPath,
    body: draft.body,
    footer: draft.footer,
    buttons: draft.buttons,
    examples: draft.examples,
  };
}

function Section({ step, title, description, children }) {
  return (
    <section
      style={{
        borderRadius: 'var(--gl-r-lg)',
        border: '1px solid var(--gl-line)',
        background: 'var(--gl-surface)',
        padding: 20,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
        <span
          style={{
            display: 'grid',
            placeItems: 'center',
            width: 24,
            height: 24,
            flexShrink: 0,
            borderRadius: '50%',
            background: 'var(--gl-surface-sunken)',
            fontSize: 11.5,
            fontWeight: 700,
            color: 'var(--gl-ink-muted)',
          }}
        >
          {step}
        </span>
        <div style={{ minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--gl-ink-strong)' }}>{title}</h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, lineHeight: 1.55, color: 'var(--gl-ink-muted)' }}>
            {description}
          </p>
        </div>
      </div>
      <div style={{ marginTop: 16 }}>{children}</div>
    </section>
  );
}

function Counter({ value, max }) {
  const over = value > max;

  return (
    <span
      style={{
        fontSize: 11.5,
        fontVariantNumeric: 'tabular-nums',
        fontWeight: over ? 600 : 400,
        color: over ? 'var(--gl-error)' : 'var(--gl-ink-faint)',
      }}
    >
      {value}/{max}
    </span>
  );
}
