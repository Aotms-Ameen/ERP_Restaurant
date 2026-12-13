// Automation → Chat bots.
//
// The bot is one authored document: a tree of cards, a list of keyword rules and
// a hand-off line. It is edited here as a draft and saved in one request, so a
// half-built menu never answers a customer — the preview shows what the saved
// version will look like, and nothing reaches WhatsApp until Save.
//
// The screen is read in two steps, the way the reference product reads it: who
// answers first (the AI Assistant), then what the bot offers (the menu). There
// is no greeting line between them — a new contact reads the entry card, or the
// assistant's own answer, and nothing says hello and then waits.
//
// The screen follows the same shape as the rest of the module: a header that
// owns the save, glass panels, and no modal — a card is edited in place and its
// preview sits beside it.
import { useEffect, useState } from 'react';
import { Bot, FileText, Plus, RefreshCw, RotateCcw, Save, Sparkles, Trash2 } from 'lucide-react';

import {
  Pane, Field, SELECT, TEXTAREA, Toggle, Empty, Loading, Flash, Busy, useLoader, useAction,
} from '../../components/whatsapp/ui';
import {
  fetchFlow, fetchLibrary, fetchSettings, saveFlow, saveAnswering, uploadMedia, removeMedia, readError,
} from './api';
import { fetchState, activate, deactivate } from '../ai-assistant/api';
import {
  emptyCard, normalizeFlow, cardLabel, withoutCard, reorderCards,
} from './model';
import { CardsPanel } from './components/cards-panel';
import { CardEditor } from './components/card-editor';
import { RulesPanel } from './components/rules-panel';
import { CardPreview } from './components/card-preview';
import { BotChat } from './components/bot-chat';

const load = () => Promise.all([
  fetchFlow(),
  // A workspace without object storage still has a working flow; the library is
  // simply empty, and an upload says why.
  fetchLibrary().catch(() => []),
  // Step 1 is the assistant, so this screen reads it: a bot that offers a menu
  // while nothing answers the words between the buttons is half a bot.
  fetchState().catch(() => null),
  // The master switch the reply path reads before this menu or the keyword
  // rules are consulted at all.
  fetchSettings().catch(() => null),
]).then(([state, library, assistant, settings]) => ({
  state,
  library,
  // `available: false` is the migration-not-run case, and the step says so
  // rather than pretending there is nothing to switch on.
  assistant: assistant || { available: false },
  answering: Boolean(settings?.auto_reply),
}));

export function ChatbotsPane({ onOpenAssistant }) {
  const { data, loading, error, reload } = useLoader(load);
  const { busy, flash, setFlash, run } = useAction();

  const [draft, setDraft] = useState(null);
  const [saved, setSaved] = useState('');
  const [stored, setStored] = useState(false);
  const [library, setLibrary] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [answering, setAnswering] = useState(false);
  const [assistant, setAssistant] = useState(null);
  const [assistantBusy, setAssistantBusy] = useState(false);

  // The draft is seeded once per read. Every later edit lives in `draft`, so a
  // silent reload never overwrites what is being typed.
  useEffect(() => {
    if (!data) return;

    const next = normalizeFlow(data.state?.flow);
    setDraft(next);
    setSaved(JSON.stringify(next));
    setStored(Boolean(data.state?.stored));
    setLibrary(Array.isArray(data.library) ? data.library : []);
    setAssistant(data.assistant || null);
    setAnswering(Boolean(data.answering));
    setSelectedId((current) => (next.cards.some((card) => card.id === current) ? current : next.cards[0]?.id || null));
  }, [data]);

  // One store is saved here: the flow is the bot. Nothing else on this screen
  // has a draft, so an unsaved change can only mean the menu.
  const dirty = Boolean(draft) && JSON.stringify(draft) !== saved;
  const selected = draft?.cards.find((card) => card.id === selectedId) || null;

  const save = async () => {
    const result = await run(
      () => saveFlow(draft),
      'Bot saved — new messages are answered by this menu.',
    );

    if (!result) return;

    const next = normalizeFlow(result);
    setDraft(next);
    setSaved(JSON.stringify(next));
    setStored(true);
    setSelectedId((current) => (next.cards.some((card) => card.id === current) ? current : next.cards[0]?.id || null));
  };

  const discard = () => {
    if (!saved) return;

    const next = JSON.parse(saved);
    setDraft(next);
    setSelectedId((current) => (next.cards.some((card) => card.id === current) ? current : next.cards[0]?.id || null));
  };

  /**
   * The switch that decides whether anything answers at all.
   *
   * Written the moment it is flipped — unlike the menu, there is no draft of
   * "off" — and put back if the write fails, so the screen never claims to be
   * answering when the server never heard about it.
   */
  const changeAnswering = async (next) => {
    const before = answering;
    setAnswering(next);

    const savedSettings = await run(
      () => saveAnswering(next),
      next
        ? 'Answering on — a new message is replied to automatically.'
        : 'Answering off — every message now waits for your team.',
    );

    if (!savedSettings) {
      setAnswering(before);
      return;
    }

    setAnswering(Boolean(savedSettings.auto_reply));
  };

  /**
   * The assistant's own switch.
   *
   * `activate` refuses with a sentence when there is no indexed material, and
   * that sentence is the useful part — it says what to add first.
   */
  const toggleAssistant = async () => {
    if (!assistant?.assistant) return;

    const next = !assistant.assistant.is_active;
    setAssistantBusy(true);
    try {
      const state = next ? await activate() : await deactivate();
      setAssistant((current) => ({ ...(current || {}), ...state, available: true }));
      setFlash({
        tone: 'ok',
        text: next ? 'The assistant is on — it answers what the menu does not.' : 'The assistant is off.',
      });
    } catch (caught) {
      setFlash({ tone: 'bad', text: readError(caught, 'The assistant could not be switched.') });
    } finally {
      setAssistantBusy(false);
    }
  };

  const addCard = () => {
    const card = emptyCard(`Card ${(draft?.cards.length || 0) + 1}`);
    setDraft({ ...draft, cards: [...(draft?.cards || []), card], rootCardId: draft?.rootCardId || card.id });
    setSelectedId(card.id);
  };

  const deleteCard = (id) => {
    const card = draft.cards.find((row) => row.id === id);
    if (!card) return;
    const message = `Delete “${cardLabel(card)}”? Any button or rule pointing at it is removed too.`;
    if (!window.confirm(message)) return;

    const next = withoutCard(draft, id);
    setDraft(next);
    if (selectedId === id) setSelectedId(next.cards[0]?.id || null);
  };

  const upload = async (file) => {
    const asset = await uploadMedia(file);
    setLibrary((rows) => [asset, ...rows]);
    setFlash({ tone: 'ok', text: `${asset.name} added to the library.` });
    return asset;
  };

  const deleteAsset = (asset) => {
    const used = draft.cards.some((card) => (
      card.imageUrls.includes(asset.url) || card.files.some((file) => file.url === asset.url)
    ));
    if (used) {
      setFlash({ tone: 'bad', text: 'That file is used by a card. Remove it from the card first.' });
      return;
    }
    if (!window.confirm(`Delete ${asset.name}? It is removed from the library for good.`)) return;

    run(async () => {
      await removeMedia(asset.path);
      setLibrary((rows) => rows.filter((row) => row.path !== asset.path));
    }, 'File deleted');
  };

  // A reload replaces the draft with what is stored, so an unsaved edit is
  // asked about first rather than lost to a single click.
  const refresh = () => {
    if (dirty && !window.confirm('Reload and lose the unsaved changes?')) return;
    reload(true);
  };

  const actions = (
    <button
      type="button"
      className="gl-btn gl-btn-secondary gl-btn-sm"
      onClick={refresh}
      disabled={loading}
    >
      <RefreshCw size={13} className={loading ? 'animate-spin' : undefined} /> Refresh
    </button>
  );

  return (
    <Pane
      eyebrow="Replies"
      title="Chat bots"
      description="Two steps: the AI Assistant answers the sentences, and the bot's card menu answers the taps. A tap is answered by the card it came from, a keyword by its rule, and anything else by the assistant or the entry card."
      actions={actions}
    >
      <Flash flash={flash} onDismiss={() => setFlash(null)} />

      {/* Step 1 is always readable, even while the flow is loading: the order
          of the two steps is the point of this screen. */}
      <AssistantStep
        state={assistant}
        busy={assistantBusy}
        onToggle={toggleAssistant}
        onOpen={onOpenAssistant}
      />

      {loading && !draft ? <Loading rows={4} /> : error ? (
        <Empty icon={Bot} title="Could not load the bot" body={error} />
      ) : !draft ? (
        <Empty
          icon={Bot}
          title="The bot could not be read"
          body="Try again — the saved menu is still answering customers meanwhile."
          action={<button type="button" className="gl-btn gl-btn-secondary" onClick={() => reload()}>Try again</button>}
        />
      ) : (
        <>
          {/* Step 2: one section owns the save, the way the reference product's
              screen does — the status, the hand-off line, and the cards a
              stranger and a returning customer land on. */}
          <div className="gl-panel">
            <div className="gl-row" style={{ gap: 12, flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div style={{ minWidth: 0 }}>
                <span className="gl-eyebrow">Step 2 · Chat bot</span>
                <h4 className="gl-h3" style={{ fontSize: 15 }}>This number's menu</h4>
              </div>

              <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <span className={dirty ? 'gl-badge gl-badge--warning' : 'gl-badge gl-badge--success'}>
                  {dirty ? 'Unsaved changes' : 'Saved'}
                </span>
                <button
                  type="button"
                  className="gl-btn gl-btn-ghost gl-btn-sm"
                  onClick={discard}
                  disabled={!dirty || busy}
                >
                  <RotateCcw size={14} /> Discard
                </button>
                <button
                  type="button"
                  className="gl-btn gl-btn-primary gl-btn-sm"
                  onClick={save}
                  disabled={!dirty || busy}
                >
                  <Busy busy={busy} /><Save size={14} /> Save bot
                </button>
              </div>
            </div>

            <p className="gl-help" style={{ margin: '8px 0 0' }}>
              {dirty
                ? 'The menu has changes. A customer keeps reading the last saved version until this is saved.'
                : !stored
                  ? 'No menu has been saved yet. Your keyword bots are shown here as a starting draft and keep answering until the first save.'
                  : `Saved. ${draft.cards.length} card${draft.cards.length === 1 ? '' : 's'} and ${draft.rules.length} rule${draft.rules.length === 1 ? '' : 's'} answer new messages.`}
            </p>

            <div style={{ borderTop: '1px solid var(--gl-line)', marginTop: 12, paddingTop: 12 }}>
              <Toggle
                checked={answering}
                onChange={changeAnswering}
                label="Answer with this menu"
                help={answering
                  ? 'On. A new message is answered by this menu or by a keyword rule; the assistant answers whatever those two do not.'
                  : 'Off. The menu is saved but silent — a new message lands in the Inbox unread. The AI assistant, if it is switched on, still answers on its own.'}
              />
              {!answering && (
                <p style={{ margin: '8px 0 0', fontSize: 12, fontWeight: 700, color: 'var(--gl-warning)' }}>
                  Saved, but not replying: this switch is off.
                </p>
              )}
            </div>

            <div style={{ borderTop: '1px solid var(--gl-line)', marginTop: 12, paddingTop: 12 }}>
              <Field
                label="When we hand over to a person"
                help="Sent when a card hands the conversation to your team. Left blank, a polite default is used."
              >
                <textarea
                  className={TEXTAREA}
                  rows={2}
                  value={draft.handoffMessage || ''}
                  onChange={(event) => setDraft({ ...draft, handoffMessage: event.target.value || null })}
                  placeholder="Thank you for your message. Our team will connect with you shortly."
                />
              </Field>
            </div>

            <div style={{ borderTop: '1px solid var(--gl-line)', marginTop: 12, paddingTop: 12 }}>
              <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
                <Field label="Entry card" help="Where the bot starts for someone new. The card's own editor can set this too.">
                  <select
                    className={SELECT}
                    value={draft.rootCardId || ''}
                    onChange={(event) => setDraft({ ...draft, rootCardId: event.target.value || null })}
                  >
                    <option value="">No entry card</option>
                    {draft.cards.map((card) => (
                      <option key={card.id} value={card.id}>{cardLabel(card)}</option>
                    ))}
                  </select>
                </Field>

                <Field label="Returning-customer card" help="Shown instead of the entry card to someone who has written before.">
                  <select
                    className={SELECT}
                    value={draft.returnCardId || ''}
                    onChange={(event) => setDraft({ ...draft, returnCardId: event.target.value || null })}
                  >
                    <option value="">Same as the entry card</option>
                    {draft.cards
                      .filter((card) => card.id !== draft.rootCardId)
                      .map((card) => (
                        <option key={card.id} value={card.id}>{cardLabel(card)}</option>
                      ))}
                  </select>
                </Field>
              </div>
            </div>
          </div>

          {draft.cards.length === 0 ? (
            <Empty
              icon={Bot}
              title="No cards yet"
              body="A card is one message: a picture, the information, and up to a few buttons. The first card you add becomes where the bot starts."
              action={(
                <button type="button" className="gl-btn gl-btn-primary gl-btn-sm" onClick={addCard}>
                  <Plus size={14} /> Add the first card
                </button>
              )}
            />
          ) : (
            <div
              className="gl-grid"
              style={{ gridTemplateColumns: 'minmax(0, 1.35fr) minmax(300px, 1fr)', alignItems: 'start' }}
            >
              {/* Rules first, the way the reference screen reads it: the words
                  that answer on their own sit above the cards they answer with. */}
              <div className="gl-stack" style={{ gap: 16 }}>
                <RulesPanel flow={draft} onChange={setDraft} />

                <CardsPanel
                  flow={draft}
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                  onAdd={addCard}
                  onDelete={deleteCard}
                  onMove={(from, to) => setDraft({ ...draft, cards: reorderCards(draft.cards, from, to) })}
                />

                <CardEditor
                  card={selected}
                  flow={draft}
                  entryCardId={draft.rootCardId}
                  onEntryChange={(id) => setDraft({ ...draft, rootCardId: id })}
                  library={library}
                  onUpload={upload}
                  onChange={(card) => setDraft({
                    ...draft,
                    cards: draft.cards.map((row) => (row.id === card.id ? card : row)),
                  })}
                  onDelete={() => deleteCard(selected.id)}
                />
              </div>

              <div className="gl-stack" style={{ gap: 16, position: 'sticky', top: 16 }}>
                {/* The conversation first: a card can be looked at, the bot has
                    to be talked to before anyone trusts it. */}
                <BotChat flow={draft} />
                <CardPreview card={selected} />
                <LibraryPanel
                  library={library}
                  onDelete={deleteAsset}
                  onUpload={upload}
                  onError={(text) => setFlash({ tone: 'bad', text })}
                />
              </div>
            </div>
          )}
        </>
      )}
    </Pane>
  );
}

/**
 * Step 1: the assistant, and the one switch that decides whether it answers.
 *
 * It is read here rather than edited here — the Prompt, Training and Playground
 * belong to their own screen — because this screen's job is to say what the
 * order of the two steps is, and to hand the owner over in one click.
 */
function AssistantStep({ state, busy, onToggle, onOpen }) {
  const assistant = state?.assistant || null;
  const missing = state && state.available === false;

  return (
    <div className="gl-panel">
      <div className="gl-row" style={{ gap: 12, flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}>
          <span className="gl-eyebrow">Step 1 · AI Assistant</span>
          <h4 className="gl-h3" style={{ fontSize: 15, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Sparkles size={14} style={{ color: 'var(--gl-accent)' }} />
            {assistant?.name || 'No assistant yet'}
          </h4>
        </div>

        <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
          {assistant ? (
            <span className={assistant.is_active ? 'gl-badge gl-badge--success' : 'gl-badge gl-badge--neutral'}>
              {assistant.is_active ? 'Answering' : 'Switched off'}
            </span>
          ) : null}
          <button
            type="button"
            className="gl-btn gl-btn-ghost gl-btn-sm"
            onClick={onOpen}
            disabled={!onOpen}
          >
            Open the assistant
          </button>
          {assistant ? (
            <button
              type="button"
              className="gl-btn gl-btn-secondary gl-btn-sm"
              onClick={onToggle}
              disabled={busy || missing}
            >
              <Busy busy={busy} />{assistant.is_active ? 'Switch off' : 'Switch on'}
            </button>
          ) : null}
        </div>
      </div>

      {missing ? (
        <p className="gl-help" style={{ margin: '8px 0 0' }}>
          The assistant's tables are not on this database yet, so only the card menu answers. Apply
          <span className="gl-mono"> prisma/migrations/20261216100000_whatsapp_assistant </span>
          and reload — the bot below keeps working meanwhile.
        </p>
      ) : (
        <>
          <p className="gl-help" style={{ margin: '8px 0 0' }}>
            {assistant?.description
              ? assistant.description
              : 'A customer writes a sentence; the assistant answers from the material on its own screen. The card menu below answers taps and keywords, and anything neither of them covers falls back to the assistant or the entry card.'}
          </p>

          {assistant ? (
            <div className="gl-row" style={{ gap: 18, flexWrap: 'wrap', marginTop: 10 }}>
              <Fact label="Indexed material" value={`${Number(assistant.readySourceCount) || 0} of ${Number(assistant.sourceCount) || 0} sources`} />
              <Fact label="Who it answers" value={String(assistant.reply_mode || '').toUpperCase() === 'TEST' ? 'Test numbers only' : 'Everyone'} />
              <Fact label="Reply cap" value={`${Number(assistant.max_reply_chars) || 900} characters`} />
            </div>
          ) : null}

          {assistant && Number(assistant.readySourceCount) === 0 ? (
            <p style={{ margin: '10px 0 0', fontSize: 12, fontWeight: 700, color: 'var(--gl-warning)' }}>
              Nothing indexed yet — the assistant cannot be switched on until one source on its screen is read.
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

/** One labelled fact, so three of them sit on one line without a table. */
function Fact({ label, value }) {
  return (
    <span style={{ minWidth: 0 }}>
      <span className="gl-eyebrow" style={{ display: 'block' }}>{label}</span>
      <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{value}</span>
    </span>
  );
}

/**
 * The card library, and the one place a file leaves it.
 *
 * Files are listed rather than browsed as thumbnails: a card picks one through a
 * select in its own editor, so this panel's job is deleting what nobody uses.
 */
function LibraryPanel({ library, onDelete, onUpload, onError }) {
  const [uploading, setUploading] = useState(false);

  const pick = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setUploading(true);
    try {
      await onUpload(file);
    } catch (caught) {
      onError(readError(caught, 'That file could not be uploaded.'));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="gl-panel">
      <div className="gl-panel-head">
        <div>
          <span className="gl-eyebrow">Files</span>
          <h4 className="gl-h3" style={{ fontSize: 15 }}>Library ({library.length})</h4>
        </div>
        <label className="gl-btn gl-btn-secondary gl-btn-sm" style={{ cursor: 'pointer' }}>
          <Plus size={14} /> {uploading ? 'Uploading…' : 'Upload'}
          <input
            type="file"
            hidden
            accept="image/jpeg,image/png,image/webp,image/avif,application/pdf,video/mp4,video/3gpp"
            onChange={pick}
            disabled={uploading}
          />
        </label>
      </div>

      {library.length === 0 ? (
        <p className="gl-help" style={{ margin: 0 }}>
          Nothing uploaded yet. Pictures and PDFs added to a card land here so another card can reuse them.
        </p>
      ) : (
        <div className="gl-stack" style={{ gap: 4, maxHeight: 220, overflowY: 'auto' }}>
          {library.map((asset) => (
            <div key={asset.path} className="gl-row" style={{ gap: 8, alignItems: 'center' }}>
              {asset.kind === 'image' ? (
                <img src={asset.url} alt="" style={{ width: 26, height: 26, borderRadius: 4, objectFit: 'cover', flexShrink: 0 }} />
              ) : (
                <FileText size={15} style={{ color: 'var(--gl-ink-faint)', flexShrink: 0 }} />
              )}
              <span
                className="gl-muted"
                style={{ flex: 1, minWidth: 0, fontSize: 11.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                title={asset.name}
              >
                {asset.name}
              </span>
              <button
                type="button"
                className="gl-btn gl-btn-ghost gl-btn-sm"
                onClick={() => onDelete(asset)}
                aria-label={`Delete ${asset.name}`}
              >
                <Trash2 size={12} style={{ color: 'var(--gl-error)' }} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
