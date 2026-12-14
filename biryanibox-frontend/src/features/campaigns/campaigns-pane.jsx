// The campaigns section, as one screen.
//
// The reference build gives each step its own route — list, new, detail, edit.
// This dashboard already has one pane per section, so the same screens live
// here as view state: the header stays put, and every screen keeps its own back
// link, exactly as the routed pages did.
import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';

import { Flash, Pane } from '../../components/whatsapp/ui';
import { fetchCampaignOptions } from './api';
import { CampaignDetail } from './components/campaign-detail';
import { CampaignForm } from './components/campaign-form';
import { CampaignsView } from './components/campaigns-view';

export function CampaignsPane({ connected, owner = true, onConnect }) {
  const [view, setView] = useState({ name: 'list' });
  const [flash, setFlash] = useState(null);
  const [options, setOptions] = useState(null);
  const [optionsFailed, setOptionsFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // The form's picker and the audience chips come from one read, so a sync made
  // on the Templates screen is one reload away rather than a second source.
  useEffect(() => {
    let active = true;

    fetchCampaignOptions()
      .then((next) => {
        if (!active) return;
        setOptions(next);
        setOptionsFailed(false);
      })
      .catch(() => {
        if (!active) return;
        setOptions(null);
        setOptionsFailed(true);
      });

    return () => {
      active = false;
    };
  }, [attempt]);

  const canCreate = Boolean(
    options && options.channel.connected && options.templates.length > 0,
  );

  const list = () => {
    setView({ name: 'list' });
    setFlash(null);
  };

  return (
    <Pane
      eyebrow="Outbound"
      title="Campaigns"
      description="A campaign is an approved template sent to the leads you upload (Excel or CSV) or add by hand, or to the contacts carrying the tags you choose. Sending needs a connected number and at least one approved template."
      actions={
        view.name === 'list' ? (
          <button
            className="gl-btn gl-btn-primary"
            disabled={!canCreate}
            onClick={() => setView({ name: 'new' })}
            type="button"
          >
            <Plus size={15} aria-hidden="true" />
            New campaign
          </button>
        ) : null
      }
    >
      <Flash flash={flash} onDismiss={() => setFlash(null)} />

      {!connected && view.name === 'list' ? (
        <p className="gl-help" style={{ color: '#b45309', margin: 0 }}>
          WhatsApp is not connected — campaigns can be prepared now and sent
          after the number is verified.
        </p>
      ) : null}

      {view.name === 'list' ? (
        <CampaignsView
          onConnect={onConnect}
          onNew={() => setView({ name: 'new' })}
          onOpen={(row) => setView({ name: 'detail', id: row.id })}
          onRefreshOptions={() => setAttempt((count) => count + 1)}
          options={options}
          optionsFailed={optionsFailed}
          owner={owner}
        />
      ) : null}

      {view.name === 'new' && options ? (
        <CampaignForm
          onClose={list}
          onSaved={(campaign, imported) => {
            list();
            setFlash({
              tone: 'ok',
              text: [
                campaign.status === 'SCHEDULED'
                  ? `“${campaign.name}” is scheduled.`
                  : `“${campaign.name}” is saved as a draft.`,
                importSummary(imported),
              ].filter(Boolean).join(' '),
            });
            // The audience may have carried new contacts into the workspace,
            // so the tags the next campaign picks from are read again.
            setAttempt((count) => count + 1);
          }}
          options={options}
        />
      ) : null}

      {view.name === 'detail' ? (
        <CampaignDetail id={view.id} notify={setFlash} onBack={list} />
      ) : null}
    </Pane>
  );
}

/** What the import did, in the one line a flash can hold. */
function importSummary(report) {
  if (!report) return '';

  const parts = [`${report.added} number${report.added === 1 ? '' : 's'} added`];

  if (report.duplicates.count > 0) {
    parts.push(
      `${report.duplicates.count} duplicate${report.duplicates.count === 1 ? '' : 's'} removed`,
    );
  }

  if (report.invalid.count > 0) {
    parts.push(`${report.invalid.count} row${report.invalid.count === 1 ? '' : 's'} skipped`);
  }

  return `${parts.join(' · ')}.`;
}
