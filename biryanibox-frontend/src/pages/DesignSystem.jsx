import React, { useEffect, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertTriangle,
  X,
  ChefHat,
  IndianRupee,
  Users,
} from 'lucide-react';
import '../styles/glass-system.css';
import { MessageBlock } from '../features/templates/components/message-block';

/**
 * AOTMS — White Glassmorphism reference page.
 * Static only: no API calls, no auth. Purpose is design QA + a living contract
 * for every panel that will be migrated onto the .gl-* primitives.
 */

const TOKENS = [
  { name: 'Surface', value: '#FFFFFF', css: 'var(--gl-surface)' },
  { name: 'Subtle', value: '#F8FAFC', css: 'var(--gl-surface-subtle)' },
  { name: 'Ink', value: '#1E293B', css: 'var(--gl-ink)' },
  { name: 'Muted', value: '#64748B', css: 'var(--gl-ink-muted)' },
  { name: 'Line', value: '#E2E8F0', css: 'var(--gl-line)' },
  { name: 'Accent', value: '#EA580C', css: 'var(--gl-accent)' },
  { name: 'Accent 2', value: '#F59E0B', css: 'var(--gl-accent-2)' },
  { name: 'Success', value: '#16A34A', css: 'var(--gl-success)' },
  { name: 'Warning', value: '#D97706', css: 'var(--gl-warning)' },
  { name: 'Error', value: '#DC2626', css: 'var(--gl-error)' },
];

const KPIS = [
  { label: "Today's Revenue", value: '₹48,320', delta: '+12.4%', up: true, icon: IndianRupee },
  { label: 'Active Orders', value: '18', delta: '+3', up: true, icon: Clock },
  { label: 'Avg Prep Time', value: '14m', delta: '-1.2m', up: false, icon: ChefHat },
  { label: 'Staff On Shift', value: '9', delta: '2 late', up: false, icon: Users },
];

const ROWS = [
  { id: 'ORD-2481', table: 'Table 12', items: 4, total: '₹1,180', status: 'Preparing', tone: 'warning' },
  { id: 'ORD-2480', table: 'Table 07', items: 2, total: '₹640', status: 'Ready', tone: 'success' },
  { id: 'ORD-2479', table: 'Delivery', items: 6, total: '₹2,240', status: 'Out for delivery', tone: 'info' },
  { id: 'ORD-2478', table: 'Table 03', items: 3, total: '₹870', status: 'Cancelled', tone: 'error' },
];

const NAV_ITEMS = ['Overview', 'Orders', 'Kitchen', 'Menu', 'Tables', 'Staff', 'Reports'];

function Section({ eyebrow, title, description, children }) {
  return (
    <section className="gl-card gl-card--flat" style={{ padding: 24 }}>
      <div className="gl-section-head">
        <div>
          <span className="gl-eyebrow">{eyebrow}</span>
          <h2 className="gl-h2" style={{ marginTop: 4 }}>{title}</h2>
        </div>
        {description && <p className="gl-muted" style={{ maxWidth: 420 }}>{description}</p>}
      </div>
      {children}
    </section>
  );
}

function NavPreview() {
  const [active, setActive] = useState('Overview');
  return (
    <div
      style={{
        width: 220,
        background: 'var(--gl-glass-strong)',
        backdropFilter: 'blur(18px) saturate(140%)',
        border: '1px solid var(--gl-line)',
        borderRadius: 'var(--gl-r-lg)',
        padding: 12,
        boxShadow: 'var(--gl-shadow-2)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '10px 10px 14px',
          borderBottom: '1px solid var(--gl-line)',
          marginBottom: 12,
        }}
      >
        <div
          style={{
            width: 34,
            height: 34,
            borderRadius: 10,
            background: 'var(--gl-accent)',
            display: 'grid',
            placeItems: 'center',
            color: '#fff',
            fontWeight: 800,
            fontSize: 13,
          }}
        >
          A
        </div>
        <div>
          <p style={{ margin: 0, fontSize: 13, fontWeight: 800, color: 'var(--gl-ink-strong)' }}>AOTMS</p>
          <p className="gl-eyebrow" style={{ margin: 0, fontSize: 9 }}>Restaurant ERP</p>
        </div>
      </div>

      <nav style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {NAV_ITEMS.map((item) => {
          const isActive = item === active;
          return (
            <button
              key={item}
              type="button"
              onClick={() => setActive(item)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                height: 36,
                padding: '0 10px',
                borderRadius: 'var(--gl-r-sm)',
                border: '1px solid transparent',
                background: isActive ? 'var(--gl-accent-soft)' : 'transparent',
                color: isActive ? 'var(--gl-accent-hover)' : 'var(--gl-ink-muted)',
                fontSize: 13,
                fontWeight: isActive ? 700 : 500,
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 999,
                  background: isActive ? 'var(--gl-accent)' : 'var(--gl-line-strong)',
                }}
              />
              {item}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

function ModalPreview() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="gl-row">
        <button type="button" className="gl-btn gl-btn-secondary" onClick={() => setOpen(true)}>
          Open modal
        </button>
      </div>
      {open && (
        <div className="gl-modal-backdrop" role="dialog" aria-modal="true" aria-label="Confirm cancellation">
          <div className="gl-modal">
            <div className="gl-row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 className="gl-h3">Cancel order ORD-2481?</h3>
              <button
                type="button"
                className="gl-btn gl-btn-ghost gl-btn-sm"
                aria-label="Close"
                onClick={() => setOpen(false)}
              >
                <X size={16} />
              </button>
            </div>
            <p className="gl-body" style={{ marginBottom: 18 }}>
              The kitchen has already accepted this order. Cancelling requires a manager approval note and is
              recorded in the audit log.
            </p>
            <div className="gl-field" style={{ marginBottom: 18 }}>
              <label className="gl-label" htmlFor="cancel-note">Approval note</label>
              <textarea
                id="cancel-note"
                className="gl-textarea"
                placeholder="Reason for cancellation"
                defaultValue=""
              />
              <span className="gl-help">Visible to the owner in the audit trail.</span>
            </div>
            <div className="gl-row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="gl-btn gl-btn-ghost" onClick={() => setOpen(false)}>
                Keep order
              </button>
              <button type="button" className="gl-btn gl-btn-danger" onClick={() => setOpen(false)}>
                Cancel order
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function DesignSystem() {
  const [chip, setChip] = useState('All');

  // Light page shell: the app-level body is dark, the design system is not.
  useEffect(() => {
    document.documentElement.classList.add('gl-light-body');
    document.body.classList.add('gl-light-body');
    return () => {
      document.documentElement.classList.remove('gl-light-body');
      document.body.classList.remove('gl-light-body');
    };
  }, []);

  return (
    <div className="gl-scope gl-page">
      <div className="gl-container gl-stack">
        {/* Header */}
        <header className="gl-stack" style={{ gap: 8 }}>
          <span className="gl-eyebrow">AOTMS Design System · v1.0</span>
          <h1 className="gl-h1">White Glassmorphism</h1>
          <p className="gl-muted" style={{ maxWidth: 640 }}>
            Pure white surfaces, hairline slate borders, restrained blur, orange accents. Everything on this page
            is a live primitive from <code className="gl-mono">src/styles/glass-system.css</code>.
          </p>
        </header>

        {/* KPIs */}
        <div className="gl-grid">
          {KPIS.map(({ label, value, delta, up, icon: Icon }) => (
            <div className="gl-kpi" key={label}>
              <div className="gl-row" style={{ justifyContent: 'space-between' }}>
                <span className="gl-kpi__label">{label}</span>
                <Icon size={15} style={{ color: 'var(--gl-ink-faint)' }} />
              </div>
              <span className="gl-kpi__value">{value}</span>
              <span className={`gl-kpi__delta ${up ? 'is-up' : 'is-down'}`}>
                {up ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                {delta}
              </span>
            </div>
          ))}
        </div>

        {/* Palette */}
        <Section
          eyebrow="01 · Tokens"
          title="Palette"
          description="Ten tokens cover the whole ERP. No component may introduce a colour outside this set."
        >
          <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
            {TOKENS.map((t) => (
              <div key={t.name} className="gl-card gl-card--flat" style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{ height: 56, background: t.css, borderBottom: '1px solid var(--gl-line)' }} />
                <div style={{ padding: '10px 12px' }}>
                  <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: 'var(--gl-ink)' }}>{t.name}</p>
                  <p className="gl-mono" style={{ margin: 0 }}>{t.value}</p>
                </div>
              </div>
            ))}
          </div>
        </Section>

        {/* Typography + controls */}
        <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>
          <Section eyebrow="02 · Typography" title="Type scale" description="Playfair for headings, Inter for everything operational.">
            <div className="gl-stack" style={{ gap: 14 }}>
              <div>
                <span className="gl-eyebrow">Eyebrow label</span>
                <h1 className="gl-h1">Command Hub</h1>
              </div>
              <h2 className="gl-h2">Section heading</h2>
              <h3 className="gl-h3">Card heading</h3>
              <p className="gl-body">
                Body copy sits at 14px with 1.65 line height. Readable, dense enough for tables, never cramped.
              </p>
              <p className="gl-muted">Muted copy for helper text and secondary metadata.</p>
              <p className="gl-mono">ORD-2481 · 2 items · ₹640</p>
            </div>
          </Section>

          <Section eyebrow="03 · Controls" title="Buttons & chips">
            <div className="gl-stack" style={{ gap: 20 }}>
              <div className="gl-row">
                <button type="button" className="gl-btn gl-btn-primary">
                  <Plus size={15} /> New order
                </button>
                <button type="button" className="gl-btn gl-btn-secondary">
                  <Filter size={15} /> Filter
                </button>
                <button type="button" className="gl-btn gl-btn-ghost">Ghost</button>
                <button type="button" className="gl-btn gl-btn-danger">Cancel</button>
                <button type="button" className="gl-btn gl-btn-primary" disabled>Disabled</button>
              </div>

              <div className="gl-row">
                <button type="button" className="gl-btn gl-btn-secondary gl-btn-sm">Small</button>
                <button type="button" className="gl-btn gl-btn-primary gl-btn-lg">Large</button>
              </div>

              <div className="gl-row">
                {['All', 'Dine-in', 'Delivery', 'Takeaway'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`gl-chip ${chip === c ? 'is-active' : ''}`}
                    onClick={() => setChip(c)}
                  >
                    {c}
                  </button>
                ))}
              </div>

              <div className="gl-row">
                <span className="gl-badge gl-badge--neutral">Draft</span>
                <span className="gl-badge gl-badge--accent">Preparing</span>
                <span className="gl-badge gl-badge--success"><CheckCircle2 size={11} /> Ready</span>
                <span className="gl-badge gl-badge--warning"><Clock size={11} /> Delayed</span>
                <span className="gl-badge gl-badge--error"><AlertTriangle size={11} /> Cancelled</span>
                <span className="gl-badge gl-badge--info">Out for delivery</span>
              </div>

              <ModalPreview />
            </div>
          </Section>
        </div>

        {/* Forms + nav */}
        <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>
          <Section eyebrow="04 · Forms" title="Inputs & validation" description="Focus ring is a 3px orange halo, never a browser default.">
            <div className="gl-stack" style={{ gap: 16 }}>
              <div className="gl-field">
                <label className="gl-label" htmlFor="ds-search">Search menu</label>
                <div style={{ position: 'relative' }}>
                  <Search
                    size={15}
                    style={{ position: 'absolute', left: 12, top: 12, color: 'var(--gl-ink-faint)' }}
                  />
                  <input id="ds-search" className="gl-input" style={{ paddingLeft: 34 }} placeholder="Chicken biryani" />
                </div>
                <span className="gl-help">Searches name, category and description.</span>
              </div>

              <div className="gl-field">
                <label className="gl-label" htmlFor="ds-qty">Quantity</label>
                <select id="ds-qty" className="gl-select" defaultValue="1">
                  <option value="1">1</option>
                  <option value="2">2</option>
                  <option value="3">3</option>
                </select>
              </div>

              <div className="gl-field">
                <label className="gl-label" htmlFor="ds-phone">Phone number</label>
                <input id="ds-phone" className="gl-input is-invalid" defaultValue="98765" aria-invalid="true" />
                <span className="gl-error-text">Enter a valid 10-digit number.</span>
              </div>
            </div>
          </Section>

          <Section eyebrow="05 · Navigation" title="Sidebar" description="Active state is a soft orange wash — never a solid block.">
            <NavPreview />
          </Section>
        </div>

        {/* Table */}
        <Section
          eyebrow="06 · Data"
          title="Orders table"
          description="Sticky header, tabular numerals, hover wash at 90% opacity so the glass layer stays visible."
        >
          <div className="gl-row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
            <p className="gl-h3">Live orders</p>
            <div className="gl-row">
              <button type="button" className="gl-btn gl-btn-secondary gl-btn-sm">Export</button>
              <button type="button" className="gl-btn gl-btn-primary gl-btn-sm">
                <Plus size={13} /> Add
              </button>
            </div>
          </div>

          <div className="gl-table-wrap">
            <table className="gl-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Location</th>
                  <th className="is-num">Items</th>
                  <th className="is-num">Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map((r) => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 700 }}>{r.id}</td>
                    <td className="gl-muted">{r.table}</td>
                    <td className="is-num">{r.items}</td>
                    <td className="is-num" style={{ fontWeight: 700 }}>{r.total}</td>
                    <td>
                      <span className={`gl-badge gl-badge--${r.tone}`}>{r.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        {/* States */}
        <Section eyebrow="07 · States" title="Empty, loading, error">
          <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
            <div className="gl-empty">
              <ChefHat size={22} />
              <p className="gl-empty__title">No orders in the queue</p>
              <p className="gl-muted">New orders appear here the moment they are placed.</p>
            </div>

            <div className="gl-card gl-card--flat" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="gl-skeleton" style={{ height: 12, width: '60%' }} />
              <div className="gl-skeleton" style={{ height: 12, width: '85%' }} />
              <div className="gl-skeleton" style={{ height: 12, width: '40%' }} />
              <div className="gl-skeleton" style={{ height: 84, borderRadius: 'var(--gl-r-md)' }} />
            </div>

            <div className="gl-card gl-card--flat" style={{ borderColor: 'rgba(220,38,38,0.28)', background: 'var(--gl-error-soft)' }}>
              <div className="gl-row" style={{ marginBottom: 6 }}>
                <AlertTriangle size={16} style={{ color: 'var(--gl-error)' }} />
                <p className="gl-h3" style={{ color: '#b91c1c' }}>Could not load menu</p>
              </div>
              <p className="gl-muted" style={{ marginBottom: 12 }}>
                The request timed out. Data on screen may be stale.
              </p>
              <button type="button" className="gl-btn gl-btn-secondary gl-btn-sm">Retry</button>
            </div>
          </div>
        </Section>

        {/* Message block: the one shape a template send is previewed in */}
        <Section
          eyebrow="08 · Messages"
          title="Template message"
          description="Picture, words, footer and buttons in one bubble at phone width. The inbox picker and the campaign preview both draw this, so what is approved is what is read."
        >
          <div className="gl-row" style={{ alignItems: 'flex-start', gap: 24, flexWrap: 'wrap' }}>
            <MessageBlock
              width={264}
              mediaKind="IMAGE"
              header="Weekend biryani offer"
              body="Hi Priya, the dum handi is open till 10 tonight. Chicken Dum Biryani, hot from the sealed pot."
              footer="Biryani Box · Benz Circle"
              buttons={[
                { label: 'See the menu' },
                { label: 'Order on WhatsApp' },
              ]}
            />

            <MessageBlock
              width={264}
              body="Your table for 4 is confirmed at 8:30 PM tonight."
              footer="Reply here to change it"
              buttons={[{ label: 'Call the counter' }]}
            />
          </div>
        </Section>

        <footer className="gl-muted" style={{ textAlign: 'center', paddingTop: 8 }}>
          AOTMS Design System · every panel must consume these primitives. Landing hero stays untouched.
        </footer>
      </div>
    </div>
  );
}
