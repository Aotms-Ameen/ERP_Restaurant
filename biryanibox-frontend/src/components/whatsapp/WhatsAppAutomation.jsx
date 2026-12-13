// Automation → the WhatsApp Automation module for the restaurant ERP.
//
// This is the admin-panel home of the standalone whatsappaotms product. The
// module keeps its own ten sub-sections behind one dashboard tab, and deep links
// work through the dashboard's URL (`?tab=automation&sub=inbox`).
import { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard, Inbox as InboxIcon, Megaphone, FileText, Bot, Sparkles, BarChart3,
  MessageCircle, Users, Store, Phone, ShieldCheck, Copy, Check, RefreshCw, ArrowRight, Plug, Eye, EyeOff,
  AlertCircle, CheckCircle2, MinusCircle, RotateCw, Loader2, Send, Power,
} from 'lucide-react';
import { whatsappAutomationAPI } from '../../services/api';
import {
  Pane, Field, INPUT, TEXTAREA, Status, Empty, Loading, Kpi, useLoader, useAction,
  Flash, Busy, timeAgo, when, prettyPhone,
} from './ui';
import { TemplatesPane, CampaignsPane, ChatBotsPane } from './panes-engagement';
import { InboxPane, AssistantPane, AnalyticsPane } from './panes-inbox';

export const AUTOMATION_SUBS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'inbox', label: 'Inbox', icon: InboxIcon },
  { id: 'campaigns', label: 'Campaigns', icon: Megaphone },
  { id: 'templates', label: 'Templates', icon: FileText },
  { id: 'chatbots', label: 'Chat bots', icon: Bot },
  { id: 'assistant', label: 'AI Assistant', icon: Sparkles },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
  { id: 'team', label: 'Team & Permission', icon: Users },
  { id: 'profile', label: 'Business Profile', icon: Store },
];

const subOf = (value) => (AUTOMATION_SUBS.some((item) => item.id === value) ? value : 'overview');

// ── Overview ────────────────────────────────────────────────────────────────

const OverviewPane = ({ overview, connected, go, reload }) => {
  const stats = overview?.stats || {};
  const account = overview?.account;
  const recent = overview?.recent_conversations || [];

  const steps = [
    { label: 'Connect your WhatsApp number', done: connected, target: 'whatsapp' },
    { label: 'Store the Meta App Secret that signs deliveries', done: Boolean(overview?.app_secret_configured), target: 'whatsapp' },
    { label: 'Save at least one message template', done: (stats.templates || 0) > 0, target: 'templates' },
    { label: 'Write the business facts the assistant may use', done: Boolean(overview?.ai_facts), target: 'assistant' },
    { label: 'Invite the team that answers chats', done: (stats.team_members || 0) > 0, target: 'team' },
  ];

  return (
    <Pane
      eyebrow="Automation"
      title="Overview"
      description="WhatsApp for this restaurant: the number customers message, the team that answers, and what runs without a person."
      actions={<button type="button" className="gl-btn gl-btn-secondary gl-btn-sm" onClick={() => reload()}><RefreshCw size={13} /> Refresh</button>}
    >
      <div
        className="gl-panel"
        style={{
          background: connected ? 'linear-gradient(135deg, #FFFFFF 0%, #FFF7ED 100%)' : 'var(--gl-surface)',
          borderColor: connected ? 'var(--gl-accent-line)' : 'var(--gl-line)',
        }}
      >
        <div className="gl-row" style={{ justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div className="gl-row" style={{ gap: 12, minWidth: 0 }}>
            <span style={{
              width: 42, height: 42, borderRadius: 14, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: connected ? 'var(--gl-accent-soft)' : 'var(--gl-surface-sunken)',
              color: connected ? 'var(--gl-accent)' : 'var(--gl-ink-faint)',
            }}>
              <MessageCircle size={20} />
            </span>
            <div style={{ minWidth: 0 }}>
              <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 800, fontSize: 14, color: 'var(--gl-ink-strong)' }}>
                  {account?.verified_name || account?.business_name || 'WhatsApp Business'}
                </span>
                <Status value={account?.status || 'disconnected'} />
              </div>
              <span className="gl-mono" style={{ fontSize: 11.5, color: 'var(--gl-ink-muted)' }}>
                {account?.display_phone_number || (connected ? account?.phone_number_id : 'No number connected')}
              </span>
              {account?.last_error && (
                <p style={{ fontSize: 11.5, color: '#b91c1c', marginTop: 4 }}>{account.last_error}</p>
              )}
            </div>
          </div>
          <button type="button" className="gl-btn gl-btn-primary gl-btn-sm" onClick={() => go(connected ? 'inbox' : 'whatsapp')}>
            {connected ? <><InboxIcon size={13} /> Open inbox</> : <><Plug size={13} /> Connect number</>}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        <Kpi label="Contacts" value={stats.contacts ?? 0} icon={Users} />
        <Kpi label="Open chats" value={stats.open_conversations ?? 0} icon={InboxIcon} ink="var(--gl-accent-hover)" soft="var(--gl-accent-soft)" />
        <Kpi label="Unread" value={stats.unread ?? 0} icon={MessageCircle} ink="#b45309" soft="var(--gl-warning-soft)" />
        <Kpi label="Sent today" value={stats.outbound_today ?? 0} icon={Megaphone} ink="var(--gl-info)" soft="var(--gl-info-soft)" />
        <Kpi label="Campaigns" value={stats.campaigns ?? 0} icon={BarChart3} />
        <Kpi label="Active bots" value={stats.active_bots ?? 0} icon={Bot} ink="#15803d" soft="var(--gl-success-soft)" />
      </div>

      <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', alignItems: 'start' }}>
        <div className="gl-panel">
          <div className="gl-panel-head">
            <div>
              <span className="gl-eyebrow">Live</span>
              <h4 className="gl-h3" style={{ fontSize: 15 }}>Recent conversations</h4>
            </div>
            <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => go('inbox')}>All <ArrowRight size={12} /></button>
          </div>

          {recent.length === 0 ? (
            <Empty icon={InboxIcon} title="No conversations yet" body="Messages land here once Meta delivers them to the webhook." />
          ) : (
            <div className="gl-stack" style={{ gap: 2 }}>
              {recent.map((row) => (
                <button
                  key={row._id}
                  type="button"
                  onClick={() => go('inbox')}
                  style={{ display: 'block', width: '100%', textAlign: 'left', padding: '9px 2px', borderBottom: '1px solid var(--gl-line)', background: 'none', cursor: 'pointer' }}
                >
                  <div className="gl-row" style={{ justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>
                      {row.contact?.name || prettyPhone(row.contact?.phone)}
                    </span>
                    <span className="gl-muted" style={{ fontSize: 10.5 }}>{timeAgo(row.last_message_at)}</span>
                  </div>
                  <div className="gl-row" style={{ justifyContent: 'space-between', gap: 8, marginTop: 2 }}>
                    <span className="gl-muted" style={{ fontSize: 11.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {row.last_message?.body || 'No messages'}
                    </span>
                    {row.unread > 0 && <span className="gl-badge gl-badge--accent">{row.unread}</span>}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="gl-panel">
          <div className="gl-panel-head">
            <div>
              <span className="gl-eyebrow">Setup</span>
              <h4 className="gl-h3" style={{ fontSize: 15 }}>What still needs doing</h4>
            </div>
          </div>
          <div className="gl-stack" style={{ gap: 8 }}>
            {steps.map((step) => (
              <button
                key={step.label}
                type="button"
                onClick={() => go(step.target)}
                className="gl-row"
                style={{ gap: 10, width: '100%', textAlign: 'left', padding: '8px 4px', background: 'none', cursor: 'pointer' }}
              >
                <span style={{
                  width: 18, height: 18, borderRadius: 999, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: step.done ? 'var(--gl-success)' : 'var(--gl-surface-sunken)',
                  color: step.done ? '#fff' : 'var(--gl-ink-faint)',
                }}>
                  <Check size={11} />
                </span>
                <span style={{
                  fontSize: 12.5, fontWeight: 600,
                  color: step.done ? 'var(--gl-ink-faint)' : 'var(--gl-ink-strong)',
                  textDecoration: step.done ? 'line-through' : 'none',
                }}>
                  {step.label}
                </span>
              </button>
            ))}
          </div>
          <p className="gl-help" style={{ marginTop: 10 }}>
            Inbound messages arrive once the webhook URL from the WhatsApp screen is saved in Meta's app dashboard.
          </p>
        </div>
      </div>
    </Pane>
  );
};

// ── WhatsApp connection ─────────────────────────────────────────────────────

/** The server's value wins: only the deployment knows its own public origin. */
const webhookUrl = (fromServer) => {
  if (fromServer) return fromServer;
  const base = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
  return `${String(base).replace(/\/+$/, '')}/whatsapp-automation/webhook`;
};

/** Password-style field with a reveal toggle. The value lives in React state
 *  only until it is saved — never in localStorage, a URL, or a response. */
const SecretInput = ({ value, onChange, placeholder }) => {
  const [shown, setShown] = useState(false);

  return (
    <div style={{ position: 'relative' }}>
      <input
        className={INPUT}
        type={shown ? 'text' : 'password'}
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        style={{ paddingRight: 38 }}
      />
      <button
        type="button"
        onClick={() => setShown((current) => !current)}
        aria-label={shown ? 'Hide value' : 'Show value'}
        aria-pressed={shown}
        style={{
          position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          width: 26, height: 26, border: 0, borderRadius: 8, background: 'none',
          color: 'var(--gl-ink-faint)', cursor: 'pointer',
        }}
      >
        {shown ? <EyeOff size={14} /> : <Eye size={14} />}
      </button>
    </div>
  );
};

// ── Connection wizard ───────────────────────────────────────────────────────
//
// The server derives three stages from what it has actually proved — details,
// webhook, live — and the browser owns one more: `waiting`, true only while this
// tab polls for Meta's handshake. Nothing is invented on the client, so a number
// cannot look live on a callback URL that was never saved in Meta.

const STEPS = [
  { id: 'details', label: 'Credentials' },
  { id: 'webhook', label: 'Webhook' },
  { id: 'live', label: 'Live' },
];

const stepIndex = (stage) => (stage === 'live' ? 2 : stage === 'webhook' ? 1 : 0);

const StepRail = ({ stage }) => {
  const current = stepIndex(stage);
  return (
    <div className="gl-row" style={{ gap: 6, flexWrap: 'wrap' }}>
      {STEPS.map((step, index) => (
        <span
          key={step.id}
          className={`gl-badge ${index === current ? 'gl-badge--accent' : index < current ? 'gl-badge--success' : 'gl-badge--neutral'}`}
        >
          {index < current ? <Check size={11} /> : <strong style={{ fontSize: 10 }}>{index + 1}</strong>}
          {step.label}
        </span>
      ))}
    </div>
  );
};

/** One line of the verdict: what it proved, or why it stopped there. */
const CheckRow = ({ check }) => {
  const tone = check.state === 'ok'
    ? 'var(--gl-success)'
    : check.state === 'failed' ? 'var(--gl-error)' : 'var(--gl-ink-faint)';
  const Icon = check.state === 'ok' ? CheckCircle2 : check.state === 'failed' ? AlertCircle : MinusCircle;

  return (
    <div className="gl-row" style={{ gap: 9, alignItems: 'flex-start', padding: '7px 0', borderBottom: '1px solid var(--gl-line)' }}>
      <Icon size={14} style={{ color: tone, flexShrink: 0, marginTop: 2 }} />
      <div style={{ minWidth: 0 }}>
        <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{check.label}</span>
        <p className="gl-muted" style={{ fontSize: 11.5, marginTop: 2, wordBreak: 'break-word' }}>{check.detail}</p>
      </div>
    </div>
  );
};

/** A value the operator must paste into Meta, with the copy that makes it possible. */
const CopyRow = ({ label, value, hint, copyKey, copied, onCopy }) => (
  <div className="gl-field">
    <span className="gl-label">{label}</span>
    <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
      <code
        className="gl-mono"
        style={{
          flex: 1, minWidth: 220, padding: '8px 10px', borderRadius: 'var(--gl-r-sm)',
          background: 'var(--gl-surface-sunken)', border: '1px solid var(--gl-line)',
          fontSize: 11.5, wordBreak: 'break-all',
        }}
      >
        {value || '—'}
      </code>
      <button
        type="button"
        className="gl-btn gl-btn-secondary gl-btn-sm"
        onClick={() => onCopy(value, copyKey)}
        disabled={!value}
      >
        {copied === copyKey ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy</>}
      </button>
    </div>
    {hint && <span className="gl-help">{hint}</span>}
  </div>
);

const WhatsAppPane = ({ account, webhookUrl: configuredUrl, reload, go }) => {
  const { busy, flash, setFlash, run } = useAction();
  const [draft, setDraft] = useState(null);
  const [copied, setCopied] = useState('');
  const [checks, setChecks] = useState([]);
  const [verdict, setVerdict] = useState('');
  const [editing, setEditing] = useState(false);
  const [showWebhook, setShowWebhook] = useState(false);
  const [waiting, setWaiting] = useState(false);
  // Disconnect wipes secrets the browser cannot see, so it asks once first.
  const [confirming, setConfirming] = useState(false);

  const stage = account?.stage || 'details';
  const formOpen = editing || stage === 'details' || stage === 'error';
  // The endpoint is reachable before Connect on purpose: Meta's webhook can be
  // set up while the credentials are still being collected, and the token
  // survives the connection, so nobody has to hunt for a value to paste.
  const webhookOpen = !editing && stage !== 'error'
    && (stage === 'details' || stage === 'webhook' || showWebhook);

  useEffect(() => {
    if (!account) return;
    setDraft({
      phone_number_id: account.phone_number_id || '',
      waba_id: account.waba_id || '',
      meta_app_id: account.meta_app_id || '',
      graph_version: account.graph_version || 'v23.0',
      app_secret: '',
      access_token: '',
    });
  }, [account]);

  // Two minutes of patience, then the operator decides. The handshake is Meta's
  // call to make; a screen that spins forever hides the fact that it never came.
  useEffect(() => {
    if (!waiting) return undefined;

    let cancelled = false;
    let timer = null;
    let tries = 0;

    const poll = async () => {
      if (cancelled) return;
      tries += 1;
      try {
        const answer = await whatsappAutomationAPI.connection();
        if ((answer?.data?.stage || answer?.stage) === 'live') {
          setWaiting(false);
          setFlash({ tone: 'ok', text: "Meta's handshake arrived — this number is live." });
          reload();
          return;
        }
      } catch {
        // A failed poll is not evidence against the connection; keep waiting.
      }

      if (tries >= 30) {
        setWaiting(false);
        setFlash({ tone: 'bad', text: 'No handshake after two minutes — check that the callback URL saved in Meta matches this one exactly.' });
        return;
      }
      timer = setTimeout(poll, 4000);
    };

    timer = setTimeout(poll, 3000);
    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, [waiting, reload, setFlash]);

  /** Verify-then-store: the server writes nothing unless every check passed. */
  const connect = async () => {
    setChecks([]);
    setVerdict('');

    const result = await run(async () => {
      try {
        const answer = await whatsappAutomationAPI.connect({
          phone_number_id: draft.phone_number_id,
          waba_id: draft.waba_id,
          meta_app_id: draft.meta_app_id,
          app_secret: draft.app_secret,
          access_token: draft.access_token,
          graph_version: draft.graph_version,
        });
        const data = answer?.data || {};
        setChecks(data.checks || []);
        setVerdict(data.summary || '');
        setFlash({ tone: 'ok', text: data.summary || 'Connected. Next: paste the callback URL and verify token into Meta.' });
        return answer;
      } catch (err) {
        // A failed verdict still carries the checks that produced it, so the
        // screen points at the field Meta refused instead of a bare message.
        setChecks(err.data?.checks || []);
        setVerdict(err.data?.errors?.[0]?.message || err.message || 'That did not work');
        throw err;
      }
    });

    if (result) {
      // The credentials are sealed on the server; the browser keeps none of them.
      setDraft((current) => (current ? { ...current, app_secret: '', access_token: '' } : current));
      setEditing(false);
      reload();
    }
  };

  /** Details only — the tokens never travel through this route. */
  const saveDetails = async () => {
    const result = await run(
      () => whatsappAutomationAPI.updateAccount({
        phone_number_id: draft.phone_number_id,
        waba_id: draft.waba_id,
        meta_app_id: draft.meta_app_id,
        graph_version: draft.graph_version,
        ...(draft.app_secret.trim() ? { app_secret: draft.app_secret } : {}),
      }),
      'Details saved',
    );
    if (result) {
      setDraft((current) => (current ? { ...current, app_secret: '' } : current));
      reload();
    }
  };

  const check = async () => {
    const result = await run(() => whatsappAutomationAPI.check());
    if (result) reload();
  };

  /** Asks the server to repeat Meta's handshake and reports the actual answer. */
  const testWebhook = async () => {
    const result = await run(() => whatsappAutomationAPI.checkWebhook());
    if (!result) return;
    const data = result.data || {};
    setFlash({ tone: data.ok ? 'ok' : 'bad', text: data.message || 'The endpoint did not answer' });
  };

  const subscribe = async () => {
    const result = await run(
      () => whatsappAutomationAPI.subscribe(),
      'This app is subscribed to the WhatsApp account — deliveries will arrive',
    );
    if (result) reload();
  };

  const rotate = async () => {
    const result = await run(
      () => whatsappAutomationAPI.rotateVerifyToken(),
      'New verify token issued — paste it into Meta again',
    );
    if (result) { setShowWebhook(true); reload(); }
  };

  /**
   * Erases the connection: both tokens, the app secret, the number ids and the
   * handshake. The strip above the cards is the confirmation, so this runs from
   * its button and nowhere else. Local state is dropped with it, otherwise the
   * form would keep echoing values the server no longer holds.
   */
  const disconnect = async () => {
    const result = await run(() => whatsappAutomationAPI.disconnect(), 'Disconnected — every credential was erased');
    if (!result) return;
    setConfirming(false);
    setChecks([]);
    setVerdict('');
    setEditing(false);
    setShowWebhook(false);
    setWaiting(false);
    reload();
  };

  const copy = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(''), 1600);
    } catch {
      setFlash({ tone: 'bad', text: 'The browser blocked clipboard access — select and copy the text instead' });
    }
  };

  if (!draft) return <Loading rows={4} />;

  const url = account?.webhook?.callback_url || webhookUrl(configuredUrl);
  const verifyToken = account?.webhook?.verify_token || '';
  const handshakeAt = account?.webhook?.verified_at;
  const lastEventAt = account?.webhook?.last_event_at;
  const eventCount = account?.webhook?.event_count || 0;

  return (
    <Pane
      eyebrow="Channel"
      title="WhatsApp"
      description="The Meta Cloud API number this restaurant sends from. Credentials stay on the server and are never sent back to the browser."
    >
      <Flash flash={flash} onDismiss={() => setFlash(null)} />

      <div className="gl-row" style={{ justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <StepRail stage={stage} />
        <div className="gl-row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {account?.has_app_secret && (
            <span className="gl-badge gl-badge--success"><ShieldCheck size={11} /> App Secret configured</span>
          )}
          <Status value={account?.status || 'disconnected'} />
        </div>
      </div>

      {stage === 'error' && account?.failure_reason && (
        <div
          className="gl-row"
          role="alert"
          style={{
            gap: 10, padding: '10px 12px', borderRadius: 'var(--gl-r-md)', alignItems: 'flex-start',
            background: 'var(--gl-error-soft)', border: '1px solid var(--gl-error)',
          }}
        >
          <AlertCircle size={16} style={{ color: 'var(--gl-error)', flexShrink: 0, marginTop: 1 }} />
          <span style={{ flex: 1, fontSize: 12.5, fontWeight: 600, color: '#b91c1c' }}>{account.failure_reason}</span>
          <button type="button" className="gl-btn gl-btn-secondary gl-btn-sm" onClick={check} disabled={busy}>
            <RotateCw size={12} /> Check again
          </button>
        </div>
      )}

      {confirming && (
        <div
          className="gl-panel"
          role="alertdialog"
          style={{ borderColor: 'var(--gl-error)', background: 'var(--gl-error-soft)' }}
        >
          <div className="gl-panel-head">
            <div>
              <span className="gl-eyebrow">Disconnect</span>
              <h4 className="gl-h3" style={{ fontSize: 15 }}>Erase this connection?</h4>
            </div>
          </div>
          <p className="gl-muted" style={{ fontSize: 12.5, lineHeight: 1.7 }}>
            This deletes the access token, verify token, app secret, phone number ID, WhatsApp account ID and
            the handshake proof, and unsubscribes the app at Meta. The inbox and its messages are kept. You
            will paste the credentials again to connect.
          </p>
          <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
            <button type="button" className="gl-btn gl-btn-danger" onClick={disconnect} disabled={busy}>
              <Busy busy={busy} /> Disconnect everything
            </button>
            <button type="button" className="gl-btn gl-btn-ghost" onClick={() => setConfirming(false)} disabled={busy}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {formOpen && (
        <div className="gl-panel">
          <div className="gl-panel-head">
            <div>
              <span className="gl-eyebrow">{stage === 'details' ? 'Step 1' : 'Edit'}</span>
              <h4 className="gl-h3" style={{ fontSize: 15 }}>Credentials</h4>
            </div>
          </div>

          <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
            <Field
              label="Meta access token"
              help={account?.has_access_token
                ? `A token is stored (${account.token_hint || 'sealed'}). Paste a new one only to replace it.`
                : 'Permanent system-user token from Meta → WhatsApp → API setup.'}
            >
              <SecretInput
                value={draft.access_token}
                onChange={(e) => setDraft({ ...draft, access_token: e.target.value })}
                placeholder={account?.has_access_token ? '•••••••• (unchanged)' : 'EAAG…'}
              />
            </Field>
            <Field label="Phone number ID" help="Meta → WhatsApp → API setup. Digits only.">
              <input className={INPUT} inputMode="numeric" value={draft.phone_number_id} onChange={(e) => setDraft({ ...draft, phone_number_id: e.target.value })} placeholder="123456789012345" />
            </Field>
            <Field label="WhatsApp account ID" help="The WABA id. Subscribing the app to it is what lets deliveries arrive.">
              <input className={INPUT} inputMode="numeric" value={draft.waba_id} onChange={(e) => setDraft({ ...draft, waba_id: e.target.value })} placeholder="987654321098765" />
            </Field>
          </div>

          <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
            <Field label="App ID" help="App Dashboard → Settings → Basic. The numeric id shown above the secret.">
              <input
                className={INPUT}
                inputMode="numeric"
                value={draft.meta_app_id}
                onChange={(e) => setDraft({ ...draft, meta_app_id: e.target.value })}
                placeholder="1207473174896357"
              />
            </Field>
            <Field
              label="App secret"
              help={account?.has_app_secret
                ? 'App secret configured. Leave blank to keep the stored one.'
                : 'Every inbound delivery is signature-checked against it, so messages are rejected until it is saved.'}
            >
              <SecretInput
                value={draft.app_secret}
                onChange={(e) => setDraft({ ...draft, app_secret: e.target.value })}
                placeholder={account?.has_app_secret ? '•••••••• (unchanged)' : '32 hex characters'}
              />
            </Field>
            <Field label="Graph version" help="The version this number answers on. A later default bump never touches a working connection.">
              <input className={INPUT} value={draft.graph_version} onChange={(e) => setDraft({ ...draft, graph_version: e.target.value })} placeholder="v23.0" />
            </Field>
          </div>

          <p className="gl-help" style={{ marginTop: 8 }}>
            Nothing is stored until Meta accepts these values: an access token that Graph refuses never reaches the database.
            The verify token is generated for you on the next step.
          </p>

          <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end', marginTop: 10 }}>
            {editing && (
              <button type="button" className="gl-btn gl-btn-ghost" onClick={() => setEditing(false)} disabled={busy}>Cancel</button>
            )}
            <button type="button" className="gl-btn gl-btn-secondary" onClick={saveDetails} disabled={busy}><Busy busy={busy} /> Save details</button>
            <button type="button" className="gl-btn gl-btn-primary" onClick={connect} disabled={busy}>
              <ShieldCheck size={14} /> Connect and verify
            </button>
          </div>

          {checks.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <span className="gl-eyebrow">Meta's verdict</span>
              {verdict && <p className="gl-muted" style={{ fontSize: 12, margin: '4px 0 4px' }}>{verdict}</p>}
              {checks.map((row) => <CheckRow key={row.key} check={row} />)}
            </div>
          )}
        </div>
      )}

      {webhookOpen && (
        <div className="gl-panel">
          <div className="gl-panel-head">
            <div>
              <span className="gl-eyebrow">{stage === 'details' ? 'Webhook' : 'Step 2'}</span>
              <h4 className="gl-h3" style={{ fontSize: 15 }}>Point Meta at this API</h4>
            </div>
            <div className="gl-row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              {handshakeAt
                ? <span className="gl-badge gl-badge--success"><CheckCircle2 size={11} /> Handshake received</span>
                : <span className="gl-badge gl-badge--warning"><AlertCircle size={11} /> No handshake yet</span>}
            </div>
          </div>

          <CopyRow
            label="Callback URL"
            value={url}
            copyKey="url"
            copied={copied}
            onCopy={copy}
            hint={url
              ? 'Meta → App → WhatsApp → Configuration → Callback URL. It must be the public HTTPS address, not localhost.'
              : 'WHATSAPP_WEBHOOK_PUBLIC_URL is not set on the server, so Meta has no address to call.'}
          />

          {verifyToken ? (
            <CopyRow
              label="Verify token"
              value={verifyToken}
              copyKey="token"
              copied={copied}
              onCopy={copy}
              hint="Paste this exact value into Meta. If Meta says it cannot validate, the two have drifted apart — issue a new token and paste that one."
            />
          ) : (
            <div className="gl-field">
              <span className="gl-label">Verify token</span>
              <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="gl-btn gl-btn-secondary gl-btn-sm" onClick={rotate} disabled={busy}>
                  <RotateCw size={13} /> Generate verify token
                </button>
                <span className="gl-help">None exists yet. Generate one, then paste it into Meta — Meta must be given a value this server will echo back.</span>
              </div>
            </div>
          )}

          <ol className="gl-muted" style={{ fontSize: 12, marginTop: 10, paddingLeft: 18, lineHeight: 1.9 }}>
            <li>Paste both values into Meta → App → WhatsApp → Configuration.</li>
            <li>Subscribe to the <code className="gl-mono">messages</code> field.</li>
            <li>Press <strong>I have saved it</strong> — the handshake happens when Meta next calls this URL.</li>
            <li>Send a WhatsApp to your number; it appears in the <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" style={{ padding: '0 4px' }} onClick={() => go('inbox')}>Inbox</button>.</li>
          </ol>

          <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 10 }}>
            <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="gl-btn gl-btn-ghost" onClick={rotate} disabled={busy}>
                <RotateCw size={13} /> New verify token
              </button>
              <button type="button" className="gl-btn gl-btn-ghost" onClick={() => setEditing(true)} disabled={busy}>
                Edit details
              </button>
              {(account?.phone_number_id || account?.has_access_token) && (
                <button type="button" className="gl-btn gl-btn-ghost" onClick={() => setConfirming(true)} disabled={busy}>
                  <Power size={13} /> Disconnect
                </button>
              )}
            </div>
            <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="gl-btn gl-btn-ghost" onClick={testWebhook} disabled={busy}>
                <Plug size={13} /> Test endpoint
              </button>
              <button type="button" className="gl-btn gl-btn-secondary" onClick={check} disabled={busy}>
                <ShieldCheck size={13} /> Check credentials
              </button>
              <button type="button" className="gl-btn gl-btn-primary" onClick={() => setWaiting(true)} disabled={busy || waiting}>
                {waiting
                  ? <><Loader2 size={13} className="animate-spin" /> Waiting for Meta</>
                  : 'I have saved it — wait for the handshake'}
              </button>
            </div>
          </div>

          {waiting && (
            <p className="gl-help" style={{ marginTop: 8 }}>
              Listening for Meta's handshake on this verify token. Nothing else is needed on this screen — the card turns
              live by itself.
            </p>
          )}

          {stage === 'live' && (
            <div className="gl-row" style={{ justifyContent: 'flex-end', marginTop: 10 }}>
              <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => setShowWebhook(false)}>Hide setup</button>
            </div>
          )}
        </div>
      )}

      {!formOpen && stage === 'live' && (
        <div className="gl-panel">
          <div className="gl-panel-head">
            <div>
              <span className="gl-eyebrow">Step 3</span>
              <h4 className="gl-h3" style={{ fontSize: 15 }}>Receiving</h4>
            </div>
            <div className="gl-row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <Status value={account?.status || 'connected'} />
            </div>
          </div>

          <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <span className="gl-badge gl-badge--success"><Phone size={11} /> {account?.display_phone_number || account?.phone_number_id}</span>
            {account?.verified_name && <span className="gl-badge gl-badge--neutral">{account.verified_name}</span>}
            {account?.quality_rating && <span className="gl-badge gl-badge--info">Quality: {account.quality_rating}</span>}
            <span className="gl-badge gl-badge--neutral">Graph {account?.graph_version || '—'}</span>
          </div>

          <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', marginTop: 12 }}>
            {[
              ['Handshake', handshakeAt ? timeAgo(handshakeAt) : '—'],
              ['Last delivery', lastEventAt ? timeAgo(lastEventAt) : 'none yet'],
              ['Deliveries received', String(eventCount)],
              ['Token expires', account?.token_expires_at ? when(account.token_expires_at) : 'never / unknown'],
            ].map(([label, value]) => (
              <div key={label} className="gl-stack" style={{ gap: 2 }}>
                <span className="gl-eyebrow">{label}</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{value}</span>
              </div>
            ))}
          </div>

          <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 12 }}>
            <button type="button" className="gl-btn gl-btn-ghost" onClick={() => setConfirming(true)} disabled={busy}>
              <Power size={13} /> Disconnect
            </button>
            <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="gl-btn gl-btn-ghost" onClick={() => { setWaiting(false); setShowWebhook(true); }}>
                <Copy size={13} /> Webhook setup
              </button>
              <button type="button" className="gl-btn gl-btn-secondary" onClick={subscribe} disabled={busy}>
                <Send size={13} /> Re-send subscription
              </button>
              <button type="button" className="gl-btn gl-btn-secondary" onClick={() => setEditing(true)} disabled={busy}>
                Edit details
              </button>
              <button type="button" className="gl-btn gl-btn-primary" onClick={check} disabled={busy}>
                <Busy busy={busy} /> Check again
              </button>
            </div>
          </div>
        </div>
      )}
    </Pane>
  );
};

// ── Team & permissions ──────────────────────────────────────────────────────

const ROLES = [
  { value: 'admin', label: 'Admin — full control' },
  { value: 'agent', label: 'Agent — inbox & contacts' },
  { value: 'viewer', label: 'Viewer — read only' },
];

const TeamPane = () => {
  const { data, loading, error, reload } = useLoader(() => whatsappAutomationAPI.team.list());
  const candidates = useLoader(() => whatsappAutomationAPI.team.candidates());
  const { busy, flash, setFlash, run } = useAction();
  const [pick, setPick] = useState('');
  const [role, setRole] = useState('agent');

  const rows = data || [];
  const available = candidates.data || [];

  const add = async () => {
    if (!pick) { setFlash({ tone: 'bad', text: 'Pick a staff member first' }); return; }
    const result = await run(() => whatsappAutomationAPI.team.add({ user_id: pick, role }), 'Added to the WhatsApp team');
    if (result) { setPick(''); reload(); candidates.reload(); }
  };

  const changeRole = async (row, next) => {
    const result = await run(() => whatsappAutomationAPI.team.updateRole(row._id, next), 'Role updated');
    if (result) reload(true);
  };

  const remove = async (row) => {
    const result = await run(async () => {
      await whatsappAutomationAPI.team.remove(row._id);
      await reload(true);
      await candidates.reload(true);
    }, 'Removed from the WhatsApp team');
    return result;
  };

  return (
    <Pane
      eyebrow="Access"
      title="Team & permission"
      description="Who may answer WhatsApp chats. This list is separate from ERP logins — a waiter can be an agent here without gaining any other admin screen."
    >
      <Flash flash={flash} onDismiss={() => setFlash(null)} />

      <div className="gl-panel">
        <div className="gl-panel-head">
          <div>
            <span className="gl-eyebrow">Invite</span>
            <h4 className="gl-h3" style={{ fontSize: 15 }}>Add a staff member</h4>
          </div>
        </div>
        <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <select className={INPUT} style={{ flex: 1, minWidth: 200 }} value={pick} onChange={(e) => setPick(e.target.value)}>
            <option value="">{available.length ? 'Choose a staff member' : 'Everyone active is already added'}</option>
            {available.map((user) => (
              <option key={user._id} value={user._id}>{user.name} · {user.role}</option>
            ))}
          </select>
          <select className={INPUT} style={{ width: 220 }} value={role} onChange={(e) => setRole(e.target.value)}>
            {ROLES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          <button type="button" className="gl-btn gl-btn-primary" onClick={add} disabled={busy || !pick}><Busy busy={busy} /> Add</button>
        </div>
      </div>

      {loading && !rows.length ? <Loading /> : error ? (
        <Empty icon={Users} title="Could not load the team" body={error} />
      ) : rows.length === 0 ? (
        <Empty icon={Users} title="Nobody on the WhatsApp team yet" body="Add the people who answer customer chats." />
      ) : (
        <div className="gl-table-wrap">
          <table className="gl-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>ERP role</th>
                <th>WhatsApp role</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row._id}>
                  <td>
                    <div style={{ fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{row.name}</div>
                    <div className="gl-muted" style={{ fontSize: 11 }}>{row.email || '—'}</div>
                  </td>
                  <td>
                    <span className="gl-badge gl-badge--neutral">{row.erp_role || 'removed'}</span>
                  </td>
                  <td>
                    <select className={INPUT} style={{ maxWidth: 190, height: 32, fontSize: 12 }} value={row.role} onChange={(e) => changeRole(row, e.target.value)}>
                      {ROLES.map((option) => <option key={option.value} value={option.value}>{option.value}</option>)}
                    </select>
                  </td>
                  <td>
                    <div className="gl-row" style={{ justifyContent: 'flex-end' }}>
                      <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => remove(row)} aria-label={`Remove ${row.name}`}>Remove</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="gl-panel">
        <p className="gl-help">
          <strong>Admin</strong> manages the number, templates and campaigns. <strong>Agent</strong> answers the inbox and edits contacts.
          <strong> Viewer</strong> can read everything but change nothing. These labels are recorded for the WhatsApp module; ERP permissions are unchanged.
        </p>
      </div>
    </Pane>
  );
};

// ── Business profile ────────────────────────────────────────────────────────

const ProfilePane = () => {
  const { data, loading, error, reload } = useLoader(() => whatsappAutomationAPI.getProfile());
  const { busy, flash, setFlash, run } = useAction();
  const [draft, setDraft] = useState(null);

  useEffect(() => {
    if (!data) return;
    setDraft({
      display_name: data.display_name || '',
      about: data.about || '',
      address: data.address || '',
      hours: data.hours || '',
      website: data.website || '',
    });
  }, [data]);

  const save = async () => {
    const result = await run(() => whatsappAutomationAPI.updateProfile(draft));
    if (result) {
      if (result.synced) setFlash({ tone: 'ok', text: 'Saved and pushed to WhatsApp' });
      else if (result.sync_error) setFlash({ tone: 'bad', text: `Saved here, but Meta rejected the push: ${result.sync_error}` });
      else setFlash({ tone: 'ok', text: 'Saved — connect the number to publish it to WhatsApp' });
      reload(true);
    }
  };

  if (loading && !draft) return <Loading rows={4} />;
  if (error) return <Empty icon={Store} title="Could not load the profile" body={error} />;
  if (!draft) return null;

  return (
    <Pane
      eyebrow="Identity"
      title="Business profile"
      description="What customers see when they open the chat. Values are stored here; they are pushed to Meta whenever the number is connected."
    >
      <Flash flash={flash} onDismiss={() => setFlash(null)} />

      <div className="gl-panel">
        <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
          <Field label="Display name">
            <input className={INPUT} value={draft.display_name} onChange={(e) => setDraft({ ...draft, display_name: e.target.value })} placeholder="Biryani Box" />
          </Field>
          <Field label="Website">
            <input className={INPUT} value={draft.website} onChange={(e) => setDraft({ ...draft, website: e.target.value })} placeholder="https://biriyani-box.com" />
          </Field>
        </div>

        <Field label="About" help="Up to 139 characters — the line under your name in WhatsApp.">
          <input className={INPUT} value={draft.about} onChange={(e) => setDraft({ ...draft, about: e.target.value })} placeholder="Slow-cooked biryani, since 2019." />
        </Field>

        <Field label="Address">
          <input className={INPUT} value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} placeholder="12, Anna Nagar Main Road, Chennai" />
        </Field>

        <Field label="Opening hours" help="Free text; also used by the assistant when it answers timing questions.">
          <textarea className={TEXTAREA} rows={2} value={draft.hours} onChange={(e) => setDraft({ ...draft, hours: e.target.value })} placeholder="Every day, 11:00 – 23:00" />
        </Field>

        <div className="gl-row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="gl-btn gl-btn-primary" onClick={save} disabled={busy}><Busy busy={busy} /> Save profile</button>
        </div>
      </div>
    </Pane>
  );
};

// ── Module shell ────────────────────────────────────────────────────────────

export default function WhatsAppAutomation({ initialSub, onSubChange }) {
  const [sub, setSub] = useState(subOf(initialSub));

  // The dashboard owns the URL; when it changes (back/forward, deep link) follow it.
  useEffect(() => {
    const next = subOf(initialSub);
    setSub((current) => (current === next ? current : next));
  }, [initialSub]);

  const go = (next) => {
    setSub(next);
    if (onSubChange) onSubChange(next);
  };

  // One context load serves the shell: connection state for the banners and the
  // template list the campaign editor needs.
  const context = useLoader(
    () => Promise.all([whatsappAutomationAPI.overview(), whatsappAutomationAPI.templates.list()])
      .then(([overview, templates]) => ({
        overview: overview.data,
        templates: templates.data,
      })),
    [],
  );

  const overview = context.data?.overview;
  const templates = context.data?.templates || [];
  const account = overview?.account;
  const connected = Boolean(account?.phone_number_id && account?.has_access_token);

  const active = useMemo(() => AUTOMATION_SUBS.find((item) => item.id === sub) || AUTOMATION_SUBS[0], [sub]);

  const pane = (() => {
    switch (sub) {
      case 'inbox':
        return <InboxPane connected={connected} />;
      case 'campaigns':
        return <CampaignsPane templates={templates} connected={connected} />;
      case 'templates':
        return <TemplatesPane />;
      case 'chatbots':
        return <ChatBotsPane />;
      case 'assistant':
        return <AssistantPane />;
      case 'analytics':
        return <AnalyticsPane />;
      case 'whatsapp':
        return <WhatsAppPane account={account} webhookUrl={overview?.webhook_url} reload={() => context.reload(true)} go={go} />;
      case 'team':
        return <TeamPane />;
      case 'profile':
        return <ProfilePane />;
      default:
        return (
          <OverviewPane
            overview={overview}
            connected={connected}
            go={go}
            reload={() => context.reload()}
          />
        );
    }
  })();

  return (
    <div className="gl-page" style={{ padding: 0 }}>
      <div className="gl-stack" style={{ gap: 14 }}>
        {/* Module nav — a scrollable chip rail keeps ten screens reachable on a phone. */}
        <div
          style={{
            position: 'sticky', top: 0, zIndex: 5, padding: '8px 0',
            background: 'linear-gradient(180deg, #F8FAFC 70%, rgba(248,250,252,0))',
          }}
        >
          <div className="gl-row" style={{ gap: 6, overflowX: 'auto', paddingBottom: 6 }} role="tablist" aria-label="Automation sections">
            {AUTOMATION_SUBS.map((item) => {
              const Icon = item.icon;
              const selected = item.id === sub;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => go(item.id)}
                  className={`gl-chip gl-chip--interactive ${selected ? 'is-active' : ''}`}
                  style={{ flexShrink: 0, height: 30, fontSize: 12, fontWeight: selected ? 700 : 600 }}
                >
                  <Icon size={13} />
                  {item.label}
                  {item.id === 'inbox' && (overview?.stats?.unread || 0) > 0 && (
                    <span style={{ background: 'var(--gl-accent)', color: '#fff', fontSize: 9, fontWeight: 800, borderRadius: 999, padding: '0 5px' }}>
                      {overview.stats.unread}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {context.error && !context.data ? (
          <Empty icon={Plug} title="Could not reach the automation API" body={context.error} />
        ) : context.loading && !context.data ? (
          <Loading rows={4} />
        ) : pane}
      </div>
    </div>
  );
}
