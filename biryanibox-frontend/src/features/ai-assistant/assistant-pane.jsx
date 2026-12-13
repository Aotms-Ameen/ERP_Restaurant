// Automation → AI assistant.
//
// One number, one assistant, one body of material and the playground that
// proves it before a customer ever writes. The screen is the port of the
// standalone product's agent view: the same four tabs, the same reply-mode
// switch above them, and the same rule about what is stored where.
//
// Two things are deliberately different here, because this ERP is one
// restaurant rather than a workspace of tenants:
//
//   * there is one assistant, so there is no agent list and no create form;
//   * every operator who can open Automation may edit it — the API's admin
//     guard is the permission, not a second role check in the browser.
import { useState } from 'react';
import { Bot, ChevronRight, Loader2, RefreshCw } from 'lucide-react';

import {
  Pane, Empty, Loading, Flash, Toggle, timeAgo, useLoader,
} from '../../components/whatsapp/ui';
import { fetchState, activate, deactivate, readError } from './api';
import { AgentForm } from './components/agent-form';
import { GreetingCard } from './components/greeting-card';
import { ReplyModeCard } from './components/reply-mode-card';
import { TrainingPanel } from './components/training-panel';
import { Playground } from './components/playground';
import { ActivityTable } from './components/activity-table';

const TABS = [
  { value: 'PROMPT', label: 'Prompt' },
  { value: 'TRAINING', label: 'Training' },
  { value: 'PLAYGROUND', label: 'Playground' },
  { value: 'ACTIVITY', label: 'Activity' },
];

export function AssistantPane() {
  const { data, setData, loading, error, reload } = useLoader(fetchState);
  const [tab, setTab] = useState('PROMPT');
  const [flash, setFlash] = useState(null);
  const [toggling, setToggling] = useState(false);

  const notice = (text) => setFlash({ tone: 'ok', text });
  const oops = (text) => setFlash({ tone: 'bad', text });

  const assistant = data?.assistant || null;
  const sources = data?.sources || [];
  const unavailable = Boolean(data) && data.available === false;
  const ready = assistant?.readySourceCount ?? 0;
  const untrained = ready === 0;

  const toggle = async (next) => {
    if (!assistant || toggling) return;

    // The server refuses this too; refusing here saves the round trip and
    // says the same sentence.
    if (next && untrained) {
      oops('Add material on Training first — the assistant can only be switched on once one source has been indexed.');
      return;
    }

    setToggling(true);
    try {
      const state = next ? await activate() : await deactivate();
      setData(state);
      notice(next
        ? 'Answering automatically — new messages are answered from the material.'
        : 'Paused. The material stays indexed; switch it back on whenever you like.');
    } catch (caught) {
      oops(readError(caught, 'The switch did not change.'));
    } finally {
      setToggling(false);
    }
  };

  /**
   * Arrow keys move between tabs without taking the whole tablist out of the
   * Tab sequence: one tab is reachable, and the roving `tabIndex` follows the
   * selection.
   */
  const onTabKeyDown = (event) => {
    const index = TABS.findIndex((entry) => entry.value === tab);
    let next = null;

    if (event.key === 'ArrowLeft') next = (index + TABS.length - 1) % TABS.length;
    else if (event.key === 'ArrowRight') next = (index + 1) % TABS.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = TABS.length - 1;

    if (next === null) return;
    event.preventDefault();

    const entry = TABS[next];
    setTab(entry.value);
    document.getElementById(`assistant-tab-${entry.value}`)?.focus();
  };

  const actions = (
    <>
      {assistant && (
        <span className={`gl-badge gl-badge--${assistant.is_active ? 'success' : 'neutral'}`}>
          {assistant.is_active ? 'Answering' : 'Paused'}
        </span>
      )}
      <button type="button" className="gl-btn gl-btn-secondary gl-btn-sm" onClick={() => reload(true)} disabled={loading}>
        <RefreshCw size={13} className={loading ? 'animate-spin' : undefined} /> Refresh
      </button>
    </>
  );

  return (
    <Pane
      eyebrow="Replies"
      title="AI assistant"
      description="An assistant reads your material and answers from it. Nothing is sent until it is switched on and a customer writes."
      actions={actions}
    >
      <Flash flash={flash} onDismiss={() => setFlash(null)} />

      <p className="gl-muted" style={{ margin: 0, fontSize: 12.5, maxWidth: 780 }}>
        Training is indexing, not fine-tuning: the files are read, split and searched, and every
        reply quotes what the search returns. One assistant per number.
      </p>

      {loading && !data ? (
        <Loading rows={4} />
      ) : error && !data ? (
        <Empty
          icon={Bot}
          title="Could not load the assistant"
          body={error}
          action={<button type="button" className="gl-btn gl-btn-secondary gl-btn-sm" onClick={() => reload()}>Try again</button>}
        />
      ) : unavailable ? (
        <div className="gl-panel" style={{ padding: 18 }}>
          <span className="gl-eyebrow">Not migrated yet</span>
          <h4 className="gl-h3" style={{ fontSize: 15, margin: '6px 0 4px' }}>The assistant tables are not in this database</h4>
          <p className="gl-muted" style={{ margin: 0, fontSize: 12.5, maxWidth: 720 }}>
            Run the migration <span className="gl-mono">prisma/migrations/20261216100000_whatsapp_assistant</span> on
            the database this server uses, then reload. Until then the older assistant — the business facts on
            this screen's old form — is still what answers customers, so nothing has gone silent.
          </p>
        </div>
      ) : !assistant ? (
        <Empty icon={Bot} title="The assistant could not be read" body="Try again — replies already in flight are unaffected." />
      ) : (
        <>
          {/* The greeting belongs to the number, not the assistant: it goes out
              before whichever responder answers, and the Chat bots screen writes
              the same line. */}
          <GreetingCard
            key={`greeting-${data?.settings?.greeting || ''}`}
            initial={data?.settings?.greeting || ''}
            onError={oops}
            onNotice={notice}
          />

          <ReplyModeCard
            assistant={assistant}
            hasMaterial={!untrained}
            onChanged={setData}
            onError={oops}
            onNotice={notice}
          />

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 240px) minmax(0, 1fr)',
              gap: 16,
              alignItems: 'start',
            }}
          >
            <aside className="gl-panel" style={{ padding: 16, position: 'sticky', top: 16 }}>
              <span className="gl-eyebrow">Assistant</span>
              <div className="gl-row" style={{ gap: 8, flexWrap: 'nowrap', marginTop: 6 }}>
                <span
                  aria-hidden="true"
                  style={{
                    width: 7, height: 7, borderRadius: '50%', flexShrink: 0, marginTop: 1,
                    background: assistant.is_active ? 'var(--gl-success)' : 'var(--gl-ink-faint)',
                  }}
                />
                <span style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--gl-ink-strong)', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {assistant.name || 'Biryani Box assistant'}
                </span>
              </div>
              <p className="gl-muted" style={{ margin: '6px 0 0', fontSize: 11.5 }}>
                {assistant.description || 'No description yet — one line helps your team recognise it.'}
              </p>

              <div style={{ marginTop: 12 }}>
                <Toggle
                  checked={Boolean(assistant.is_active)}
                  onChange={(next) => toggle(next)}
                  label={assistant.is_active ? 'Answering automatically' : 'Not answering'}
                  help={untrained
                    ? 'Add material on Training first — an assistant with nothing indexed would hand every message back.'
                    : assistant.is_active
                      ? 'Turn off to stop automatic replies. The material stays indexed.'
                      : 'Turn on to answer new messages from the material.'}
                />
                {toggling && (
                  <p className="gl-help" style={{ margin: '6px 0 0' }}>
                    <Loader2 size={11} className="animate-spin" /> Changing…
                  </p>
                )}
              </div>

              <div className="gl-row" style={{ gap: 6, marginTop: 12 }}>
                <span className="gl-badge gl-badge--neutral">{ready} of {sources.length} ready</span>
                <span className="gl-badge gl-badge--neutral">{(data?.usage?.runs ?? 0).toLocaleString('en-IN')} runs</span>
              </div>

              <div style={{ borderTop: '1px solid var(--gl-line)', marginTop: 12, paddingTop: 10 }}>
                <p className="gl-muted" style={{ margin: 0, fontSize: 11 }}>Answering on</p>
                <p style={{ margin: '2px 0 0', fontSize: 12.5, fontWeight: 700, color: 'var(--gl-ink-strong)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {data?.business_number || 'No number connected'}
                </p>
                {data?.usage?.last_at && (
                  <p className="gl-muted" style={{ margin: '4px 0 0', fontSize: 11 }}>
                    Last run {timeAgo(data.usage.last_at)}
                  </p>
                )}
              </div>

              <p className="gl-muted" style={{ display: 'flex', alignItems: 'flex-start', gap: 4, margin: '12px 0 0', fontSize: 11 }}>
                <ChevronRight size={12} style={{ flexShrink: 0, marginTop: 2 }} />
                The inbox shows a reply with this name beside it; customers never see it.
              </p>
            </aside>

            <div style={{ minWidth: 0 }}>
              <div
                role="tablist"
                aria-label="Assistant sections"
                className="gl-row"
                style={{ gap: 4, marginBottom: 12 }}
                onKeyDown={onTabKeyDown}
              >
                {TABS.map((entry) => {
                  const active = tab === entry.value;

                  return (
                    <button
                      key={entry.value}
                      type="button"
                      role="tab"
                      id={`assistant-tab-${entry.value}`}
                      aria-selected={active}
                      aria-controls={active ? `assistant-panel-${entry.value}` : undefined}
                      tabIndex={active ? 0 : -1}
                      onClick={() => setTab(entry.value)}
                      style={{
                        padding: '6px 11px',
                        borderRadius: 'var(--gl-r-sm)',
                        border: `1px solid ${active ? 'var(--gl-line-strong)' : 'transparent'}`,
                        background: active ? 'var(--gl-surface)' : 'transparent',
                        boxShadow: active ? 'var(--gl-shadow-1)' : 'none',
                        color: active ? 'var(--gl-ink-strong)' : 'var(--gl-ink-muted)',
                        font: 'inherit',
                        fontSize: 12.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {entry.label}
                    </button>
                  );
                })}
              </div>

              <div
                role="tabpanel"
                id={`assistant-panel-${tab}`}
                aria-labelledby={`assistant-tab-${tab}`}
              >
                {tab === 'PROMPT' && (
                  <AgentForm
                    key={assistant.id}
                    assistant={assistant}
                    onSaved={setData}
                    onError={oops}
                    onNotice={notice}
                  />
                )}

                {tab === 'TRAINING' && (
                  <TrainingPanel
                    sources={sources}
                    readyCount={ready}
                    onChanged={() => reload(true)}
                    onError={oops}
                    onNotice={notice}
                  />
                )}

                {tab === 'PLAYGROUND' && (
                  <Playground assistant={assistant} sources={sources} />
                )}

                {tab === 'ACTIVITY' && (
                  <ActivityTable usage={data?.usage} />
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </Pane>
  );
}
