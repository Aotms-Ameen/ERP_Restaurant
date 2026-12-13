// Automation → Chat bots.
//
// The bot is one authored document: a tree of cards, a list of keyword rules and
// a hand-off line. It is edited here as a draft and saved in one request, so a
// half-built menu never answers a customer — the preview shows what the saved
// version will look like, and nothing reaches WhatsApp until Save.
//
// The screen follows the same shape as the rest of the module: a header that
// owns the save, glass panels, and no modal — a card is edited in place and its
// preview sits beside it.
import { useEffect, useState } from 'react';
import { Bot, FileText, Plus, RefreshCw, RotateCcw, Save, Trash2 } from 'lucide-react';

import {
  Pane, Field, SELECT, TEXTAREA, Toggle, Empty, Loading, Flash, Busy, useLoader, useAction,
} from '../../components/whatsapp/ui';
import {
  fetchFlow, fetchLibrary, fetchSettings, saveFlow, saveGreeting, saveAnswering, uploadMedia, removeMedia, readError,
} from './api';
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
  // The greeting is a workspace setting, shared with the AI assistant screen.
  fetchSettings().catch(() => null),
]).then(([state, library, settings]) => ({
  state,
  library,
  greeting: typeof settings?.greeting === 'string' ? settings.greeting : '',
  // The master switch the reply path reads before this menu or the keyword
  // rules are consulted at all.
  answering: Boolean(settings?.auto_reply),
}));

export function ChatbotsPane() {
  const { data, loading, error, reload } = useLoader(load);
  const { busy, flash, setFlash, run } = useAction();

  const [draft, setDraft] = useState(null);
  const [saved, setSaved] = useState('');
  const [stored, setStored] = useState(false);
  const [library, setLibrary] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [greeting, setGreeting] = useState('');
  const [savedGreeting, setSavedGreeting] = useState('');
  const [answering, setAnswering] = useState(false);

  // The draft is seeded once per read. Every later edit lives in `draft`, so a
  // silent reload never overwrites what is being typed.
  useEffect(() => {
    if (!data) return;

    const next = normalizeFlow(data.state?.flow);
    setDraft(next);
    setSaved(JSON.stringify(next));
    setStored(Boolean(data.state?.stored));
    setLibrary(Array.isArray(data.library) ? data.library : []);
    setGreeting(data.greeting || '');
    setSavedGreeting(data.greeting || '');
    setAnswering(Boolean(data.answering));
    setSelectedId((current) => (next.cards.some((card) => card.id === current) ? current : next.cards[0]?.id || null));
  }, [data]);

  // Two things are saved here and they live in different places: the flow is
  // the bot, the greeting is a workspace setting the AI assistant shares. An
  // edit to either one is an unsaved change on this screen.
  const flowDirty = Boolean(draft) && JSON.stringify(draft) !== saved;
  const greetingDirty = greeting.trim() !== savedGreeting.trim();
  const dirty = flowDirty || greetingDirty;

  /** Which of the two stores is waiting to be written, in one sentence. */
  const pending = flowDirty && greetingDirty
    ? 'The menu and the greeting both have changes.'
    : flowDirty
      ? 'The menu has changes.'
      : 'The greeting has changes.';
  const selected = draft?.cards.find((card) => card.id === selectedId) || null;

  const save = async () => {
    const result = await run(async () => {
      const flow = flowDirty ? await saveFlow(draft) : null;
      const settings = greetingDirty ? await saveGreeting(greeting.trim()) : null;

      return { flow, greeting: settings ? String(settings.greeting || '') : greeting.trim() };
    }, flowDirty && greetingDirty
      ? 'Saved — the bot and the greeting are both live.'
      : flowDirty
        ? 'Bot saved — new messages are answered by this menu.'
        : 'Greeting saved — a new contact reads it before anything else.');

    if (!result) return;

    if (result.flow) {
      const next = normalizeFlow(result.flow);
      setDraft(next);
      setSaved(JSON.stringify(next));
      setStored(true);
      setSelectedId((current) => (next.cards.some((card) => card.id === current) ? current : next.cards[0]?.id || null));
    }

    setGreeting(result.greeting);
    setSavedGreeting(result.greeting);
  };

  const discard = () => {
    if (saved) {
      const next = JSON.parse(saved);
      setDraft(next);
      setSelectedId((current) => (next.cards.some((card) => card.id === current) ? current : next.cards[0]?.id || null));
    }

    setGreeting(savedGreeting);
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
      description="A greeting line and a card menu that answer before the assistant does. A tap is answered by the card it came from, a keyword by its rule, and anything else by the assistant or the entry card."
      actions={actions}
    >
      <Flash flash={flash} onDismiss={() => setFlash(null)} />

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
          {/* One section owns the save, the way the reference product's screen
              does: the status, the two lines a conversation opens with, and the
              cards a stranger and a returning customer land on. */}
          <div className="gl-panel">
            <div className="gl-row" style={{ gap: 12, flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div style={{ minWidth: 0 }}>
                <span className="gl-eyebrow">Chat bot</span>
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
                ? `${pending} A customer keeps reading the last saved version until this is saved.`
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
                label="Greeting message"
                help="Sent as its own message the first time a number writes, before the welcome card — and before the assistant, when it answers instead. The AI assistant screen edits the same line. Left blank, nothing extra is sent."
              >
                <textarea
                  className={TEXTAREA}
                  maxLength={500}
                  onChange={(event) => setGreeting(event.target.value)}
                  placeholder="Hi! Welcome to Biryani Box. How can we help you today?"
                  rows={3}
                  value={greeting}
                />
              </Field>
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
                <BotChat flow={draft} greeting={greeting} />
                <CardPreview card={selected} greeting={greeting} />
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
