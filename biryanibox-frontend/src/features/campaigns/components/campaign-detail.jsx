import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, Loader2, Pause, Pencil, Play, RefreshCw, Send, Trash2, Upload, XCircle,
} from 'lucide-react';

import {
  addRecipients, cancelCampaign, deleteCampaign, fetchCampaign, fetchCampaignOptions,
  fetchRecipientsCsv, pauseCampaign, readError, removeRecipient, resumeCampaign,
  startCampaign, testCampaign, updateCampaign,
} from '../api';
import { normalisePhone } from '../recipients';
import { istClock, istWhen } from '../time';
import { AddNumbersSheet } from './add-numbers-sheet';
import { CampaignForm } from './campaign-form';
import { RecipientEditor } from './recipient-editor';
import { StatusPill } from './status-pill';
import { Table } from './table';
import HoldToDeleteButton from '../../../components/micro/HoldToDeleteButton';
import { useDownloadFX, DownloadStatusIcon, downloadStatusLabel } from '../../../components/micro/useDownloadFX';

/** The same interval the Inbox thread polls at while a send is in flight. */
const POLL_MS = 3000;

const FIELD = {
  height: 40,
  fontSize: 13.5,
  padding: '0 12px',
};

/**
 * One campaign.
 *
 * Delivery and read come from the messages the webhook has updated, so this
 * screen is a view of what Meta confirmed, not of what AOTMS hoped. While the
 * campaign is running it re-reads every three seconds rather than pretending a
 * progress bar is live when it is a snapshot.
 */
export function CampaignDetail({ id, onBack, notify }) {
  const [campaign, setCampaign] = useState(null);
  const [recipients, setRecipients] = useState([]);
  const [cursor, setCursor] = useState(null);
  const cursorRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [editing, setEditing] = useState(false);
  const [options, setOptions] = useState(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testTo, setTestTo] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newRows, setNewRows] = useState([]);
  const [addingBusy, setAddingBusy] = useState(false);
  const csvDl = useDownloadFX();

  function apply(payload) {
    setCampaign(payload.campaign);
    // A campaign that started has new rows at the top; replacing the first
    // page keeps the order the server sorts by.
    setRecipients((current) => (
      cursorRef.current === null ? payload.recipients.items : current
    ));

    if (cursorRef.current === null) {
      cursorRef.current = payload.recipients.nextCursor;
      setCursor(payload.recipients.nextCursor);
    }
  }

  useEffect(() => {
    let active = true;

    fetchCampaign(id)
      .then((payload) => {
        if (active) apply(payload);
      })
      .catch((caught) => {
        if (active) setError(readError(caught));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
    // `apply` reads only refs and setters, so the id and the retry are the
    // whole dependency set.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, attempt]);

  const status = campaign?.status ?? null;

  useEffect(() => {
    if (status !== 'RUNNING') return undefined;

    const timer = setInterval(() => {
      fetchCampaign(id)
        .then(apply)
        .catch(() => {
          // A failed poll keeps the last confirmed numbers on screen; the next
          // one either succeeds or the screen still shows what it knew.
        });
    }, POLL_MS);

    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, status]);

  async function act(label, run, done) {
    setBusy(label);
    setError(null);

    try {
      apply(await run());
      notify?.({ tone: 'ok', text: done });
    } catch (caught) {
      setError(readError(caught));
    } finally {
      setBusy(null);
    }
  }

  async function loadMore() {
    if (!cursor) return;

    setLoadingMore(true);

    try {
      const next = await fetchCampaign(id, cursor);
      setRecipients((current) => [...current, ...next.recipients.items]);
      cursorRef.current = next.recipients.nextCursor;
      setCursor(next.recipients.nextCursor);
    } catch (caught) {
      setError(readError(caught));
    } finally {
      setLoadingMore(false);
    }
  }

  async function openEditor() {
    setError(null);

    try {
      const next = options ?? (await fetchCampaignOptions());
      setOptions(next);
      setEditing(true);
    } catch (caught) {
      setError(readError(caught));
    }
  }

  async function removeCampaign() {
    setBusy('delete');
    setError(null);

    try {
      await deleteCampaign(id);
      notify?.({ tone: 'ok', text: 'The draft is deleted.' });
      onBack();
    } catch (caught) {
      setError(readError(caught));
      setBusy(null);
      setConfirmingDelete(false);
    }
  }

  async function sendTest(event) {
    event.preventDefault();

    const digits = testTo.replace(/\D/g, '');

    if (digits.length < 6) return;

    setBusy('test');
    setError(null);

    try {
      await testCampaign(id, digits);
      notify?.({
        tone: 'ok',
        text: `A test is on its way to ${digits}. It arrives in the Inbox as its own thread.`,
      });
      setTesting(false);
      setTestTo('');
    } catch (caught) {
      setError(readError(caught));
    } finally {
      setBusy(null);
    }
  }

  async function downloadCsv() {
    if (!campaign) return;

    setError(null);

    try {
      await csvDl.run(async () => {
        const blob = await fetchRecipientsCsv(campaign.id);
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');

        link.href = url;
        link.download = `${slugOf(campaign.name)}-recipients.csv`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        return true;
      });
    } catch (caught) {
      setError(readError(caught));
    }
  }

  /**
   * The first page again, from the top. Attaching numbers puts new rows in the
   * list, and the page that was already loaded is no longer the whole story.
   */
  async function reloadRecipients() {
    const payload = await fetchCampaign(id);

    cursorRef.current = payload.recipients.nextCursor;
    setCursor(payload.recipients.nextCursor);
    setCampaign(payload.campaign);
    setRecipients(payload.recipients.items);
  }

  async function saveRecipients() {
    if (newRows.length === 0) return;

    setAddingBusy(true);
    setError(null);

    // A campaign that sends to tags has no list of its own, and adding numbers
    // is the moment that changes: the audience becomes these rows. If the
    // import lands nothing the switch is undone, so a failed upload leaves the
    // campaign exactly as it was.
    const switching = !listAudience;
    let switched = false;

    try {
      if (switching) {
        await updateCampaign(id, { audienceSource: 'LIST' });
        switched = true;
      }

      const added = await addRecipients(
        id,
        newRows.map((row) => ({
          phone: row.phone,
          name: row.name.trim() || undefined,
          email: row.email.trim() || undefined,
          identity: row.identity.trim() || undefined,
        })),
      );

      setCampaign(added.campaign);
      setAdding(false);
      setNewRows([]);
      notify?.({
        tone: 'ok',
        text: [
          importTitle(added.recipients),
          importDetail(added.recipients),
          switching ? 'The campaign now sends to this list.' : '',
        ].filter(Boolean).join(' '),
      });
      await reloadRecipients();
    } catch (caught) {
      if (switched) {
        try {
          await updateCampaign(id, {
            audienceSource: 'SEGMENT',
            audienceTags: campaign.audienceTags,
          });
        } catch {
          // The campaign is a list now and still editable; the error below is
          // the one the owner has to read.
        }
      }

      setError(readError(caught));
    } finally {
      setAddingBusy(false);
    }
  }

  async function dropRecipient(recipient) {
    setBusy(recipient.id);
    setError(null);

    try {
      const next = await removeRecipient(id, recipient.id);

      setCampaign(next.campaign);
      setRecipients((current) => current.filter((row) => row.id !== recipient.id));
      notify?.({
        tone: 'ok',
        text: `${recipient.waId} is out of the audience. The campaign now holds ${next.recipients.total} number${next.recipients.total === 1 ? '' : 's'}.`,
      });
    } catch (caught) {
      setError(readError(caught));
    } finally {
      setBusy(null);
    }
  }

  if (loading && !campaign) {
    return (
      <div
        className="gl-panel"
        style={{ display: 'grid', height: 256, placeItems: 'center' }}
      >
        <Loader2 size={20} className="animate-spin" style={{ color: 'var(--gl-ink-muted)' }} />
      </div>
    );
  }

  if (!campaign) {
    return (
      <div className="gl-panel" style={{ padding: 24 }}>
        <h2 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>
          The campaign could not be read
        </h2>
        <p className="gl-muted" style={{ margin: '6px 0 0', maxWidth: 560, fontSize: 13 }}>
          {error ?? 'That campaign does not exist, or it belongs to another workspace.'}
        </p>
        <div className="gl-row" style={{ marginTop: 16, gap: 8, flexWrap: 'wrap' }}>
          <button
            className="gl-btn gl-btn-secondary"
            onClick={() => {
              setLoading(true);
              setError(null);
              setAttempt((count) => count + 1);
            }}
            type="button"
          >
            <RefreshCw size={15} />
            Try again
          </button>
          <button className="gl-btn gl-btn-ghost" onClick={onBack} type="button">
            Back to campaigns
          </button>
        </div>
      </div>
    );
  }

  const settled = campaign.counts.sent + campaign.counts.failed + campaign.counts.skipped;
  const percent = campaign.counts.total === 0
    ? 0
    : Math.min(100, Math.round((settled / campaign.counts.total) * 100));

  const editable = campaign.status === 'DRAFT' || campaign.status === 'SCHEDULED';

  // A list campaign sends to the rows on this page and to nobody else, so the
  // rows can be extended or removed while the send has not started.
  const listAudience = campaign.audienceSource === 'LIST';
  const canEditList = editable && listAudience;
  // How the tag audience reads on screen: the tags themselves, or everyone.
  const audienceLabel = campaign.audienceTags.length > 0 ? campaign.audienceTags.join(', ') : 'everyone';

  const recipientColumns = [
    { key: 'wa_id', label: 'Number' },
    { key: 'name', label: 'Name' },
    ...(listAudience
      ? [
        { key: 'email', label: 'Email' },
        { key: 'identity', label: 'Identity' },
      ]
      : []),
    { key: 'status', label: 'Send' },
    { key: 'reason', label: 'Reason' },
    { key: 'delivered', label: 'Delivered' },
    { key: 'read', label: 'Read' },
    ...(canEditList ? [{ key: 'action', label: '', className: 'is-num' }] : []),
  ];

  // The numbers already loaded, so the Add panel can say a re-import adds
  // nothing twice instead of quietly doubling the audience.
  const knownNumbers = new Set();

  for (const row of recipients) {
    const waId = normalisePhone(row.waId);

    if (waId) knownNumbers.add(waId);
  }

  return (
    <div className="gl-stack" style={{ gap: 18 }}>
      <button
        className="gl-btn gl-btn-ghost gl-btn-sm"
        onClick={onBack}
        style={{ alignSelf: 'flex-start' }}
        type="button"
      >
        <ArrowLeft size={14} />
        All campaigns
      </button>

      <div className="gl-panel">
        <div className="gl-panel-head">
          <div style={{ minWidth: 0 }}>
            <span className="gl-eyebrow">Campaign</span>
            <h3 className="gl-h3" style={{ margin: 0 }}>{campaign.name}</h3>
            <p className="gl-muted" style={{ margin: '4px 0 0', fontSize: 12.5 }}>
              {`${campaign.template.category.toLowerCase()} template · ${campaign.template.name} · ${campaign.template.language}`}
            </p>
          </div>

          <div className="gl-row" style={{ flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end' }}>
            {campaign.status === 'RUNNING' ? (
              <button
                className="gl-btn gl-btn-secondary gl-btn-sm"
                disabled={busy !== null}
                onClick={() => act('pause', () => pauseCampaign(campaign.id), 'The campaign is paused. Nothing new is sent until it resumes.')}
                type="button"
              >
                <Pause size={14} />
                Pause
              </button>
            ) : null}

            {campaign.status === 'PAUSED' ? (
              <button
                className="gl-btn gl-btn-secondary gl-btn-sm"
                disabled={busy !== null}
                onClick={() => act('resume', () => resumeCampaign(campaign.id), 'The campaign is running again.')}
                type="button"
              >
                <Play size={14} />
                Resume
              </button>
            ) : null}

            {editable ? (
              <>
                <button
                  className="gl-btn gl-btn-primary gl-btn-sm"
                  disabled={busy !== null}
                  onClick={() => act('start', () => startCampaign(campaign.id), 'The campaign started. Recipients are sent in order.')}
                  type="button"
                >
                  <Play size={14} />
                  Start now
                </button>

                <button
                  className="gl-btn gl-btn-secondary gl-btn-sm"
                  disabled={busy !== null}
                  onClick={openEditor}
                  type="button"
                >
                  <Pencil size={14} />
                  Edit
                </button>

                {/* Uploading is how a campaign gets particular numbers, so the
                    action is offered on a tag campaign too; the sheet says the
                    audience switches to the list being uploaded. */}
                <button
                  className="gl-btn gl-btn-secondary gl-btn-sm"
                  disabled={busy !== null}
                  onClick={() => setAdding(true)}
                  type="button"
                >
                  <Upload size={14} />
                  Upload leads
                </button>

                <button
                  className="gl-btn gl-btn-ghost gl-btn-sm"
                  disabled={busy !== null}
                  onClick={() => setConfirmingDelete(true)}
                  type="button"
                >
                  <Trash2 size={14} />
                  Delete
                </button>
              </>
            ) : null}

            {campaign.status === 'RUNNING' || campaign.status === 'PAUSED' ? (
              <button
                className="gl-btn gl-btn-ghost gl-btn-sm"
                disabled={busy !== null}
                onClick={() => act('cancel', () => cancelCampaign(campaign.id), 'The campaign is cancelled. The rest of the audience is skipped.')}
                type="button"
              >
                <XCircle size={14} />
                Cancel
              </button>
            ) : null}

            <button
              className="gl-btn gl-btn-secondary gl-btn-sm"
              disabled={busy !== null}
              onClick={() => setTesting((open) => !open)}
              type="button"
            >
              <Send size={14} />
              Send a test
            </button>

            <button
              className="gl-btn gl-btn-secondary gl-btn-sm"
              disabled={busy !== null || csvDl.status === 'busy'}
              onClick={downloadCsv}
              aria-live="polite"
              type="button"
            >
              <DownloadStatusIcon status={csvDl.status} size={14} />
              {downloadStatusLabel(csvDl.status, 'CSV')}
            </button>
          </div>
        </div>

        <div className="gl-row" style={{ flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <StatusPill status={campaign.status} />
          <span className="gl-muted" style={{ fontSize: 12.5 }}>
            {listAudience
              ? `Audience: ${campaign.counts.total} number${campaign.counts.total === 1 ? '' : 's'} added to this campaign`
              : campaign.audienceTags.length > 0
                ? `Audience: ${campaign.audienceTags.join(', ')}`
                : 'Audience: everyone'}
          </span>
          <span className="gl-muted" style={{ fontSize: 12.5 }}>
            · {whenOf(campaign)}
          </span>
        </div>
      </div>

      {confirmingDelete ? (
        <div
          style={{
            borderRadius: 'var(--gl-r-md)',
            border: '1px solid rgba(220,38,38,0.35)',
            background: 'var(--gl-error-soft)',
            padding: '10px 12px',
          }}
        >
          <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.6, color: 'var(--gl-ink)' }}>
            Delete “{campaign.name}”? It has not been sent, so there is no
            history to keep. This cannot be undone.
          </p>
          <div className="gl-row" style={{ marginTop: 8, gap: 8, flexWrap: 'wrap' }}>
            <HoldToDeleteButton
              className="gl-btn gl-btn-danger gl-btn-sm"
              disabled={busy !== null}
              onConfirm={removeCampaign}
              ariaLabel="Press and hold to delete the draft"
              title="Press and hold to delete the draft"
              holdLabel="Keep holding…"
            >
              {busy === 'delete' ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
              Hold to delete draft
            </HoldToDeleteButton>
            <button className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => setConfirmingDelete(false)} type="button">
              Keep it
            </button>
          </div>
        </div>
      ) : null}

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

      {testing ? (
        <form
          className="gl-panel"
          onSubmit={sendTest}
          style={{ padding: 12, borderRadius: 'var(--gl-r-md)', boxShadow: 'none' }}
        >
          <div className="gl-row" style={{ flexWrap: 'wrap', alignItems: 'flex-end', gap: 8 }}>
            <div className="gl-field" style={{ minWidth: 192, flex: 1 }}>
              <label className="gl-label" htmlFor="campaign-test-number">Send a test to</label>
              <input
                className="gl-input"
                id="campaign-test-number"
                inputMode="tel"
                onChange={(event) => setTestTo(event.target.value)}
                placeholder="919876543210"
                style={FIELD}
                value={testTo}
              />
            </div>
            <button
              className="gl-btn gl-btn-primary"
              disabled={busy !== null || testTo.replace(/\D/g, '').length < 6}
              type="submit"
            >
              {busy === 'test' ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
              Send test
            </button>
            <button className="gl-btn gl-btn-ghost" onClick={() => setTesting(false)} type="button">
              Close
            </button>
          </div>
          <p className="gl-muted" style={{ margin: '8px 0 0', fontSize: 11.5 }}>
            A test is one real message with these values filled from the
            recipient. It is not part of the audience and is not counted.
          </p>
        </form>
      ) : null}

      <section
        style={{
          borderRadius: 'var(--gl-r-lg)',
          border: '1px solid var(--gl-line)',
          background: 'var(--gl-surface)',
          padding: 16,
        }}
      >
        <div className="gl-row" style={{ flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>Progress</h2>
          <p className="gl-muted" style={{ margin: 0, fontSize: 12.5, fontVariantNumeric: 'tabular-nums' }}>
            {settled} of {campaign.counts.total} contacts · {campaign.counts.skipped} skipped
          </p>
        </div>

        <div
          aria-label="Contacts handled"
          aria-valuemax={campaign.counts.total}
          aria-valuemin={0}
          aria-valuenow={settled}
          role="progressbar"
          style={{
            marginTop: 8,
            height: 8,
            overflow: 'hidden',
            borderRadius: 'var(--gl-r-pill)',
            background: 'var(--gl-surface-sunken)',
          }}
        >
          <div
            style={{
              width: `${percent}%`,
              height: '100%',
              borderRadius: 'var(--gl-r-pill)',
              background: 'var(--gl-success)',
              transition: 'width 500ms var(--gl-ease)',
            }}
          />
        </div>
      </section>

      <section>
        <dl
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
            gap: 8,
            margin: 0,
          }}
        >
          <InsightCell label="Total" value={campaign.counts.total} />
          <InsightCell label="Sent" value={campaign.insights.SENT} />
          <InsightCell label="Delivered" value={campaign.insights.DELIVERED} />
          <InsightCell label="Read" value={campaign.insights.READ} />
          <InsightCell label="Failed" value={campaign.insights.FAILED} />
        </dl>

        <p className="gl-muted" style={{ margin: '8px 0 0', fontSize: 11.5 }}>
          Meta bills each delivered message at its own rate, priced by country
          and volume tier — never per campaign, so no amount is shown here and
          no campaign is ever described as free. Meta&apos;s own figures sit on
          the template&apos;s page, one screen away.
        </p>
      </section>

      <section>
        <div className="gl-row" style={{ flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
          <h2 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>Recipients</h2>
          <p className="gl-muted" style={{ margin: 0, fontSize: 12 }}>
            {listAudience
              ? 'The numbers this campaign sends to. A repeated number is folded into one row as it arrives.'
              : 'Delivery and read are the message\u2019s own status, as Meta reported it.'}
          </p>
        </div>

        {/* A campaign that has left draft keeps the audience it started with, so
            the Upload leads button is gone; say why instead of leaving a reader
            hunting for it. */}
        {listAudience && !editable ? (
          <p className="gl-help" style={{ margin: '0 0 8px' }}>
            {campaign.status === 'RUNNING' || campaign.status === 'PAUSED'
              ? 'This campaign is already sending, so its audience is fixed. Upload leads to a draft or a scheduled campaign instead.'
              : 'This campaign has finished, so its audience is fixed. Upload leads to a draft or a scheduled campaign instead.'}
          </p>
        ) : null}

        {/* A tag campaign has no file of its own, which is where someone
            looking for an upload gives up — unless the screen says the upload
            is what turns it into a list. */}
        {!listAudience && editable ? (
          <p className="gl-help" style={{ margin: '0 0 8px' }}>
            This campaign sends to contacts by tag ({audienceLabel}). Upload leads to send it to a list
            of numbers instead — its audience switches to that list when the first numbers are added.
          </p>
        ) : null}

        <Table
          columns={recipientColumns}
          empty={(
            <div className="gl-stack" style={{ gap: 8, alignItems: 'center' }}>
              <p className="gl-muted" style={{ margin: 0, fontSize: 12.5 }}>
                {listAudience
                  ? canEditList
                    ? 'No numbers yet. Add them one at a time, or import an Excel sheet or CSV.'
                    : 'This campaign has no numbers in its audience.'
                  : editable
                    ? 'The audience is read from the tags when the campaign starts. Upload a list to send it to particular numbers instead.'
                    : 'The audience is read from the tags when the campaign starts, so this list is empty until then.'}
              </p>
              {editable ? (
                <button className="gl-btn gl-btn-secondary gl-btn-sm" onClick={() => setAdding(true)} type="button">
                  <Upload size={14} />
                  Upload leads
                </button>
              ) : null}
            </div>
          )}
          rows={recipients.map((recipient) => [
            <span
              key="wa_id"
              style={{ display: 'block', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', fontSize: 12.5, whiteSpace: 'nowrap', color: 'var(--gl-ink-strong)' }}
            >
              {recipient.waId}
            </span>,
            <span
              key="name"
              style={{ display: 'block', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 13 }}
            >
              {recipient.contactName ?? '—'}
            </span>,
            ...(listAudience
              ? [
                <span
                  key="email"
                  style={{ display: 'block', maxWidth: 192, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 12.5, color: 'var(--gl-ink-muted)' }}
                  title={recipient.email ?? undefined}
                >
                  {recipient.email ?? '—'}
                </span>,
                <span
                  key="identity"
                  style={{ display: 'block', maxWidth: 112, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 12.5, color: 'var(--gl-ink-muted)' }}
                  title={recipient.externalId ?? undefined}
                >
                  {recipient.externalId ?? '—'}
                </span>,
              ]
              : []),
            <span
              className={`gl-badge gl-badge--${recipient.status === 'FAILED' ? 'error' : recipient.status === 'SENT' ? 'success' : 'neutral'}`}
              key="status"
            >
              {recipientLabel(recipient)}
            </span>,
            <span
              key="reason"
              style={{ display: 'block', maxWidth: 224, fontSize: 12, lineHeight: 1.5, color: 'var(--gl-ink-muted)' }}
              title={recipient.errorReason ?? undefined}
            >
              {recipient.errorReason ?? '—'}
            </span>,
            <span
              key="delivered"
              style={{ display: 'block', fontSize: 12, whiteSpace: 'nowrap', color: 'var(--gl-ink-muted)' }}
            >
              {istClock(recipient.deliveredAt)}
            </span>,
            <span
              key="read"
              style={{ display: 'block', fontSize: 12, whiteSpace: 'nowrap', color: 'var(--gl-ink-muted)' }}
            >
              {istClock(recipient.readAt)}
            </span>,
            ...(canEditList
              ? [
                <button
                  aria-label={`Remove ${recipient.waId} from the audience`}
                  className="gl-btn gl-btn-ghost gl-btn-sm"
                  disabled={busy !== null}
                  key="action"
                  onClick={() => void dropRecipient(recipient)}
                  style={{ padding: '0 6px' }}
                  type="button"
                >
                  {busy === recipient.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                </button>,
              ]
              : []),
          ])}
        />

        {cursor ? (
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 12 }}>
            <button className="gl-btn gl-btn-secondary" disabled={loadingMore} onClick={loadMore} type="button">
              {loadingMore ? <Loader2 size={15} className="animate-spin" /> : null}
              Load more
            </button>
          </div>
        ) : null}
      </section>

      {/* Opened from Upload leads, above the fold, the way AOTMS slides its
          sheet in — the table underneath can be long, so a panel appended to
          the page reads as though the button did nothing. */}
      {adding ? (
        <AddNumbersSheet
          ariaLabel={`Upload leads to ${campaign.name}`}
          onClose={() => {
            setAdding(false);
            setNewRows([]);
          }}
          subtitle={listAudience
            ? `Add a row by hand, or import an Excel sheet or CSV. Numbers join “${campaign.name}” straight away; a number the campaign already has is dropped as it arrives, and the sheet says how many.`
            : `“${campaign.name}” still sends to ${audienceLabel} by tag. Adding numbers makes them its audience instead: the tags stop applying and this campaign sends only to this list.`}
          title="Upload leads"
        >
          <RecipientEditor
            action={{
              label: newRows.length > 0
                ? `Add ${newRows.length} number${newRows.length === 1 ? '' : 's'}`
                : 'Add to campaign',
              busy: addingBusy,
              disabled: newRows.length === 0,
              onClick: () => void saveRecipients(),
            }}
            known={knownNumbers}
            onChange={setNewRows}
            rows={newRows}
          />
        </AddNumbersSheet>
      ) : null}

      {editing && options ? (
        <CampaignForm
          editing={campaign}
          onClose={() => setEditing(false)}
          onSaved={(next, imported) => {
            setEditing(false);
            setCampaign(next);
            notify?.({
              tone: 'ok',
              text: ['The campaign is updated.', imported ? importDetail(imported) : ''].filter(Boolean).join(' '),
            });
            // The form may have attached numbers, so the page starts again at
            // the top rather than showing a stale first page.
            if (imported) void reloadRecipients();
          }}
          options={options}
        />
      ) : null}
    </div>
  );
}

function InsightCell({ label, value }) {
  return (
    <div
      style={{
        borderRadius: 'var(--gl-r-md)',
        border: '1px solid var(--gl-line)',
        background: 'var(--gl-surface)',
        padding: '10px 12px',
      }}
    >
      <dt
        style={{
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: '0.1em',
          textTransform: 'uppercase',
          color: 'var(--gl-ink-faint)',
        }}
      >
        {label}
      </dt>
      <dd
        style={{
          margin: '4px 0 0',
          fontSize: 20,
          fontWeight: 700,
          fontVariantNumeric: 'tabular-nums',
          color: 'var(--gl-ink-strong)',
        }}
      >
        {value}
      </dd>
    </div>
  );
}

function recipientLabel(recipient) {
  if (recipient.status === 'PENDING') return 'Waiting';
  if (recipient.status === 'SENT') return recipient.delivery ?? 'Sent';
  if (recipient.status === 'SKIPPED') return 'Skipped';

  return 'Failed';
}

/** The one date that answers "when does this send, or when did it". */
function whenOf(campaign) {
  const iso = campaign.scheduledAt ?? campaign.startedAt ?? campaign.createdAt;
  const label = campaign.scheduledAt
    ? 'Scheduled'
    : campaign.startedAt
      ? 'Started'
      : 'Created';

  return `${label} ${istWhen(iso)}`;
}

function slugOf(name) {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'campaign'
  );
}

/** The verdict an import earns: what landed, said in one line. */
function importTitle(report) {
  if (report.added === 0) {
    return 'No new number to add.';
  }

  return `${report.added} number${report.added === 1 ? '' : 's'} added.`;
}

/** What the import had to drop, and why the audience is smaller than the file. */
function importDetail(report) {
  const parts = [];

  if (report.duplicates.count > 0) {
    parts.push(
      `${report.duplicates.count} duplicate${report.duplicates.count === 1 ? '' : 's'} removed automatically`,
    );
  }

  if (report.invalid.count > 0) {
    parts.push(`${report.invalid.count} row${report.invalid.count === 1 ? '' : 's'} skipped`);
  }

  return parts.length > 0 ? `${parts.join(' · ')}.` : undefined;
}
