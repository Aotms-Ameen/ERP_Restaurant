// The templates section, as one screen.
//
// The reference build gives each step its own route — catalogue, new, detail,
// edit. This dashboard already has one pane per section, so the same four
// screens live here as view state: the header stays put, and every screen
// keeps its own back link, exactly as the routed pages did.
import { useState } from 'react';
import { Plus } from 'lucide-react';

import { Flash, Pane } from '../../components/whatsapp/ui';
import { TemplateBuilder } from './components/template-builder';
import { TemplateDetail } from './components/template-detail';
import { TemplateEditor } from './components/template-editor';
import { TemplatesView } from './components/templates-view';

export function TemplatesPane({ connected, owner = true, onConnect }) {
  const [view, setView] = useState({ name: 'list' });
  const [flash, setFlash] = useState(null);

  const list = () => setView({ name: 'list' });

  return (
    <Pane
      eyebrow="Message library"
      title="Templates"
      description="Reusable WhatsApp messages. Meta reviews a template before it can be sent to customers, so the library here is pulled from your WhatsApp account."
      actions={
        connected ? (
          <button className="gl-btn gl-btn-primary" onClick={() => setView({ name: 'new' })} type="button">
            <Plus size={15} aria-hidden="true" />
            New template
          </button>
        ) : null
      }
    >
      <Flash flash={flash} onDismiss={() => setFlash(null)} />

      {view.name === 'list' ? (
        <TemplatesView
          owner={owner}
          onConnect={onConnect}
          onNew={() => setView({ name: 'new' })}
          onOpen={(row) => setView({ name: 'detail', id: row.id })}
        />
      ) : null}

      {view.name === 'new' ? (
        <TemplateBuilder notify={setFlash} onCancelled={list} onFinished={list} />
      ) : null}

      {view.name === 'detail' ? (
        <TemplateDetail
          id={view.id}
          notify={setFlash}
          onBack={list}
          onDeleted={list}
          onEdit={() => setView({ name: 'edit', id: view.id })}
        />
      ) : null}

      {view.name === 'edit' ? (
        <TemplateEditor
          id={view.id}
          notify={setFlash}
          onBack={() => setView({ name: 'detail', id: view.id })}
          onFinished={(saved) => setView({ name: 'detail', id: saved?.id ?? view.id })}
        />
      ) : null}
    </Pane>
  );
}
