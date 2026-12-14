import { useEffect, useState } from 'react';
import { Loader2, Megaphone, RefreshCw } from 'lucide-react';

import { Empty } from '../../../components/whatsapp/ui';
import { fetchCampaigns, readError } from '../api';
import { istWhen } from '../time';
import { STATUS_LABEL, StatusPill } from './status-pill';
import { Table } from './table';

/** Every status the server can hold, including the one the engine sets. */
const FILTERS = [
  { value: 'ALL', label: 'All' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'SCHEDULED', label: 'Scheduled' },
  { value: 'RUNNING', label: 'Running' },
  { value: 'PAUSED', label: 'Paused' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'FAILED', label: 'Failed' },
];

const COLUMNS = [
  { key: 'name', label: 'Campaign' },
  { key: 'template', label: 'Template' },
  { key: 'audience', label: 'Audience' },
  { key: 'status', label: 'Status' },
  { key: 'sent', label: 'Sent', className: 'is-num' },
  { key: 'delivered', label: 'Delivered', className: 'is-num' },
  { key: 'read', label: 'Read', className: 'is-num' },
  { key: 'schedule', label: 'Schedule' },
];

/**
 * The campaign list.
 *
 * Every campaign here is a send through the WhatsApp Cloud API. Meta's
 * Business Suite campaigns are a separate tool with no API, so they are not
 * read, mirrored or implied — the line under the header says so once, where a
 * reader expecting a mirror will look.
 */
export function CampaignsView({
  options, optionsFailed, owner = true, onNew, onOpen, onConnect, onRefreshOptions,
}) {
  const [campaigns, setCampaigns] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('ALL');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;

    fetchCampaigns(filter === 'ALL' ? undefined : filter)
      .then((next) => {
        if (!active) return;
        setCampaigns(next.campaigns);
        setError(null);
      })
      .catch((caught) => {
        if (!active) return;
        setError(readError(caught, 'The campaigns could not be read.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filter, attempt]);

  function reload() {
    setLoading(true);
    setError(null);
    setAttempt((count) => count + 1);
    onRefreshOptions?.();
  }

  const blocker = options
    ? !options.channel.connected
      ? owner
        ? 'Connect a WhatsApp number before a campaign can send.'
        : 'The workspace owner has not connected a WhatsApp number yet, so this campaign can be prepared but not sent.'
      : options.templates.length === 0
        ? 'No approved template yet — submit one and wait for Meta\u2019s review.'
        : null
    : optionsFailed
      ? 'The templates and contacts could not be read, so New campaign stays closed until a retry succeeds.'
      : 'Reading the templates and contacts this can send to…';

  return (
    <div className="gl-stack" style={{ gap: 16 }}>
      <p className="gl-muted" style={{ margin: 0, fontSize: 12.5 }}>
        Campaigns here are sent through the WhatsApp Cloud API. Meta&apos;s
        Business Suite campaigns are a separate tool with no API, so they never
        appear here.
      </p>

      <div className="gl-row" style={{ flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', alignItems: 'center' }}>
        <div
          aria-label="Filter by campaign status"
          role="group"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 3,
            borderRadius: 'var(--gl-r-md)',
            border: '1px solid var(--gl-line)',
            background: 'var(--gl-surface)',
            padding: 2,
          }}
        >
          {FILTERS.map((entry) => (
            <button
              aria-pressed={filter === entry.value}
              key={entry.value}
              onClick={() => setFilter(entry.value)}
              style={{
                borderRadius: 'var(--gl-r-sm)',
                border: 'none',
                padding: '6px 10px',
                fontSize: 12.5,
                fontWeight: 600,
                fontFamily: 'inherit',
                cursor: 'pointer',
                background: filter === entry.value ? 'var(--gl-surface-sunken)' : 'transparent',
                color: filter === entry.value ? 'var(--gl-ink-strong)' : 'var(--gl-ink-muted)',
                boxShadow: filter === entry.value ? 'var(--gl-shadow-1)' : 'none',
              }}
              type="button"
            >
              {entry.label}
            </button>
          ))}
        </div>

        <button
          className="gl-btn gl-btn-secondary gl-btn-sm"
          disabled={loading && campaigns !== null}
          onClick={reload}
          type="button"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : undefined} />
          Refresh
        </button>
      </div>

      {blocker ? (
        <p
          style={{
            margin: 0,
            borderRadius: 'var(--gl-r-md)',
            border: '1px solid rgba(217,119,6,0.45)',
            background: 'var(--gl-warning-soft)',
            padding: '8px 12px',
            fontSize: 12.5,
            lineHeight: 1.6,
            color: 'var(--gl-ink)',
          }}
        >
          {blocker}{' '}
          {owner && options && !options.channel.connected && onConnect ? (
            <button
              onClick={onConnect}
              style={{
                border: 'none',
                background: 'none',
                padding: 0,
                fontFamily: 'inherit',
                fontSize: 'inherit',
                fontWeight: 700,
                color: 'var(--gl-ink-strong)',
                textDecoration: 'underline',
                textUnderlineOffset: 3,
                cursor: 'pointer',
              }}
              type="button"
            >
              Connect WhatsApp
            </button>
          ) : null}
        </p>
      ) : null}

      {error ? (
        <div
          style={{
            borderRadius: 'var(--gl-r-md)',
            border: '1px solid rgba(220,38,38,0.35)',
            background: 'var(--gl-error-soft)',
            padding: '8px 12px',
          }}
        >
          <p role="alert" style={{ margin: 0, fontSize: 12.5, lineHeight: 1.6, color: 'var(--gl-ink)' }}>
            {error}
          </p>
          <button className="gl-btn gl-btn-secondary gl-btn-sm" onClick={reload} style={{ marginTop: 8 }} type="button">
            <RefreshCw size={13} />
            Try again
          </button>
        </div>
      ) : null}

      {loading && campaigns === null ? (
        <div
          style={{
            display: 'grid',
            height: 224,
            placeItems: 'center',
            borderRadius: 'var(--gl-r-lg)',
            border: '1px solid var(--gl-line)',
            background: 'var(--gl-surface)',
          }}
        >
          <Loader2 size={20} className="animate-spin" style={{ color: 'var(--gl-ink-muted)' }} />
        </div>
      ) : (
        <Table
          columns={COLUMNS}
          empty={(
            <Empty
              icon={Megaphone}
              title={filter === 'ALL' ? 'No campaigns yet' : `No ${(STATUS_LABEL[filter] || filter).toLowerCase()} campaign`}
              body="Choose an approved template, upload your leads (Excel or CSV) or pick tags, and when to send. Delivery and read counts arrive as Meta confirms them."
              action={onNew ? (
                <button
                  className="gl-btn gl-btn-primary gl-btn-sm"
                  disabled={!options || !options.channel.connected || options.templates.length === 0}
                  onClick={onNew}
                  type="button"
                >
                  New campaign
                </button>
              ) : null}
            />
          )}
          rows={(campaigns ?? []).map((campaign) => [
            <button
              key="name"
              onClick={() => onOpen?.(campaign)}
              style={{
                border: 'none',
                background: 'none',
                padding: 0,
                fontFamily: 'inherit',
                fontSize: 13.5,
                fontWeight: 600,
                color: 'var(--gl-ink-strong)',
                textAlign: 'left',
                cursor: 'pointer',
              }}
              type="button"
            >
              {campaign.name}
            </button>,
            <div key="template" style={{ minWidth: 0 }}>
              <p style={{ margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 13, color: 'var(--gl-ink)' }}>
                {campaign.template.name}
              </p>
              <p className="gl-muted" style={{ margin: 0, fontSize: 11.5 }}>
                {campaign.template.category.toLowerCase()}
              </p>
            </div>,
            <span
              key="audience"
              className="gl-muted"
              style={{ display: 'block', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 12.5 }}
              title={
                campaign.audienceSource === 'LIST'
                  ? 'A list of numbers added to this campaign'
                  : campaign.audienceTags.length > 0
                    ? campaign.audienceTags.join(', ')
                    : 'Everyone'
              }
            >
              {campaign.audienceSource === 'LIST'
                ? `${campaign.counts.total} number${campaign.counts.total === 1 ? '' : 's'}`
                : campaign.audienceTags.length > 0
                  ? campaign.audienceTags.join(', ')
                  : 'Everyone'}
            </span>,
            <StatusPill key="status" status={campaign.status} />,
            <span className="is-num" style={{ display: 'block', fontSize: 13, fontVariantNumeric: 'tabular-nums' }} key="sent">
              {campaign.insights.SENT}
            </span>,
            <span className="is-num" style={{ display: 'block', fontSize: 13, fontVariantNumeric: 'tabular-nums' }} key="delivered">
              {campaign.insights.DELIVERED}
            </span>,
            <span className="is-num" style={{ display: 'block', fontSize: 13, fontVariantNumeric: 'tabular-nums' }} key="read">
              {campaign.insights.READ}
            </span>,
            <span
              key="schedule"
              className="gl-muted"
              style={{ display: 'block', fontSize: 12, whiteSpace: 'nowrap' }}
            >
              {whenOf(campaign)}
            </span>,
          ])}
        />
      )}
    </div>
  );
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
