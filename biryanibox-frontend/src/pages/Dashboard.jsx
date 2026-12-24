import React, { useState, useMemo, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
const MotionDiv = motion.div;
import {
  ShoppingCart, Users, LogOut, ChevronRight, TrendingUp, Clock,
  AlertCircle, FileText, Trash2, Bell, ChevronDown, Monitor, Command,
  PieChart, ShoppingBag as OrderIcon, Zap, Target, Award, BarChart3,
  Calendar, DollarSign, Flame, Eye, CheckCircle2, Package, ChefHat,
  Ticket, Loader, Plus, Edit2, X, Save, RefreshCw, MessageSquare,
  Megaphone, CreditCard, UserCheck, ClipboardList, Star, Filter,
  Search, LayoutDashboard, TrendingDown, Coffee, MapPin, Phone,
  Mail, User, Shield, AlertTriangle, Play, CheckSquare, Utensils,
  Timer, ToggleLeft, ToggleRight, Hash, Briefcase, CheckCircle, XCircle,
  Activity, BarChart2, TrendingUp as Trend, Truck, QrCode, Upload,
  MessageCircle, Pin,
} from 'lucide-react';
import { useAuth, useOrders } from '../context/useContextHooks';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  usersAPI, ordersAPI, ingredientsAPI, reservationsAPI, tablesAPI,
  feedbackAPI, announcementsAPI, shiftsAPI, notificationsAPI, normalizeOrder,
  menuAPI, cateringAPI, leavesAPI, deliveryAPI, budgetAPI, wasteAPI,
} from '../services/api';
import { AUTOMATION_SUBS } from '../components/whatsapp/automationSubs';
import TableQRModal, { TableQRThumb } from '../components/TableQR';
import { SpiceMeter, SpicePicker } from '../components/SpiceMeter';
import TwoStepSecurity from '../components/TwoStepSecurity';
import { resolveMenuImage } from '../utils/menuImage';
import { useDownloadFX, DownloadStatusIcon, downloadStatusLabel } from '../components/micro/useDownloadFX';
import '../styles/admin-theme.css';
import '../styles/glass-system.css';

// Heavy modules load on demand so the first dashboard paint does not wait on
// the POS terminal or the WhatsApp automation bundle.
const POS = lazy(() => import('../components/POS'));
const WhatsAppAutomation = lazy(() => import('../components/whatsapp/WhatsAppAutomation'));
const ReviewManagement = lazy(() => import('../components/ReviewManagement'));

const ModuleFallback = () => (
  <div className="gl-row" style={{ justifyContent: 'center', padding: 48, gap: 10 }}>
    <Loader size={16} className="animate-spin" />
    <span className="gl-muted">Loading…</span>
  </div>
);

// ─── Auto-refresh hook ───────────────────────────────────────────────────────
// silent=true means background auto-refresh — never shows loading spinner
const useAutoRefresh = (callback, intervalMs = 30000) => {
  const savedCallback = useRef(callback);
  useEffect(() => { savedCallback.current = callback; }, [callback]);
  useEffect(() => {
    const id = setInterval(() => savedCallback.current(true), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
};

// ─── Status config ───────────────────────────────────────────────────────────
const STATUS_COLORS = {
  pending_confirmation: 'bg-amber-50 text-amber-800 border-amber-200',
  pending:           'bg-amber-50 text-amber-700 border-amber-200',
  awaiting_payment:  'bg-slate-100 text-slate-700 border-slate-300',
  start_cooking:     'bg-orange-50 text-orange-700 border-orange-200',
  completed_cooking: 'bg-blue-50 text-blue-700 border-blue-200',
  at_counter:        'bg-cyan-50 text-cyan-700 border-cyan-200',
  dispatched:        'bg-indigo-50 text-indigo-700 border-indigo-200',
  delivered:         'bg-teal-50 text-teal-700 border-teal-200',
  served:            'bg-emerald-50 text-emerald-700 border-emerald-200',
  paid:              'bg-amber-100/80 text-amber-800 border-amber-300',
  cancelled:         'bg-rose-50 text-rose-700 border-rose-200',
};

const STATUS_LABELS = {
  pending_confirmation: '⏰ Awaiting Confirm',
  pending:           'Pending',
  awaiting_payment:  '💳 Awaiting Payment',
  start_cooking:     'Cooking',
  completed_cooking: 'Ready',
  at_counter:        '🏪 At Counter',
  dispatched:        '🚗 Dispatched',
  delivered:         '🏠 Delivered',
  served:            'Served',
  paid:              'Paid',
  cancelled:         'Cancelled',
};

// Table numbers are stored inconsistently ("2", "Table 2") — always render one "Table N"
const formatTableLabel = (raw) => {
  if (!raw) return '—';
  const m = String(raw).match(/\d+/);
  return m ? `Table ${m[0]}` : String(raw);
};

// ─── Cancellation helpers ─────────────────────────────────────────────────────
// Every dashboard shows cancelled orders the same way: who called it off, why
// and when. cancelled_at is missing on older rows, so updated_at is the fallback.
const isSameLocalDay = (ts, ref = new Date()) => {
  if (!ts) return false;
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return false;
  return d.getFullYear() === ref.getFullYear() && d.getMonth() === ref.getMonth() && d.getDate() === ref.getDate();
};

const orderCancelledTime = (o) => o?.cancelled_at || o?.updated_at || null;

// "Change order" inside the 2-min window is not a real cancellation — the guest
// is editing the same lines and will re-place. Every view keys off this so the
// ticket reads "Order is changing" instead of "Cancelled".
const isChangeOrder = (o) => o?.cancel_reason === 'change_order';

// Notifications raised by a "Change order" tap — new rows carry their own
// type, older rows still say "changed" in their copy.
const isChangeAlert = (n) => n?.type === 'order_changing' ||
  /changed order|order is changing|was CHANGED by the customer/i.test(`${n?.title || ''} ${n?.message || ''}`);

// Short label for badges/table cells
const cancelReasonShort = (o) => {
  const by = o?.cancelled_by;
  switch (o?.cancel_reason) {
    case 'change_order':         return 'Customer is changing order';
    case 'changed_mind':         return 'Cancelled by customer';
    case 'cancelled_by_staff':   return `Cancelled by ${by || 'staff'}`;
    case 'rejected':             return `Rejected by ${by || 'staff'}`;
    case 'confirmation_expired': return 'Auto-cancelled (expired)';
    default:                     return `Cancelled${by ? ` by ${by}` : ''}`;
  }
};

// Full sentence for cards / detail views
const cancelReasonText = (o) => {
  const by = o?.cancelled_by;
  switch (o?.cancel_reason) {
    case 'change_order':         return 'Customer is changing this order inside the 2-min window — do not cook it. Their items are back in the cart and the updated order will arrive as a new ticket.';
    case 'changed_mind':         return 'Customer cancelled this order inside the 2-min window — do not cook. Nothing was charged.';
    case 'cancelled_by_staff':   return `Cancelled by ${by || 'staff'} — do not cook and do not serve this order.`;
    case 'rejected':             return `Order rejected by ${by || 'staff'} — do not cook.`;
    case 'confirmation_expired': return 'Confirmation window expired — auto-cancelled. Do not cook.';
    default:                     return `Cancelled${by ? ` by ${by}` : ''} — do not cook this order.`;
  }
};

// ─── Sidebar ─────────────────────────────────────────────────────────────────
// The ten WhatsApp Automation screens come from the module itself
// (AUTOMATION_SUBS), so the sidebar and the pane router can never disagree
// about which sections exist. Listing them here — under the module, not as a
// second nav inside the page — is what keeps the sidebar the single place that
// says where you are, and leaves the pane its full width.
const Sidebar = React.memo(({ activeTab, setActiveTab, waSub, onWaSub, user, roleLabel, unreadAnnouncements, onLogout, waiterTableNumbers, open, onClose }) => {
  // No hooks that subscribe to external contexts — keeps memo effective
  // logout and navigate are passed in as a stable callback from Dashboard

  // A waiter with no assigned tables is a delivery/pickup waiter
  const isDeliveryWaiter = user.role === 'waiter' && (!waiterTableNumbers || waiterTableNumbers.length === 0);

  // Grouped navigation: every item belongs to one headed section, so the panel
  // reads as "section → its pages" instead of a flat list of 16 links.
  const allItems = [
    { id: 'overview',      label: 'Command Hub',      icon: PieChart,        section: 'Overview', roles: ['owner', 'manager'] },
    { id: 'pos',           label: 'Order Booking',    icon: OrderIcon,       section: 'Orders',   roles: ['owner', 'manager', 'waiter'] },
    { id: 'orders',        label: 'Orders',           icon: Monitor,         section: 'Orders',   roles: ['owner', 'manager', 'waiter', 'chef'] },
    { id: 'my_orders',     label: 'My Orders',        icon: ClipboardList,   section: 'Orders',   roles: ['waiter'] },
    { id: 'chef_orders',   label: 'Order History',    icon: ClipboardList,   section: 'Orders',   roles: ['chef'] },
    { id: 'tables',        label: 'Table Status',     icon: LayoutDashboard, section: 'Floor',    roles: ['owner', 'manager', 'waiter'] },
    { id: 'reservations',  label: 'Reservations',     icon: Calendar,        section: 'Floor',    roles: ['owner', 'manager', 'waiter'] },
    { id: 'catering',      label: 'Catering Orders',  icon: Utensils,        section: 'Floor',    roles: ['owner', 'manager'] },
    { id: 'kitchen',       label: 'My Kitchen',       icon: ChefHat,         section: 'Kitchen',  roles: ['chef'] },
    { id: 'waste_chef',    label: 'Waste Log',        icon: Trash2,          section: 'Kitchen',  roles: ['chef'] },
    { id: 'menu',          label: 'Menu Master',      icon: FileText,        section: 'Menu',     roles: ['owner', 'manager'] },
    { id: 'staffmgmt',     label: 'Staff Mgmt',       icon: Users,           section: 'Team',     roles: ['owner', 'manager'] },
    { id: 'shifts',        label: 'Shift Logs',       icon: UserCheck,       section: 'Team',     roles: ['owner', 'manager'] },
    { id: 'leaves',        label: 'Leave Module',     icon: Briefcase,       section: 'Team',     roles: ['owner', 'manager', 'chef', 'waiter'] },
    { id: 'announcements', label: 'Announcements',    icon: Megaphone,       section: 'Team',     roles: ['owner', 'manager', 'chef', 'waiter'] },
    { id: 'riders',        label: 'Riders Hub',       icon: Truck,           section: 'Partners', roles: ['owner', 'manager', 'waiter'] },
    { id: 'customers',     label: 'Customers',        icon: Users,           section: 'Partners', roles: ['owner'] },
    { id: 'finance',       label: 'Finance Center',   icon: DollarSign,      section: 'Business', roles: ['owner', 'manager'] },
    { id: 'feedback',      label: 'Feedback Box',     icon: MessageSquare,   section: 'Business', roles: ['owner', 'manager'] },
    { id: 'review_management', label: 'Review Management', icon: Star, section: 'Business', roles: ['owner', 'manager'] },
    { id: 'automation',    label: 'WhatsApp Automation', icon: MessageCircle, section: 'Automation', roles: ['owner', 'manager'] },
    { id: 'waiter_bonus',  label: 'My Bonus',         icon: Award,           section: 'Account',  roles: ['waiter'] },
    { id: 'staff',         label: 'My Profile',       icon: User,            section: 'Account',  roles: ['owner', 'manager', 'waiter', 'chef'] },
  ];
  
  // Render order of sections; a section with no visible item is dropped below
  const SECTION_ORDER = ['Overview', 'Orders', 'Floor', 'Kitchen', 'Menu', 'Team', 'Partners', 'Business', 'Automation', 'Account'];
  
  // Hide Riders Hub from dine-in waiters (those with assigned tables)
  const items = allItems.filter(i => {
    if (!i.roles.includes(user.role)) return false;
    if (i.id === 'riders' && user.role === 'waiter' && !isDeliveryWaiter) return false;
    return true;
  });
  
  const sections = SECTION_ORDER
    .map(label => ({ label, items: items.filter(i => i.section === label) }))
    .filter(s => s.items.length > 0);

  const handleNav = (id) => { setActiveTab(id); onClose && onClose(); };

  return (
    <>
      {/* Mobile backdrop */}
      {open && (
        <div className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-40 md:hidden" onClick={onClose} />
      )}
      {/* The panel never scrolls as a whole — only the nav does, so the account
          card and Sign Out stay pinned to the bottom of the viewport. */}
      <aside className={`w-64 bg-white border-r border-slate-200/90 h-screen fixed left-0 top-0 flex flex-col z-50 overflow-hidden shrink-0 shadow-xl md:shadow-none transition-transform duration-300
        ${open ? 'translate-x-0' : '-translate-x-full'} md:translate-x-0`}>
        <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-[color:var(--gl-accent)] text-white">
              <Command size={17} />
            </div>
            <div className="min-w-0">
              <p className="text-slate-900 font-extrabold text-[13px] tracking-tight truncate">AOTMS</p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Restaurant ERP</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            className="md:hidden w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 shrink-0"
          >
            <X size={16} />
          </button>
        </div>
        <nav className="flex-1 min-h-0 overflow-y-auto scrollbar-hide px-3 py-2.5" aria-label="Main navigation">
          {sections.map((section, si) => (
            <div key={section.label} style={{ marginTop: si === 0 ? 0 : 10 }}>
              {/* Section heading — a label, not a link */}
              <p className="px-3 pb-0.5 text-[9px] font-extrabold uppercase leading-none tracking-[0.14em] text-slate-400 select-none">
                {section.label}
              </p>
              <div className="ml-3 pl-1.5 border-l border-slate-200/80 space-y-0.5">
                {section.items.map(item => {
                  const isActive = activeTab === item.id;
                  const isModule = item.id === 'automation';
                  return (
                    <React.Fragment key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleNav(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      aria-expanded={isModule ? isActive : undefined}
                      aria-controls={isModule ? 'wa-subnav' : undefined}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-[13px] font-medium tracking-normal transition-colors ${
                        isActive
                          ? 'bg-[color:var(--gl-accent-soft)] text-[color:var(--gl-accent-hover)]'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <item.icon size={16} className={isActive ? 'text-[color:var(--gl-accent)] shrink-0' : 'text-slate-400 shrink-0'} />
                        <span className="truncate">{item.label}</span>
                      </div>
                      {item.id === 'announcements' && unreadAnnouncements > 0 && (
                        <span className="bg-rose-500 text-white text-[9px] px-1.5 py-0.5 rounded-full font-bold admin-on-solid">{unreadAnnouncements}</span>
                      )}
                    </button>

                    {/* The whole module row is the control: clicking anywhere on
                        it opens the module and unfolds its ten screens beneath
                        it, and leaving for another section folds them away. */}
                    {isModule && isActive && (
                      <div id="wa-subnav" className="relative ml-5 mt-1 mb-1.5 space-y-px pl-3">
                        {/* A hairline that starts under the parent's icon and
                            stops at the last row, so the ten screens read as a
                            branch of that row rather than a second sidebar. */}
                        <span aria-hidden="true" className="absolute left-0 top-1 bottom-1 w-px bg-slate-200" />
                        {AUTOMATION_SUBS.map(entry => {
                          const SubIcon = entry.icon;
                          const subActive = waSub === entry.id;
                          return (
                            <button
                              key={entry.id}
                              type="button"
                              onClick={() => onWaSub(entry.id)}
                              aria-current={subActive ? 'page' : undefined}
                              className={`w-full flex items-center gap-2.5 px-2 py-1 rounded-lg text-[12px] leading-5 transition-colors ${
                                subActive
                                  ? 'bg-white text-[color:var(--gl-accent-hover)] font-semibold border border-[color:var(--gl-accent-line)]'
                                  : 'text-slate-500 font-medium border border-transparent hover:bg-slate-100 hover:text-slate-800'
                              }`}
                            >
                              <SubIcon size={14} strokeWidth={1.9} className={subActive ? 'text-[color:var(--gl-accent)] shrink-0' : 'text-slate-400 shrink-0'} />
                              <span className="truncate">{entry.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
        <div className="p-3 border-t border-slate-200/70">
          <div className="rounded-xl p-3 mb-2 border border-slate-200/80 bg-white/70">
            <p className="font-medium text-slate-900 text-[13px] truncate">{user.name}</p>
            <p className="text-[color:var(--gl-accent)] font-semibold uppercase tracking-wider text-[10px] mt-0.5">{roleLabel || user.role}</p>
          </div>
          <button
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold text-rose-600 bg-rose-50/60 hover:bg-rose-500 hover:text-white border border-rose-200/70 transition-all"
          >
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      </aside>
    </>
  );
});

// ─── Header ──────────────────────────────────────────────────────────────────
// ─── Notification Bell ──────────────────────────────────────────────────────
const NotificationBell = ({ userId, role, onOpenKitchen, onOpenOrders, isCounter }) => {
  const [open, setOpen] = useState(false);
  const [notifs, setNotifs] = useState([]);
  const [unread, setUnread] = useState(0);
  // Chef "New Order in Kitchen" and waiter "Order Ready" alerts pop up once per
  // notification per dashboard session; they stay in the bell list either way.
  const [popupQueue, setPopupQueue] = useState([]);
  // Popup mute preference (stored per browser) — the bell list still updates.
  const [muted, setMuted] = useState(() => { try { return localStorage.getItem('aotms_notif_muted') === '1'; } catch { return false; } });
  const [markingAll, setMarkingAll] = useState(false);
  const [swing, setSwing] = useState(false);
  const swingTimer = useRef(null);
  const prevUnreadRef = useRef(0);
  const firstLoadRef = useRef(true);
  const mutedRef = useRef(muted);
  const seenPopupIds = useRef(new Set());
  const bellRef = useRef(null);

  useEffect(() => { mutedRef.current = muted; }, [muted]);
  useEffect(() => () => { if (swingTimer.current) clearTimeout(swingTimer.current); }, []);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    try { localStorage.setItem('aotms_notif_muted', next ? '1' : '0'); } catch {}
    if (next) setPopupQueue([]);
  };

  // Which unread notifications raise an ERP popup for this role:
  // chef → new / added items order in kitchen, or a customer change/cancel
  // inside the 2-minute window; waiter → order ready to serve / dispatch.
  const getPopupKind = useCallback((n) => {
    if (!n || n.is_read) return null;
    if (role === 'chef' && n.type === 'new_order') return 'kitchen';
    // "Change order" taps get their own kind so the popup says the order is
    // changing (blue) instead of showing it as a cancelled order (red).
    if (role === 'chef' && n.type === 'order_changing') return 'changed';
    if (role === 'chef' && n.type === 'order_cancelled') return isChangeAlert(n) ? 'changed' : 'cancelled';
    if (role === 'waiter' && n.type === 'order_ready') return 'ready';
    // The counter account (waiter with no tables) also gets a popup for a new
    // delivery/pickup order and when the chef accepts it; its "ready" alerts
    // already map to the waiter branch above.
    if (role === 'waiter' && isCounter && (n.type === 'new_order' || n.type === 'cooking')) return 'counter';
    return null;
  }, [role, isCounter]);

  const load = useCallback(async (silent = false) => {
    try {
      const r = await notificationsAPI.getAll();
      const items = r.data || [];
      setNotifs(items);
      const nextUnread = r.unreadCount || 0;
      if (!firstLoadRef.current && nextUnread > prevUnreadRef.current) {
        setSwing(true);
        if (swingTimer.current) clearTimeout(swingTimer.current);
        swingTimer.current = setTimeout(() => setSwing(false), 720);
      }
      firstLoadRef.current = false;
      prevUnreadRef.current = nextUnread;
      setUnread(nextUnread);

      // Fresh alerts → popup queue (oldest first). The ref guard keeps
      // overlapping polls from queueing the same notification twice.
      const fresh = mutedRef.current ? [] : items
        .filter(n => getPopupKind(n) && !seenPopupIds.current.has(n._id))
        .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
      if (fresh.length) {
        fresh.forEach(n => seenPopupIds.current.add(n._id));
        setPopupQueue(q => [...q, ...fresh]);
      }
    } catch {}
  }, [getPopupKind]);

  useEffect(() => { load(); }, [load]);
  // Chefs and waiters need order alerts fast; other roles can use the slower poll.
  useAutoRefresh(load, (role === 'chef' || role === 'waiter') ? 5000 : 15000);

  useEffect(() => {
    const handler = (e) => { if (bellRef.current && !bellRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const markAllRead = async () => {
    if (markingAll || unread === 0) return;
    setMarkingAll(true);
    try {
      await notificationsAPI.markAllRead();
      prevUnreadRef.current = 0;
      setUnread(0);
      setNotifs(prev => prev.map(n => ({ ...n, is_read: true })));
      setPopupQueue([]);
    } catch {} finally { setMarkingAll(false); }
  };

  const clearAll = async () => {
    try {
      await notificationsAPI.clearAll();
    } catch {
      // Older backend without the bulk route — fall back to per-item deletes
      // so "Clear all" still empties the list.
      try {
        await Promise.all(notifs.map(n => notificationsAPI.delete(n._id)));
      } catch {}
    }
    setNotifs([]);
    setUnread(0);
    seenPopupIds.current.clear();
    setPopupQueue([]);
  };

  const deleteOne = async (e, id) => {
    e?.stopPropagation?.();
    const target = notifs.find(n => n._id === id);
    try {
      await notificationsAPI.delete(id);
    } catch {
      return; // keep the row if the server refused
    }
    setNotifs(prev => prev.filter(n => n._id !== id));
    if (target && !target.is_read) setUnread(p => Math.max(0, p - 1));
    setPopupQueue(q => q.filter(n => n._id !== id));
  };

  const markOne = async (id) => {
    const target = notifs.find(n => n._id === id);
    if (target && target.is_read) return;
    try {
      await notificationsAPI.markRead(id);
      setNotifs(prev => prev.map(n => n._id === id ? { ...n, is_read: true } : n));
      setUnread(p => Math.max(0, p - 1));
    } catch {}
  };

  // Clicking a bell entry marks it read; a chef's kitchen alert also jumps to
  // My Kitchen so the order can be started right away.
  // New-order alerts carry "Order #BOX-…" in the message; pull it out so My
  // Kitchen can scroll straight to that order's card.
  const orderNoFromNotif = (n) => {
    const m = String(n?.message || '').match(/Order\s*#\s*([A-Za-z0-9-]+)/i);
    return m ? m[1] : null;
  };

  const handleNotifClick = (n) => {
    markOne(n._id);
    if (role === 'chef' && (n.type === 'new_order' || n.type === 'order_cancelled' || n.type === 'order_changing')) {
      setOpen(false);
      onOpenKitchen?.(orderNoFromNotif(n));
    } else if (role === 'waiter' && (n.type === 'order_ready' || (isCounter && (n.type === 'new_order' || n.type === 'cooking')))) {
      setOpen(false);
      onOpenOrders?.(orderNoFromNotif(n));
    }
  };

  const popup = popupQueue[0] || null;
  const popupKind = popup ? getPopupKind({ ...popup, is_read: false }) : null;
  const isReadyPopup = popupKind === 'ready';
  const isChangedPopup = popupKind === 'changed';
  const isCancelledPopup = popupKind === 'cancelled';
  const isCounterPopup = popupKind === 'counter';
  // Every popup variant reads from one literal Tailwind class set — a computed
  // `border-${tone}-300` class would never be generated by the JIT build.
  const popupTheme = isReadyPopup
    ? {
        border: 'border-emerald-300',
        bar: 'from-emerald-500 via-green-500 to-emerald-500',
        iconBox: 'bg-emerald-50 border-emerald-200',
        icon: '✅',
        eyebrow: 'text-emerald-600',
        eyebrowLabel: 'Order Ready Alert',
        button: 'from-emerald-500 to-green-600 shadow-emerald-500/25 hover:from-emerald-600 hover:to-green-700',
      }
    : isChangedPopup
    ? {
        border: 'border-blue-300',
        bar: 'from-blue-500 via-sky-500 to-blue-500',
        iconBox: 'bg-blue-50 border-blue-200',
        icon: '🔄',
        eyebrow: 'text-blue-600',
        eyebrowLabel: 'Order is Changing',
        button: 'from-blue-500 to-indigo-600 shadow-blue-500/25 hover:from-blue-600 hover:to-indigo-700',
      }
    : isCancelledPopup
    ? {
        border: 'border-red-300',
        bar: 'from-red-500 via-rose-500 to-red-500',
        iconBox: 'bg-red-50 border-red-200',
        icon: '🚫',
        eyebrow: 'text-red-600',
        eyebrowLabel: 'Customer Order Update',
        button: 'from-rose-500 to-red-600 shadow-red-500/25 hover:from-rose-600 hover:to-red-700',
      }
    : isCounterPopup
    ? {
        border: 'border-orange-300',
        bar: 'from-orange-500 via-amber-500 to-orange-500',
        iconBox: 'bg-orange-50 border-orange-200',
        icon: '🍱',
        eyebrow: 'text-orange-600',
        eyebrowLabel: 'Counter Alert',
        button: 'from-orange-500 to-amber-600 shadow-orange-500/25 hover:from-orange-600 hover:to-amber-700',
      }
    : {
        border: 'border-amber-300',
        bar: 'from-amber-500 via-orange-500 to-amber-500',
        iconBox: 'bg-amber-50 border-amber-200',
        icon: '👨‍🍳',
        eyebrow: 'text-amber-600',
        eyebrowLabel: 'Kitchen Alert',
        button: 'from-amber-500 to-orange-500 shadow-amber-500/25 hover:from-amber-600 hover:to-orange-600',
      };
  const dismissPopup = () => setPopupQueue(q => q.slice(1));
  const openAlertFromPopup = () => {
    if (popup) markOne(popup._id);
    const orderNumber = orderNoFromNotif(popup);
    // The destination screen already lists every pending order, so no need to
    // stack the remaining alerts after this one.
    setPopupQueue([]);
    setOpen(false);
    // A cancelled order now stays on the kitchen screen ("Cancelled today"),
    // so the alert can jump straight to its card.
    if (isReadyPopup || isCounterPopup) onOpenOrders?.(orderNumber);
    else onOpenKitchen?.(orderNumber);
  };

  const NOTIF_ICON = { new_order: '🛒', order_cancelled: '🚫', order_changing: '🔄', order_ready: '✅', cooking: '🔥', delivery: '🚴', reservation: '📅', catering: '🍽️', bill_paid: '💰', info: '🔔' };

  return (
    <>
    <div className="relative" ref={bellRef}>
      <button onClick={() => { setOpen(o => !o); if (!open) load(); }}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        className="relative w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:text-amber-600 hover:border-amber-300 shadow-sm transition-all">
        <span className={`inline-flex ${swing ? 'micro-bell-swing' : ''}`}><Bell size={16} /></span>
        {unread > 0 && (
          <span key={unread} className="micro-badge-pop micro-num absolute -top-1 -right-1 w-5 h-5 bg-rose-500 text-white text-[9px] font-black rounded-full flex items-center justify-center border-2 border-white admin-on-solid">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <MotionDiv initial={{ opacity: 0, y: 8, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.97 }}
            className="absolute right-0 top-full mt-3 w-72 sm:w-80 bg-white border border-slate-200 rounded-2xl shadow-xl z-[9999] overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50/70">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">Notifications</span>
              <div className="flex items-center gap-3">
                {unread > 0 && (
                  <button onClick={markAllRead} disabled={markingAll} className="text-[11px] text-amber-600 hover:text-amber-700 hover:underline font-bold disabled:opacity-60">
                    {markingAll ? 'Marking…' : 'Mark all read'}
                  </button>
                )}
                {notifs.length > 0 && (
                  <button onClick={clearAll} className="text-[11px] text-rose-500 hover:text-rose-600 hover:underline font-bold">Clear all</button>
                )}
              </div>
            </div>
            <div className="flex items-center justify-between px-4 py-2 border-b border-slate-100 bg-white">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{muted ? 'Popups muted' : 'Alert popups'}</span>
              <button type="button" role="switch" aria-checked={muted} aria-label={muted ? 'Unmute alert popups' : 'Mute alert popups'} title={muted ? 'Unmute alert popups' : 'Mute alert popups'} onClick={toggleMute} className="micro-switch">
                <span className="micro-switch__thumb" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto">
              {notifs.length === 0 ? (
                <div className="py-10 text-center text-slate-400 text-xs font-semibold">No notifications</div>
              ) : (
                notifs.slice(0, 20).map(n => (
                  <div key={`${n._id}-${n.is_read ? 'r' : 'u'}`} onClick={() => handleNotifClick(n)}
                    className={`micro-fade-in flex items-start gap-3 px-4 py-3 border-b border-slate-100 cursor-pointer hover:bg-slate-50 transition-all ${!n.is_read ? 'bg-amber-50/50' : ''}`}>
                    <span className="text-base mt-0.5 flex-shrink-0">{n.type === 'new_order' && role === 'chef' ? '👨‍🍳' : (NOTIF_ICON[n.type] || '🔔')}</span>
                    <div className="flex-1 min-w-0">
                      <p className={`text-xs font-bold ${!n.is_read ? 'text-slate-900' : 'text-slate-600'}`}>{n.title}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{n.message}</p>
                      <p className="text-[10px] text-slate-400 mt-1">{new Date(n.created_at).toLocaleString()}</p>
                    </div>
                    {!n.is_read && <span className="micro-badge-pop w-2 h-2 bg-amber-500 rounded-full flex-shrink-0 mt-1.5" />}
                    <button type="button" onClick={(e) => deleteOne(e, n._id)}
                      aria-label="Delete notification" title="Remove notification"
                      className="w-6 h-6 -mr-1 rounded-lg text-slate-300 hover:text-rose-500 hover:bg-rose-50 flex items-center justify-center flex-shrink-0 transition-all">
                      <X size={13} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </MotionDiv>
        )}
      </AnimatePresence>
    </div>
    {/* Role alert popup — chef (new order / added items / customer change or
        cancel) / waiter (order ready). Stays until opened or dismissed; the
        notification itself remains in the bell. */}
    <AnimatePresence>
      {popup && (
        <MotionDiv key={popup._id}
          initial={{ opacity: 0, y: -12, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -12, scale: 0.96 }}
          role="alert"
          className={`fixed right-4 top-20 sm:right-6 sm:top-24 w-[calc(100vw-2rem)] max-w-sm bg-white border-2 rounded-3xl shadow-2xl z-[10000] overflow-hidden ${popupTheme.border}`}>
          <div className={`h-1.5 bg-gradient-to-r ${popupTheme.bar}`} />
          <div className="p-5">
            <div className="flex items-start gap-3">
              <div className={`w-11 h-11 rounded-2xl border flex items-center justify-center text-xl shrink-0 ${popupTheme.iconBox}`}>{popupTheme.icon}</div>
              <div className="flex-1 min-w-0">
                <p className={`text-[10px] font-black uppercase tracking-widest ${popupTheme.eyebrow}`}>{popupTheme.eyebrowLabel}</p>
                <p className="text-sm font-black text-slate-900 mt-0.5">{popup.title}</p>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{popup.message}</p>
                <p className="text-[10px] text-slate-400 mt-1.5">{new Date(popup.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
              </div>
              <button onClick={dismissPopup} aria-label="Dismiss notification"
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center shrink-0">
                <X size={14} />
              </button>
            </div>
            <div className="flex items-center gap-2 mt-4">
              <button onClick={openAlertFromPopup}
                className={`flex-1 h-10 rounded-xl bg-gradient-to-r text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-md transition-all ${popupTheme.button}`}>
                {isChangedPopup
                  ? <><RefreshCw size={15} /> Show Changing Order</>
                  : isCancelledPopup
                  ? <><AlertTriangle size={15} /> Show Cancelled Order</>
                  : isReadyPopup || isCounterPopup
                  ? <><Bell size={15} /> Open Orders</>
                  : <><ChefHat size={15} /> Open My Kitchen</>}
              </button>
              <button onClick={dismissPopup}
                className="h-10 px-4 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold hover:bg-slate-200 transition-all">
                Later
              </button>
            </div>
          </div>
        </MotionDiv>
      )}
    </AnimatePresence>
    </>
  );
};

const Header = ({ title, roleLabel, onRefresh, loading, onMenuToggle, onOpenKitchen, onOpenOrders }) => {
  const { user } = useAuth();
  return (
    <header className="h-16 flex items-center justify-between px-4 md:px-8 border-b border-slate-200/80 bg-white/95 backdrop-blur-md sticky top-0 z-40 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        {/* Hamburger — mobile only */}
        <button
          type="button"
          onClick={onMenuToggle}
          aria-label="Open navigation"
          className="md:hidden w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 hover:text-amber-600 hover:bg-amber-50 transition-all shrink-0"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
        </button>
        <div className="min-w-0">
          <h2 className="text-base md:text-lg font-extrabold text-slate-900 truncate">{title}</h2>
        </div>
      </div>
      <div className="flex items-center gap-2 md:gap-3 shrink-0">
        <NotificationBell userId={user?.id} role={user?.role} isCounter={roleLabel === 'counter'} onOpenKitchen={onOpenKitchen} onOpenOrders={onOpenOrders} />
        <button
          type="button"
          onClick={onRefresh}
          title="Refresh data"
          className={`w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:text-amber-600 hover:border-amber-300 shadow-sm transition-all ${loading ? 'animate-spin' : ''}`}
        >
          <RefreshCw size={14} />
        </button>
        <div className="flex items-center gap-2.5 pl-2.5 md:pl-3.5 border-l border-slate-200">
          <div className="text-right hidden sm:block">
            <p className="text-xs font-extrabold text-slate-900 leading-tight">{user.name}</p>
            <p className="text-[10px] text-amber-700 font-bold uppercase tracking-wider leading-none mt-1">{roleLabel || user.role}</p>
          </div>
          <div className="w-9 h-9 rounded-xl overflow-hidden border border-amber-300 bg-amber-50 shrink-0 shadow-sm">
            <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${user.role}`} alt="Profile" className="w-full h-full" />
          </div>
        </div>
      </div>
    </header>
  );
};

// ─── Flash message ───────────────────────────────────────────────────────────
const Flash = ({ msg }) => msg.text ? (
  <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
    className={`px-4 py-3 rounded-2xl text-xs sm:text-sm font-bold border shadow-sm ${
      msg.type === 'error'
        ? 'bg-rose-50 border-rose-200 text-rose-700'
        : 'bg-emerald-50 border-emerald-200 text-emerald-700'
    }`}>
    {msg.text}
  </motion.div>
) : null;

// ─── Shift Check-in/out Badge (shown on every module page) ──────────────────
// onShiftChange lets the hosting page unlock the check-in gate immediately
// instead of waiting for its own 15s poll to notice the new shift.
const ShiftCheckinBadge = ({ onShiftChange }) => {
  const [activeShift, setActiveShift] = useState(null);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');

  const load = useCallback(async (silent = false) => {
    try { const r = await shiftsAPI.getMyActive(); setActiveShift(r.data || null); } catch { setActiveShift(null); }
  }, []);

  useEffect(() => { load(); }, []);
  useAutoRefresh(load, 60000);

  const flash = (t) => { setMsg(t); setTimeout(() => setMsg(''), 3000); };

  const handleCheckIn = async () => {
    setLoading(true);
    try { await shiftsAPI.checkIn(); flash('Checked in!'); onShiftChange?.(true); load(false); }
    catch (e) { flash(e.message); }
    finally { setLoading(false); }
  };
  const handleCheckOut = async () => {
    if (!activeShift) return;
    setLoading(true);
    try { await shiftsAPI.checkOut(activeShift._id); flash('Checked out!'); onShiftChange?.(false); load(false); }
    catch (e) { flash(e.message); }
    finally { setLoading(false); }
  };

  return (
    <div className={`flex items-center gap-2.5 px-3.5 py-2 rounded-xl border text-xs font-bold shadow-sm ${
      activeShift
        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
        : 'bg-white border-slate-200 text-slate-600'
    }`}>
      <div className={`w-2 h-2 rounded-full ${activeShift ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
      {activeShift ? (
        <>
          <span>On Shift · {new Date(activeShift.check_in).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
          <button onClick={handleCheckOut} disabled={loading}
            className="ml-1 px-2.5 py-1 bg-rose-100 text-rose-700 rounded-lg hover:bg-rose-600 hover:text-white transition-all text-[10px] font-extrabold uppercase">
            {loading ? '...' : 'Check Out'}
          </button>
        </>
      ) : (
        <>
          <span>Not Checked In</span>
          <button onClick={handleCheckIn} disabled={loading}
            className="ml-1 px-2.5 py-1 bg-emerald-100 text-emerald-700 rounded-lg hover:bg-emerald-600 hover:text-white transition-all text-[10px] font-extrabold uppercase">
            {loading ? '...' : 'Check In'}
          </button>
        </>
      )}
      {msg && <span className="text-amber-700 text-[10px]">{msg}</span>}
    </div>
  );
};

// ─── Kitchen Flow Bar (mini live kitchen status for all modules) ─────────────
const KitchenFlowBar = ({ orders }) => {
  const pending   = orders.filter(o => o.status === 'pending').length;
  const cooking   = orders.filter(o => o.status === 'start_cooking').length;
  const ready     = orders.filter(o => o.status === 'completed_cooking').length;
  // Cancellations from today stay in the flow bar so a called-off ticket stays visible
  const cancelled = orders.filter(o => o.status === 'cancelled' && isSameLocalDay(orderCancelledTime(o) || o.created_at || o.timestamp)).length;

  if (pending + cooking + ready + cancelled === 0) return null;

  return (
    <div className="gl-card mb-5 flex flex-wrap sm:flex-nowrap items-center gap-3" style={{ padding: 14 }}>
      <div className="flex items-center gap-2 shrink-0 pr-2 sm:border-r sm:border-slate-200">
        <div className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
          <ChefHat size={15} />
        </div>
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">Kitchen Flow</span>
      </div>
      {/* Wraps on small screens: the bar used to hide a scrollbar and look
          like its trailing content was cut off at the card edge. */}
      <div className="flex-1 flex flex-wrap sm:flex-nowrap items-center gap-2 sm:overflow-x-auto scrollbar-hide">
        {[
          { label: 'Pending',  count: pending, color: 'bg-amber-50 text-amber-800 border-amber-200' },
          { label: 'Cooking',  count: cooking, color: 'bg-orange-50 text-orange-700 border-orange-200' },
          { label: 'Ready',    count: ready,   color: 'bg-blue-50 text-blue-700 border-blue-200' },
          ...(cancelled > 0 ? [{ label: 'Cancelled today', count: cancelled, color: 'bg-rose-50 text-rose-700 border-rose-200' }] : []),
        ].map(({ label, count, color }) => (
          <div key={label} className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border ${color} shrink-0`}>
            <span className="text-[10px] font-extrabold uppercase tracking-wider">{label}</span>
            <span className="text-xs font-black">{count}</span>
          </div>
        ))}
        {/* Show ready-to-serve order numbers */}
        {ready > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 ml-1">
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Ready:</span>
            {orders.filter(o => o.status === 'completed_cooking').slice(0, 4).map(o => (
              <span key={o._id} className="text-[10px] font-extrabold px-2 py-1 bg-blue-50 text-blue-700 rounded-lg border border-blue-200">
                {o.order_number || `#${(o._id || '').slice(-4).toUpperCase()}`}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// ─── ORDER TABLE (with role-based status controls) ───────────────────────────
// Live cooking timer hook — ticks every second
const useCookTimer = (order) => {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (order.status !== 'start_cooking' || !order.cooking_started_at) return;
    const tick = () => setElapsed(Math.floor((Date.now() - new Date(order.cooking_started_at)) / 1000));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [order.status, order.cooking_started_at]);
  return elapsed;
};

// Minutes the chef took — stored on completion, else derived from timestamps
const getCookMins = (order) => {
  if (order.cooking_duration_minutes != null) return order.cooking_duration_minutes;
  if (!order.cooking_started_at || !order.cooking_completed_at) return null;
  return Math.max(1, Math.round((new Date(order.cooking_completed_at) - new Date(order.cooking_started_at)) / 60000));
};

const CookDurationCell = ({ order }) => {
  const elapsed = useCookTimer(order);
  const estimate = order.estimated_cooking_minutes || 20;
  if (order.status === 'start_cooking' && order.cooking_started_at) {
    const m = Math.floor(elapsed / 60), s = elapsed % 60;
    const over = elapsed > estimate * 60;
    return (
      <span className="flex items-center gap-1 font-black text-[11px]" style={{ color: over ? 'var(--gl-error)' : 'var(--gl-accent-hover)' }}>
        <span className={`w-1.5 h-1.5 rounded-full animate-pulse inline-block`} style={{ background: over ? 'var(--gl-error)' : 'var(--gl-accent)' }} />
        {String(m).padStart(2,'0')}:{String(s).padStart(2,'0')}
        <span className="text-[9px] font-bold" style={{ color: 'var(--gl-ink-faint)' }} title="Chef's ETA">/ {estimate}m</span>
      </span>
    );
  }
  const mins = getCookMins(order);
  if (['completed_cooking', 'served', 'paid'].includes(order.status) && mins != null) {
    return (
      <span className="font-bold text-[11px]" style={{ color: '#15803d' }} title="Time the chef took to cook">
        👨‍🍳 {mins}m
      </span>
    );
  }
  return <span className="text-[11px]" style={{ color: 'var(--gl-ink-faint)' }}>—</span>;
};

// ─── Chef Prep-Time Adjuster (−10 / +10 min while cooking) ───────────────────
const ChefPrepTime = ({ order, onEstimate }) => {
  const elapsed = useCookTimer(order);
  const [busy, setBusy] = useState(false);
  const estimate = order.estimated_cooking_minutes || 20;
  const startedMs = order.cooking_started_at ? new Date(order.cooking_started_at).getTime() : null;
  // Always render for a cooking order — older orders may have no cooking_started_at stamp
  const etaMs = startedMs ? startedMs + estimate * 60000 : null;
  const remainingSec = startedMs ? Math.round(estimate * 60 - elapsed) : null;
  const overdue = remainingSec != null && remainingSec < 0;

  const nudge = async (delta) => {
    if (busy || !onEstimate) return;
    setBusy(true);
    try { await onEstimate(order._id || order.id, delta); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-2" style={{
      borderRadius: 'var(--gl-r-md)', padding: '12px 16px',
      background: overdue ? 'var(--gl-error-soft)' : 'var(--gl-warning-soft)',
      border: `1px solid ${overdue ? 'rgba(220,38,38,.26)' : 'rgba(217,119,6,.26)'}`,
    }}>
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1" style={{ fontSize: 9, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-muted)' }}>
          <Timer size={11} /> Prep Time
        </span>
        <span style={{ fontSize: 10, fontWeight: 800, color: overdue ? 'var(--gl-error)' : '#b45309' }}>
          {remainingSec == null
            ? 'Cooking'
            : overdue
              ? (-remainingSec >= 3600 ? `${Math.floor(-remainingSec / 3600)}h over` : `+${Math.ceil(-remainingSec / 60)}m over`)
              : `${Math.ceil(remainingSec / 60)}m left`}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <button onClick={() => nudge(-10)} disabled={busy || estimate <= 5}
          className="gl-btn gl-btn-secondary shrink-0" style={{ width: 56, height: 40, padding: 0, fontSize: 11, fontWeight: 800 }}>
          −10
        </button>
        <div className="flex-1 text-center">
          <p style={{ fontSize: 20, fontWeight: 800, lineHeight: 1, color: 'var(--gl-ink-strong)' }}>
            {estimate}<span style={{ fontSize: 10, fontWeight: 700, color: 'var(--gl-ink-faint)' }}> min</span>
          </p>
          <p style={{ fontSize: 9, fontWeight: 700, marginTop: 4, color: 'var(--gl-ink-faint)' }}>
            {etaMs ? `ETA ${new Date(etaMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'ETA from start'}
          </p>
        </div>
        <button onClick={() => nudge(10)} disabled={busy || estimate >= 240}
          className="gl-btn gl-btn-secondary shrink-0" style={{ width: 56, height: 40, padding: 0, fontSize: 11, fontWeight: 800 }}>
          +10
        </button>
      </div>
      <div className="flex items-center justify-between" style={{ fontSize: 9, fontWeight: 700, color: 'var(--gl-ink-faint)' }}>
        <span>Elapsed {Math.floor(elapsed / 60)}m {String(elapsed % 60).padStart(2, '0')}s</span>
        <span className="uppercase tracking-widest">Adjust in 10-min steps</span>
      </div>
    </div>
  );
};

// ─── Cook-time badge for waiters (their My Orders list) ─────────────────────
const CookTimeBadge = ({ order, className = '' }) => {
  const estimate = order.estimated_cooking_minutes || 20;
  if (order.status === 'start_cooking' && order.cooking_started_at) {
    return (
      <span className={`inline-flex items-center gap-1 text-[10px] font-black ${className}`} style={{ color: '#c2410c' }}>
        <span className="w-1.5 h-1.5 rounded-full animate-pulse inline-block" style={{ background: 'var(--gl-accent)' }} />
        Cooking · ETA {estimate}m
      </span>
    );
  }
  const mins = getCookMins(order);
  if (mins != null) {
    return (
      <span className={`inline-flex items-center gap-1 text-[10px] font-black ${className}`} style={{ color: '#15803d' }} title="Time the chef took to cook">
        👨‍🍳 Chef took {mins} min
      </span>
    );
  }
  return null;
};

// ─── Order Detail Card (click an order's items to inspect them) ──────────────
const DetailRow = ({ label, value, className = '' }) => (
  <div className="flex items-center justify-between gap-3">
    <span className="gl-muted" style={{ fontSize: 11 }}>{label}</span>
    <span style={{ fontSize: 11, fontWeight: 700, color: className ? undefined : 'var(--gl-ink-strong)' }} className={className}>{value}</span>
  </div>
);

const InfoTile = ({ icon: Icon, label, value, className = '' }) => (
  <div className={className} style={{
    background: 'var(--gl-surface-sunken)', border: '1px solid var(--gl-line)',
    borderRadius: 'var(--gl-r-sm)', padding: '8px 10px',
  }}>
    <p style={{ fontSize: 8, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)' }}
      className="flex items-center gap-1" >
      {Icon && <Icon size={10} />} {label}
    </p>
    <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--gl-ink-strong)', marginTop: 2 }} className="break-words">{value}</p>
  </div>
);

// ── Add-on / removal clarity tags shared by every order view ────────────────
// `added_quantity` on an order line counts the units that arrived through a
// later WhatsApp "Add Items" add-on; the tag makes those lines obvious.
const AddedTag = ({ count }) => {
  const n = Math.min(999, Math.max(0, Math.trunc(Number(count) || 0)));
  if (n <= 0) return null;
  return (
    <span
      title={`${n} added later — same table and bill`}
      style={{
        display: 'inline-flex', alignItems: 'center', padding: '1px 6px', borderRadius: 999,
        fontSize: 8, fontWeight: 900, letterSpacing: '.06em', textTransform: 'uppercase',
        background: 'rgba(37,99,235,.12)', color: '#1d4ed8', border: '1px solid rgba(37,99,235,.32)',
        whiteSpace: 'nowrap', flexShrink: 0,
      }}
    >
      +{n} added later
    </span>
  );
};

// Lines the kitchen took off (fully or partly) as not available.
const RemovedItemsList = ({ removed, dense = false }) => {
  if (!Array.isArray(removed) || removed.length === 0) return null;
  const totalUnits = removed.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  return (
    <div>
      <p className="gl-eyebrow" style={{ marginBottom: 8, color: '#b91c1c' }}>
        Removed — not available ({totalUnits})
      </p>
      <div style={{ background: 'var(--gl-error-soft)', border: '1px solid rgba(220,38,38,.26)', borderRadius: 'var(--gl-r-md)', overflow: 'hidden' }}>
        {removed.map((item, i) => {
          const qty = Number(item.quantity) || 1;
          const lineTotal = item.line_total != null ? Number(item.line_total) : (Number(item.unit_price) || 0) * qty;
          return (
            <div key={item.id || i} className="flex items-center justify-between gap-3"
              style={{ padding: dense ? '6px 12px' : '8px 16px', borderTop: i === 0 ? 'none' : '1px solid rgba(220,38,38,.15)' }}>
              <span className="truncate" style={{ fontSize: dense ? 12 : 13, fontWeight: 600, color: '#991b1b', textDecoration: 'line-through' }}>
                {item.name || 'Item'}
              </span>
              <span className="shrink-0" style={{ fontSize: dense ? 11 : 12, fontWeight: 800, color: '#991b1b' }}>
                ×{qty} · ₹{(Number(lineTotal) || 0).toFixed(2)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const OrderDetailModal = ({ order, onClose }) => {
  if (!order) return null;
  const items = order.items || [];
  const money = (n) => `₹${(Number(n) || 0).toFixed(2)}`;
  const fmt = (d) => (d ? new Date(d).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
  const cookMins = getCookMins(order);
  const estimate = order.estimated_cooking_minutes || 20;
  const subtotal = order.subtotal || items.reduce((s, i) => s + (i.price ?? i.unit_price ?? 0) * (i.quantity || 1), 0);
  const discounts = (order.coupon_discount || 0) + (order.gift_card_discount || 0) + (order.tier_discount || 0);
  const contactName = order.customer_name || order.customerName || 'Walk-in Guest';
  const contactPhone = order.customer_phone || '';
  const contactEmail = order.customer_email || '';
  // One clear location label — table for dine-in, mode for delivery/pickup
  const placeLabel = order.order_type === 'delivery'
    ? '🚴 Home Delivery'
    : ['pickup', 'takeaway'].includes(order.order_type) ? '📦 Takeaway'
    : (order.table_number ? formatTableLabel(order.table_number) : 'Dine-In');

  return createPortal(
    <MotionDiv initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      className="gl-modal-backdrop"
      onClick={onClose}>
      <MotionDiv initial={{ scale: 0.95, y: 14 }} animate={{ scale: 1, y: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="gl-modal" style={{ maxWidth: 520, padding: 0, maxHeight: '90vh', overflowY: 'auto' }}>

        {/* Header — solid surface so it stays legible over the blurred backdrop. */}
        <div className="sticky top-0 px-5 py-4 flex items-start justify-between gap-3 z-10"
          style={{ background: '#ffffff', borderBottom: '1px solid var(--gl-line)' }}>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="gl-h3" style={{ fontSize: 17 }}>{order.order_number || 'Order'}</h3>
              <span key={order.status} className={`micro-status-pop text-[9px] font-black px-2.5 py-1 rounded-full uppercase border ${STATUS_COLORS[order.status] || 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                {STATUS_LABELS[order.status] || order.status}
              </span>
            </div>
            <p className="gl-muted flex items-center flex-wrap" style={{ fontSize: 11, marginTop: 4, gap: 6 }}>
              <span>{placeLabel}</span>
              <SpiceMeter level={order.spiceness} size={12} showLabel />
            </p>
          </div>
          <button onClick={onClose} aria-label="Close"
            className="p-2 rounded-xl shrink-0 transition-all"
            style={{ background: 'var(--gl-surface-sunken)', border: '1px solid var(--gl-line)', color: 'var(--gl-ink-muted)' }}>
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4">
          {/* Cancelled / changing banner — who called it off, why and when */}
          {order.status === 'cancelled' && (() => {
            const changing = isChangeOrder(order);
            return (
              <div style={changing
                ? { background: 'var(--gl-warning-soft)', border: '1px solid rgba(217,119,6,.3)', borderRadius: 'var(--gl-r-md)', padding: '10px 12px' }
                : { background: 'var(--gl-error-soft)', border: '1px solid rgba(220,38,38,.3)', borderRadius: 'var(--gl-r-md)', padding: '10px 12px' }}>
                <p style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: changing ? '#b45309' : '#b91c1c' }}>
                  {changing ? `🔄 Order Changing — ${cancelReasonShort(order)}` : `🚫 Cancelled — ${cancelReasonShort(order)}`}
                </p>
                <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--gl-ink)', marginTop: 4 }}>
                  {cancelReasonText(order)}
                </p>
                <p style={{ fontSize: 10, color: 'var(--gl-ink-muted)', marginTop: 4 }}>
                  {order.cancelled_by ? `By ${order.cancelled_by} · ` : ''}
                  {fmt(orderCancelledTime(order) || order.updated_at)}
                </p>
              </div>
            );
          })()}

          {/* Items */}
          <div>
            <p className="gl-eyebrow" style={{ marginBottom: 8 }}>
              Items ({items.reduce((a, i) => a + (i.quantity || 1), 0)})
            </p>
            <div style={{ background: 'var(--gl-surface-sunken)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-md)', overflow: 'hidden' }}>
              {items.length === 0 && <p className="gl-muted" style={{ fontSize: 12, padding: '12px 16px' }}>No items recorded</p>}
              {items.map((item, i) => {
                const price = item.price ?? item.unit_price ?? 0;
                const qty = item.quantity || 1;
                const added = Math.min(qty, Math.max(0, Number(item.added_quantity) || 0));
                return (
                  <div key={i} className="flex items-center justify-between gap-3 px-4 py-2.5"
                    style={{
                      borderTop: i === 0 ? 'none' : '1px solid var(--gl-line)',
                      background: added > 0 ? 'rgba(37,99,235,.06)' : 'transparent',
                      boxShadow: added > 0 ? 'inset 3px 0 0 #2563eb' : 'none',
                    }}>
                    <div className="min-w-0">
                      <p className="truncate flex items-center gap-1.5" style={{ fontSize: 13, fontWeight: 600, color: 'var(--gl-ink-strong)' }}>
                        <span className="truncate">{item.name}</span>
                        {added > 0 && <AddedTag count={added} />}
                      </p>
                      <p className="gl-muted" style={{ fontSize: 10 }}>
                        {qty} × {money(price)}
                        {added > 0
                          ? (added < qty ? ` · ${qty - added} original + ${added} added later` : ' · added later')
                          : ''}
                      </p>
                    </div>
                    <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--gl-accent-hover)' }} className="shrink-0">{money(price * qty)}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Lines the kitchen removed as not available — kept on the order as history */}
          {(order.removed_items || []).length > 0 && (
            <RemovedItemsList removed={order.removed_items} />
          )}

          {/* Money */}
          <div style={{ background: 'var(--gl-surface-subtle)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-md)', padding: '12px 16px' }}>
            <div className="space-y-1.5">
              <DetailRow label="Subtotal" value={money(subtotal)} />
              {discounts > 0 && <DetailRow label="Discounts" value={`−${money(discounts)}`} className="text-green-600" />}
              {(order.delivery_fee || 0) > 0 && <DetailRow label="Delivery fee" value={money(order.delivery_fee)} />}
            </div>
            <div className="flex items-center justify-between" style={{ paddingTop: 8, marginTop: 8, borderTop: '1px solid var(--gl-line-strong)' }}>
              <span className="gl-eyebrow" style={{ marginBottom: 0 }}>Total</span>
              <span style={{ fontSize: 16, fontWeight: 800, color: 'var(--gl-accent-hover)' }}>{money(order.total)}</span>
            </div>
          </div>

          {/* Contact + staff */}
          <div className="grid grid-cols-2 gap-2.5">
            <InfoTile icon={User} label="Customer" value={contactName} />
            <InfoTile icon={Phone} label="Phone" value={contactPhone || '—'} />
            {contactEmail && <InfoTile icon={Mail} label="Email" value={contactEmail} className="col-span-2" />}
            <InfoTile icon={UserCheck} label="Waiter" value={order.waiter_id?.name || (typeof order.waiter === 'string' && order.waiter) || '—'} />
            <InfoTile icon={ChefHat} label="Chef" value={order.chef_id?.name || (typeof order.chef === 'string' && order.chef) || '—'} />
          </div>

          {/* Timings */}
          <div className="grid grid-cols-2 gap-2.5">
            <InfoTile icon={Clock} label="Placed" value={fmt(order.created_at || order.timestamp)} />
            <InfoTile icon={Play} label="Cooking started" value={fmt(order.cooking_started_at)} />
            <InfoTile icon={CheckCircle2} label="Cooking done" value={fmt(order.cooking_completed_at)} />
            <InfoTile icon={Timer} label="Cook time"
              value={cookMins != null ? `👨‍🍳 ${cookMins} min` : order.status === 'start_cooking' ? `ETA ${estimate} min` : '—'} />
            {order.status === 'cancelled' && (
              <InfoTile icon={X} label="Cancelled" value={fmt(orderCancelledTime(order))} />
            )}
          </div>

          {/* Notes */}
          {(order.special_instructions || order.delivery_address || order.pickup_extra_items || order.delivery_notes || order.order_type === 'delivery' || order.feedback) && (
            <div className="space-y-2">
              {order.special_instructions && (
                <div style={{ background: 'var(--gl-accent-soft)', border: '1px solid var(--gl-accent-line)', borderRadius: 'var(--gl-r-md)', padding: '8px 12px' }}>
                  <p style={{ fontSize: 8, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-accent-hover)', marginBottom: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <MessageSquare size={9} /> Customer Instructions
                  </p>
                  <p style={{ fontSize: 11, color: 'var(--gl-ink)' }}>{order.special_instructions}</p>
                </div>
              )}
              {order.delivery_address && (
                <div style={{ background: 'var(--gl-info-soft)', border: '1px solid rgba(37,99,235,.24)', borderRadius: 'var(--gl-r-md)', padding: '8px 12px' }}>
                  <p style={{ fontSize: 8, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: '#1d4ed8', marginBottom: 2 }}>Delivery Address</p>
                  <p style={{ fontSize: 11, color: 'var(--gl-ink)' }}>{order.delivery_address}</p>
                </div>
              )}
              {order.pickup_extra_items && (
                <div style={{ background: 'var(--gl-warning-soft)', border: '1px solid rgba(217,119,6,.26)', borderRadius: 'var(--gl-r-md)', padding: '8px 12px' }}>
                  <p style={{ fontSize: 8, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: '#b45309', marginBottom: 2 }}>📦 Customer Extras</p>
                  <p style={{ fontSize: 11, color: 'var(--gl-ink)' }}>{order.pickup_extra_items}</p>
                </div>
              )}
              {order.order_type === 'delivery' && (
                <div style={{ background: 'var(--gl-surface-subtle)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-md)', padding: '8px 12px' }}>
                  <p style={{ fontSize: 8, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', marginBottom: 2, color: order.knock_bell === false ? '#7e22ce' : '#1d4ed8' }}>
                    {order.knock_bell === false ? '🤫 Do Not Disturb' : '🔔 Ring Bell / Knock'}
                  </p>
                  {order.delivery_notes && <p style={{ fontSize: 11, color: 'var(--gl-ink)' }}>{order.delivery_notes}</p>}
                </div>
              )}
              {order.feedback && (
                <div style={{ background: 'var(--gl-surface-subtle)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-md)', padding: '8px 12px' }}>
                  <p style={{ fontSize: 8, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)', marginBottom: 2 }}>
                    Feedback{order.rating ? ` · ${'⭐'.repeat(order.rating)}` : ''}
                  </p>
                  <p style={{ fontSize: 11, color: 'var(--gl-ink)' }}>{order.feedback}</p>
                </div>
              )}
            </div>
          )}

          <button onClick={onClose}
            className="gl-btn gl-btn-secondary gl-btn-block">
            Close
          </button>
        </div>
      </MotionDiv>
    </MotionDiv>,
    document.body
  );
};

// ─── Universal Confirm Dialog ─────────────────────────────────────────────────
// Usage: <ConfirmDialog open={open} title="..." message="..." onConfirm={fn} onCancel={fn} danger />
const ConfirmDialog = ({ open, title, message, confirmText = 'Confirm', cancelText = 'Cancel', onConfirm, onCancel, danger = true }) => {
  if (!open) return null;
  return createPortal(
    <AnimatePresence>
      <MotionDiv initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        className="gl-modal-backdrop"
        onClick={onCancel}>
        <MotionDiv initial={{ scale: 0.9, y: 16 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9 }}
          onClick={e => e.stopPropagation()}
          className="gl-modal" style={{ maxWidth: 384, textAlign: 'center' }}>
          <div style={{
            width: 56, height: 56, margin: '0 auto 20px', borderRadius: 16,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: danger ? 'var(--gl-error-soft)' : 'var(--gl-warning-soft)',
            border: `1px solid ${danger ? 'rgba(220,38,38,.22)' : 'rgba(217,119,6,.26)'}`,
            color: danger ? 'var(--gl-error)' : '#b45309',
          }}>
            <AlertTriangle size={28} />
          </div>
          <h3 className="gl-h3" style={{ textAlign: 'center', marginBottom: 6 }}>{title}</h3>
          <p className="gl-muted" style={{ fontSize: 13, lineHeight: 1.6, textAlign: 'center', marginBottom: 22 }}>{message}</p>
          <div className="flex gap-3">
            <button onClick={onCancel}
              className="gl-btn gl-btn-secondary gl-btn-block">
              {cancelText}
            </button>
            <button onClick={onConfirm}
              className={`gl-btn gl-btn-block ${danger ? 'gl-btn-danger' : 'gl-btn-primary'}`}>
              {confirmText}
            </button>
          </div>
        </MotionDiv>
      </MotionDiv>
    </AnimatePresence>,
    document.body
  );
};


// ── Pickup OTP modal ───────────────────────────────────────────────────────
// The rider app never receives the plain code: counter staff (waiter/manager/
// owner) read the 4-digit handover OTP here and share it with the rider.
const PickupOtpModal = ({ deliveryId, orderNumber, onClose }) => {
  const [loading,   setLoading]   = useState(true);
  const [regenBusy, setRegenBusy] = useState(false);
  const [error,     setError]     = useState('');
  const [otp,       setOtp]       = useState(null);

  const fetchOtp = useCallback(async (regen = false) => {
    if (!deliveryId) return;
    if (regen) setRegenBusy(true);
    else { setLoading(true); setError(''); }
    try {
      const res = regen
        ? await deliveryAPI.regeneratePickupOtp(deliveryId)
        : await deliveryAPI.pickupOtp(deliveryId);
      setOtp(res.data || null);
      setError('');
    } catch (err) {
      setError(err?.message || 'Could not load the pickup OTP. Please try again.');
    } finally {
      setLoading(false);
      if (regen) setRegenBusy(false);
    }
  }, [deliveryId]);

  useEffect(() => { fetchOtp(false); }, [fetchOtp]);

  const verifiedAt = otp?.pickup_otp_verified_at ? new Date(otp.pickup_otp_verified_at) : null;
  const expiresAt  = otp?.pickup_otp_expires ? new Date(otp.pickup_otp_expires) : null;
  const expired    = !!expiresAt && !verifiedAt && expiresAt.getTime() <= Date.now();

  return createPortal(
    <div className="gl-modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <motion.div initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        className="gl-modal" style={{ maxWidth: 400 }}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="gl-eyebrow">Counter handover</span>
            <h3 className="gl-h3" style={{ marginTop: 2 }}>Pickup OTP{orderNumber ? ` · #${orderNumber}` : ''}</h3>
          </div>
          <button onClick={onClose} aria-label="Close pickup OTP" className="shrink-0"
            style={{ width: 32, height: 32, display: 'grid', placeItems: 'center', borderRadius: 10, background: 'var(--gl-surface-sunken)', border: '1px solid var(--gl-line)', color: 'var(--gl-ink-muted)' }}>
            <X size={16} />
          </button>
        </div>

        {loading ? (
          <div className="flex justify-center py-8">
            <Loader size={24} className="animate-spin" style={{ color: 'var(--gl-accent)' }} />
          </div>
        ) : error ? (
          <div className="mt-4 rounded-xl px-3 py-2.5" style={{ background: 'var(--gl-error-soft)', border: '1px solid rgba(220,38,38,.22)' }}>
            <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--gl-error)' }}>{error}</p>
          </div>
        ) : verifiedAt ? (
          <div className="mt-4 text-center rounded-2xl px-4 py-5" style={{ background: 'var(--gl-success-soft)', border: '1px solid rgba(22,163,74,.24)' }}>
            <CheckCircle size={26} style={{ color: '#15803d', margin: '0 auto 6px' }} />
            <p style={{ fontSize: 14, fontWeight: 800, color: '#15803d' }}>Pickup already verified</p>
            <p className="gl-muted" style={{ fontSize: 11, marginTop: 4 }}>
              Rider entered the OTP at {verifiedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.
            </p>
          </div>
        ) : otp?.pickup_otp ? (
          <div className="mt-4">
            <div className="text-center rounded-2xl px-4 py-5" style={{ background: 'var(--gl-surface-sunken)', border: '1px solid var(--gl-line)' }}>
              <p className="gl-eyebrow">Read this code to the rider</p>
              <p style={{ fontSize: 38, fontWeight: 900, letterSpacing: '.32em', paddingLeft: '.32em', fontVariantNumeric: 'tabular-nums', color: 'var(--gl-ink-strong)', marginTop: 4 }}>
                {otp.pickup_otp}
              </p>
              <p style={{ fontSize: 11, fontWeight: 700, marginTop: 6, color: expired ? 'var(--gl-error)' : 'var(--gl-ink-muted)' }}>
                {expired
                  ? 'This code has expired — generate a new one.'
                  : expiresAt
                    ? `Valid until ${expiresAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                    : 'Code active'}
              </p>
            </div>
            <p className="gl-muted" style={{ fontSize: 11, marginTop: 10, lineHeight: 1.5 }}>
              The rider enters this 4-digit code in the AOTMS ERP Rider app to confirm pickup. Share it only when the rider is at the counter.
            </p>
          </div>
        ) : (
          <p className="gl-muted" style={{ fontSize: 12, marginTop: 12 }}>No pickup OTP is active for this delivery yet.</p>
        )}

        <div className="flex gap-3" style={{ marginTop: 18 }}>
          {!loading && !verifiedAt && (
            error ? (
              <button onClick={() => fetchOtp(false)} className="gl-btn gl-btn-secondary gl-btn-block">Try again</button>
            ) : (
              <button onClick={() => fetchOtp(true)} disabled={regenBusy} className="gl-btn gl-btn-secondary gl-btn-block">
                {regenBusy ? <><Loader size={12} className="animate-spin" /> Generating…</> : '↻ New code'}
              </button>
            )
          )}
          <button onClick={onClose} className="gl-btn gl-btn-primary gl-btn-block">Close</button>
        </div>
      </motion.div>
    </div>,
    document.body,
  );
};

const OrderTable = ({ orders, user, onStatusUpdate, onConfirmOrder, onDelete, statusColors, waiterTableNumbers, focusOrder, onGenerateBill }) => {
  const chefStatuses     = ['start_cooking', 'completed_cooking'];
  const waiterStatuses  = ['served', 'paid'];
  // Manager/owner cannot start or complete cooking — that's chef/waiter only
  const managerStatuses  = ['dispatched', 'served', 'paid', 'cancelled'];
  // Tap an order's items to inspect the full order card
  const [detailOrder, setDetailOrder] = useState(null);
  // Row called out after opening an "Order Ready" alert from the bell
  const [highlightOrderId, setHighlightOrderId] = useState(null);
  const handledFocusRef = useRef(null);
  const highlightTimerRef = useRef(null);
  // Pickup OTP modal target for the delivery row being shared with a rider
  const [otpTarget, setOtpTarget] = useState(null);
  // Bill hand-off after Serve: which row is sending, and the latest WhatsApp verdict
  const [billBusyId, setBillBusyId] = useState(null);
  const [billMsg, setBillMsg] = useState(null); // { id, ok, text }
  const billMsgTimerRef = useRef(null);
  // Per-order status update lock: the row shows a loading label on the button
  // that was tapped (e.g. Serve → "Serving…") until the server confirms and
  // the next action (Generate Bill) takes its place.
  const [statusBusy, setStatusBusy] = useState({}); // { [orderId]: nextStatus }
  const [statusErr, setStatusErr] = useState({});   // { [orderId]: message }
  const statusBusyRef = useRef({});                 // synchronous lock against double taps
  // Orders staff marked as important (pinned per browser). They sort to the
  // top of the table, keeping the existing order inside each group.
  const [pinnedIds, setPinnedIds] = useState(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('aotms_pinned_orders_v1') || '[]');
      return Array.isArray(raw) ? raw.filter((x) => typeof x === 'string') : [];
    } catch { return []; }
  });
  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);
  const togglePin = (id) => {
    if (!id) return;
    setPinnedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try { localStorage.setItem('aotms_pinned_orders_v1', JSON.stringify(next)); } catch {}
      return next;
    });
  };
  const sortedOrders = useMemo(() => {
    const list = orders || [];
    if (!pinnedIds.length) return list;
    return [...list].sort((a, b) => Number(pinnedSet.has(b._id || b.id)) - Number(pinnedSet.has(a._id || a.id)));
  }, [orders, pinnedIds, pinnedSet]);

  // Opening a ready alert lands on that order: scroll it into view and
  // highlight the row briefly so the waiter can serve / dispatch at once.
  useEffect(() => {
    const token = focusOrder?.orderNumber ? `${focusOrder.orderNumber}|${focusOrder.at || ''}` : '';
    if (!token || handledFocusRef.current === token) return;
    const needle = String(focusOrder.orderNumber).toLowerCase();
    const match = orders.find(o => String(o.order_number || '').toLowerCase() === needle);
    if (!match) return; // still loading or hidden by a filter — reruns when it appears
    handledFocusRef.current = token;
    const id = match._id || match.id;
    setHighlightOrderId(id);
    setTimeout(() => {
      const el = document.getElementById(`order-row-${id}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 150);
    clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => setHighlightOrderId(null), 6000);
  }, [focusOrder, orders]);

  useEffect(() => () => {
    clearTimeout(highlightTimerRef.current);
    clearTimeout(billMsgTimerRef.current);
  }, []);

  // Delivery waiter = waiter with no assigned tables
  const isDeliveryWaiter = user.role === 'waiter' && (!waiterTableNumbers || waiterTableNumbers.length === 0);

  // Extract numeric table number from any format: "1" → 1, "Table 1" → 1, "Table 7" → 7
  const parseTableNum = (raw) => {
    if (!raw) return NaN;
    const match = String(raw).match(/\d+/);
    return match ? parseInt(match[0]) : NaN;
  };

  // Is this order in the waiter's zone?
  const isWaiterOrderInZone = (order) => {
    if (user.role !== 'waiter') return true; // non-waiters always in zone
    if (isDeliveryWaiter) {
      // Delivery waiter: delivery/pickup/takeaway orders are their zone
      return ['delivery', 'pickup', 'takeaway'].includes(order.order_type);
    }
    // Dine-in waiter: compare table numbers
    const orderTNum = parseTableNum(order.table_number);
    return !isNaN(orderTNum) && waiterTableNumbers.includes(orderTNum);
  };

  // Order-type-aware transitions:
  // Dine-in:  pending → cooking → ready → served → paid
  // Delivery: (paid online) pending → cooking → ready → manager dispatch → rider delivers & completes
  // Pickup:   pending → cooking → ready → paid               (customer picks up, no dispatch)
  const getNextStatus = (order) => {
    const isDelivery = order.order_type === 'delivery';
    const isPickup   = ['pickup', 'takeaway'].includes(order.order_type);

    if (isDelivery) {
      // After cooking done the counter marks AT Counter, then dispatches to
      // riders; the rider accepts, verifies the pickup OTP, delivers and
      // completes the order in Rider Hub.
      const map = {
        pending:           'start_cooking',
        start_cooking:     'completed_cooking',
        completed_cooking: 'at_counter',
        at_counter:        'dispatched',
      };
      return map[order.status] || null;
    }
    if (isPickup) {
      // Pickup flow: pending → cooking → ready → At Counter (dispatched) → Collected (paid)
      const map = {
        pending:           'start_cooking',
        start_cooking:     'completed_cooking',
        completed_cooking: 'dispatched',  // "At Counter" step
        dispatched:        'paid',        // "Collected" step
      };
      return map[order.status] || null;
    }
    // Dine-in / default
    const map = {
      pending:           'start_cooking',
      start_cooking:     'completed_cooking',
      completed_cooking: 'served',
      served:            'paid',
    };
    return map[order.status] || null;
  };

  // Keep TRANSITIONS as a static map for any code that reads it directly (e.g. button color check)
  const TRANSITIONS = {
    pending:           'start_cooking',
    start_cooking:     'completed_cooking',
    completed_cooking: 'dispatched',
    dispatched:        'served',
    served:            'paid',
  };

  const canAdvance = (order) => {
    if (order.status === 'pending_confirmation') return false;
    const next = getNextStatus(order);
    if (!next) return false;
    const isDelivery = order.order_type === 'delivery';
    const isPickup   = ['pickup', 'takeaway'].includes(order.order_type);
    if (user.role === 'chef') return chefStatuses.includes(next);
    if (user.role === 'waiter') {
      if (isDeliveryWaiter) {
        // Delivery waiter: AT Counter + Dispatch — chef handles cooking, rider completes
        if (isDelivery) return ['at_counter', 'dispatched'].includes(next); // delivery orders: at counter → dispatch only
        if (isPickup)   return ['dispatched', 'paid'].includes(next); // pickup: at counter + completed
        return false;
      }
      // Dine-in waiter: served + paid only (chef handles cooking)
      return waiterStatuses.includes(next);
    }
    if (['manager', 'owner'].includes(user.role)) {
      // For delivery orders: managers/owners only mark AT Counter and dispatch;
      // the rider delivers and completes the order in Rider Hub.
      if (isDelivery) return ['at_counter', 'dispatched'].includes(next);
      return managerStatuses.includes(next);
    }
    return false;
  };

  // Button labels per next status
  const getActionLabel = (order) => {
    const next = getNextStatus(order);
    if (!next) return '';
    const isDelivery = order.order_type === 'delivery';
    const isPickup   = ['pickup', 'takeaway'].includes(order.order_type);
    if (next === 'at_counter' && isDelivery) return '🏪 At Counter';
    if (next === 'dispatched' && isDelivery) return '🚗 Dispatch';
    if (next === 'dispatched' && isPickup)   return '🏪 At Counter';
    if (next === 'paid' && isDelivery)       return '💰 Mark Collected';
    if (next === 'paid' && isPickup)         return '📦 Mark Collected';
    const labels = { start_cooking: '▶ Start', completed_cooking: '✓ Done', served: '🍽️ Serve', paid: 'Paid ✓' };
    return labels[next] || next;
  };

  const getBusyLabel = (nextSt) => {
    if (nextSt === 'served') return 'Serving…';
    if (nextSt === 'paid') return 'Marking Paid…';
    if (nextSt === 'dispatched') return 'Updating…';
    if (nextSt === 'at_counter') return 'Saving…';
    if (nextSt === 'start_cooking') return 'Starting…';
    if (nextSt === 'completed_cooking') return 'Saving…';
    return 'Updating…';
  };

  // Tap an action (Serve / Bill Paid / Dispatch …): lock that row's button with
  // a spinner immediately, then release it once the server has answered.
  const handleStatusUpdate = async (ord, nextSt) => {
    const id = ord._id || ord.id;
    if (statusBusyRef.current[id]) return;
    statusBusyRef.current[id] = nextSt;
    setStatusBusy(prev => ({ ...prev, [id]: nextSt }));
    setStatusErr(prev => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    try {
      const result = await onStatusUpdate(id, nextSt);
      if (!result) {
        setStatusErr(prev => ({ ...prev, [id]: 'Could not update the order. Please try again.' }));
      }
    } finally {
      delete statusBusyRef.current[id];
      setStatusBusy(prev => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
  };

  // After Serve: send the itemised bill on WhatsApp (CASH / UPI ID / QR)
  const handleGenerateBill = async (ord) => {
    const id = ord._id || ord.id;
    if (!onGenerateBill || billBusyId) return;
    setBillBusyId(id);
    setBillMsg(null);
    try {
      const res = await onGenerateBill(id);
      const ok = !!res?.ok;
      setBillMsg({ id, ok, text: res?.message || (ok ? 'Bill sent on WhatsApp' : 'Could not generate bill') });
    } catch (err) {
      setBillMsg({ id, ok: false, text: err?.message || 'Could not generate bill' });
    } finally {
      setBillBusyId(null);
      clearTimeout(billMsgTimerRef.current);
      billMsgTimerRef.current = setTimeout(() => setBillMsg(null), 8000);
    }
  };

  return (
    <div className="overflow-x-auto">
      <table className="gl-table gl-table--sticky-actions min-w-[1100px]">
        <thead>
          <tr>
            <th>Order</th>
            <th>Table</th>
            <th>Items</th>
            <th>Total</th>
            <th>Status</th>
            <th>Served By</th>
            <th>Notes</th>
            <th>Time</th>
            <th className="gl-table__actions">Actions</th>
          </tr>
        </thead>
        <tbody>
          {sortedOrders.map(ord => {
            const id = ord._id || ord.id;
            const items = ord.items || [];
            const total = typeof ord.total === 'number' ? ord.total : 0;
            const inZone = isWaiterOrderInZone(ord);
            const isHighlightedRow = highlightOrderId === id;
            const isPinned = pinnedSet.has(id);
            return (
              <tr key={id} id={`order-row-${id}`}
                className={`${user.role === 'waiter' && !inZone ? 'opacity-60' : ''} ${isHighlightedRow ? 'order-row-highlight' : ''}`}
                style={isHighlightedRow
                  ? { background: '#fffbeb', boxShadow: 'inset 0 0 0 2px #f59e0b' }
                  : (ord.status === 'cancelled' ? { background: '#fff5f5' } : (isPinned ? { background: '#fffdf3' } : undefined))}>
                <td className="px-4 py-3">
                  {/* Long order numbers wrap after the dash rather than forcing the
                      whole table into horizontal scroll. */}
                  <p className="font-bold text-slate-900">{ord.order_number || `#${id?.slice(-6).toUpperCase()}`}</p>
                  {isHighlightedRow && (
                    <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider" style={{ background: '#059669', color: '#ffffff' }}>
                      <Bell size={8} /> Ready — Act Now
                    </span>
                  )}
                  <p className="gl-muted" style={{ fontSize: 10 }}>{ord.customerName || 'Walk-in'}</p>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-col gap-1">
                    <span className="px-2 py-1 rounded" style={{
                      background: 'var(--gl-surface-sunken)', border: '1px solid var(--gl-line)',
                      color: 'var(--gl-ink-strong)', fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap',
                    }}>
                      {(() => {
                        const raw = String(ord.table_number || '');
                        const n = parseInt(raw);
                        // If table_number is a plain number → "Table N"
                        if (!isNaN(n) && String(n) === raw) return `Table ${n}`;
                        // If table_number already has text (e.g. "Takeaway") → show as-is
                        if (raw && raw !== '—') return raw;
                        // Fallback: derive label from order_type (customer delivery/pickup)
                        if (ord.order_type === 'delivery')                         return '🚴 Home Delivery';
                        if (ord.order_type === 'pickup' || ord.order_type === 'takeaway') return '📦 Takeaway';
                        return '—';
                      })()}
                    </span>
                    {/* Zone indicator for waiters */}
                    {user.role === 'waiter' && (
                      inZone
                        ? <span className="text-[8px] font-black uppercase tracking-widest" style={{ color: '#15803d' }}>✓ Your Zone</span>
                        : <span className="text-[8px] font-black uppercase tracking-widest" style={{ color: '#b91c1c', opacity: 0.75 }}>🔒 Other Zone</span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3" style={{ maxWidth: 155 }}>
                  <button onClick={() => setDetailOrder(ord)} title="View order details"
                    className="w-full text-left rounded-lg px-1 -mx-1 py-0.5 hover:bg-slate-100 transition-all group/items">
                    {items.slice(0, 2).map((item, i) => {
                      const added = Math.min(item.quantity || 1, Math.max(0, Number(item.added_quantity) || 0));
                      return (
                        <p key={i} className="text-slate-600 truncate">
                          {item.quantity}× {item.name}
                          {added > 0 && (
                            <span className="ml-1 px-1 py-px rounded-full text-[8px] font-black uppercase tracking-wider" style={{ background: 'rgba(37,99,235,.12)', color: '#1d4ed8', border: '1px solid rgba(37,99,235,.3)' }}>
                              +{added} added
                            </span>
                          )}
                        </p>
                      );
                    })}
                    {items.length > 2 && <p className="text-primary">+{items.length - 2} more</p>}
                    {(ord.removed_items || []).length > 0 && (
                      <p className="text-red-600 truncate" title="Removed by kitchen — not available">
                        − {(ord.removed_items || []).map((r) => `${r.name} ×${r.quantity}`).join(', ')} removed
                      </p>
                    )}
                    <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-widest text-primary/60 group-hover/items:text-primary transition-colors">
                      <Eye size={10} /> Details
                    </span>
                  </button>
                </td>
                <td className="px-4 py-3 font-bold text-primary">₹{total.toFixed(0)}</td>
                <td className="px-4 py-3">
                  <span key={ord.status} className={`micro-status-pop px-2 py-1 rounded-full uppercase border font-bold text-[9px] whitespace-nowrap ${statusColors[ord.status] || ''}`}>
                    {STATUS_LABELS[ord.status] || ord.status}
                  </span>
                  {ord.status === 'cancelled' && (
                    <p className="mt-1 text-[9px] font-bold text-rose-700 leading-tight" style={{ maxWidth: 140 }} title={cancelReasonText(ord)}>
                      🚫 {cancelReasonShort(ord)}
                      {orderCancelledTime(ord) ? ` · ${new Date(orderCancelledTime(ord)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
                    </p>
                  )}
                  {ord.status === 'served' && ord.bill_sent_at && (
                    <p className="mt-1 text-[8px] font-black uppercase tracking-widest text-emerald-600" title="Bill sent on WhatsApp">
                      🧾 Bill sent · {new Date(ord.bill_sent_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  )}
                </td>
                <td className="px-4 py-3">
                  {(() => {
                    // served_by is set by backend when:
                    //   dine-in  → status 'served'   (waiter/manager/owner who clicked Serve)
                    //   pickup   → status 'dispatched' (waiter/manager/owner who clicked At Counter)
                    //   delivery → status 'dispatched' (waiter/manager/owner who clicked Dispatch)
                    const isDeliveryType = ['delivery','pickup','takeaway'].includes(ord.order_type);
                    const isDineIn = ord.order_type === 'dine-in';

                    // Only show a name once the key action has been performed
                    const hasBeenServed = isDineIn
                      ? ['served','paid'].includes(ord.status)
                      : ['dispatched','delivered','paid','in_transit'].includes(ord.status);

                    // Priority: served_by (most accurate) → delivery.dispatched_by (delivery fallback) → waiter_id (dine-in fallback)
                    let waiterName = null;
                    if (hasBeenServed) {
                      waiterName = ord.served_by?.name
                        || (isDeliveryType ? (ord.delivery?.dispatched_by?.name || null) : null)
                        || (isDineIn ? (ord.waiter_id?.name || null) : null);
                    }

                    return (
                      <div className="flex items-center gap-1.5">
                        {waiterName ? (
                          <>
                            <div className="w-5 h-5 rounded-full overflow-hidden border border-primary/20 shrink-0">
                              <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${waiterName}`} alt="" />
                            </div>
                            <span className="text-slate-600 text-[11px] font-bold">{waiterName}</span>
                          </>
                        ) : (
                          <span className="text-slate-400 text-[11px]">—</span>
                        )}
                      </div>
                    );
                  })()}
                </td>
                <td className="px-4 py-3" style={{ maxWidth: 120 }}>
                  <div className="flex flex-col gap-1">
                    {/* Spice preference and the order note live in one cell so the
                        table stays readable without horizontal scrolling. */}
                    <SpiceMeter level={ord.spiceness} size={11} showLabel />
                    {ord.special_instructions && (
                      <span className="text-[10px] text-slate-700 break-words" title={ord.special_instructions}>
                        {ord.special_instructions}
                      </span>
                    )}
                    {ord.order_type === 'pickup' && ord.pickup_extra_items && (
                      <>
                        <span className="text-[8px] font-black text-amber-600 uppercase tracking-widest">📦 Pickup Extras</span>
                        <span className="text-[10px] text-slate-700 break-words">{ord.pickup_extra_items}</span>
                      </>
                    )}
                    {ord.order_type === 'delivery' && (
                      <>
                        <span className={`text-[8px] font-black uppercase tracking-widest ${ord.knock_bell === false ? 'text-purple-600' : 'text-blue-600'}`}>
                          {ord.knock_bell === false ? '🤫 Do Not Disturb' : '🔔 Ring Bell/Knock'}
                        </span>
                        {ord.delivery_notes && (
                          <span className="text-[10px] text-slate-700 break-words">{ord.delivery_notes}</span>
                        )}
                      </>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <div className="flex flex-col gap-1">
                    <span className="text-slate-500">
                      {new Date(ord.created_at || ord.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <CookDurationCell order={ord} />
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1.5">
                    <button type="button" onClick={() => togglePin(id)} aria-pressed={isPinned}
                      aria-label={isPinned ? 'Unpin order' : 'Pin order as important'}
                      title={isPinned ? 'Unpin order' : 'Pin order as important'}
                      className={`micro-pin-btn p-1.5 border rounded-lg transition-all ${isPinned ? 'is-pinned bg-amber-50 border-amber-200' : 'text-slate-400 hover:text-amber-600 hover:bg-amber-50 border-slate-200'}`}>
                      <Pin size={13} />
                    </button>
                    <button onClick={() => setDetailOrder(ord)} title="View order details"
                      className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 rounded-lg transition-all">
                      <Eye size={13} />
                    </button>
                    {/* Pickup OTP — counter shares the 4-digit code with the rider at handover */}
                    {ord.order_type === 'delivery' && ['owner', 'manager', 'waiter'].includes(user.role) && ord.delivery && (() => {
                      const dv = ord.delivery;
                      const dvId = dv._id || dv.id;
                      if (dv.pickup_otp_verified_at) {
                        return (
                          <span title="Rider verified the pickup OTP"
                            className="px-2 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-[9px] font-black uppercase whitespace-nowrap">
                            🔓 OTP ✓
                          </span>
                        );
                      }
                      const handedOver = ['picked_up', 'in_transit', 'delivered', 'paid', 'failed', 'cancelled'].includes(String(dv.status || ''));
                      const ready = ord.status === 'dispatched' || !!dv.waiter_dispatched;
                      if (!dvId || handedOver || !ready) return null;
                      return (
                        <button onClick={() => setOtpTarget({ deliveryId: dvId, orderNumber: ord.order_number })}
                          title="Show the pickup OTP to share with the rider"
                          className="px-2 py-1 bg-amber-50 text-amber-700 border border-amber-200 rounded-lg text-[9px] font-black uppercase hover:bg-amber-500 hover:text-white transition-all whitespace-nowrap">
                          🔐 Pickup OTP
                        </button>
                      );
                    })()}
                    {/* pending_confirmation: Accept / Reject (owner + manager + dine-in waiter for their tables) */}
                    {ord.status === 'pending_confirmation' && onConfirmOrder && (() => {
                      const isOwnerManager = ['owner', 'manager'].includes(user.role);
                      const isDineInWaiter = user.role === 'waiter' && !isDeliveryWaiter && ord.order_type === 'dine-in';
                      const waiterInZone = isDineInWaiter && isWaiterOrderInZone(ord);
                      if (!isOwnerManager && !waiterInZone) return null;
                      return (
                        <>
                          <button onClick={() => onConfirmOrder(id, 'accept')}
                            className="px-2 py-1 bg-green-50 text-green-700 border border-green-200 rounded-lg text-[9px] font-black uppercase hover:bg-green-600 hover:text-white transition-all">
                            ✓ Accept
                          </button>
                          <button onClick={() => onConfirmOrder(id, 'reject')}
                            className="px-2 py-1 bg-red-50 text-red-700 border border-red-200 rounded-lg text-[9px] font-black uppercase hover:bg-red-600 hover:text-white transition-all">
                            ✗ Reject
                          </button>
                        </>
                      );
                    })()}
                    {/* Main action button — only shown for in-zone orders */}
                    {canAdvance(ord) && inZone && (() => {
                      const nextSt = getNextStatus(ord);
                      const isDelivery = ord.order_type === 'delivery';
                      const isPickup   = ['pickup', 'takeaway'].includes(ord.order_type);
                      // Dine-in after Serve: first send the WhatsApp bill (CASH /
                      // UPI ID / QR buttons), then settle the ticket as Bill Paid.
                      if (ord.status === 'served' && nextSt === 'paid' && !isDelivery && !isPickup) {
                        const billSent = Boolean(ord.bill_sent_at);
                        const busy = billBusyId === id;
                        const paidBusy = statusBusy[id] === 'paid';
                        return (
                          <div className="flex flex-col items-end gap-1">
                            {!billSent ? (
                              <button onClick={() => handleGenerateBill(ord)} disabled={busy} aria-busy={busy}
                                className="px-2.5 py-1 rounded-lg text-[9px] font-black uppercase transition-all whitespace-nowrap bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-500 hover:text-white disabled:opacity-60 inline-flex items-center gap-1">
                                {busy ? <><Loader size={11} className="animate-spin" /> Sending…</> : '🧾 Generate Bill'}
                              </button>
                            ) : (
                              <>
                                <button onClick={() => handleStatusUpdate(ord, 'paid')} disabled={paidBusy} aria-busy={paidBusy}
                                  className="px-2.5 py-1 rounded-lg text-[9px] font-black uppercase transition-all whitespace-nowrap bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-600 hover:text-white disabled:opacity-70 disabled:cursor-wait inline-flex items-center gap-1">
                                  {paidBusy ? <><Loader size={11} className="animate-spin" /> Marking Paid…</> : '💰 Bill Paid ✓'}
                                </button>
                                <button onClick={() => handleGenerateBill(ord)} disabled={busy}
                                  className="text-[8px] font-bold uppercase tracking-widest text-slate-500 hover:text-slate-800 disabled:opacity-50">
                                  {busy ? 'Sending…' : '↻ Resend bill'}
                                </button>
                              </>
                            )}
                            {billMsg?.id === id && (
                              <span className={`text-[8px] font-bold text-right leading-tight max-w-[180px] ${billMsg.ok ? 'text-emerald-600' : 'text-amber-600'}`}>
                                {billMsg.text}
                              </span>
                            )}
                            {statusErr[id] && (
                              <span role="alert" className="text-[8px] font-bold text-right leading-tight max-w-[180px] text-red-600">
                                {statusErr[id]}
                              </span>
                            )}
                          </div>
                        );
                      }
                      // Dispatch gate: ONLY for delivery orders (pickup customers come themselves).
                      // The delivery record is created when the chef marks cooking done — no
                      // rider needs to be assigned first; riders accept after dispatch.
                      const isDispatchAction = nextSt === 'dispatched' && isDelivery;
                      const deliveryRec = ord.delivery || null;
                      const dispatchBlocked = isDispatchAction && !deliveryRec;

                      if (dispatchBlocked) {
                        return (
                          <div className="flex flex-col items-end gap-1">
                            <button disabled
                              className="px-3 py-1.5 rounded-lg text-[10px] font-black uppercase bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed opacity-60">
                              🚗 Dispatch
                            </button>
                            <span className="text-[8px] text-amber-600 font-bold uppercase tracking-widest">
                              ⏳ Kitchen finishing
                            </span>
                          </div>
                        );
                      }
                      // Color the button based on next status and order type
                      const btnClass = (() => {
                        if (nextSt === 'at_counter') return 'bg-cyan-50 text-cyan-700 border border-cyan-200 hover:bg-cyan-600 hover:text-white';
                        if (nextSt === 'dispatched') return 'bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-600 hover:text-white';
                        if (nextSt === 'served')     return 'bg-green-50 text-green-700 border border-green-200 hover:bg-green-600 hover:text-white';
                        if (nextSt === 'paid' && isDelivery) return 'bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-500 hover:text-white';
                        if (nextSt === 'paid' && isPickup)   return 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-600 hover:text-white';
                        if (nextSt === 'paid') return 'bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-500 hover:text-white';
                        return 'bg-primary text-white hover:bg-primary-hover';
                      })();
                      const busyNext = statusBusy[id];
                      const isBusy = Boolean(busyNext) && busyNext === nextSt;
                      return (
                        <div className="flex flex-col items-end gap-1">
                          <button onClick={() => handleStatusUpdate(ord, nextSt)} disabled={Boolean(busyNext)} aria-busy={Boolean(busyNext)}
                            className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase transition-all whitespace-nowrap inline-flex items-center gap-1 ${btnClass} ${busyNext ? 'opacity-70 cursor-wait' : ''}`}>
                            {isBusy ? <><Loader size={11} className="animate-spin" /> {getBusyLabel(nextSt)}</> : getActionLabel(ord)}
                          </button>
                          {statusErr[id] && (
                            <span role="alert" className="text-[8px] font-bold text-right leading-tight max-w-[180px] text-red-600">
                              {statusErr[id]}
                            </span>
                          )}
                        </div>
                      );
                    })()}
                    {/* Out-of-zone indicator for dine-in waiters only */}
                    {user.role === 'waiter' && !inZone && !isDeliveryWaiter && canAdvance(ord) && (
                      <span className="text-[9px] text-slate-500 px-2 py-1 bg-slate-100 rounded-lg border border-slate-200 uppercase tracking-widest">
                        🔒 Other Zone
                      </span>
                    )}
                    {user.role === 'owner' && (
                      <button onClick={() => onDelete(id)} className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-all">
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
          {orders.length === 0 && (
            <tr><td colSpan={9} style={{ padding: '56px 16px', textAlign: 'center', color: 'var(--gl-ink-muted)' }}>
              <AlertCircle size={30} style={{ margin: '0 auto 10px', opacity: 0.35 }} />
              <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--gl-ink)' }}>No orders found</p>
            </td></tr>
          )}
        </tbody>
      </table>
      {detailOrder && <OrderDetailModal order={detailOrder} onClose={() => setDetailOrder(null)} />}
      {otpTarget && (
        <PickupOtpModal
          deliveryId={otpTarget.deliveryId}
          orderNumber={otpTarget.orderNumber}
          onClose={() => setOtpTarget(null)}
        />
      )}
    </div>
  );
};

// ─── CHEF KITCHEN MODULE ─────────────────────────────────────────────────────
// Cook-time presets offered on the kitchen confirm step (minutes).
const KITCHEN_PREP_PRESETS = [10, 15, 20, 30, 45];

const ChefKitchenModule = ({ orders, updateOrderStatus, ingredients, onEstimate, focusOrder }) => {
  const { user } = useAuth();
  const [statusFilter, setStatusFilter] = useState('active');
  const [localIngredients, setLocalIngredients] = useState(ingredients);
  const [stockMsg, setStockMsg] = useState('');
  const [reducingId, setReducingId] = useState(null);
  const [reduceQty, setReduceQty] = useState('');
  // Tap an order's items to inspect the full order card
  const [detailOrder, setDetailOrder] = useState(null);
  // Confirm step for pending orders: the promised cook time (string draft per
  // order) and, per line, how many units the kitchen marked as not available
  // ({ [orderId]: { [itemId]: unitsToRemove } }).
  const [prepDraft, setPrepDraft] = useState({});
  const [removedByOrder, setRemovedByOrder] = useState({});
  const [confirmingId, setConfirmingId] = useState(null);
  const [confirmError, setConfirmError] = useState({});
  // Orders whose "Mark Cooking Done" request is in flight (button shows a
  // spinner + stays disabled so the chef doesn't tap it repeatedly while the
  // server update is still pending and the card is about to leave the queue).
  const [completingIds, setCompletingIds] = useState({});
  const [completeError, setCompleteError] = useState({});
  // Card called out after opening a kitchen alert from the notification bell
  const [highlightOrderId, setHighlightOrderId] = useState(null);
  const handledFocusRef = useRef(null);
  const highlightTimerRef = useRef(null);

  useEffect(() => { setLocalIngredients(ingredients); }, [ingredients]);

  const flashStock = (t) => { setStockMsg(t); setTimeout(() => setStockMsg(''), 3000); };

  const handleReduceStock = async (ing) => {
    const qty = parseFloat(reduceQty);
    if (!qty || qty <= 0) return flashStock('Enter a valid quantity');
    if (qty > ing.stock) return flashStock('Cannot reduce more than current stock');
    const newStock = +(ing.stock - qty).toFixed(3);
    try {
      await ingredientsAPI.updateStock(ing._id || ing.id, newStock);
      setLocalIngredients(prev => prev.map(i => (i._id || i.id) === (ing._id || ing.id) ? { ...i, stock: newStock } : i));
      flashStock(`✓ Reduced ${ing.name} by ${qty} ${ing.unit}`);
    } catch { flashStock('Failed to update stock'); }
    setReducingId(null);
    setReduceQty('');
  };
  // Chef exclusivity: show pending (available to all) + start_cooking owned by THIS chef only
  // Orders cooking by another chef are hidden — only their chef_id is visible to them
  const chefId = user?._id;
  const activeOrders = orders.filter(o => {
    if (o.status === 'pending') return true; // all chefs can see and claim pending orders
    if (o.status === 'start_cooking') {
      // Only show this cooking order if it belongs to the current chef
      const ordChefId = o.chef_id?._id || o.chef_id;
      return ordChefId && ordChefId.toString() === chefId?.toString();
    }
    return false;
  });
  // ── "Items Updated" detection ──────────────────────────────────────────────
  // A customer can edit a ticket two ways: (1) "Add Items" merges new lines
  // into the same bill — those lines carry added_quantity > 0; (2) "Change
  // order" inside the 2-min window cancels the old ticket and the guest
  // re-places — the replacement is a fresh order on the same table / phone /
  // account shortly after the change cancel. Both get the highlighted card and
  // the "Items Updated" pill so the kitchen sees the lines changed.
  const replacedChangedIds = useMemo(() => {
    const ids = new Set();
    const changedCancels = orders.filter(o => o.status === 'cancelled' && isChangeOrder(o));
    if (!changedCancels.length) return ids;
    const digits = (v) => String(v || '').match(/\d+/)?.[0] || '';
    const phoneKey = (v) => String(v || '').replace(/\D/g, '').slice(-10);
    const custKey = (v) => (v && typeof v === 'object' ? (v._id || v.id || '') : (v || ''));
    const createdMs = (o) => new Date(o.created_at || o.timestamp || 0).getTime();
    for (const c of changedCancels) {
      const changedAt = new Date(orderCancelledTime(c) || c.created_at || c.timestamp || 0).getTime();
      if (!Number.isFinite(changedAt)) continue;
      const cTable = digits(c.table_number);
      const cPhone = phoneKey(c.customer_phone);
      const cCust = custKey(c.customer_id);
      // Nearest live ticket created just after the change, within 15 minutes.
      const replacement = orders
        .filter(o => {
          if (!o || o.status === 'cancelled' || o.status === 'paid') return false;
          const oid = o._id || o.id;
          if (ids.has(oid)) return false;
          const created = createdMs(o);
          if (!(created >= changedAt - 60_000 && created - changedAt <= 15 * 60_000)) return false;
          const sameTable = !!cTable && digits(o.table_number) === cTable;
          const samePhone = cPhone.length >= 10 && phoneKey(o.customer_phone) === cPhone;
          const sameCust = !!cCust && custKey(o.customer_id) === cCust;
          return sameTable || samePhone || sameCust;
        })
        .sort((a, b) => createdMs(a) - createdMs(b))[0];
      if (replacement) ids.add(replacement._id || replacement.id);
    }
    return ids;
  }, [orders]);

  const orderHasUpdatedItems = (ord) => {
    if (!ord) return false;
    if (replacedChangedIds.has(ord._id || ord.id)) return true;
    return (ord.items || []).some(item => Number(item.added_quantity) > 0);
  };

  // Cancelled today — the chef must see what was called off (and why) so nothing
  // gets cooked by mistake. "Change order" rows are not real cancellations:
  // they are tickets the guest is currently editing and are listed separately.
  const cancelledToday = orders
    .filter(o => o.status === 'cancelled' && isSameLocalDay(orderCancelledTime(o) || o.created_at || o.timestamp))
    .sort((a, b) => new Date(orderCancelledTime(b) || b.created_at) - new Date(orderCancelledTime(a) || a.created_at));
  const changedToday = cancelledToday.filter(isChangeOrder);
  const cancelledOnlyToday = cancelledToday.filter(o => !isChangeOrder(o));
  const filtered = statusFilter === 'active' ? activeOrders
    : statusFilter === 'pending' ? orders.filter(o => o.status === 'pending')
    : statusFilter === 'cooking' ? orders.filter(o => {
        if (o.status !== 'start_cooking') return false;
        const ordChefId = o.chef_id?._id || o.chef_id;
        return ordChefId && ordChefId.toString() === chefId?.toString();
      })
    : statusFilter === 'cancelled' ? cancelledToday
    : activeOrders;

  const lowStockIngredients = localIngredients.filter(i => i.stock < i.min_stock);

  // Opening a new-order alert should land on that order's card: make sure it
  // is in the active view, scroll it to the centre and highlight it briefly.
  useEffect(() => {
    const token = focusOrder?.orderNumber ? `${focusOrder.orderNumber}|${focusOrder.at || ''}` : '';
    if (!token || handledFocusRef.current === token) return;
    const needle = String(focusOrder.orderNumber).toLowerCase();
    const match = orders.find(o => String(o.order_number || '').toLowerCase() === needle);
    if (!match) return; // orders still loading — reruns once the refreshed list lands
    handledFocusRef.current = token;
    const id = match._id || match.id;
    const ordChefId = match.chef_id?._id || match.chef_id;
    const isVisible =
      match.status === 'pending' ||
      match.status === 'cancelled' ||
      (match.status === 'start_cooking' && ordChefId && ordChefId.toString() === chefId?.toString());
    if (!isVisible) return;
    setStatusFilter('active');
    setHighlightOrderId(id);
    setTimeout(() => {
      const el = document.getElementById(`kitchen-order-${id}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 150);
    clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => setHighlightOrderId(null), 6000);
  }, [focusOrder, orders, chefId]);

  useEffect(() => () => clearTimeout(highlightTimerRef.current), []);

  const prepMinutesFor = (orderId) => {
    const raw = prepDraft[orderId];
    const n = Number(raw);
    if (raw === undefined || raw === '' || !Number.isFinite(n)) return 20;
    return Math.min(240, Math.max(5, Math.round(n)));
  };

  const setPrepPreset = (orderId, minutes) => {
    setPrepDraft(prev => ({ ...prev, [orderId]: String(minutes) }));
  };

  const setPrepTyped = (orderId, raw) => {
    setPrepDraft(prev => ({ ...prev, [orderId]: raw }));
  };

  const normalizePrepInput = (orderId) => {
    setPrepDraft(prev => ({ ...prev, [orderId]: String(prepMinutesFor(orderId)) }));
  };

  // Mark a line as not available (defaults to the whole line, or as much as
  // can go while leaving at least one unit on the order). Tapping again undoes it.
  const toggleUnavailable = (orderId, itemId, defaultQty) => {
    setConfirmError(prev => ({ ...prev, [orderId]: '' }));
    setRemovedByOrder(prev => {
      const current = { ...(prev[orderId] || {}) };
      if (current[itemId]) {
        delete current[itemId];
      } else {
        const qty = Math.max(1, Math.trunc(Number(defaultQty) || 1));
        current[itemId] = qty;
      }
      return { ...prev, [orderId]: current };
    });
  };

  // Change how many units of a marked line are removed (1..maxQty).
  const setRemovalQty = (orderId, itemId, qty, maxQty) => {
    setConfirmError(prev => ({ ...prev, [orderId]: '' }));
    setRemovedByOrder(prev => {
      const current = { ...(prev[orderId] || {}) };
      const cap = Math.max(1, Math.trunc(Number(maxQty) || 1));
      current[itemId] = Math.min(cap, Math.max(1, Math.trunc(Number(qty) || 1)));
      return { ...prev, [orderId]: current };
    });
  };

  // Chef accepts: starts cooking with the promised cook time and drops the
  // units marked unavailable. The backend then messages the customer on WhatsApp.
  const confirmKitchenOrder = async (orderId) => {
    if (confirmingId) return;
    const minutes = prepMinutesFor(orderId);
    const removedMap = removedByOrder[orderId] || {};
    const removedItems = Object.entries(removedMap)
      .map(([item_id, quantity]) => ({ item_id, quantity: Math.trunc(Number(quantity) || 0) }))
      .filter((entry) => entry.quantity > 0);
    setConfirmingId(orderId);
    setConfirmError(prev => ({ ...prev, [orderId]: '' }));
    try {
      const result = await updateOrderStatus(orderId, 'start_cooking', {
        estimated_minutes: minutes,
        ...(removedItems.length ? { unavailable_items: removedItems } : {}),
      });
      if (result === null || result === false) {
        setConfirmError(prev => ({ ...prev, [orderId]: 'Could not confirm this order. Please try again.' }));
        return;
      }
      setRemovedByOrder(prev => { const next = { ...prev }; delete next[orderId]; return next; });
      setPrepDraft(prev => { const next = { ...prev }; delete next[orderId]; return next; });
      setConfirmError(prev => { const next = { ...prev }; delete next[orderId]; return next; });
    } finally {
      setConfirmingId(null);
    }
  };

  // Chef marks cooking done: the ticket disappears from the active queue once the
  // server confirms, so lock the button with a loading state until then.
  const completeCooking = async (orderId) => {
    if (completingIds[orderId]) return;
    setCompletingIds(prev => ({ ...prev, [orderId]: true }));
    setCompleteError(prev => ({ ...prev, [orderId]: '' }));
    try {
      const result = await updateOrderStatus(orderId, 'completed_cooking');
      if (!result) {
        setCompleteError(prev => ({ ...prev, [orderId]: 'Could not mark cooking done. Please try again.' }));
      }
    } finally {
      setCompletingIds(prev => { const next = { ...prev }; delete next[orderId]; return next; });
    }
  };

  // Read-only card for a ticket the kitchen must not cook: red for a cancelled
  // order, amber + pulse for one the guest is currently changing. Never offers
  // cook actions.
  const renderCancelledKitchenCard = (ord) => {
    const id = ord._id || ord.id;
    const items = ord.items || [];
    const cancelledAt = orderCancelledTime(ord);
    const changing = isChangeOrder(ord);
    const placeLabel = ord.table_number
      ? formatTableLabel(ord.table_number)
      : ord.order_type === 'delivery' ? '🚴 Home Delivery'
      : ['pickup', 'takeaway'].includes(ord.order_type) ? '📦 Takeaway' : 'Takeaway';
    return (
      <MotionDiv key={id} id={`kitchen-order-${id}`} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
        className={`gl-card space-y-3${changing ? ' bb-order-changing' : ''}`}
        style={changing
          ? {
              background: 'var(--gl-warning-soft)', borderColor: 'rgba(217,119,6,.34)',
              boxShadow: '0 0 0 3px rgba(217,119,6,.30), 0 18px 40px -18px rgba(217,119,6,.6)',
            }
          : { background: 'var(--gl-error-soft)', borderColor: 'rgba(220,38,38,.32)' }}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="gl-eyebrow" style={{ marginBottom: 2 }}>{placeLabel}</p>
            <h3 className="gl-h3" style={{ fontSize: 18, ...(changing ? {} : { textDecoration: 'line-through', opacity: 0.7 }) }}>
              {ord.order_number || `#${id?.slice(-5).toUpperCase()}`}
            </h3>
          </div>
          <span className="gl-badge" style={changing
            ? { background: '#fef3c7', color: '#b45309', border: '1px solid rgba(217,119,6,.32)' }
            : { background: '#fee2e2', color: '#b91c1c', border: '1px solid rgba(220,38,38,.3)' }}>
            {changing ? '🔄 Order Changing' : '✕ Cancelled'}
          </span>
        </div>
        <div style={{ background: '#ffffff', border: changing ? '1px solid rgba(217,119,6,.3)' : '1px solid rgba(220,38,38,.3)', borderRadius: 'var(--gl-r-md)', padding: '10px 12px' }}>
          <p style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: changing ? '#b45309' : '#b91c1c' }}>
            {changing ? '🔄 Customer is changing this order — do not cook yet' : '🚫 Do not cook — order cancelled'}
          </p>
          <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--gl-ink)', marginTop: 4 }}>{cancelReasonText(ord)}</p>
          <p style={{ fontSize: 10, color: 'var(--gl-ink-muted)', marginTop: 4 }}>
            {cancelReasonShort(ord)}
            {ord.cancelled_by ? ` · by ${ord.cancelled_by}` : ''}
            {cancelledAt ? ` · ${new Date(cancelledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
          </p>
        </div>
        <div
          onClick={() => setDetailOrder(ord)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setDetailOrder(ord); } }}
          title="Tap to view order details"
          className="cursor-pointer"
          style={{ background: 'var(--gl-surface)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-md)', padding: '10px 12px' }}
        >
          {items.length === 0 && <p className="gl-muted" style={{ fontSize: 11 }}>No items recorded</p>}
          {items.map((item, i) => (
            <div key={item._id || item.id || i} className="flex justify-between items-center gap-2"
              style={{ fontSize: 12, color: 'var(--gl-ink-muted)', textDecoration: 'line-through' }}>
              <span className="truncate">{item.name}</span>
              <span className="shrink-0">×{Math.max(1, Number(item.quantity) || 1)}</span>
            </div>
          ))}
          <p className="flex items-center gap-1" style={{ paddingTop: 6, fontSize: 9, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)' }}>
            <Eye size={10} /> Tap for details
          </p>
        </div>
        <div className="flex items-center justify-between" style={{ fontSize: 10, color: 'var(--gl-ink-faint)' }}>
          <span><Clock size={10} className="inline mr-1" />Placed {new Date(ord.created_at || ord.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
          {cancelledAt && <span>{changing ? 'Changing' : 'Cancelled'} {new Date(cancelledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
        </div>
      </MotionDiv>
    );
  };

  return (
    <div className="space-y-8">
      <div className="gl-section-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="gl-eyebrow">Cooking line</span>
          <h2 className="gl-h2" style={{ marginTop: 2, display: 'flex', alignItems: 'center', gap: 10 }}>
            <ChefHat size={26} style={{ color: 'var(--gl-accent)' }} />My Kitchen
          </h2>
          <p className="gl-muted">Your active cooking queue</p>
          <div className="flex items-center gap-2" style={{
            marginTop: 8, padding: '6px 12px', width: 'fit-content',
            background: 'var(--gl-accent-soft)', border: '1px solid var(--gl-accent-line)', borderRadius: 'var(--gl-r-sm)',
          }}>
            <ChefHat size={11} style={{ color: 'var(--gl-accent)' }} />
            <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-accent-hover)' }}>Chef ID: CHF-{chefId?.slice(-6).toUpperCase()}</span>
          </div>
        </div>
        <div className="flex items-center gap-2" style={{
          padding: '12px 20px', background: 'var(--gl-accent-soft)',
          border: '1px solid var(--gl-accent-line)', borderRadius: 'var(--gl-r-md)',
        }}>
          <span className="w-2.5 h-2.5 rounded-full animate-pulse" style={{ background: 'var(--gl-accent)' }} />
          <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-accent-hover)' }}>{activeOrders.length} active</span>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-4">
        {[
          { label: 'Pending', value: orders.filter(o => o.status === 'pending').length, color: '#b45309', bg: 'var(--gl-warning-soft)', icon: Clock },
          { label: 'Cooking', value: orders.filter(o => o.status === 'start_cooking').length, color: 'var(--gl-accent-hover)', bg: 'var(--gl-accent-soft)', icon: Flame },
          { label: 'Completed orders', value: orders.filter(o => o.status === 'completed_cooking' || o.status === 'served' || o.status === 'paid').length, color: '#15803d', bg: 'var(--gl-success-soft)', icon: CheckCircle2 },
          { label: 'Cancelled today', value: cancelledToday.length, color: '#b91c1c', bg: 'var(--gl-error-soft)', icon: AlertTriangle },
        ].map(({ label, value, color, bg, icon: Icon }) => (
          <div key={label} className="gl-card" style={{ background: bg, textAlign: 'center' }}>
            <Icon size={14} style={{ color, margin: '0 auto 6px' }} />
            <p style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-.02em', color }}>{value}</p>
            <p style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-muted)', marginTop: 2 }}>{label}</p>
          </div>
        ))}
      </div>

      {/* Status filter */}
      <div className="flex gap-1.5 flex-wrap">
        {[
          ['active', 'All Active'],
          ['pending', 'Pending'],
          ['cooking', 'Cooking'],
          ['cancelled', `Cancelled${cancelledToday.length ? ` (${cancelledToday.length})` : ''}`],
        ].map(([val, label]) => (
          <button key={val} onClick={() => setStatusFilter(val)}
            className={`gl-chip gl-chip--interactive ${statusFilter === val ? 'is-active' : ''}`}>{label}</button>
        ))}
      </div>

      {/* Order cards */}
      {filtered.length === 0 ? (
        <div className="gl-empty">
          <ChefHat size={44} style={{ opacity: 0.25, marginBottom: 6 }} />
          <p className="gl-empty__title">{statusFilter === 'cancelled' ? 'No cancellations today' : 'Kitchen is clear!'}</p>
          <p className="gl-muted" style={{ fontSize: 12 }}>
            {statusFilter === 'cancelled'
              ? 'Orders cancelled by customers or staff today will show up here.'
              : "New orders will appear here the moment they're placed."}
          </p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filtered.map(ord => {
            const id = ord._id || ord.id;
            if (ord.status === 'cancelled') return renderCancelledKitchenCard(ord);
            const isPending = ord.status === 'pending';
            const isCooking = ord.status === 'start_cooking';
            const isHighlighted = highlightOrderId === id;
            // Highlighted card + persistent "Items Updated" pill while the customer
            // has edited the order (add-on merged or re-placed after a change).
            const replacedChange = replacedChangedIds.has(id);
            const itemsUpdated = orderHasUpdatedItems(ord);
            return (
              <MotionDiv key={id} id={`kitchen-order-${id}`} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
                className={`gl-card space-y-4${itemsUpdated && !isHighlighted ? ' bb-items-updated' : ''}`} style={{
                  background: isPending ? 'var(--gl-warning-soft)' : 'var(--gl-accent-soft)',
                  borderColor: isHighlighted ? '#f59e0b' : itemsUpdated ? '#2563eb' : (isPending ? 'rgba(217,119,6,.26)' : 'var(--gl-accent-line)'),
                  ...(isHighlighted ? {
                    boxShadow: '0 0 0 3px rgba(245,158,11,.55), 0 20px 45px -18px rgba(245,158,11,.75)',
                    transition: 'box-shadow .25s ease, border-color .25s ease',
                  } : itemsUpdated ? {
                    boxShadow: '0 0 0 3px rgba(37,99,235,.38), 0 20px 45px -18px rgba(37,99,235,.65)',
                    transition: 'box-shadow .25s ease, border-color .25s ease',
                  } : {}),
                }}>
                {(isHighlighted || itemsUpdated) && (
                  <div className="flex items-center gap-2 flex-wrap">
                    {itemsUpdated && (
                      <div style={{
                        display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px',
                        borderRadius: 999, background: '#2563eb', color: '#ffffff',
                        fontSize: 9, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase',
                        boxShadow: '0 6px 14px -6px rgba(37,99,235,.9)',
                      }}>
                        <RefreshCw size={10} /> Items Updated
                      </div>
                    )}
                    {isHighlighted && (
                      <div style={{
                        display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px',
                        borderRadius: 999, background: '#f59e0b', color: '#ffffff',
                        fontSize: 9, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase',
                        boxShadow: '0 6px 14px -6px rgba(245,158,11,.9)',
                      }}>
                        <Bell size={10} /> Order from notification
                      </div>
                    )}
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <div>
                    <p className="gl-eyebrow" style={{ marginBottom: 2 }}>{ord.table_number ? formatTableLabel(ord.table_number) : 'Takeaway'}</p>
                    <h3 className="gl-h3" style={{ fontSize: 18 }}>{ord.order_number || `#${id?.slice(-5).toUpperCase()}`}</h3>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span key={ord.status} className={`micro-status-pop gl-badge ${isPending ? 'gl-badge--warning' : 'gl-badge--accent'}`}>
                      {STATUS_LABELS[ord.status]}
                    </span>
                    <SpiceMeter level={ord.spiceness} size={11} />
                  </div>
                </div>
                {(() => {
                  const ordChefId = ord.chef_id?._id || ord.chef_id;
                  const isClaimedByOther = ordChefId && ordChefId.toString() !== chefId?.toString();
                  const pendingItems = ord.items || [];
                  const removedMap = isPending ? (removedByOrder[id] || {}) : {};
                  // Units that arrived through a later add-on (customer "Add Items") —
                  // called out in one place so the chef instantly sees what changed.
                  const addedLaterItems = pendingItems.filter((item) => Number(item.added_quantity) > 0);
                  const totalUnits = pendingItems.reduce((sum, item) => sum + Math.max(1, Number(item.quantity) || 1), 0);
                  const removedUnits = pendingItems.reduce((sum, item) => {
                    const key = item._id || item.id;
                    return sum + (key ? Math.max(0, Number(removedMap[key]) || 0) : 0);
                  }, 0);
                  return (
                <div
                  onClick={() => setDetailOrder(ord)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setDetailOrder(ord); }
                  }}
                  title="Tap to view order details"
                  className="space-y-2 cursor-pointer transition-all group/items"
                  style={{
                    background: 'var(--gl-surface)', border: '1px solid var(--gl-line)',
                    borderRadius: 'var(--gl-r-md)', padding: 16,
                  }}
                >
                  {addedLaterItems.length > 0 && (
                    <div style={{
                      background: 'var(--gl-info-soft)', border: '1px solid rgba(37,99,235,.26)',
                      borderRadius: 'var(--gl-r-sm)', padding: '8px 10px',
                    }}>
                      <span style={{ display: 'block', fontSize: 8, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: '#1d4ed8' }}>
                        ➕ Customer added more items later — same bill
                      </span>
                      <span style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--gl-ink)', marginTop: 2 }}>
                        {addedLaterItems.map((i) => `${i.name} ×${Math.min(Math.max(1, Number(i.quantity) || 1), Math.max(0, Number(i.added_quantity) || 0))}`).join(', ')}
                      </span>
                    </div>
                  )}
                  {replacedChange && addedLaterItems.length === 0 && (
                    <div style={{
                      background: 'var(--gl-info-soft)', border: '1px solid rgba(37,99,235,.26)',
                      borderRadius: 'var(--gl-r-sm)', padding: '8px 10px',
                    }}>
                      <span style={{ display: 'block', fontSize: 8, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: '#1d4ed8' }}>
                        🔄 Customer changed this order — updated items
                      </span>
                    </div>
                  )}
                  {pendingItems.map((item, i) => {
                    const itemId = item._id || item.id;
                    const qty = Math.max(1, Number(item.quantity) || 1);
                    const added = Math.min(qty, Math.max(0, Number(item.added_quantity) || 0));
                    const marked = itemId ? Math.max(0, Number(removedMap[itemId]) || 0) : 0;
                    const isRemoved = marked > 0;
                    const fullLine = isRemoved && marked >= qty;
                    const canEdit = isPending && !!itemId && !isClaimedByOther;
                    const otherRemovedUnits = Math.max(0, removedUnits - marked);
                    // At least one unit must stay on the order — cancel it instead.
                    const removableMax = Math.max(0, Math.min(qty, totalUnits - otherRemovedUnits - 1));
                    return (
                      <div key={itemId || i}>
                        <div className="flex justify-between items-center gap-2">
                          <span className="flex items-center gap-1.5 min-w-0" style={{
                            fontSize: 13, color: 'var(--gl-ink)',
                            opacity: fullLine ? 0.55 : 1,
                            textDecoration: fullLine ? 'line-through' : 'none',
                          }}>
                            <span className="truncate">{item.name}</span>
                            {added > 0 && <AddedTag count={added} />}
                          </span>
                          <span className="flex items-center gap-2 shrink-0">
                            {canEdit && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (isRemoved || removableMax > 0) toggleUnavailable(id, itemId, isRemoved ? qty : removableMax);
                                }}
                                disabled={!isRemoved && removableMax <= 0}
                                title={isRemoved
                                  ? 'Put these units back on the order'
                                  : (removableMax <= 0 ? 'At least one unit must stay on the order' : 'Mark as not available — the customer is told on WhatsApp')}
                                className="gl-btn gl-btn-sm"
                                style={{
                                  height: 24, padding: '0 8px', fontSize: 9, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase',
                                  ...(isRemoved
                                    ? { background: '#16a34a', color: '#ffffff', borderColor: 'transparent' }
                                    : { background: 'var(--gl-error-soft)', color: '#b91c1c', borderColor: 'rgba(220,38,38,.3)' }),
                                }}
                              >
                                {isRemoved ? 'Undo' : 'Not available'}
                              </button>
                            )}
                            <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--gl-accent-hover)', opacity: fullLine ? 0.55 : 1 }}>×{qty}</span>
                          </span>
                        </div>
                        {isRemoved && canEdit && (
                          <div className="flex items-center justify-between gap-2"
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              marginTop: 4, padding: '4px 8px', borderRadius: 'var(--gl-r-sm)',
                              background: 'var(--gl-error-soft)', border: '1px solid rgba(220,38,38,.2)',
                            }}>
                            <span style={{ fontSize: 9, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: '#b91c1c' }}>
                              Remove quantity
                            </span>
                            <span className="flex items-center gap-1.5">
                              <button type="button"
                                aria-label={`Remove one less ${item.name}`}
                                disabled={marked <= 1 || removableMax <= 0}
                                onClick={() => setRemovalQty(id, itemId, marked - 1, removableMax)}
                                className="gl-btn gl-btn-sm"
                                style={{ width: 22, height: 22, padding: 0, justifyContent: 'center', fontSize: 13, fontWeight: 900, opacity: marked <= 1 ? 0.4 : 1 }}>−</button>
                              <span style={{ minWidth: 14, textAlign: 'center', fontSize: 12, fontWeight: 800, color: '#b91c1c' }}>{marked}</span>
                              <button type="button"
                                aria-label={`Remove one more ${item.name}`}
                                disabled={marked >= removableMax}
                                onClick={() => setRemovalQty(id, itemId, marked + 1, removableMax)}
                                className="gl-btn gl-btn-sm"
                                style={{ width: 22, height: 22, padding: 0, justifyContent: 'center', fontSize: 13, fontWeight: 900, opacity: marked >= removableMax ? 0.4 : 1 }}>+</button>
                              <span style={{ fontSize: 9, fontWeight: 700, color: 'var(--gl-ink-faint)' }}>of {qty}</span>
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {(ord.removed_items || []).length > 0 && (
                    <p style={{ fontSize: 10, fontWeight: 700, color: '#b91c1c', paddingTop: 2 }}>
                      Earlier removed: {(ord.removed_items || []).map((r) => `${r.name} ×${r.quantity}`).join(', ')}
                    </p>
                  )}
                  <p className="flex items-center gap-1 group-hover/items:text-primary transition-colors"
                    style={{ paddingTop: 4, fontSize: 9, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)' }}>
                    <Eye size={10} /> Tap for item details
                  </p>
                </div>
                  );
                })()}
                <div className="flex items-center justify-between" style={{ fontSize: 10, color: 'var(--gl-ink-faint)' }}>
                  <span><Clock size={10} className="inline mr-1" />{new Date(ord.created_at || ord.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  {ord.cooking_started_at && <span>Started: {new Date(ord.cooking_started_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
                </div>
                {/* Prep time — chef can nudge the ETA up/down while cooking */}
                {isCooking && <ChefPrepTime order={ord} onEstimate={onEstimate} />}
                {/* Customer Requirements — instructions, pickup extras, arrival preference */}
                {ord.special_instructions && (
                  <div className="flex flex-col gap-0.5" style={{
                    background: 'var(--gl-accent-soft)', border: '1px solid var(--gl-accent-line)',
                    borderRadius: 'var(--gl-r-sm)', padding: '8px 12px',
                  }}>
                    <span style={{ fontSize: 8, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-accent-hover)' }}>Customer Instructions</span>
                    <span style={{ fontSize: 12, color: 'var(--gl-ink)' }}>{ord.special_instructions}</span>
                  </div>
                )}
                {(ord.order_type === 'pickup' && ord.pickup_extra_items) && (
                  <div className="flex flex-col gap-0.5" style={{
                    background: 'var(--gl-warning-soft)', border: '1px solid rgba(217,119,6,.26)',
                    borderRadius: 'var(--gl-r-sm)', padding: '8px 12px',
                  }}>
                    <span style={{ fontSize: 8, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: '#b45309' }}>📦 Customer Extras (Pickup)</span>
                    <span style={{ fontSize: 12, color: 'var(--gl-ink)' }}>{ord.pickup_extra_items}</span>
                  </div>
                )}
                {ord.order_type === 'delivery' && (ord.delivery_notes || ord.knock_bell !== undefined) && (
                  <div className="flex flex-col gap-0.5" style={{
                    background: 'var(--gl-info-soft)', border: '1px solid rgba(37,99,235,.24)',
                    borderRadius: 'var(--gl-r-sm)', padding: '8px 12px',
                  }}>
                    <span style={{ fontSize: 8, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: ord.knock_bell === false ? '#7e22ce' : '#1d4ed8' }}>
                      {ord.knock_bell === false ? '🤫 Do Not Disturb' : '🔔 Ring Bell / Knock'}
                    </span>
                    {ord.delivery_notes && <span style={{ fontSize: 12, color: 'var(--gl-ink)' }}>{ord.delivery_notes}</span>}
                  </div>
                )}
                <div style={{ paddingTop: 8, borderTop: '1px solid var(--gl-line)' }}>
                  {isPending && (() => {
                    // If another chef has already claimed this order (race condition guard)
                    const ordChefId = ord.chef_id?._id || ord.chef_id;
                    const isClaimedByOther = ordChefId && ordChefId.toString() !== chefId?.toString();
                    if (isClaimedByOther) return (
                      <div className="gl-btn gl-btn-block" style={{
                        background: 'var(--gl-error-soft)', border: '1px solid rgba(220,38,38,.26)',
                        color: '#b91c1c', pointerEvents: 'none',
                      }}>
                        🔒 Claimed by Another Chef
                      </div>
                    );
                    const minutes = prepMinutesFor(id);
                    const removedMap = removedByOrder[id] || {};
                    const removedLines = Object.values(removedMap).filter((qty) => Number(qty) > 0).length;
                    const removedUnits = Object.values(removedMap).reduce((sum, qty) => sum + Math.max(0, Math.trunc(Number(qty) || 0)), 0);
                    return (
                      <div className="space-y-3">
                        {removedUnits > 0 && (
                          <div style={{
                            fontSize: 10, fontWeight: 700, lineHeight: 1.5,
                            background: 'var(--gl-error-soft)', border: '1px solid rgba(220,38,38,.26)',
                            color: '#b91c1c', borderRadius: 'var(--gl-r-sm)', padding: '8px 10px',
                          }}>
                            {removedUnits} unit{removedUnits === 1 ? '' : 's'} from {removedLines} item{removedLines === 1 ? '' : 's'} will be removed as not available — the customer gets a WhatsApp message about it.
                          </div>
                        )}
                        <div style={{
                          borderRadius: 'var(--gl-r-md)', padding: '10px 12px',
                          background: 'var(--gl-surface)', border: '1px solid var(--gl-line)',
                        }}>
                          <div className="flex items-center justify-between" style={{ marginBottom: 8 }}>
                            <span className="flex items-center gap-1" style={{ fontSize: 9, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-muted)' }}>
                              <Timer size={11} /> Time required to cook
                            </span>
                            <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--gl-accent-hover)' }}>{minutes} min</span>
                          </div>
                          <div className="flex gap-1.5 flex-wrap" style={{ marginBottom: 8 }}>
                            {KITCHEN_PREP_PRESETS.map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => setPrepPreset(id, preset)}
                                className={`gl-chip gl-chip--interactive ${minutes === preset ? 'is-active' : ''}`}
                              >
                                {preset} min
                              </button>
                            ))}
                          </div>
                          <label className="flex items-center gap-2" style={{ fontSize: 10, fontWeight: 700, color: 'var(--gl-ink-muted)' }}>
                            Custom
                            <input
                              type="number"
                              min={5}
                              max={240}
                              step={1}
                              inputMode="numeric"
                              value={prepDraft[id] ?? '20'}
                              onChange={(e) => setPrepTyped(id, e.target.value)}
                              onBlur={() => normalizePrepInput(id)}
                              className="gl-input"
                              style={{ width: 84, height: 32, padding: '0 8px', fontSize: 12 }}
                              aria-label="Cooking time in minutes"
                            />
                            min
                          </label>
                        </div>
                        {confirmError[id] && (
                          <p role="alert" style={{ fontSize: 11, fontWeight: 700, color: '#b91c1c' }}>{confirmError[id]}</p>
                        )}
                        <button
                          type="button"
                          onClick={() => confirmKitchenOrder(id)}
                          disabled={confirmingId === id}
                          className="gl-btn gl-btn-primary gl-btn-block"
                        >
                          <Play size={14} /> {confirmingId === id ? 'Confirming…' : `Accept & Start · ${minutes} min`}
                        </button>
                      </div>
                    );
                  })()}
                  {isCooking && (() => {
                    const isCompleting = !!completingIds[id];
                    return (
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() => completeCooking(id)}
                          disabled={isCompleting}
                          aria-busy={isCompleting}
                          className="gl-btn gl-btn-block"
                          style={{
                            background: isCompleting ? '#86efac' : '#16a34a',
                            color: isCompleting ? '#166534' : '#ffffff',
                            boxShadow: isCompleting ? 'none' : '0 10px 22px -14px rgba(22,163,74,.9)',
                            opacity: isCompleting ? 0.85 : 1,
                            cursor: isCompleting ? 'wait' : 'pointer',
                          }}
                        >
                          {isCompleting
                            ? <><Loader size={14} className="animate-spin" /> Marking done…</>
                            : <><CheckSquare size={14} /> Mark Cooking Done ✓</>}
                        </button>
                        {completeError[id] && (
                          <p role="alert" style={{ fontSize: 11, fontWeight: 700, color: '#b91c1c' }}>{completeError[id]}</p>
                        )}
                      </div>
                    );
                  })()}
                  {!isPending && confirmError[id] && (
                    <p role="alert" style={{ fontSize: 11, fontWeight: 700, color: '#b91c1c', marginTop: 8 }}>{confirmError[id]}</p>
                  )}
                  {ord.status === 'completed_cooking' && (
                    <div className="gl-btn gl-btn-block" style={{
                      background: 'var(--gl-info-soft)', border: '1px solid rgba(37,99,235,.26)',
                      color: '#1d4ed8', pointerEvents: 'none',
                    }}>
                      ✓ Ready — Waiting for Service
                    </div>
                  )}
                  {ord.status === 'completed_cooking' && getCookMins(ord) != null && (
                    <p style={{ fontSize: 10, fontWeight: 700, color: '#15803d', textAlign: 'center', marginTop: 8 }}>👨‍🍳 Cooked in {getCookMins(ord)} min</p>
                  )}
                </div>
              </MotionDiv>
            );
          })}
        </div>
      )}

      {/* Customer is changing an order — kept in its own amber tray under the
          active queue so the old ticket never reads as a plain cancellation */}
      {statusFilter !== 'cancelled' && changedToday.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="gl-h3" style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#b45309' }}>
              <RefreshCw size={16} /> Order changing today
            </h3>
            <span className="gl-badge" style={{ background: '#fef3c7', color: '#b45309', border: '1px solid rgba(217,119,6,.32)' }}>
              Do not cook yet · {changedToday.length}
            </span>
          </div>
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-6">
            {changedToday.map(renderCancelledKitchenCard)}
          </div>
        </div>
      )}

      {/* Cancelled today — always listed under the active queue so a called-off
          ticket stays visible on the kitchen screen instead of vanishing */}
      {statusFilter !== 'cancelled' && cancelledOnlyToday.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="gl-h3" style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#b91c1c' }}>
              <AlertTriangle size={16} /> Cancelled today
            </h3>
            <span className="gl-badge" style={{ background: '#fee2e2', color: '#b91c1c', border: '1px solid rgba(220,38,38,.3)' }}>
              Do not cook · {cancelledOnlyToday.length}
            </span>
          </div>
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-6">
            {cancelledOnlyToday.map(renderCancelledKitchenCard)}
          </div>
        </div>
      )}

      {/* Ingredients section in chef page */}
      {localIngredients.length > 0 && (
        <div className="gl-panel">
          <div className="gl-panel-head">
            <div>
              <h3 className="gl-h3" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Package size={18} style={{ color: 'var(--gl-accent)' }} />Ingredient Stock
              </h3>
              <p className="gl-muted">Tap <span style={{ color: 'var(--gl-accent-hover)', fontWeight: 700 }}>Reduce</span> to deduct stock after use</p>
            </div>
            {lowStockIngredients.length > 0 && (
              <span className="gl-badge gl-badge--warning">{lowStockIngredients.length} low on stock</span>
            )}
          </div>
          {stockMsg && (
            <p className="gl-badge gl-badge--accent" style={{ display: 'block', padding: '8px 12px', marginBottom: 12, marginTop: 12 }}>{stockMsg}</p>
          )}
          <div className="grid md:grid-cols-3 xl:grid-cols-4 gap-3" style={{ marginTop: 12 }}>
            {localIngredients.slice(0, 20).map(ing => {
              const id = ing._id || ing.id;
              const isReducing = reducingId === id;
              const isLow = ing.stock < ing.min_stock;
              return (
                <div key={id} style={{
                  padding: 16, borderRadius: 'var(--gl-r-sm)',
                  background: isLow ? 'var(--gl-error-soft)' : 'var(--gl-surface-sunken)',
                  border: `1px solid ${isLow ? 'rgba(220,38,38,.26)' : 'var(--gl-line)'}`,
                }}>
                  <div className="flex items-center justify-between" style={{ marginBottom: 2 }}>
                    <p className="truncate" style={{ fontSize: 13, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{ing.name}</p>
                    {isLow && <AlertTriangle size={12} style={{ color: 'var(--gl-error)', flexShrink: 0 }} />}
                  </div>
                  <p style={{ fontSize: 11, color: 'var(--gl-ink-muted)', marginBottom: 8 }}>
                    {ing.stock} {ing.unit} <span style={{ color: 'var(--gl-ink-faint)' }}>/ min {ing.min_stock}</span>
                  </p>
                  <div style={{ marginBottom: 12, height: 6, background: 'var(--gl-line)', borderRadius: 999, overflow: 'hidden' }}>
                    <div style={{ height: '100%', borderRadius: 999, background: isLow ? '#dc2626' : '#16a34a', width: `${Math.min(100, (ing.stock / Math.max(ing.min_stock * 2, 1)) * 100)}%` }} />
                  </div>
                  {isReducing ? (
                    <div className="flex gap-1">
                      <input
                        type="number" min="0.01" step="0.01" placeholder="Qty"
                        value={reduceQty} onChange={e => setReduceQty(e.target.value)}
                        className="gl-input flex-1 min-w-0" style={{ height: 30, padding: '0 8px', fontSize: 11 }}
                        aria-label={`Quantity of ${ing.name} to deduct`}
                        autoFocus
                      />
                      <button onClick={() => handleReduceStock(ing)} aria-label="Confirm reduction"
                        className="gl-btn gl-btn-primary gl-btn-sm" style={{ padding: 0, width: 30 }}>✓</button>
                      <button onClick={() => { setReducingId(null); setReduceQty(''); }} aria-label="Cancel reduction"
                        className="gl-btn gl-btn-secondary gl-btn-sm" style={{ padding: 0, width: 30 }}>✗</button>
                    </div>
                  ) : (
                    <button onClick={() => { setReducingId(id); setReduceQty(''); }}
                      className="gl-btn gl-btn-secondary gl-btn-sm gl-btn-block">
                      − Reduce Stock
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
      {detailOrder && <OrderDetailModal order={detailOrder} onClose={() => setDetailOrder(null)} />}
    </div>
  );
};

// ─── CHEF ORDER HISTORY ───────────────────────────────────────────────────────
const ChefOrderHistory = ({ user, allOrders }) => {
  const [period, setPeriod] = useState('today');
  // Tap an order's items to inspect the full order card
  const [detailOrder, setDetailOrder] = useState(null);

  // Filter from the global orders already in context — no separate API call needed.
  // Chef history = orders that are completed_cooking / served / paid (kitchen done).
  // Period filter is applied client-side since orders are already loaded.
  const orders = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now); todayStart.setHours(0, 0, 0, 0);
    const weekAgo  = new Date(now); weekAgo.setDate(now.getDate() - 7);
    const monthAgo = new Date(now); monthAgo.setMonth(now.getMonth() - 1);

    return (allOrders || []).filter(o => {
      if (!['completed_cooking', 'served', 'paid', 'cancelled'].includes(o.status)) return false;
      const ts = new Date((o.status === 'cancelled' && orderCancelledTime(o)) || o.created_at || o.timestamp);
      if (period === 'today')   return ts >= todayStart;
      if (period === 'weekly')  return ts >= weekAgo;
      if (period === 'monthly') return ts >= monthAgo;
      return true;
    });
  }, [allOrders, period]);

  const stats = useMemo(() => ({
    total: orders.filter(o => o.status !== 'cancelled').length,
    cancelled: orders.filter(o => o.status === 'cancelled').length,
    items: orders.reduce((s, o) => s + (o.items || []).reduce((a, i) => a + (i.quantity || 1), 0), 0),
    paid: orders.filter(o => o.status === 'paid').length,
  }), [orders]);

  return (
    <div className="space-y-5">
      <div className="gl-section-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="gl-eyebrow">Kitchen log</span>
          <h2 className="gl-h2" style={{ marginTop: 2, display: 'flex', alignItems: 'center', gap: 10 }}>
            <ClipboardList size={26} style={{ color: 'var(--gl-accent)' }} />My Order History
          </h2>
          <p className="gl-muted">Everything you have cooked in this period — cancellations included</p>
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {['today', 'weekly', 'monthly'].map(p => (
            <button key={p} onClick={() => setPeriod(p)}
              className={`gl-chip gl-chip--interactive capitalize ${period === p ? 'is-active' : ''}`}>{p}</button>
          ))}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-4">
        {[
          { label: 'Orders cooked', value: stats.total,     icon: ClipboardList, ink: 'var(--gl-accent-hover)', soft: 'var(--gl-accent-soft)' },
          { label: 'Cancelled',     value: stats.cancelled, icon: AlertTriangle, ink: '#b91c1c',                soft: 'var(--gl-error-soft)' },
          { label: 'Total items',   value: stats.items,     icon: Utensils,      ink: '#b45309',                soft: 'var(--gl-warning-soft)' },
          { label: 'Fully paid',    value: stats.paid,      icon: CheckCircle2,  ink: '#15803d',                soft: 'var(--gl-success-soft)' },
        ].map(({ label, value, icon: Icon, ink, soft }) => (
          <div key={label} className="gl-kpi" style={{ minWidth: 0 }}>
            <div className="gl-row" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'nowrap' }}>
              <span className="gl-kpi__label" style={{ minWidth: 0 }}>{label}</span>
              {/* Icon chips eat the label's width in a 3-up grid on phones */}
              <span className="hidden sm:flex" style={{ width: 26, height: 26, borderRadius: 'var(--gl-r-xs)', background: soft, color: ink, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon size={14} />
              </span>
            </div>
            <span className="gl-kpi__value" style={{ color: ink }}>{value}</span>
          </div>
        ))}
      </div>

      <div className="space-y-3">
          {orders.map(ord => {
            const isCancelled = ord.status === 'cancelled';
            const cancelledAt = orderCancelledTime(ord);
            return (
            <div key={ord._id || ord.id} className="gl-card" style={{
              padding: 18,
              ...(isCancelled ? { background: 'var(--gl-error-soft)', borderColor: 'rgba(220,38,38,.32)' } : {}),
            }}>
              <div className="flex items-start justify-between mb-3 flex-wrap gap-2">
                <div style={{ minWidth: 0 }}>
                  <p style={{ fontSize: 15, fontWeight: 800, color: 'var(--gl-ink-strong)', ...(isCancelled ? { textDecoration: 'line-through', opacity: 0.7 } : {}) }}>{ord.order_number || `#${(ord._id || '').slice(-6).toUpperCase()}`}</p>
                  <p className="gl-muted" style={{ fontSize: 11, marginTop: 2 }}>
                    Table {ord.table_number || '—'} · {new Date(ord.created_at || ord.timestamp).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
                <span key={ord.status} className={`micro-status-pop gl-badge border ${STATUS_COLORS[ord.status] || 'gl-badge--neutral'}`}>
                  {STATUS_LABELS[ord.status] || ord.status}
                </span>
              </div>
              {isCancelled && (
                <div style={{ background: '#ffffff', border: '1px solid rgba(220,38,38,.3)', borderRadius: 'var(--gl-r-md)', padding: '10px 12px', marginBottom: 12 }}>
                  <p style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: '#b91c1c' }}>
                    🚫 Cancelled — {cancelReasonShort(ord)}
                  </p>
                  <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--gl-ink)', marginTop: 4 }}>{cancelReasonText(ord)}</p>
                  <p style={{ fontSize: 10, color: 'var(--gl-ink-muted)', marginTop: 4 }}>
                    {ord.cancelled_by ? `By ${ord.cancelled_by} · ` : ''}
                    {cancelledAt ? new Date(cancelledAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'}
                  </p>
                </div>
              )}
              {/* All items prepared — tap to open the full detail card */}
              <div
                onClick={() => setDetailOrder(ord)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setDetailOrder(ord); }
                }}
                title="Tap to view order details"
                className="cursor-pointer group/items hover:border-[color:var(--gl-accent-line)]"
                style={{ background: 'var(--gl-surface-sunken)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-md)', padding: '10px 12px' }}>
                <p style={{ fontSize: 9, fontWeight: 800, letterSpacing: '.07em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)', marginBottom: 7 }}>
                  {isCancelled ? 'Items (order cancelled — not prepared)' : 'Items prepared'}
                </p>
                <div className="space-y-1.5">
                  {(ord.items || []).map((item, i) => {
                    const added = Math.min(item.quantity || 1, Math.max(0, Number(item.added_quantity) || 0));
                    return (
                      <div key={i} className="flex justify-between items-center" style={{ fontSize: 13, gap: 12, ...(isCancelled ? { textDecoration: 'line-through', opacity: 0.65 } : {}) }}>
                        <span className="flex items-center gap-1.5 min-w-0" style={{ color: 'var(--gl-ink)' }}>
                          <span className="truncate">{item.name}</span>
                          {added > 0 && <AddedTag count={added} />}
                        </span>
                        <div className="flex items-center shrink-0" style={{ gap: 10 }}>
                          <span style={{ fontWeight: 800, color: 'var(--gl-accent-hover)' }}>×{item.quantity}</span>
                          <span style={{ fontSize: 11, color: 'var(--gl-ink-muted)' }}>₹{((item.unit_price || item.price || 0) * item.quantity).toFixed(2)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {(ord.removed_items || []).length > 0 && (
                  <div style={{ marginTop: 10 }}>
                    <RemovedItemsList removed={ord.removed_items} dense />
                  </div>
                )}
                <p className="flex items-center gap-1 group-hover/items:text-[color:var(--gl-accent)] transition-colors"
                  style={{ fontSize: 9, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)', paddingTop: 7 }}>
                  <Eye size={10} /> View order details
                </p>
              </div>
              {ord.cooking_started_at && ord.cooking_completed_at && (() => {
                // Sub-minute cooks round to 0 — say "< 1 min" instead of a bare 0
                const mins = Math.round((new Date(ord.cooking_completed_at) - new Date(ord.cooking_started_at)) / 60000);
                return (
                  <p className="flex items-center gap-1.5 gl-muted" style={{ fontSize: 11, marginTop: 10 }}>
                    <Timer size={11} style={{ color: 'var(--gl-accent)' }} />
                    Cook time: {mins < 1 ? '< 1 min' : `${mins} min`}
                  </p>
                );
              })()}
            </div>
            );
          })}
          {orders.length === 0 && (
            <div className="gl-empty">
              <ChefHat size={40} style={{ opacity: 0.25 }} />
              <p className="gl-empty__title">No orders for this period</p>
              <p className="gl-muted" style={{ fontSize: 12 }}>Switch the period above, or wait for the next ticket to clear the line.</p>
            </div>
          )}
        </div>
      {detailOrder && <OrderDetailModal order={detailOrder} onClose={() => setDetailOrder(null)} />}
    </div>
  );
};

// ─── WAITER MY ORDERS ────────────────────────────────────────────────────────
// ─── WAITER BONUS MODULE ─────────────────────────────────────────────────────
// Light tints only — these values sit on white panels, not the old dark cards
const BONUS_TIERS = [
  { key: 'bronze', label: 'Bronze',   min: 0,    max: 500,      pct: 3,  icon: '🥉', ink: '#b45309', soft: '#fffbeb', line: '#fde68a', grad: 'linear-gradient(90deg,#b45309,#f59e0b)' },
  { key: 'silver', label: 'Silver',   min: 500,  max: 1500,     pct: 5,  icon: '🥈', ink: '#475569', soft: '#f8fafc', line: '#e2e8f0', grad: 'linear-gradient(90deg,#64748b,#cbd5e1)' },
  { key: 'gold',   label: 'Gold',     min: 1500, max: 3000,     pct: 8,  icon: '🥇', ink: '#a16207', soft: '#fefce8', line: '#fef08a', grad: 'linear-gradient(90deg,#ca8a04,#facc15)' },
  { key: 'diamond',label: 'Diamond',  min: 3000, max: Infinity, pct: 12, icon: '💎', ink: '#0e7490', soft: '#ecfeff', line: '#a5f3fc', grad: 'linear-gradient(90deg,#0891b2,#67e8f9)' },
];

const getTier = (revenue) => BONUS_TIERS.find(t => revenue >= t.min && revenue < t.max) || BONUS_TIERS[0];

const WaiterBonusModule = ({ user, allOrders, waiterTableNumbers }) => {
  const [period, setPeriod] = useState('monthly');
  const [showBreakdown, setShowBreakdown] = useState(false);

  const isDeliveryWaiter = !waiterTableNumbers || waiterTableNumbers.length === 0;

  // Filter orders by period and waiter zone
  const zoneOrders = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now); todayStart.setHours(0,0,0,0);
    const weekAgo    = new Date(now); weekAgo.setDate(now.getDate() - 7);
    const monthAgo   = new Date(now); monthAgo.setMonth(now.getMonth() - 1);
    const yearAgo    = new Date(now); yearAgo.setFullYear(now.getFullYear() - 1);

    return (allOrders || []).filter(o => {
      if (o.status !== 'paid') return false;
      // Zone filter
      if (isDeliveryWaiter) {
        if (!['delivery','pickup','takeaway'].includes(o.order_type)) return false;
      } else {
        const rawT = String(o.table_number || '');
        const match = rawT.match(/\d+/);
        const tNum = match ? parseInt(match[0]) : NaN;
        if (isNaN(tNum) || !waiterTableNumbers.includes(tNum)) return false;
      }
      // Period filter
      const ts = new Date(o.created_at || o.timestamp);
      if (period === 'today')   return ts >= todayStart;
      if (period === 'weekly')  return ts >= weekAgo;
      if (period === 'monthly') return ts >= monthAgo;
      if (period === 'yearly')  return ts >= yearAgo;
      return true;
    });
  }, [allOrders, period, waiterTableNumbers, isDeliveryWaiter]);

  const revenue    = zoneOrders.reduce((s, o) => s + (o.total || 0), 0);
  const tier       = getTier(revenue);
  const bonusAmt   = revenue * (tier.pct / 100);
  const nextTier   = BONUS_TIERS.find(t => t.min > tier.min);
  const toNextTier = nextTier ? Math.max(0, nextTier.min - revenue) : 0;
  const progressPct= nextTier ? Math.min(100, ((revenue - tier.min) / (tier.max - tier.min)) * 100) : 100;

  // All-time cumulative
  const allTimePaid = (allOrders || []).filter(o => {
    if (o.status !== 'paid') return false;
    if (isDeliveryWaiter) return ['delivery','pickup','takeaway'].includes(o.order_type);
    const rawT = String(o.table_number || '');
    const match = rawT.match(/\d+/);
    const tNum = match ? parseInt(match[0]) : NaN;
    return !isNaN(tNum) && waiterTableNumbers.includes(tNum);
  });
  const allTimeRevenue = allTimePaid.reduce((s, o) => s + (o.total || 0), 0);
  const allTimeTier    = getTier(allTimeRevenue);

  const periodLabel = { today: 'Today', weekly: 'This Week', monthly: 'This Month', yearly: 'This Year' };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="gl-section-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="gl-eyebrow">Incentives</span>
          <h2 className="gl-h2" style={{ marginTop: 2, display: 'flex', alignItems: 'center', gap: 10 }}>
            <Award size={26} style={{ color: 'var(--gl-accent)' }} />My Bonus
          </h2>
          <p className="gl-muted">
            {isDeliveryWaiter ? 'Delivery & Pickup orders' : waiterTableNumbers.map(n => `Table ${n}`).join(' · ')}
          </p>
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {['today','weekly','monthly','yearly'].map(p => (
            <button key={p} onClick={() => setPeriod(p)}
              className={`gl-chip gl-chip--interactive capitalize${period === p ? ' is-active' : ''}`}>{p}</button>
          ))}
        </div>
      </div>

      {/* Current Tier Hero Card */}
      <div className="gl-panel" style={{ position: 'relative', overflow: 'hidden' }}>
        <div aria-hidden="true" style={{
          position: 'absolute', inset: 0, pointerEvents: 'none',
          background: `radial-gradient(520px 240px at 88% 0%, ${tier.soft} 0%, transparent 72%)`,
        }} />
        <div className="relative" style={{ zIndex: 1 }}>
          <div className="flex items-start justify-between gap-6 flex-wrap">
            <div style={{ minWidth: 0 }}>
              <div className="flex items-center gap-3" style={{ marginBottom: 10 }}>
                <span style={{
                  width: 42, height: 42, borderRadius: 'var(--gl-r-md)', flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 21,
                  background: tier.soft, border: `1px solid ${tier.line}`,
                }}>{tier.icon}</span>
                <div style={{ minWidth: 0 }}>
                  <p style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', color: tier.ink }}>{tier.label} Tier Waiter</p>
                  <p className="gl-muted" style={{ fontSize: 12 }}>{tier.pct}% bonus rate · {periodLabel[period]}</p>
                </div>
              </div>
              <p style={{ fontSize: 40, fontWeight: 800, letterSpacing: '-0.035em', lineHeight: 1, color: tier.ink, fontVariantNumeric: 'tabular-nums' }}>
                ₹{bonusAmt.toFixed(2)}
              </p>
              <p className="gl-muted" style={{ marginTop: 8 }}>
                From <strong style={{ color: 'var(--gl-ink-strong)' }}>₹{revenue.toFixed(0)}</strong> revenue ·{' '}
                <strong style={{ color: 'var(--gl-ink-strong)' }}>{zoneOrders.length}</strong> paid orders
              </p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <p style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)' }}>Bonus Rate</p>
              <p style={{ fontSize: 32, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.15, color: tier.ink, fontVariantNumeric: 'tabular-nums' }}>{tier.pct}%</p>
              <p className="gl-muted" style={{ fontSize: 11 }}>of total revenue</p>
            </div>
          </div>

          {/* Progress to next tier */}
          {nextTier ? (
            <div style={{ marginTop: 22 }}>
              <div className="flex justify-between items-center" style={{ gap: 10, marginBottom: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--gl-ink-muted)' }}>{tier.label} · ₹{tier.min.toFixed(0)}</span>
                <span style={{ fontSize: 11, fontWeight: 800, color: tier.ink }}>₹{toNextTier.toFixed(0)} to {nextTier.label}</span>
                <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--gl-ink-faint)' }}>{nextTier.label} · ₹{nextTier.min.toFixed(0)}</span>
              </div>
              <div style={{ height: 8, borderRadius: 'var(--gl-r-pill)', background: 'var(--gl-surface-sunken)', border: '1px solid var(--gl-line)', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${progressPct}%`, borderRadius: 'var(--gl-r-pill)', background: tier.grad, transition: 'width 700ms var(--gl-ease)' }} />
              </div>
              <p className="gl-muted" style={{ fontSize: 11, marginTop: 8, textAlign: 'center' }}>
                Reach {nextTier.label} tier → earn {nextTier.pct}% bonus (+{nextTier.pct - tier.pct}% more)
              </p>
            </div>
          ) : (
            <p style={{ marginTop: 20, fontSize: 13, fontWeight: 700, color: tier.ink, display: 'flex', alignItems: 'center', gap: 8 }}>
              <CheckCircle2 size={15} style={{ flexShrink: 0 }} />Highest tier reached — maximum {tier.pct}% bonus.
            </p>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Paid Orders',   value: zoneOrders.length,            ink: 'var(--gl-ink-strong)',   soft: 'var(--gl-surface-sunken)', icon: ClipboardList },
          { label: 'Revenue',       value: `₹${revenue.toFixed(0)}`,     ink: '#15803d',                soft: 'var(--gl-success-soft)',   icon: TrendingUp },
          { label: 'Bonus Earned',  value: `₹${bonusAmt.toFixed(2)}`,    ink: tier.ink,                 soft: tier.soft,                  icon: Award },
          { label: 'Avg Per Order', value: zoneOrders.length ? `₹${(revenue/zoneOrders.length).toFixed(0)}` : '—', ink: 'var(--gl-info)', soft: 'var(--gl-info-soft)', icon: DollarSign },
        ].map(({ label, value, ink: valueInk, soft, icon: Icon }) => (
          <div key={label} className="gl-kpi" style={{ minWidth: 0 }}>
            <div className="gl-row" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'nowrap' }}>
              <span className="gl-kpi__label" style={{ minWidth: 0 }}>{label}</span>
              {/* Icon chips eat the label's width in a 2-up grid on phones */}
              <span className="hidden sm:flex" style={{ width: 26, height: 26, borderRadius: 'var(--gl-r-xs)', background: soft, color: valueInk, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon size={14} />
              </span>
            </div>
            <span className="gl-kpi__value" style={{ color: valueInk }}>{value}</span>
          </div>
        ))}
      </div>

      {/* All Tiers Reference Table */}
      <div className="gl-panel" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="gl-panel-head" style={{ padding: '16px 22px', marginBottom: 0 }}>
          <h3 className="gl-h3" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15 }}>
            <Star size={15} style={{ color: 'var(--gl-accent)', flexShrink: 0 }} />Bonus Tier Structure
          </h3>
          <p className="gl-muted" style={{ fontSize: 12 }}>Based on paid revenue per period</p>
        </div>
        {BONUS_TIERS.map((t, i) => {
          const isCurrentTier = t.key === tier.key;
          return (
            <div key={t.key} className="flex items-center gap-4"
              style={{
                padding: '13px 22px',
                borderTop: i === 0 ? 'none' : '1px solid var(--gl-line)',
                background: isCurrentTier ? t.soft : 'transparent',
              }}>
              <span style={{ fontSize: 20, width: 28, textAlign: 'center', flexShrink: 0 }}>{t.icon}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="flex items-center gap-2" style={{ flexWrap: 'wrap' }}>
                  <p style={{ fontSize: 13, fontWeight: 800, color: t.ink }}>{t.label}</p>
                  {isCurrentTier && (
                    <span className="gl-badge" style={{ background: 'var(--gl-surface)', borderColor: t.line, color: t.ink }}>Current</span>
                  )}
                </div>
                <p className="gl-muted" style={{ fontSize: 11 }}>
                  ₹{t.min.toFixed(0)}{t.max === Infinity ? '+' : ` – ₹${t.max.toFixed(0)}`} revenue
                </p>
              </div>
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <p style={{ fontSize: 17, fontWeight: 800, color: t.ink, lineHeight: 1.2, fontVariantNumeric: 'tabular-nums' }}>{t.pct}%</p>
                <p className="gl-muted" style={{ fontSize: 10 }}>rate</p>
              </div>
              <div className="hidden sm:block" style={{ textAlign: 'right', width: 92, flexShrink: 0 }}>
                <p style={{ fontSize: 12, fontWeight: 800, color: 'var(--gl-ink-strong)', fontVariantNumeric: 'tabular-nums' }}>
                  {isCurrentTier ? `₹${bonusAmt.toFixed(2)}` : `₹${(revenue * t.pct / 100).toFixed(2)}`}
                </p>
                <p className="gl-muted" style={{ fontSize: 10 }}>on ₹{revenue.toFixed(0)}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* All-time stats */}
      <div className="gl-panel" style={{ background: allTimeTier.soft, borderColor: allTimeTier.line }}>
        <div className="flex items-center gap-3" style={{ marginBottom: 16 }}>
          <span style={{ fontSize: 24, flexShrink: 0 }}>{allTimeTier.icon}</span>
          <div style={{ minWidth: 0 }}>
            <p className="gl-h3" style={{ fontSize: 15 }}>All-Time Performance</p>
            <p className="gl-muted" style={{ fontSize: 11 }}>Based on your total lifetime revenue in your zone</p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 md:gap-3">
          {[
            { label: 'All-Time Revenue', value: `₹${allTimeRevenue.toFixed(0)}`,                          ink: 'var(--gl-ink-strong)' },
            { label: 'Lifetime Tier',    value: `${allTimeTier.icon} ${allTimeTier.label}`,                ink: allTimeTier.ink },
            { label: 'Lifetime Bonus',   value: `₹${(allTimeRevenue * allTimeTier.pct / 100).toFixed(2)}`, ink: '#15803d' },
          ].map(({ label, value, ink: tileInk }) => (
            <div key={label} style={{ minWidth: 0, padding: '14px 10px', textAlign: 'center', background: 'var(--gl-surface)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-md)' }}>
              <p style={{ fontSize: 'clamp(14px, 4.2vw, 17px)', fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.3, color: tileInk, fontVariantNumeric: 'tabular-nums' }} className="whitespace-nowrap">{value}</p>
              <p style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)', marginTop: 4 }}>{label}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Order Breakdown */}
      <div className="gl-panel" style={{ padding: 0, overflow: 'hidden' }}>
        <button type="button" onClick={() => setShowBreakdown(b => !b)}
          className="w-full flex items-center justify-between"
          style={{ padding: '16px 22px', gap: 12, textAlign: 'left' }}>
          <h3 className="gl-h3" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, minWidth: 0 }}>
            <FileText size={15} style={{ color: 'var(--gl-accent)', flexShrink: 0 }} />
            <span className="truncate">Order Breakdown — {periodLabel[period]}</span>
          </h3>
          <div className="flex items-center gap-2" style={{ flexShrink: 0 }}>
            <span className="gl-badge gl-badge--neutral">{zoneOrders.length}</span>
            <ChevronDown size={14} style={{ color: 'var(--gl-ink-faint)', transition: 'transform 200ms var(--gl-ease)', transform: showBreakdown ? 'rotate(180deg)' : 'none' }} />
          </div>
        </button>
        <AnimatePresence>
          {showBreakdown && (
            <MotionDiv initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
              style={{ overflow: 'hidden', borderTop: '1px solid var(--gl-line)' }}>
              {zoneOrders.length === 0 ? (
                <div className="gl-empty" style={{ margin: 18 }}>
                  <Award size={26} style={{ color: 'var(--gl-ink-faint)' }} />
                  <p className="gl-empty__title" style={{ fontSize: 13 }}>
                    No paid orders this {period === 'today' ? 'day' : period === 'weekly' ? 'week' : period === 'monthly' ? 'month' : 'year'}
                  </p>
                </div>
              ) : (
                <div style={{ maxHeight: 330, overflowY: 'auto' }}>
                  {zoneOrders.map((o, i) => {
                    const tableRaw = String(o.table_number || '');
                    const match = tableRaw.match(/\d+/);
                    const tableLabel = match ? `Table ${match[0]}` : (o.order_type || '—');
                    return (
                      <div key={o._id || o.id} className="flex items-center gap-3"
                        style={{ padding: '11px 22px', borderTop: i === 0 ? 'none' : '1px solid var(--gl-line)' }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--gl-ink-strong)' }} className="truncate">
                            {o.order_number || `#${String(o._id || '').slice(-6).toUpperCase()}`}
                          </p>
                          <p className="gl-muted" style={{ fontSize: 11 }}>
                            {tableLabel} · {new Date(o.created_at || o.timestamp).toLocaleDateString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>
                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                          <p style={{ fontSize: 13, fontWeight: 800, color: 'var(--gl-ink-strong)', fontVariantNumeric: 'tabular-nums' }}>₹{(o.total || 0).toFixed(0)}</p>
                          <p style={{ fontSize: 10, fontWeight: 700, color: tier.ink }}>+₹{((o.total || 0) * tier.pct / 100).toFixed(2)} bonus</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="flex justify-between" style={{ padding: '12px 22px', gap: 10, flexWrap: 'wrap', background: 'var(--gl-surface-sunken)', borderTop: '1px solid var(--gl-line)' }}>
                <span className="gl-muted" style={{ fontSize: 11, fontWeight: 600 }}>{zoneOrders.length} orders · ₹{revenue.toFixed(0)} total</span>
                <span style={{ fontSize: 11, fontWeight: 800, color: tier.ink }}>₹{bonusAmt.toFixed(2)} bonus @ {tier.pct}%</span>
              </div>
            </MotionDiv>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

const WaiterMyOrders = ({ user, allOrders, waiterTableNumbers }) => {
  const [period, setPeriod] = useState('today');
  const [expandedOrder, setExpandedOrder] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  // Tap an order to inspect the full order card
  const [detailOrder, setDetailOrder] = useState(null);

  // Filter from global orders in context — no separate API call needed.
  const orders = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now); todayStart.setHours(0, 0, 0, 0);
    const weekAgo  = new Date(now); weekAgo.setDate(now.getDate() - 7);
    const monthAgo = new Date(now); monthAgo.setMonth(now.getMonth() - 1);

    const myTables = waiterTableNumbers || [];
    const isDeliveryWaiter = myTables.length === 0;

    return (allOrders || []).filter(o => {
      // Zone filter
      if (isDeliveryWaiter) {
        if (!['delivery', 'pickup', 'takeaway'].includes(o.order_type)) return false;
      } else {
        // Dine-in waiter: match by table number OR by waiter_id OR by served_by email
        const tNum = parseInt(String(o.table_number || '').match(/\d+/)?.[0] || '0') || 0;
        const tableMatch = tNum > 0 && myTables.includes(tNum);
        const waiterIdMatch = o.waiter_id && (
          (o.waiter_id._id || o.waiter_id) === user._id ||
          (o.waiter_id._id || o.waiter_id) === (user.id)
        );
        const emailMatch = o.served_by && user.email && o.served_by === user.email;
        if (!tableMatch && !waiterIdMatch && !emailMatch) return false;
      }
      const ts = new Date(o.created_at || o.timestamp);
      if (period === 'today')   return ts >= todayStart;
      if (period === 'weekly')  return ts >= weekAgo;
      if (period === 'monthly') return ts >= monthAgo;
      return true;
    });
  }, [allOrders, period, waiterTableNumbers, user.email]);

  // Status sub-filter
  const filtered = useMemo(() => {
    if (statusFilter === 'all') return orders;
    if (statusFilter === 'active') return orders.filter(o => !['paid', 'cancelled'].includes(o.status));
    if (statusFilter === 'completed') return orders.filter(o => ['served', 'paid'].includes(o.status));
    if (statusFilter === 'cancelled') return orders.filter(o => o.status === 'cancelled');
    return orders;
  }, [orders, statusFilter]);

  const stats = useMemo(() => {
    const paidOrders = orders.filter(o => o.status === 'paid');
    const revenue = paidOrders.reduce((s, o) => s + (o.total || 0), 0);
    // Same tier table as My Bonus, so both waiter screens quote one rate
    const tier = getTier(revenue);
    return {
      total: orders.length,
      active: orders.filter(o => !['paid', 'cancelled'].includes(o.status)).length,
      cancelled: orders.filter(o => o.status === 'cancelled').length,
      served: orders.filter(o => ['served', 'paid'].includes(o.status)).length,
      paid: paidOrders.length,
      revenue,
      items: orders.reduce((s, o) => s + (o.items || []).reduce((a, i) => a + (i.quantity || 1), 0), 0),
      bonusAmt: revenue * (tier.pct / 100),
      tier,
    };
  }, [orders]);

  const tierStyle = stats.tier;

  return (
    <div className="space-y-5">
      <div className="gl-section-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="gl-eyebrow">Service log</span>
          <h2 className="gl-h2" style={{ marginTop: 2, display: 'flex', alignItems: 'center', gap: 10 }}>
            <ClipboardList size={26} style={{ color: 'var(--gl-accent)' }} />My Orders
          </h2>
          <p className="gl-muted" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            Orders you have served
            <span className="gl-badge gl-badge--neutral">
              {(waiterTableNumbers && waiterTableNumbers.length > 0)
                ? `🪑 ${waiterTableNumbers.map(n => `Table ${n}`).join(' · ')}`
                : '🚗 Delivery & Pickup'}
            </span>
          </p>
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {['today', 'weekly', 'monthly'].map(p => (
            <button key={p} onClick={() => setPeriod(p)}
              className={`gl-chip gl-chip--interactive capitalize ${period === p ? 'is-active' : ''}`}>{p}</button>
          ))}
        </div>
      </div>

      {/* Status sub-filter */}
      <div className="flex gap-1.5 flex-wrap">
        {[['all','All'],['active','Active'],['completed','Completed'],['cancelled', `Cancelled${stats.cancelled ? ` (${stats.cancelled})` : ''}`]].map(([val,lbl]) => (
          <button key={val} onClick={() => setStatusFilter(val)}
            className={`gl-chip gl-chip--interactive ${statusFilter === val ? 'is-active' : ''}`}>{lbl}</button>
        ))}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2 md:gap-4">
        {[
          { label: 'Total Orders', value: stats.total,                     icon: ClipboardList, ink: 'var(--gl-ink-strong)',   soft: 'var(--gl-surface-sunken)' },
          { label: 'Active',       value: stats.active,                    icon: Clock,         ink: '#b45309',                 soft: 'var(--gl-warning-soft)' },
          { label: 'Cancelled',    value: stats.cancelled,                 icon: AlertTriangle, ink: '#b91c1c',                 soft: 'var(--gl-error-soft)' },
          { label: 'Items Served', value: stats.items,                     icon: Utensils,      ink: 'var(--gl-accent-hover)',  soft: 'var(--gl-accent-soft)' },
          { label: 'Revenue',      value: `₹${stats.revenue.toFixed(0)}`,  icon: TrendingUp,    ink: '#15803d',                 soft: 'var(--gl-success-soft)' },
        ].map(({ label, value, icon: Icon, ink, soft }) => (
          <div key={label} className="gl-kpi" style={{ minWidth: 0 }}>
            <div className="gl-row" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'nowrap' }}>
              <span className="gl-kpi__label" style={{ minWidth: 0 }}>{label}</span>
              {/* Icon chips eat the label's width in a 2-up grid on phones */}
              <span className="hidden sm:flex" style={{ width: 26, height: 26, borderRadius: 'var(--gl-r-xs)', background: soft, color: ink, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon size={14} />
              </span>
            </div>
            <span className="gl-kpi__value" style={{ color: ink }}>{value}</span>
          </div>
        ))}
      </div>

      {/* Bonus summary */}
      <div className="gl-panel" style={{ position: 'relative', overflow: 'hidden' }}>
        <div aria-hidden="true" style={{
          position: 'absolute', inset: 0, pointerEvents: 'none',
          background: `radial-gradient(480px 220px at 92% 0%, ${tierStyle.soft} 0%, transparent 74%)`,
        }} />
        <div className="relative" style={{ zIndex: 1 }}>
          <div className="flex items-start justify-between gap-5 flex-wrap">
            <div style={{ minWidth: 0 }}>
              <div className="flex items-center gap-2" style={{ flexWrap: 'wrap', marginBottom: 8 }}>
                <Award size={15} style={{ color: tierStyle.ink, flexShrink: 0 }} />
                <span className="gl-eyebrow" style={{ color: 'var(--gl-ink-muted)' }}>Performance bonus</span>
                <span className="gl-badge" style={{ background: tierStyle.soft, borderColor: tierStyle.line, color: tierStyle.ink }}>
                  {tierStyle.icon} {tierStyle.label} · {tierStyle.pct}%
                </span>
              </div>
              <p style={{ fontSize: 36, fontWeight: 800, letterSpacing: '-0.035em', lineHeight: 1, color: tierStyle.ink, fontVariantNumeric: 'tabular-nums' }}>
                ₹{stats.bonusAmt.toFixed(2)}
              </p>
              <p className="gl-muted" style={{ marginTop: 8 }}>
                On <strong style={{ color: 'var(--gl-ink-strong)' }}>₹{stats.revenue.toFixed(0)}</strong> paid revenue ·{' '}
                <strong style={{ color: 'var(--gl-ink-strong)' }}>{stats.paid}</strong> paid orders · {period}
              </p>
            </div>
            <div style={{ minWidth: 172 }}>
              {BONUS_TIERS.map(t => {
                const current = t.key === tierStyle.key;
                return (
                  <div key={t.key} className="flex items-center justify-between gap-2"
                    style={{ padding: '5px 0', borderTop: t.key === BONUS_TIERS[0].key ? 'none' : '1px solid var(--gl-line)' }}>
                    <span className="flex items-center gap-1.5" style={{ fontSize: 11, fontWeight: current ? 800 : 600, color: current ? t.ink : 'var(--gl-ink-muted)' }}>
                      <span style={{ width: 6, height: 6, borderRadius: 'var(--gl-r-pill)', background: current ? t.ink : 'var(--gl-line-strong)', flexShrink: 0 }} />
                      {t.label}
                    </span>
                    <span style={{ fontSize: 11, fontWeight: 800, color: current ? t.ink : 'var(--gl-ink-faint)', fontVariantNumeric: 'tabular-nums' }}>{t.pct}%</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {/* Only shown when a filter hid the orders — the period empty state covers zero orders */}
        {filtered.length === 0 && orders.length > 0 && (
          <div className="gl-empty">
            <ClipboardList size={34} style={{ opacity: 0.25 }} />
            <p className="gl-empty__title">No orders found</p>
            <p className="gl-muted" style={{ fontSize: 12 }}>Try changing the time period or status filter.</p>
          </div>
        )}
        {filtered.map(ord => {
          const isExpanded = expandedOrder === (ord._id || ord.id);
          const itemCount = (ord.items || []).reduce((a, i) => a + (i.quantity || 1), 0);
          return (
            <div key={ord._id || ord.id} className="gl-card" style={{ padding: 0, overflow: 'hidden', ...(ord.status === 'cancelled' ? { background: 'var(--gl-error-soft)', borderColor: 'rgba(220,38,38,.3)' } : {}) }}>
              {/* Order row */}
              <button
                className="w-full flex items-center px-4 sm:px-5 py-4 gap-3 text-left"
                onClick={() => setExpandedOrder(isExpanded ? null : (ord._id || ord.id))}>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p style={{ fontSize: 14, fontWeight: 800, color: 'var(--gl-ink-strong)' }}>
                      {ord.order_number || `#${(ord._id || '').slice(-6).toUpperCase()}`}
                    </p>
                    <span key={ord.status} className={`micro-status-pop gl-badge border ${STATUS_COLORS[ord.status] || 'gl-badge--neutral'}`}>
                      {STATUS_LABELS[ord.status] || ord.status}
                    </span>
                  </div>
                  {ord.status === 'cancelled' && (
                    <p style={{ fontSize: 10, fontWeight: 700, color: '#b91c1c', marginTop: 3 }} title={cancelReasonText(ord)}>
                      🚫 {cancelReasonShort(ord)}
                      {orderCancelledTime(ord) ? ` · ${new Date(orderCancelledTime(ord)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
                    </p>
                  )}
                  <p className="gl-muted" style={{ fontSize: 11, marginTop: 3 }}>
                    {formatTableLabel(ord.table_number)} · {ord.customerName || 'Walk-in'} · {itemCount} item{itemCount === 1 ? '' : 's'}
                  </p>
                  <CookTimeBadge order={ord} className="mt-1" />
                </div>
                <div className="text-right shrink-0">
                  <p style={{ fontSize: 15, fontWeight: 800, color: 'var(--gl-accent-hover)', fontVariantNumeric: 'tabular-nums' }}>₹{(ord.total || 0).toFixed(0)}</p>
                  <p className="gl-muted" style={{ fontSize: 10 }}>{new Date(ord.created_at || ord.timestamp).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
                </div>
                <ChevronDown size={16} style={{ color: 'var(--gl-ink-faint)', flexShrink: 0, transition: 'transform 200ms var(--gl-ease)', transform: isExpanded ? 'rotate(180deg)' : 'none' }} />
              </button>

                {/* Expanded item detail */}
                <AnimatePresence>
                  {isExpanded && (
                    <MotionDiv initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                      style={{ overflow: 'hidden', borderTop: '1px solid var(--gl-line)' }}>
                      <div style={{ padding: '14px 20px', background: 'var(--gl-surface-sunken)' }}>
                        {ord.status === 'cancelled' && (
                          <div style={{ background: 'var(--gl-error-soft)', border: '1px solid rgba(220,38,38,.3)', borderRadius: 'var(--gl-r-md)', padding: '10px 12px', marginBottom: 12 }}>
                            <p style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: '#b91c1c' }}>
                              🚫 Cancelled — {cancelReasonShort(ord)}
                            </p>
                            <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--gl-ink)', marginTop: 4 }}>{cancelReasonText(ord)}</p>
                          </div>
                        )}
                        <p className="gl-eyebrow" style={{ color: 'var(--gl-ink-faint)', marginBottom: 10 }}>Order items</p>
                        {(ord.items || []).map((item, i) => {
                          const added = Math.min(item.quantity || 1, Math.max(0, Number(item.added_quantity) || 0));
                          return (
                            <div key={i} className="flex justify-between items-center"
                              style={{ fontSize: 13, padding: '6px 0', borderTop: i === 0 ? 'none' : '1px solid var(--gl-line)' }}>
                              <span className="flex items-center gap-1.5 min-w-0" style={{ color: 'var(--gl-ink)' }}>
                                <span className="truncate">{item.name}</span>
                                {added > 0 && <AddedTag count={added} />}
                              </span>
                              <div className="flex items-center shrink-0" style={{ gap: 12 }}>
                                <span style={{ fontWeight: 800, color: 'var(--gl-accent-hover)' }}>×{item.quantity}</span>
                                <span style={{ fontSize: 11, color: 'var(--gl-ink-muted)', fontVariantNumeric: 'tabular-nums' }}>₹{((item.unit_price || item.price || 0) * item.quantity).toFixed(0)}</span>
                              </div>
                            </div>
                          );
                        })}
                        {(ord.removed_items || []).length > 0 && (
                          <div style={{ marginTop: 10 }}>
                            <RemovedItemsList removed={ord.removed_items} dense />
                          </div>
                        )}
                        <div className="flex justify-between" style={{ paddingTop: 10, marginTop: 4, borderTop: '1px solid var(--gl-line)', fontSize: 14, fontWeight: 800 }}>
                          <span style={{ color: 'var(--gl-ink-muted)' }}>Total</span>
                          <span style={{ color: 'var(--gl-ink-strong)', fontVariantNumeric: 'tabular-nums' }}>₹{(ord.total || 0).toFixed(0)}</span>
                        </div>
                        <div className="flex items-center justify-between" style={{ marginTop: 6 }}>
                          <span className="gl-muted" style={{ fontSize: 10 }}>Spice</span>
                          <SpiceMeter level={ord.spiceness} size={11} showLabel />
                        </div>
                        {ord.special_instructions && (
                          <p className="gl-muted" style={{ fontSize: 10, marginTop: 4 }}>Note: {ord.special_instructions}</p>
                        )}
                        <button onClick={() => setDetailOrder(ord)}
                          className="gl-btn gl-btn-ghost w-full"
                          style={{ marginTop: 10, justifyContent: 'center', fontSize: 11 }}>
                          <Eye size={12} /> View full details
                        </button>
                      </div>
                    </MotionDiv>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
          {orders.length === 0 && (
            <div className="gl-empty">
              <ClipboardList size={38} style={{ opacity: 0.25 }} />
              <p className="gl-empty__title">No orders served in this period</p>
              <p className="gl-muted" style={{ fontSize: 12 }}>Switch the period above, or serve your next table.</p>
            </div>
          )}
        </div>
      {detailOrder && <OrderDetailModal order={detailOrder} onClose={() => setDetailOrder(null)} />}
    </div>
  );
};

// ─── TABLE STATUS ─────────────────────────────────────────────────────────────
const TableStatus = ({ user }) => {
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(null);
  const [msg, setMsg] = useState({ text: '', type: '' });
  const [isDeliveryWaiter, setIsDeliveryWaiter] = useState(false);
  const [showAddTable, setShowAddTable] = useState(false);
  const [addForm, setAddForm] = useState({ mode: 'existing', table_id: '', label: '', capacity: 4, type: 'regular', waiter_id: '' });
  const [waiters, setWaiters] = useState([]);
  const [addingTable, setAddingTable] = useState(false);
  const [qrTable, setQrTable] = useState(null); // table whose QR modal is open
  const [editTable, setEditTable] = useState(null); // table being edited
  const [editForm, setEditForm] = useState({ label: '', capacity: 4, type: 'regular', waiter_id: '' });
  const [savingEdit, setSavingEdit] = useState(false);

  const isWaiter = user?.role === 'waiter';
  const isOwner = user?.role === 'owner';
  const isManager = user?.role === 'manager';
  const canAddTable = isOwner || isManager;

  const [reservations, setReservations] = useState([]);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      if (isWaiter) {
        const res = await tablesAPI.getMyTables();
        const myTables = res.data || [];
        setTables(myTables);
        setIsDeliveryWaiter(myTables.length === 0);
      } else {
        const res = await tablesAPI.getAll();
        setTables(res.data || []);
        setIsDeliveryWaiter(false);
      }
      try {
        const rRes = await reservationsAPI.getAll('?status=confirmed');
        setReservations(rRes.data || []);
      } catch { setReservations([]); }
    } catch { setTables([]); }
    finally { if (!silent) setLoading(false); }
  }, [isWaiter]);

  useEffect(() => { load(); }, [load]);
  useAutoRefresh(load, 20000);

  // Load waiters list for the "Add Table" form
  useEffect(() => {
    if (canAddTable) {
      usersAPI.getAll('?role=waiter').then(r => setWaiters(r.data || [])).catch(() => setWaiters([]));
    }
  }, [canAddTable]);

  const flash = (text, type = 'success') => { setMsg({ text, type }); setTimeout(() => setMsg({ text: '', type: '' }), 3000); };

  const handleStatusChange = async (tableId, newStatus) => {
    setUpdating(tableId);
    try {
      await tablesAPI.setStatus(tableId, newStatus);
      setTables(prev => prev.map(t => t._id === tableId ? { ...t, status: newStatus } : t));
      flash(`Table updated to ${newStatus}`);
    } catch (err) { flash(err.message, 'error'); }
    finally { setUpdating(null); }
  };

  // Only tables that are free right now can be picked from the label dropdown
  const availableTables = useMemo(
    () => [...tables].filter(t => t.status === 'available').sort((a, b) => a.table_number - b.table_number),
    [tables]
  );

  // The add form starts on an available table (pick → QR) and can switch to "new"
  const blankAddForm = { mode: 'existing', table_id: '', label: '', capacity: 4, type: 'regular', waiter_id: '' };

  const formFromTable = (t) => ({
    mode: 'existing',
    table_id: t?._id || '',
    label: t?.label || '',
    capacity: t?.capacity || 4,
    type: t?.type || 'regular',
    waiter_id: t?.waiter_id?._id || '',
  });

  const openAddTable = () => {
    const first = availableTables[0];
    setAddForm(first ? formFromTable(first) : { ...blankAddForm, mode: 'new' });
    setShowAddTable(true);
  };

  const selectedAddTable = addForm.mode === 'existing'
    ? availableTables.find(t => t._id === addForm.table_id) || null
    : null;

  // Creates a brand-new table (only used in "new" mode)
  const createTable = async () => {
    if (!addForm.label.trim()) { flash('Table label is required', 'error'); return null; }
    setAddingTable(true);
    try {
      const res = await tablesAPI.create({
        label: addForm.label.trim(),
        capacity: parseInt(addForm.capacity) || 4,
        type: addForm.type,
        waiter_id: addForm.waiter_id || undefined,
      });
      setShowAddTable(false);
      setAddForm({ ...blankAddForm, mode: 'new' });
      load();
      return res.data || null;
    } catch (err) {
      flash(err.message || 'Failed to add table', 'error');
      return null;
    } finally { setAddingTable(false); }
  };

  const handleAddTable = async (e) => {
    e.preventDefault();
    if (addForm.mode === 'existing') return; // nothing to create — use Generate QR
    const created = await createTable();
    if (created) flash(`Table "${created.label}" added successfully!`);
  };

  // Existing table → save the details shown, then show its QR. New label → create it, then show its QR.
  const handleAddAndGenerateQR = async () => {
    if (addForm.mode === 'existing') {
      if (!selectedAddTable) { flash('Pick an available table first', 'error'); return; }
      setAddingTable(true);
      try {
        const res = await tablesAPI.update(selectedAddTable._id, {
          capacity: parseInt(addForm.capacity) || selectedAddTable.capacity,
          type: addForm.type,
          waiter_id: addForm.waiter_id || '',
        });
        setShowAddTable(false);
        load();
        setQrTable(res.data || selectedAddTable);
      } catch (err) {
        flash(err.message || 'Could not generate the QR', 'error');
      } finally { setAddingTable(false); }
      return;
    }
    const created = await createTable();
    if (!created) return;
    flash(`Table "${created.label}" added — QR ready`);
    setQrTable(created);
  };

  // Edit an existing table (label, capacity, type, waiter)
  const openEdit = (t) => {
    setEditTable(t);
    setEditForm({
      label: t.label || String(t.table_number || ''),
      capacity: t.capacity || 4,
      type: t.type || 'regular',
      waiter_id: t.waiter_id?._id || t.waiter_id || '',
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editTable) return;
    if (!editForm.label.trim()) { flash('Table label is required', 'error'); return; }
    setSavingEdit(true);
    try {
      await tablesAPI.update(editTable._id, {
        label: editForm.label.trim(),
        capacity: parseInt(editForm.capacity) || 4,
        type: editForm.type,
        waiter_id: editForm.waiter_id || '',
      });
      setEditTable(null);
      load();
      flash('Table updated');
    } catch (err) {
      flash(err.message || 'Failed to update table', 'error');
    } finally { setSavingEdit(false); }
  };

  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const tableConfig = {
    available: {
      label: 'Available',
      shortLabel: 'Free',
      accentBar: 'bg-emerald-500',
      badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      dot: 'bg-emerald-500',
      ring: 'ring-emerald-500/35 border-emerald-400',
      kpiIconBg: 'bg-emerald-50 text-emerald-600 border-emerald-200',
      activeBtn: 'bg-emerald-600 text-white border-emerald-600 shadow-sm shadow-emerald-600/20 admin-on-solid',
    },
    occupied: {
      label: 'Occupied',
      shortLabel: 'Busy',
      accentBar: 'bg-rose-500',
      badge: 'bg-rose-50 text-rose-700 border-rose-200',
      dot: 'bg-rose-500',
      ring: 'ring-rose-500/35 border-rose-400',
      kpiIconBg: 'bg-rose-50 text-rose-600 border-rose-200',
      activeBtn: 'bg-rose-600 text-white border-rose-600 shadow-sm shadow-rose-600/20 admin-on-solid',
    },
    reserved: {
      label: 'Reserved',
      shortLabel: 'Booked',
      accentBar: 'bg-amber-500',
      badge: 'bg-amber-50 text-amber-800 border-amber-200',
      dot: 'bg-amber-500',
      ring: 'ring-amber-500/35 border-amber-400',
      kpiIconBg: 'bg-amber-50 text-amber-600 border-amber-200',
      activeBtn: 'bg-amber-500 text-white border-amber-500 shadow-sm shadow-amber-500/25 admin-on-solid',
    },
    not_available: {
      label: 'Unavailable',
      shortLabel: 'Off',
      accentBar: 'bg-slate-400',
      badge: 'bg-slate-100 text-slate-600 border-slate-200',
      dot: 'bg-slate-400',
      ring: 'ring-slate-400/35 border-slate-400',
      kpiIconBg: 'bg-slate-100 text-slate-600 border-slate-200',
      activeBtn: 'bg-slate-700 text-white border-slate-700 shadow-sm admin-on-solid',
    },
  };

  const allStatuses = ['available', 'occupied', 'reserved', 'not_available'];

  const statusCounts = useMemo(() => {
    const counts = { all: tables.length, available: 0, occupied: 0, reserved: 0, not_available: 0 };
    for (const t of tables) {
      const s = t.status || 'available';
      if (counts[s] !== undefined) counts[s] += 1;
    }
    return counts;
  }, [tables]);

  const totalSeats = useMemo(
    () => tables.reduce((sum, t) => sum + (Number(t.capacity) || 0), 0),
    [tables]
  );

  const freeSeats = useMemo(
    () => tables.filter(t => t.status === 'available').reduce((sum, t) => sum + (Number(t.capacity) || 0), 0),
    [tables]
  );

  const getDisplayLabel = (t) => {
    const lbl = t.label || String(t.table_number || '');
    const n = parseInt(lbl, 10);
    return (!isNaN(n) && String(n) === lbl.trim()) ? `Table ${n}` : (lbl || `T${t.table_number}`);
  };

  const filteredTables = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...tables]
      .sort((a, b) => (a.table_number || 0) - (b.table_number || 0))
      .filter(t => {
        if (statusFilter !== 'all' && (t.status || 'available') !== statusFilter) return false;
        if (typeFilter !== 'all' && (t.type || 'regular').toLowerCase() !== typeFilter) return false;
        if (!q) return true;
        const label = getDisplayLabel(t).toLowerCase();
        const waiter = (t.waiter_id?.name || '').toLowerCase();
        const tableRes = reservations.find(r =>
          String(r.table_assigned) === String(t.table_number) || String(r.table_assigned) === t.label
        );
        const guest = (tableRes?.customer_name || '').toLowerCase();
        return label.includes(q) || waiter.includes(q) || guest.includes(q);
      });
  }, [tables, statusFilter, typeFilter, searchQuery, reservations]);

  if (isDeliveryWaiter) {
    return (
      <div className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 flex items-center justify-center shrink-0 shadow-md shadow-amber-500/25 admin-on-solid">
              <Truck size={24} className="text-white" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">Your Zone: Delivery &amp; Pickup</h2>
              <p className="text-slate-500 text-sm mt-1">You are assigned to manage delivery and pickup orders — no dine-in tables in your zone.</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold self-start sm:self-center">
            <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
            Dispatch Active
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
          {[
            { icon: Truck, label: 'Delivery Orders', desc: 'Manage and dispatch incoming delivery orders to riders', iconBg: 'bg-blue-50 text-blue-600 border-blue-200', bar: 'bg-blue-500' },
            { icon: Package, label: 'Pickup Orders', desc: 'Coordinate takeaway and counter pickup orders', iconBg: 'bg-amber-50 text-amber-600 border-amber-200', bar: 'bg-amber-500' },
            { icon: Activity, label: 'Live Tracking', desc: 'Track active deliveries and rider assignments', iconBg: 'bg-emerald-50 text-emerald-600 border-emerald-200', bar: 'bg-emerald-500' },
          ].map(({ icon: Icon, label, desc, iconBg, bar }) => (
            <div key={label} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-md transition-all">
              <div className={`h-1.5 w-full ${bar}`} />
              <div className="p-5 sm:p-6">
                <div className={`w-11 h-11 rounded-xl border flex items-center justify-center mb-4 ${iconBg}`}>
                  <Icon size={22} />
                </div>
                <h3 className="text-base font-extrabold text-slate-900">{label}</h3>
                <p className="text-slate-500 text-sm mt-1.5 leading-relaxed">{desc}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-[11px] text-slate-400 font-bold uppercase tracking-widest mb-1">Your Waiter ID</p>
            <p className="text-slate-900 font-mono font-bold text-sm">CAP4-{user?._id?.slice(-8).toUpperCase()}</p>
            <p className="text-slate-500 text-xs mt-1">Notifications for delivery and pickup orders are routed to you exclusively.</p>
          </div>
          <span className="px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-600 text-xs font-bold self-start sm:self-center">
            Exclusive Routing
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* ── Crisp White Hero Header Bar ── */}
      <div className="bg-white border border-slate-200/90 rounded-3xl p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 flex items-center justify-center shrink-0 shadow-md shadow-amber-500/25 admin-on-solid">
            <LayoutDashboard size={22} className="text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">Table Status</h2>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-extrabold uppercase tracking-wider">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live Floor
              </span>
            </div>
            <p className="text-slate-500 text-xs sm:text-sm mt-1">
              {isWaiter
                ? `Your zone: ${tables.length} table${tables.length !== 1 ? 's' : ''} · ${totalSeats} total seats`
                : `${tables.length} dining tables · ${freeSeats} of ${totalSeats} seats currently open`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap shrink-0">
          {isWaiter && (
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
              <Shield size={13} />
              <span className="truncate max-w-[200px]">
                {tables.map(t => getDisplayLabel(t)).join(' · ')}
              </span>
            </div>
          )}
          {canAddTable && (
            <button
              type="button"
              onClick={openAddTable}
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white rounded-xl text-xs font-extrabold uppercase tracking-wider shadow-md shadow-amber-500/25 transition-all w-full sm:w-auto admin-on-solid"
            >
              <Plus size={15} /> Add Table
            </button>
          )}
        </div>
      </div>

      {/* ── Interactive KPI Summary Cards (Click to Filter) ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          { key: 'available', title: 'Available', subtitle: `${freeSeats} seats free`, icon: CheckCircle2 },
          { key: 'occupied', title: 'Occupied', subtitle: `${tables.filter(t => t.status === 'occupied').reduce((s, t) => s + (Number(t.capacity) || 0), 0)} seats active`, icon: Utensils },
          { key: 'reserved', title: 'Reserved', subtitle: `${reservations.length} confirmed`, icon: Calendar },
          { key: 'not_available', title: 'Unavailable', subtitle: 'Out of service', icon: AlertCircle },
        ].map(({ key, title, subtitle, icon: Icon }) => {
          const cfg = tableConfig[key];
          const count = statusCounts[key] || 0;
          const selected = statusFilter === key;
          const pct = tables.length ? Math.round((count / tables.length) * 100) : 0;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(prev => prev === key ? 'all' : key)}
              className={`text-left bg-white rounded-2xl border overflow-hidden shadow-sm hover:shadow-md transition-all ${
                selected ? `ring-2 ${cfg.ring}` : 'border-slate-200/90 hover:border-slate-300'
              }`}
            >
              <div className={`h-1 w-full ${cfg.accentBar}`} />
              <div className="p-3.5 sm:p-4">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{title}</span>
                  <div className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${cfg.kpiIconBg}`}>
                    <Icon size={15} />
                  </div>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums">{count}</span>
                  <span className="text-[11px] font-bold text-slate-400">{pct}%</span>
                </div>
                <p className="text-[11px] text-slate-500 font-medium mt-1 truncate">{subtitle}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* ── Responsive Search & Filter Control Bar ── */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-3 sm:p-3.5 shadow-sm flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1 min-w-0">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search table, waiter, or reserved guest..."
            className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-amber-500 rounded-xl pl-10 pr-9 py-2.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 outline-none transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg bg-slate-200/80 hover:bg-slate-300 flex items-center justify-center text-slate-600"
            >
              <X size={12} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide pb-0.5 lg:pb-0">
          {[
            { id: 'all', label: 'All', count: statusCounts.all },
            { id: 'available', label: 'Available', count: statusCounts.available },
            { id: 'occupied', label: 'Occupied', count: statusCounts.occupied },
            { id: 'reserved', label: 'Reserved', count: statusCounts.reserved },
            { id: 'not_available', label: 'Unavailable', count: statusCounts.not_available },
          ].map(tab => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition-all shrink-0 ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900 shadow-sm admin-on-solid'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {tab.id !== 'all' && <span className={`w-2 h-2 rounded-full ${tableConfig[tab.id]?.dot}`} />}
                <span>{tab.label}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-extrabold ${
                  active ? 'bg-white/20 text-white' : 'bg-white text-slate-500 border border-slate-200'
                }`}>
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Filter size={13} className="text-slate-400 hidden sm:block" />
          <select
            value={typeFilter}
            onChange={e => setTypeFilter(e.target.value)}
            aria-label="Filter by table type"
            className="w-full lg:w-auto bg-slate-50 border border-slate-200 focus:bg-white focus:border-amber-500 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 outline-none cursor-pointer"
          >
            <option value="all">All Types</option>
            <option value="regular">Regular</option>
            <option value="vip">VIP</option>
            <option value="outdoor">Outdoor</option>
          </select>
        </div>
      </div>

      <AnimatePresence>{msg.text && <Flash msg={msg} />}</AnimatePresence>

      {/* Table QR modal — opened from the add form or from a table card */}
      <AnimatePresence>
        {qrTable && <TableQRModal table={qrTable} onClose={() => setQrTable(null)} />}
      </AnimatePresence>

      {/* Add Table Modal — Crisp White Light Theme */}
      <AnimatePresence>
        {showAddTable && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
            <motion.div initial={{ scale: 0.94, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.94, opacity: 0, y: 10 }}
              className="bg-white rounded-3xl border border-slate-200 w-full max-w-md shadow-2xl max-h-[90vh] flex flex-col my-auto overflow-hidden">
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
                    <Plus size={18} />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900">Add / Configure Table</h3>
                    <p className="text-[11px] font-medium text-slate-500">Create a table or generate its QR code</p>
                  </div>
                </div>
                <button type="button" onClick={() => setShowAddTable(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-900 transition-all">
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleAddTable} className="flex flex-col min-h-0 overflow-hidden">
                <div className="p-6 pb-3 space-y-4 overflow-y-auto">
                  <div>
                    <label className="text-[11px] text-slate-600 font-bold uppercase tracking-wider mb-1.5 block">Table Label *</label>
                    <select
                      value={addForm.mode === 'existing' ? addForm.table_id : '__new__'}
                      onChange={e => {
                        const v = e.target.value;
                        if (v === '__new__') { setAddForm({ ...blankAddForm, mode: 'new' }); return; }
                        const picked = availableTables.find(t => t._id === v);
                        if (picked) setAddForm(formFromTable(picked));
                      }}
                      className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-amber-500 px-3.5 py-3 rounded-xl outline-none text-slate-900 text-sm font-medium cursor-pointer"
                    >
                      {availableTables.map(t => (
                        <option key={t._id} value={t._id}>
                          {t.label || `Table ${t.table_number}`}{t.capacity ? ` · ${t.capacity} seats` : ''}
                        </option>
                      ))}
                      <option value="__new__">+ New table…</option>
                    </select>
                    {addForm.mode === 'existing' && availableTables.length === 0 && (
                      <p className="text-[11px] text-amber-700 font-semibold mt-1.5">No available tables right now — choose “+ New table…” above.</p>
                    )}
                    {selectedAddTable && (
                      <p className="text-[11px] text-slate-500 mt-1.5">
                        {availableTables.length} available · QR opens{' '}
                        <span className="text-amber-700 font-bold font-mono">/?table={selectedAddTable.table_number}</span>
                      </p>
                    )}
                  </div>

                  {addForm.mode === 'new' && (
                    <div>
                      <label className="text-[11px] text-slate-600 font-bold uppercase tracking-wider mb-1.5 block">New Label *</label>
                      <input
                        type="text" required
                        value={addForm.label}
                        onChange={e => setAddForm(p => ({ ...p, label: e.target.value }))}
                        placeholder="e.g. Table 11, Terrace 1, Lounge A"
                        className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-amber-500 px-3.5 py-3 rounded-xl outline-none text-slate-900 text-sm placeholder:text-slate-400"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] text-slate-600 font-bold uppercase tracking-wider mb-1.5 block">Capacity</label>
                      <input
                        type="number" min="1" max="50"
                        value={addForm.capacity}
                        onChange={e => setAddForm(p => ({ ...p, capacity: e.target.value }))}
                        className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-amber-500 px-3.5 py-3 rounded-xl outline-none text-slate-900 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-600 font-bold uppercase tracking-wider mb-1.5 block">Type</label>
                      <select
                        value={addForm.type}
                        onChange={e => setAddForm(p => ({ ...p, type: e.target.value }))}
                        className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-amber-500 px-3.5 py-3 rounded-xl outline-none text-slate-900 text-sm cursor-pointer"
                      >
                        <option value="regular">Regular</option>
                        <option value="vip">VIP</option>
                        <option value="outdoor">Outdoor</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] text-slate-600 font-bold uppercase tracking-wider mb-1.5 block">Assign Waiter (Optional)</label>
                    <select
                      value={addForm.waiter_id}
                      onChange={e => setAddForm(p => ({ ...p, waiter_id: e.target.value }))}
                      className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-amber-500 px-3.5 py-3 rounded-xl outline-none text-slate-900 text-sm cursor-pointer"
                    >
                      <option value="">— Unassigned —</option>
                      {waiters.map(c => (
                        <option key={c._id} value={c._id}>{c.name} ({c.email})</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Pinned Footer Actions */}
                <div className="px-6 py-4 space-y-2.5 border-t border-slate-100 bg-slate-50/70 shrink-0">
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    {addForm.mode === 'existing' ? (
                      <>Pick an available table, then tap <span className="text-amber-700 font-bold">Generate QR</span> to view or print its menu code.</>
                    ) : (
                      <><span className="text-amber-700 font-bold">Add Table</span> saves it · <span className="text-amber-700 font-bold">Generate QR</span> saves and opens its code.</>
                    )}
                  </p>
                  <div className={addForm.mode === 'existing' ? 'grid grid-cols-2 gap-2.5' : 'grid grid-cols-3 gap-2'}>
                    <button type="button" onClick={() => setShowAddTable(false)}
                      className="py-2.5 px-2 bg-white border border-slate-200 rounded-xl text-[11px] font-bold text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-all whitespace-nowrap">
                      Cancel
                    </button>
                    {addForm.mode === 'new' && (
                      <button type="submit" disabled={addingTable}
                        className="py-2.5 px-2 bg-amber-50 border border-amber-300 text-amber-800 hover:bg-amber-100 rounded-xl text-[11px] font-extrabold transition-all flex items-center justify-center whitespace-nowrap disabled:opacity-50">
                        {addingTable ? <Loader size={13} className="animate-spin" /> : 'Add Table'}
                      </button>
                    )}
                    <button type="button" onClick={handleAddAndGenerateQR} disabled={addingTable}
                      className="py-2.5 px-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white rounded-xl text-[11px] font-extrabold transition-all flex items-center justify-center whitespace-nowrap shadow-md shadow-amber-500/20 disabled:opacity-50 admin-on-solid">
                      {addingTable ? <Loader size={13} className="animate-spin" /> : 'Generate QR'}
                    </button>
                  </div>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Edit Table Modal — Crisp White Light Theme */}
      <AnimatePresence>
        {editTable && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
            <motion.div initial={{ scale: 0.94, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.94, opacity: 0, y: 10 }}
              className="bg-white rounded-3xl border border-slate-200 w-full max-w-md shadow-2xl max-h-[90vh] flex flex-col my-auto overflow-hidden">
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
                    <Edit2 size={16} />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900">Edit Table</h3>
                    <p className="text-[11px] font-medium text-slate-500">Update seating, zone, or assigned waiter</p>
                  </div>
                </div>
                <button type="button" onClick={() => setEditTable(null)}
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-900 transition-all">
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleSaveEdit} className="flex flex-col min-h-0 overflow-hidden">
                <div className="p-6 pb-3 space-y-4 overflow-y-auto">
                  <div>
                    <label className="text-[11px] text-slate-600 font-bold uppercase tracking-wider mb-1.5 block">Table Label *</label>
                    <input
                      type="text" required
                      value={editForm.label}
                      onChange={e => setEditForm(p => ({ ...p, label: e.target.value }))}
                      placeholder="e.g. Table 10, Terrace 1, Lounge A"
                      className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-amber-500 px-3.5 py-3 rounded-xl outline-none text-slate-900 text-sm placeholder:text-slate-400"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] text-slate-600 font-bold uppercase tracking-wider mb-1.5 block">Capacity</label>
                      <input
                        type="number" min="1" max="50"
                        value={editForm.capacity}
                        onChange={e => setEditForm(p => ({ ...p, capacity: e.target.value }))}
                        className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-amber-500 px-3.5 py-3 rounded-xl outline-none text-slate-900 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-600 font-bold uppercase tracking-wider mb-1.5 block">Type</label>
                      <select
                        value={editForm.type}
                        onChange={e => setEditForm(p => ({ ...p, type: e.target.value }))}
                        className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-amber-500 px-3.5 py-3 rounded-xl outline-none text-slate-900 text-sm cursor-pointer"
                      >
                        <option value="regular">Regular</option>
                        <option value="vip">VIP</option>
                        <option value="outdoor">Outdoor</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-600 font-bold uppercase tracking-wider mb-1.5 block">Assign Waiter (Optional)</label>
                    <select
                      value={editForm.waiter_id}
                      onChange={e => setEditForm(p => ({ ...p, waiter_id: e.target.value }))}
                      className="w-full bg-slate-50 border border-slate-200 focus:bg-white focus:border-amber-500 px-3.5 py-3 rounded-xl outline-none text-slate-900 text-sm cursor-pointer"
                    >
                      <option value="">— Unassigned —</option>
                      {waiters.map(c => (
                        <option key={c._id} value={c._id}>{c.name} ({c.email})</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/70 shrink-0">
                  <div className="grid grid-cols-3 gap-2">
                    <button type="button" onClick={() => setEditTable(null)}
                      className="py-2.5 px-2 bg-white border border-slate-200 rounded-xl text-[11px] font-bold text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-all whitespace-nowrap">
                      Cancel
                    </button>
                    <button type="button" onClick={() => { setQrTable(editTable); setEditTable(null); }}
                      className="py-2.5 px-2 bg-amber-50 border border-amber-300 text-amber-800 hover:bg-amber-100 rounded-xl text-[11px] font-extrabold transition-all flex items-center justify-center gap-1 whitespace-nowrap">
                      <QrCode size={13} /> Show QR
                    </button>
                    <button type="submit" disabled={savingEdit}
                      className="py-2.5 px-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white rounded-xl text-[11px] font-extrabold transition-all flex items-center justify-center whitespace-nowrap shadow-md shadow-amber-500/20 disabled:opacity-50 admin-on-solid">
                      {savingEdit ? <Loader size={13} className="animate-spin" /> : 'Save'}
                    </button>
                  </div>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Responsive Pure White Table Floor Grid ── */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 bg-white rounded-3xl border border-slate-200 shadow-sm gap-3">
          <Loader size={28} className="animate-spin text-amber-500" />
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Loading dining floor…</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
          {filteredTables.map(t => {
            const cfg = tableConfig[t.status] || tableConfig.available;
            const isUpdating = updating === t._id;
            const tableRes = reservations.find(r =>
              String(r.table_assigned) === String(t.table_number) ||
              String(r.table_assigned) === t.label
            );
            const displayName = getDisplayLabel(t);

            return (
              <div
                key={t._id}
                className="admin-card admin-card-hover rounded-2xl overflow-hidden flex flex-col relative"
              >
                {/* Top Status Color Bar */}
                <div key={t.status} className={`h-1.5 w-full micro-fade-in ${cfg.accentBar}`} />

                <div className="p-4 sm:p-5 flex-1 flex flex-col gap-3.5">
                  {/* Card Header: Name + Capacity + QR & Edit Actions */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-lg font-extrabold text-slate-900 truncate leading-tight">
                          {displayName}
                        </h3>
                        {t.type === 'vip' && (
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase bg-amber-100 text-amber-800 border border-amber-200">
                            VIP
                          </span>
                        )}
                        {t.type === 'outdoor' && (
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase bg-teal-50 text-teal-700 border border-teal-200">
                            Outdoor
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 mt-1 text-xs text-slate-500 font-medium">
                        {t.capacity && (
                          <span className="inline-flex items-center gap-1">
                            <Users size={12} className="text-slate-400" /> {t.capacity} seats
                          </span>
                        )}
                        {isUpdating && (
                          <span className="inline-flex items-center gap-1 text-amber-600 font-bold text-[11px]">
                            <Loader size={12} className="animate-spin" /> Saving…
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <TableQRThumb table={t} onOpen={() => setQrTable(t)} />
                      <button
                        type="button"
                        onClick={() => openEdit(t)}
                        title="Edit table"
                        className="w-9 h-9 rounded-xl bg-slate-50 border border-slate-200 hover:bg-amber-50 hover:border-amber-300 text-slate-500 hover:text-amber-700 flex items-center justify-center transition-all"
                      >
                        <Edit2 size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Status Pill & Assigned Waiter Row */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span key={t.status} className={`micro-status-pop inline-flex items-center gap-1.5 text-[11px] font-extrabold px-2.5 py-1 rounded-full border ${cfg.badge}`}>
                      <span className={`micro-table-dot w-2 h-2 rounded-full ${cfg.dot} ${isUpdating ? 'is-changing' : ''} ${t.status === 'available' || t.status === 'occupied' ? 'animate-pulse' : ''}`} />
                      {cfg.label}
                    </span>

                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-slate-50 border border-slate-200/80 text-slate-600 max-w-[140px] truncate">
                      <UserCheck size={12} className={t.waiter_id ? 'text-amber-600 shrink-0' : 'text-slate-400 shrink-0'} />
                      <span className="truncate">{t.waiter_id?.name || 'Unassigned'}</span>
                    </span>
                  </div>

                  {/* Confirmed Reservation Callout */}
                  {tableRes && (
                    <div className="bg-amber-50/90 border border-amber-200 rounded-xl p-3 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-amber-800 uppercase tracking-wider">
                          <Calendar size={11} /> Reserved
                        </span>
                        <span className="text-[10px] font-bold text-amber-700 bg-white px-2 py-0.5 rounded-full border border-amber-200">
                          {tableRes.guests} guests
                        </span>
                      </div>
                      <p className="text-xs text-slate-900 font-bold truncate">{tableRes.customer_name}</p>
                      <p className="text-[11px] text-amber-800/80 font-medium inline-flex items-center gap-1">
                        <Clock size={11} />
                        {tableRes.date ? new Date(tableRes.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : ''}
                        {tableRes.time ? ` · ${tableRes.time}` : ''}
                      </p>
                    </div>
                  )}

                  {/* Quick One-Tap Status Switcher (Responsive 2x2 Grid) */}
                  <div className="mt-auto pt-3 border-t border-slate-100">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">Quick Status</p>
                    <div className="grid grid-cols-2 gap-1.5">
                      {allStatuses.map(s => {
                        const sCfg = tableConfig[s];
                        const isCurrent = t.status === s;
                        return (
                          <button
                            key={s}
                            type="button"
                            disabled={isUpdating || isCurrent}
                            onClick={() => handleStatusChange(t._id, s)}
                            className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-[11px] font-bold transition-all disabled:cursor-default ${
                              isCurrent
                                ? sCfg.activeBtn
                                : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-white hover:border-slate-300 hover:text-slate-900'
                            }`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${isCurrent ? 'bg-white' : sCfg.dot}`} />
                            <span className="truncate">{sCfg.shortLabel}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          {filteredTables.length === 0 && (
            <div className="col-span-full py-16 px-6 text-center bg-white rounded-3xl border border-dashed border-slate-300">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto mb-3 text-slate-400">
                <LayoutDashboard size={26} />
              </div>
              <p className="font-extrabold text-sm text-slate-800">
                {tables.length === 0 ? 'No tables configured yet' : 'No tables match your current filters'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {tables.length === 0
                  ? 'Add your first dining table to start tracking live floor status and QR ordering.'
                  : 'Try clearing the search query or switching status and type filters.'}
              </p>
              {tables.length === 0 && canAddTable ? (
                <button
                  type="button"
                  onClick={openAddTable}
                  className="mt-4 px-5 py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-xl text-xs font-extrabold uppercase tracking-wider hover:from-amber-600 hover:to-orange-600 shadow-md shadow-amber-500/20 transition-all admin-on-solid"
                >
                  Add First Table
                </button>
              ) : tables.length > 0 ? (
                <button
                  type="button"
                  onClick={() => { setStatusFilter('all'); setTypeFilter('all'); setSearchQuery(''); }}
                  className="mt-4 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all"
                >
                  Reset Filters
                </button>
              ) : null}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ─── RESERVATIONS ─────────────────────────────────────────────────────────────
const ReservationsPanel = () => {
  const { user } = useAuth();
  const [reservations, setReservations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [filterStatus, setFilterStatus] = useState('all');
  const [refreshing, setRefreshing] = useState(false);
  const [resDelConfirm, setResDelConfirm] = useState(null);
  const [allTables, setAllTables] = useState([]); // for dropdown
  const RESERVATION_TIMES = ['11:00 AM','11:30 AM','12:00 PM','12:30 PM','1:00 PM','1:30 PM','2:00 PM','2:30 PM','3:00 PM','7:00 PM','7:30 PM','8:00 PM','8:30 PM','9:00 PM','9:30 PM'];
  const [form, setForm] = useState({ customer_name: '', email: '', phone: '', guests: 2, date: '', time: '', notes: '', table_assigned: '' });
  const [msg, setMsg] = useState({ text: '', type: '' });
  const sf = f => e => setForm(p => ({ ...p, [f]: e.target.value }));

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try { const res = await reservationsAPI.getAll(); setReservations(res.data || []); }
    catch { setReservations([]); }
    finally { if (!silent) setLoading(false); }
  }, []);

  // Load real tables list for dropdown
  useEffect(() => {
    tablesAPI.getAll()
      .then(r => setAllTables(r.data || []))
      .catch(() => setAllTables([]));
  }, []);

  // Format a table label to always show "Table N" format
  const getTableLabel = (t) => {
    if (!t) return '';
    const lbl = t.label || String(t.table_number || '');
    const n = parseInt(lbl);
    return (!isNaN(n) && String(n) === lbl.trim()) ? `Table ${n}` : lbl;
  };

  useEffect(() => { load(); }, []);
  useAutoRefresh(load, 30000);

  const refresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  const flash = (text, type = 'success') => { setMsg({ text, type }); setTimeout(() => setMsg({ text: '', type: '' }), 3000); };

  // Ensure table label always shows "Table 1" format, not bare "1"
  const fmtTable = (t) => {
    if (!t) return null;
    const s = String(t).trim();
    const n = parseInt(s);
    return (!isNaN(n) && String(n) === s) ? `Table ${n}` : s;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await reservationsAPI.create({
        customer_name: form.customer_name,
        email: form.email,
        phone: form.phone,
        guests: Number(form.guests),
        date: form.date ? new Date(form.date).toISOString() : undefined,
        time: form.time,
        notes: form.notes,
        table_assigned: form.table_assigned,
      });
      flash('Reservation created successfully');
      setShowForm(false);
      setForm({ customer_name: '', email: '', phone: '', guests: 2, date: '', time: '', notes: '', table_assigned: '' });
      load();
    } catch (err) { flash(err.message, 'error'); }
  };

  const [confirmingId, setConfirmingId] = useState(null);
  const [quotationMsg, setQuotationMsg] = useState('');
  const [tableAssign,  setTableAssign]  = useState('');
  const [tableConflicts, setTableConflicts] = useState([]); // conflicts from API
  const [checkingConflict, setCheckingConflict] = useState(false);

  // ── Check conflicts whenever table or confirmingId changes ───────────────
  useEffect(() => {
    if (!confirmingId || !tableAssign.trim()) { setTableConflicts([]); return; }
    const reservation = reservations.find(r => r._id === confirmingId);
    if (!reservation?.date || !reservation?.time) return;
    let cancelled = false;
    setCheckingConflict(true);
    reservationsAPI.checkConflict(tableAssign.trim(), reservation.date, reservation.time, confirmingId)
      .then(r => { if (!cancelled) setTableConflicts(r.conflicts || []); })
      .catch(() => { if (!cancelled) setTableConflicts([]); })
      .finally(() => { if (!cancelled) setCheckingConflict(false); });
    return () => { cancelled = true; };
  }, [tableAssign, confirmingId, reservations]);

  const updateStatus = async (id, status) => {
    try {
      await reservationsAPI.patch(id, { status });
      flash(`Reservation ${status}${status === 'cancelled' ? ' — sorry email sent' : ''}`);
      load();
    } catch (err) { flash(err.message, 'error'); }
  };

  const handleConfirm = async (id) => {
    try {
      const body = {};
      if (quotationMsg.trim()) body.quotation_message = quotationMsg.trim();
      if (tableAssign.trim())  body.table_assigned    = tableAssign.trim();
      await reservationsAPI.confirm(id, body);
      flash('Reservation confirmed — confirmation email sent!');
      setConfirmingId(null); setQuotationMsg(''); setTableAssign('');
      load();
    } catch (err) { flash(err?.message || 'Failed to confirm', 'error'); }
  };

  const markComplete = async (id) => {
    try { await reservationsAPI.patch(id, { status: 'completed' }); flash('Marked as completed'); load(); }
    catch (err) { flash(err.message, 'error'); }
  };

  // One map drives both the count tiles and the row pill, so a status can never
  // drift between the filter and the list. Both sites are plain JSX, so the
  // badge is a token-backed .gl-badge modifier.
  const RES_STATUS = {
    pending:   { label: 'Pending',   badge: 'gl-badge--warning', ink: '#b45309', soft: 'var(--gl-warning-soft)', line: 'rgba(217, 119, 6, 0.26)' },
    confirmed: { label: 'Confirmed', badge: 'gl-badge--success', ink: '#15803d', soft: 'var(--gl-success-soft)', line: 'rgba(22, 163, 74, 0.24)' },
    completed: { label: 'Completed', badge: 'gl-badge--neutral', ink: 'var(--gl-ink-muted)', soft: 'var(--gl-surface-sunken)', line: 'var(--gl-line)' },
    cancelled: { label: 'Cancelled', badge: 'gl-badge--error',   ink: '#b91c1c', soft: 'var(--gl-error-soft)', line: 'rgba(220, 38, 38, 0.24)' },
  };
  const RES_STATUS_KEYS = ['pending', 'confirmed', 'completed', 'cancelled'];

  const counts = { pending: 0, confirmed: 0, completed: 0, cancelled: 0 };
  reservations.forEach(r => { if (counts[r.status] !== undefined) counts[r.status]++; });
  const filtered = filterStatus === 'all' ? reservations : reservations.filter(r => r.status === filterStatus);

  return (
    <div className="space-y-5">
      <div className="gl-section-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="gl-eyebrow">Front of house</span>
          <h2 className="gl-h2" style={{ marginTop: 2 }}>Reservations</h2>
          <p className="gl-muted">
            {reservations.length} total · {counts.pending} awaiting confirmation
          </p>
        </div>
        <div className="gl-row" style={{ gap: 8 }}>
          <button onClick={refresh} disabled={refreshing} className="gl-btn gl-btn-secondary gl-btn-sm">
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} /> Refresh
          </button>
          <button onClick={() => setShowForm(s => !s)} className="gl-btn gl-btn-primary gl-btn-sm">
            <Plus size={14} /> {showForm ? 'Close form' : 'New reservation'}
          </button>
        </div>
      </div>

      <AnimatePresence>{msg.text && <Flash msg={msg} />}</AnimatePresence>

      {/* Count tiles double as the status filter */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 md:gap-3">
        {RES_STATUS_KEYS.map(s => {
          const meta = RES_STATUS[s];
          const active = filterStatus === s;
          return (
            <button key={s} type="button" onClick={() => setFilterStatus(active ? 'all' : s)}
              aria-pressed={active}
              className="text-center transition-all"
              style={{
                padding: '14px 10px',
                cursor: 'pointer',
                borderRadius: 'var(--gl-r-md)',
                border: `1px solid ${active ? meta.line : 'var(--gl-line)'}`,
                background: active ? meta.soft : 'var(--gl-surface)',
                boxShadow: active ? 'var(--gl-shadow-2)' : 'var(--gl-shadow-1)',
              }}>
              <p style={{ fontSize: 24, fontWeight: 800, lineHeight: 1, color: meta.ink, fontVariantNumeric: 'tabular-nums' }}>{counts[s]}</p>
              <p className="gl-eyebrow" style={{ marginTop: 5, color: meta.ink }}>{meta.label}</p>
            </button>
          );
        })}
      </div>

      {/* New Reservation Form */}
      <AnimatePresence>
        {showForm && (
          <motion.div initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }}
            className="gl-panel" style={{ padding: 20 }}>
            <div className="gl-panel-head">
              <div>
                <p className="gl-eyebrow">New booking</p>
                <h3 className="gl-h3" style={{ marginTop: 2 }}>Reservation details</h3>
              </div>
            </div>
            <form onSubmit={handleSubmit} className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="gl-field">
                <label className="gl-label" htmlFor="res-name">Full name *</label>
                <div style={{ position: 'relative' }}>
                  <User size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--gl-ink-faint)', pointerEvents: 'none' }} />
                  <input id="res-name" required value={form.customer_name} onChange={sf('customer_name')} placeholder="Customer name"
                    className="gl-input" style={{ paddingLeft: 34 }} />
                </div>
              </div>
              <div className="gl-field">
                <label className="gl-label" htmlFor="res-email">Email</label>
                <div style={{ position: 'relative' }}>
                  <Mail size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--gl-ink-faint)', pointerEvents: 'none' }} />
                  <input id="res-email" type="email" value={form.email} onChange={sf('email')} placeholder="customer@email.com"
                    className="gl-input" style={{ paddingLeft: 34 }} />
                </div>
              </div>
              <div className="gl-field">
                <label className="gl-label" htmlFor="res-phone">Phone</label>
                <div style={{ position: 'relative' }}>
                  <Phone size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--gl-ink-faint)', pointerEvents: 'none' }} />
                  <input id="res-phone" type="tel" value={form.phone} onChange={sf('phone')} placeholder="+91 98765 43210"
                    className="gl-input" style={{ paddingLeft: 34 }} />
                </div>
              </div>
              <div className="gl-field">
                <label className="gl-label" htmlFor="res-date">Date *</label>
                <input id="res-date" type="date" required value={form.date} onChange={sf('date')} min={new Date().toISOString().split('T')[0]}
                  className="gl-input" />
              </div>
              <div className="gl-field">
                <label className="gl-label" htmlFor="res-time">Time *</label>
                <select id="res-time" required value={form.time} onChange={sf('time')} className="gl-select">
                  <option value="">Select time</option>
                  {RESERVATION_TIMES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div className="gl-field">
                <label className="gl-label" htmlFor="res-guests">Guests *</label>
                <select id="res-guests" required value={form.guests} onChange={sf('guests')} className="gl-select">
                  {[1,2,3,4,5,6,7,8,9,10,12,15,20].map(n => <option key={n} value={n}>{n} {n === 1 ? 'Guest' : 'Guests'}</option>)}
                </select>
              </div>
              <div className="gl-field">
                <label className="gl-label" htmlFor="res-table">Assign table (optional)</label>
                <select id="res-table" value={form.table_assigned} onChange={sf('table_assigned')} className="gl-select">
                  <option value="">— No table yet —</option>
                  {allTables.map(t => {
                    const lbl = getTableLabel(t);
                    return (
                      <option key={t._id} value={lbl}>
                        {lbl}{t.capacity ? ` (${t.capacity} seats)` : ''}{t.type === 'vip' ? ' ⭐ VIP' : ''}
                        {t.status !== 'available' ? ` [${t.status}]` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="gl-field md:col-span-2">
                <label className="gl-label" htmlFor="res-notes">Special requests</label>
                <textarea id="res-notes" value={form.notes} onChange={sf('notes')} rows={2}
                  placeholder="Dietary preferences, special occasions, seating preference…"
                  className="gl-textarea" style={{ minHeight: 76 }} />
              </div>
              <div className="md:col-span-full gl-row" style={{ gap: 10 }}>
                <button type="submit" className="gl-btn gl-btn-primary">Save reservation</button>
                <button type="button" onClick={() => setShowForm(false)} className="gl-btn gl-btn-ghost">Cancel</button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map(i => <div key={i} className="gl-skeleton" style={{ height: 78, borderRadius: 'var(--gl-r-md)' }} />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="gl-empty">
          <Calendar size={30} style={{ color: 'var(--gl-ink-faint)' }} />
          <p className="gl-empty__title">
            No {filterStatus !== 'all' ? RES_STATUS[filterStatus].label.toLowerCase() : ''} reservations
          </p>
          <p className="gl-muted">New bookings appear here as soon as a guest reserves a table.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(r => {
            const meta = RES_STATUS[r.status] || RES_STATUS.completed;
            return (
              <div key={r._id} className="gl-card" style={{ padding: 0, overflow: 'hidden' }}>
                <div className="gl-row" style={{ padding: '14px 18px', gap: 12 }}>
                  <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                    <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{r.customer_name}</p>
                    <p className="gl-muted" style={{ fontSize: 12, marginTop: 2 }}>
                      {r.phone || '—'} · {r.guests} {Number(r.guests) === 1 ? 'guest' : 'guests'}
                      {fmtTable(r.table_assigned) ? ` · ${fmtTable(r.table_assigned)}` : ''}
                    </p>
                    {r.email && <p className="gl-mono" style={{ fontSize: 11, marginTop: 2 }}>{r.email}</p>}
                  </div>
                  <div className="gl-row" style={{ gap: 10 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--gl-ink-muted)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                      {r.date ? new Date(r.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}{r.time ? ` · ${r.time}` : ''}
                    </span>
                    <span className={`gl-badge ${meta.badge}`} style={{ textTransform: 'uppercase' }}>{meta.label}</span>
                  </div>
                  <div className="gl-row" style={{ gap: 6 }}>
                    {r.status === 'pending' && (
                      <button onClick={() => setConfirmingId(confirmingId === r._id ? null : r._id)}
                        aria-expanded={confirmingId === r._id}
                        className="gl-btn gl-btn-sm" style={{ background: 'var(--gl-success-soft)', color: '#15803d', borderColor: 'rgba(22, 163, 74, 0.26)' }}>
                        Confirm &amp; email
                      </button>
                    )}
                    {r.status === 'confirmed' && (
                      <button onClick={() => markComplete(r._id)}
                        className="gl-btn gl-btn-sm" style={{ background: 'var(--gl-info-soft)', color: '#1d4ed8', borderColor: 'rgba(37, 99, 235, 0.24)' }}>
                        Mark complete
                      </button>
                    )}
                    {r.status !== 'cancelled' && r.status !== 'completed' && (
                      <button onClick={() => setResDelConfirm({ id: r._id, name: r.customer_name, action: 'cancel' })}
                        className="gl-btn gl-btn-sm gl-btn-ghost" style={{ color: '#b91c1c' }}>
                        Cancel booking
                      </button>
                    )}
                  </div>
                </div>
                {confirmingId === r._id && (
                  <div style={{ borderTop: '1px solid var(--gl-line)', background: 'var(--gl-surface-subtle)', padding: '16px 18px' }}>
                    <p className="gl-eyebrow">Confirm &amp; send email</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" style={{ marginTop: 10 }}>
                      <div className="gl-field">
                        <label className="gl-label" htmlFor={`res-ctable-${r._id}`}>Assign table</label>
                        <select id={`res-ctable-${r._id}`} value={tableAssign} onChange={e => setTableAssign(e.target.value)}
                          className={`gl-select${tableConflicts.length > 0 ? ' is-invalid' : ''}`}>
                          <option value="">— Select a table —</option>
                          {allTables.map(t => {
                            const lbl = getTableLabel(t);
                            return (
                              <option key={t._id} value={lbl}>
                                {lbl}{t.capacity ? ` (${t.capacity} seats)` : ''}{t.type === 'vip' ? ' ⭐ VIP' : ''}
                                {t.status !== 'available' ? ` [${t.status}]` : ' ✓ Available'}
                              </option>
                            );
                          })}
                        </select>
                        {checkingConflict && <p className="gl-help">Checking availability…</p>}
                        {!checkingConflict && tableConflicts.length > 0 && (
                          <div style={{ marginTop: 8, background: 'var(--gl-error-soft)', border: '1px solid rgba(220, 38, 38, 0.24)', borderRadius: 'var(--gl-r-sm)', padding: '10px 12px' }}>
                            <p style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#b91c1c' }}>
                              Table conflict — within 30 minutes
                            </p>
                            {tableConflicts.map(con => (
                              <p key={con._id} style={{ fontSize: 11, color: '#b91c1c', marginTop: 4 }}>
                                {con.customer_name} is booked at <strong>{con.time}</strong> ({con.status})
                              </p>
                            ))}
                            <p style={{ fontSize: 11, color: 'var(--gl-ink-muted)', marginTop: 4 }}>
                              Choose a different table, or a time at least 30 minutes apart.
                            </p>
                          </div>
                        )}
                        {!checkingConflict && tableAssign.trim() && tableConflicts.length === 0 && (
                          <p className="gl-help" style={{ color: '#15803d', fontWeight: 700 }}>Table available at this time</p>
                        )}
                      </div>
                      <div className="gl-field">
                        <label className="gl-label" htmlFor={`res-cmsg-${r._id}`}>Message to customer (optional)</label>
                        <textarea id={`res-cmsg-${r._id}`} value={quotationMsg} onChange={e => setQuotationMsg(e.target.value)} rows={2}
                          placeholder="Add a personal note for the confirmation email…"
                          className="gl-textarea" style={{ minHeight: 76 }} />
                      </div>
                    </div>
                    <div className="gl-row" style={{ gap: 8, marginTop: 12 }}>
                      <button onClick={() => handleConfirm(r._id)} disabled={tableConflicts.length > 0 || checkingConflict}
                        className="gl-btn gl-btn-primary gl-btn-sm">
                        {checkingConflict ? 'Checking…' : 'Confirm & send email'}
                      </button>
                      <button onClick={() => { setConfirmingId(null); setQuotationMsg(''); setTableAssign(''); setTableConflicts([]); }}
                        className="gl-btn gl-btn-ghost gl-btn-sm">Cancel</button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      <ConfirmDialog
        open={!!resDelConfirm}
        title="Cancel Reservation?"
        message={resDelConfirm?.name ? `Are you sure you want to cancel ${resDelConfirm.name}'s reservation?` : 'Are you sure you want to cancel this reservation?'}
        confirmText="Yes, Cancel It"
        cancelText="Keep Reservation"
        onCancel={() => setResDelConfirm(null)}
        onConfirm={() => { updateStatus(resDelConfirm.id, 'cancelled'); setResDelConfirm(null); }}
      />
    </div>
  );
};

// ─── FEEDBACK BOX ─────────────────────────────────────────────────────────────
const FeedbackBox = ({ userRole = 'owner' }) => {
  const { user } = useAuth();
  const [feedback, setFeedback] = useState([]);
  const [replyingTo, setReplyingTo] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [replySending, setReplySending] = useState(false);
  const [replyMsg, setReplyMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState(userRole === 'manager' ? 'unread' : 'all');
  const [fbDelConfirm, setFbDelConfirm] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  // Local map: feedbackId → 'owner'|'manager' — persists replied_by when backend doesn't return it
  const [localReplyBy, setLocalReplyBy] = useState({});
  // Date filter: 'all' | 'today' | 'custom'
  const [dateFilter, setDateFilter] = useState('all');
  const [selectedDate, setSelectedDate] = useState('');
  const refresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try { const res = await feedbackAPI.getAll(); setFeedback(res.data || []); }
    catch { setFeedback([]); }
    finally { if (!silent) setLoading(false); }
  }, []);

  useEffect(() => { load(); }, []);
  useAutoRefresh(load, 30000);

  const markRead = async (id) => { await feedbackAPI.markRead(id); load(); };
  const markAllRead = async () => { await feedbackAPI.markAllRead(); load(); };

  const handleReply = async (id) => {
    if (!replyText.trim()) return;
    setReplySending(true);
    try {
      await feedbackAPI.reply(id, replyText, userRole);
      // Store who replied locally — backend may not return replied_by field
      setLocalReplyBy(prev => ({ ...prev, [id]: userRole }));
      setReplyMsg('Reply sent via email ✓');
      setReplyingTo(null); setReplyText('');
      setTimeout(() => setReplyMsg(''), 4000);
      load();
    } catch(e) { setReplyMsg('Failed: '+(e.message||'Error')); setTimeout(()=>setReplyMsg(''),4000); }
    finally { setReplySending(false); }
  };

  const handleDeleteFeedback = async (id) => {
    setFbDelConfirm(null);
    try { await feedbackAPI.delete?.(id) || await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000/api'}/feedback/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${localStorage.getItem('bb_token')}` } }); load(); }
    catch {}
  };

  // Use _role_is_read: backend attaches role-aware read state to each doc
  const unread = feedback.filter(f => !f._role_is_read).length;

  // Category filter values that map to backend stored values
  const CATEGORY_FILTERS = ['general', 'food', 'service', 'ambience', 'delivery'];

  // Status/category filter using role-aware field
  const isCategoryFilter = CATEGORY_FILTERS.includes(filter);
  const statusFiltered = (() => {
    if (filter === 'all')    return feedback;
    if (filter === 'unread') return feedback.filter(f => !f._role_is_read);
    if (isCategoryFilter)    return feedback.filter(f => (f.category || 'general') === filter);
    // Manager legacy: show unread or unreplied
    if (userRole === 'manager') return feedback.filter(f => !f._role_is_read || !f._role_replied_at);
    return feedback;
  })();

  // Date filter on top of status filter
  const todayStr = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD local
  const filtered = statusFiltered.filter(f => {
    if (dateFilter === 'all') return true;
    const fDate = new Date(f.created_at).toLocaleDateString('en-CA');
    if (dateFilter === 'today') return fDate === todayStr;
    if (dateFilter === 'custom' && selectedDate) return fDate === selectedDate;
    return true;
  });

  // Group by date
  const grouped = filtered.reduce((acc, f) => {
    const key = new Date(f.created_at).toLocaleDateString('en-CA');
    if (!acc[key]) acc[key] = [];
    acc[key].push(f);
    return acc;
  }, {});
  const sortedDates = Object.keys(grouped).sort((a, b) => b.localeCompare(a));

  const formatGroupDate = (dateStr) => {
    const d = new Date(dateStr + 'T00:00:00');
    const today = new Date(); today.setHours(0,0,0,0);
    const yesterday = new Date(today); yesterday.setDate(today.getDate()-1);
    if (d.getTime() === today.getTime()) return 'Today';
    if (d.getTime() === yesterday.getTime()) return 'Yesterday';
    return d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  };

  // Rating ink is a hex because the stars are plain text coloured inline.
  const starInk = (n) => n >= 4 ? '#15803d' : n >= 3 ? '#b45309' : '#b91c1c';

  // Reply label — backend provides _role_label based on caller's role
  const getReplyLabel = (f) => {
    if (f._role_label === 'Manager Reply') {
      return { label: 'Manager reply', ink: '#1d4ed8', soft: 'var(--gl-info-soft)', line: 'rgba(37, 99, 235, 0.24)' };
    }
    return { label: 'Owner reply', ink: '#15803d', soft: 'var(--gl-success-soft)', line: 'rgba(22, 163, 74, 0.24)' };
  };

  return (
    <div className="space-y-4">
      <div className="gl-section-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="gl-eyebrow">Guest voice</span>
          <div className="gl-row" style={{ gap: 8, marginTop: 2 }}>
            <h2 className="gl-h2">Feedback box</h2>
            {unread > 0 && <span className="gl-badge gl-badge--error">{unread} unread</span>}
            <span className={`gl-badge ${userRole === 'owner' ? 'gl-badge--warning' : 'gl-badge--info'}`}>
              {userRole === 'owner' ? 'Owner view' : 'Manager view'}
            </span>
          </div>
          <p className="gl-muted" style={{ marginTop: 2 }}>
            {feedback.length} total · {unread} unread · {userRole === 'owner' ? 'all feedback visible' : 'unread and pending only'}
          </p>
        </div>
        <div className="gl-row" style={{ gap: 8 }}>
          {unread > 0 && (
            <button onClick={markAllRead} className="gl-btn gl-btn-primary gl-btn-sm">Mark all read</button>
          )}
          <button onClick={refresh} disabled={refreshing} className="gl-btn gl-btn-secondary gl-btn-sm">
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      {/* One labelled row per filter — status and category share the same
          `filter` state, so grouping them stops the two reading as one control. */}
      <div className="gl-panel" style={{ padding: 16 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="gl-row" style={{ gap: 6 }}>
            <span className="gl-eyebrow" style={{ minWidth: 58 }}>Status</span>
            {['all', 'unread'].map(f => (
              <button key={f} onClick={() => setFilter(f)}
                className={`gl-chip gl-chip--interactive ${filter === f ? 'is-active' : ''}`}
                style={{ textTransform: 'capitalize' }}>{f}</button>
            ))}
          </div>
          <div className="gl-row" style={{ gap: 6 }}>
            <span className="gl-eyebrow" style={{ minWidth: 58 }}>Category</span>
            {[
              { val: 'all',      label: 'All' },
              { val: 'general',  label: 'General' },
              { val: 'food',     label: 'Food' },
              { val: 'service',  label: 'Service' },
              { val: 'ambience', label: 'Ambience' },
              { val: 'delivery', label: 'Delivery' },
            ].map(({ val, label }) => (
              <button key={val} onClick={() => setFilter(val)}
                className={`gl-chip gl-chip--interactive ${filter === val ? 'is-active' : ''}`}>{label}</button>
            ))}
          </div>
          <div className="gl-row" style={{ gap: 6 }}>
            <span className="gl-eyebrow" style={{ minWidth: 58 }}>Date</span>
            {[['all', 'All dates'], ['today', 'Today'], ['custom', 'Pick a date']].map(([val, lbl]) => (
              <button key={val} onClick={() => setDateFilter(val)}
                className={`gl-chip gl-chip--interactive ${dateFilter === val ? 'is-active' : ''}`}>{lbl}</button>
            ))}
            {dateFilter === 'custom' && (
              <input type="date" aria-label="Filter feedback by date" value={selectedDate}
                onChange={e => setSelectedDate(e.target.value)} max={todayStr}
                className="gl-input" style={{ width: 160 }} />
            )}
            {dateFilter !== 'all' && (
              <button onClick={() => { setDateFilter('all'); setSelectedDate(''); }}
                className="gl-btn gl-btn-ghost gl-btn-sm" style={{ marginLeft: 'auto' }}>
                {dateFilter === 'today'
                  ? 'Showing today'
                  : selectedDate
                    ? `Showing ${new Date(selectedDate + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`
                    : 'Select a date'}
                <X size={12} />
              </button>
            )}
          </div>
        </div>
      </div>

      {replyMsg && (
        <div className="gl-row" style={{ gap: 8, padding: '10px 14px', borderRadius: 'var(--gl-r-sm)', background: 'var(--gl-accent-soft)', border: '1px solid var(--gl-accent-line)' }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--gl-accent-hover)' }}>{replyMsg}</span>
        </div>
      )}
      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map(i => <div key={i} className="gl-skeleton" style={{ height: 132, borderRadius: 'var(--gl-r-md)' }} />)}
        </div>
      ) : sortedDates.length === 0 ? (
        <div className="gl-empty">
          <MessageSquare size={30} style={{ color: 'var(--gl-ink-faint)' }} />
          <p className="gl-empty__title">No feedback found</p>
          <p className="gl-muted">Try a different status, category or date filter.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {sortedDates.map(dateKey => (
            <div key={dateKey}>
              {/* Date group header */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                <span className="gl-eyebrow">{formatGroupDate(dateKey)}</span>
                <span className="gl-muted" style={{ fontSize: 11 }}>
                  · {grouped[dateKey].length} {grouped[dateKey].length === 1 ? 'review' : 'reviews'}
                </span>
                <div style={{ flex: 1, height: 1, background: 'var(--gl-line)' }} />
              </div>
              <div className="space-y-3">
                {grouped[dateKey].map(f => {
                  const replyMeta = getReplyLabel(f);
                  const author = f.customer_name || f.customer_id?.name || 'Anonymous';
                  const email = f.customer_email || f.customer_id?.email;
                  return (
                    <div key={f._id} className="gl-card"
                      style={{ padding: 16, borderColor: f._role_is_read ? 'var(--gl-line)' : 'var(--gl-accent-line)' }}>
                      <div className="gl-row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div className="gl-row" style={{ gap: 10, flex: '1 1 auto' }}>
                          <span style={{ width: 36, height: 36, borderRadius: 'var(--gl-r-pill)', background: 'var(--gl-surface-sunken)', color: 'var(--gl-ink-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            <User size={16} />
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{author}</p>
                            <p className="gl-muted" style={{ fontSize: 11, marginTop: 1, textTransform: 'capitalize' }}>
                              {f.category || 'general'} · {new Date(f.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                            </p>
                          </div>
                        </div>
                        <div className="gl-row" style={{ gap: 8 }}>
                          <span style={{ fontSize: 15, fontWeight: 800, letterSpacing: 1, color: starInk(f.rating) }}>
                            {'★'.repeat(f.rating)}{'☆'.repeat(5 - f.rating)}
                          </span>
                          {!f._role_is_read && (
                            <button onClick={() => markRead(f._id)}
                              className="gl-btn gl-btn-sm" style={{ background: 'var(--gl-accent-soft)', color: 'var(--gl-accent-hover)', borderColor: 'var(--gl-accent-line)' }}>
                              Mark read
                            </button>
                          )}
                          {userRole === 'owner' && (
                            <button onClick={() => setFbDelConfirm(f._id)} aria-label="Delete feedback"
                              className="gl-btn gl-btn-sm gl-btn-ghost" style={{ color: '#b91c1c', padding: '0 10px' }}>
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </div>
                      {(f.mobile_number || email) && (
                        <div className="gl-row" style={{ gap: 12, marginTop: 10 }}>
                          {f.mobile_number && (
                            <span className="gl-mono" style={{ fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                              <Phone size={10} />{f.mobile_number}
                            </span>
                          )}
                          {email && (
                            <span className="gl-mono" style={{ fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 5, minWidth: 0, overflowWrap: 'anywhere' }}>
                              <Mail size={10} />{email}
                            </span>
                          )}
                        </div>
                      )}
                      {f.message && (
                        <p style={{ marginTop: 10, padding: '10px 12px', fontSize: 13, lineHeight: 1.6, color: 'var(--gl-ink)', background: 'var(--gl-surface-subtle)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-sm)' }}>
                          {f.message}
                        </p>
                      )}
                      {f.suggestion && (
                        <div style={{ marginTop: 8, padding: '10px 12px', background: 'var(--gl-accent-soft)', border: '1px solid var(--gl-accent-line)', borderRadius: 'var(--gl-r-sm)' }}>
                          <p className="gl-eyebrow">Suggestion</p>
                          <p style={{ marginTop: 3, fontSize: 13, lineHeight: 1.6, color: 'var(--gl-ink)' }}>{f.suggestion}</p>
                        </div>
                      )}
                      {/* Reply display — shows Manager Reply or Owner Reply based on who replied */}
                      {f._role_reply && (
                        <div style={{ marginTop: 8, padding: '10px 12px', background: replyMeta.soft, border: `1px solid ${replyMeta.line}`, borderRadius: 'var(--gl-r-sm)' }}>
                          <p style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: replyMeta.ink }}>
                            <Mail size={9} /> {replyMeta.label} {f._role_reply_sent ? '· sent' : '· draft'}
                          </p>
                          <p style={{ marginTop: 3, fontSize: 12, lineHeight: 1.6, color: 'var(--gl-ink)' }}>{f._role_reply}</p>
                        </div>
                      )}
                      {/* Reply composer */}
                      {email && (
                        <div style={{ marginTop: 10 }}>
                          {replyingTo === f._id ? (
                            <div style={{ padding: 12, background: 'var(--gl-surface-subtle)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-sm)' }}>
                              <p className="gl-muted" style={{ fontSize: 11, marginBottom: 6 }}>
                                Replying as <strong style={{ color: userRole === 'manager' ? '#1d4ed8' : '#b45309' }}>{userRole === 'manager' ? 'Manager' : 'Owner'}</strong> → {email}
                              </p>
                              <textarea rows={3} value={replyText} onChange={e => setReplyText(e.target.value)} autoFocus
                                aria-label="Reply message"
                                placeholder="Type your reply — it will be emailed to the customer…"
                                className="gl-textarea" />
                              <div className="gl-row" style={{ gap: 8, marginTop: 8 }}>
                                <button onClick={() => handleReply(f._id)} disabled={replySending || !replyText.trim()}
                                  className="gl-btn gl-btn-primary gl-btn-sm">
                                  <Mail size={11} /> {replySending ? 'Sending…' : 'Send reply'}
                                </button>
                                <button onClick={() => { setReplyingTo(null); setReplyText(''); }}
                                  className="gl-btn gl-btn-ghost gl-btn-sm">Cancel</button>
                              </div>
                            </div>
                          ) : (
                            <button onClick={() => { setReplyingTo(f._id); setReplyText(f._role_reply || ''); }}
                              className="gl-btn gl-btn-sm" style={{ background: 'var(--gl-info-soft)', color: '#1d4ed8', borderColor: 'rgba(37, 99, 235, 0.24)' }}>
                              <Mail size={10} /> {f._role_reply ? 'Edit reply' : 'Reply via email'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
      <ConfirmDialog
        open={!!fbDelConfirm}
        title="Delete Feedback?"
        message="Are you sure you want to permanently delete this customer feedback?"
        confirmText="Delete"
        onCancel={() => setFbDelConfirm(null)}
        onConfirm={() => handleDeleteFeedback(fbDelConfirm)}
      />
    </div>
  );
};

// ─── ANNOUNCEMENTS ────────────────────────────────────────────────────────────
const AnnouncementsPanel = ({ isAdmin }) => {
  const { user } = useAuth();
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [announcementTab, setAnnouncementTab] = useState('customer'); // 'customer' | 'staff'
  const [menuItems, setMenuItems] = useState([]);
  const [form, setForm] = useState({
    title: '', message: '', priority: 'normal',
    target_roles: ['customer'],
    is_scheduled: false, scheduled_date: '',
    is_festival: false, festival_name: '',
    has_offer: false, offer_scope: 'all', offer_discount: '', offer_item_ids: [],
    is_staff_only: false,
  });
  const [msg, setMsg] = useState({ text: '', type: '' });
  const sf = f => e => setForm(p => ({ ...p, [f]: e.target.value }));
  const sb = f => e => setForm(p => ({ ...p, [f]: e.target.checked }));

  useEffect(() => {
    menuAPI.getAll().then(r => setMenuItems(r.data || [])).catch(() => {});
  }, []);

  const toggleOfferItem = (id) => {
    setForm(p => ({
      ...p,
      offer_item_ids: p.offer_item_ids.includes(id)
        ? p.offer_item_ids.filter(i => i !== id)
        : [...p.offer_item_ids, id],
    }));
  };

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = isAdmin ? await announcementsAPI.getAllAdmin() : await announcementsAPI.getAll();
      setAnnouncements(res.data || []);
    } catch { setAnnouncements([]); }
    finally { if (!silent) setLoading(false); }
  }, [isAdmin]);

  useEffect(() => { load(); }, []);
  useAutoRefresh(load, 30000);

  const flash = (text, type = 'success') => { setMsg({ text, type }); setTimeout(() => setMsg({ text: '', type: '' }), 3000); };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      // Staff-only targets all staff roles; customer targets customers
      const target_roles = form.is_staff_only
        ? ['owner', 'manager', 'waiter', 'chef']
        : ['customer'];
      const payload = {
        ...form,
        target_roles,
        scheduled_date: form.is_scheduled && form.scheduled_date ? new Date(form.scheduled_date).toISOString() : null,
        offer_items: form.has_offer && form.offer_scope === 'selected' ? form.offer_item_ids : form.has_offer ? ['ALL'] : [],
      };
      await announcementsAPI.create(payload);
      flash(form.is_scheduled ? 'Announcement scheduled!' : 'Announcement posted!');
      setShowForm(false);
      setForm({ title: '', message: '', priority: 'normal', target_roles: ['customer'], is_scheduled: false, scheduled_date: '', is_festival: false, festival_name: '', has_offer: false, offer_scope: 'all', offer_discount: '', offer_item_ids: [], is_staff_only: false });
      load();
    } catch (err) { flash(err.message, 'error'); }
  };

  const [annDelConfirm, setAnnDelConfirm] = useState(null); // { id, title }
  const handleDeleteClick = (a) => setAnnDelConfirm({ id: a._id, title: a.title });
  const handleDelete = async (id) => {
    setAnnDelConfirm(null);
    try { await announcementsAPI.delete(id); load(); }
    catch (err) { flash(err.message, 'error'); }
  };

  // One map drives the priority pill and the card's left accent bar, so the two
  // can never disagree about what "urgent" looks like.
  const PRIORITY = {
    low:    { label: 'Low',    ink: 'var(--gl-ink-muted)', soft: 'var(--gl-surface-sunken)', line: 'var(--gl-line)' },
    normal: { label: 'Normal', ink: '#1d4ed8', soft: 'var(--gl-info-soft)',    line: 'rgba(37, 99, 235, 0.24)' },
    high:   { label: 'High',   ink: '#b45309', soft: 'var(--gl-warning-soft)', line: 'rgba(217, 119, 6, 0.26)' },
    urgent: { label: 'Urgent', ink: '#b91c1c', soft: 'var(--gl-error-soft)',   line: 'rgba(220, 38, 38, 0.24)' },
  };

  // Split announcements: staff vs customer
  const STAFF_ROLES = ['owner','manager','waiter','chef'];
  const isStaffAnnouncement = (a) => a.target_roles?.some(r => STAFF_ROLES.includes(r)) && !a.target_roles?.includes('customer');
  const customerAnnouncements = announcements.filter(a => !isStaffAnnouncement(a));
  const staffAnnouncements    = announcements.filter(a => isStaffAnnouncement(a));
  const visibleAnnouncements  = announcementTab === 'staff' ? staffAnnouncements : customerAnnouncements;

  return (
    <div className="space-y-5">
      <div className="gl-section-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="gl-eyebrow">Team · communication</span>
          <h2 className="gl-h2" style={{ marginTop: 2 }}>Announcements</h2>
          <p className="gl-muted">Post now, or schedule for festivals and events</p>
        </div>
        {isAdmin && (
          <button onClick={() => setShowForm(s => !s)} className="gl-btn gl-btn-primary gl-btn-sm">
            <Plus size={14} /> {showForm ? 'Close form' : 'Post announcement'}
          </button>
        )}
      </div>

      <AnimatePresence>{msg.text && <Flash msg={msg} />}</AnimatePresence>

      {/* Audience switch — counts live in the chip so the split is readable at a glance */}
      <div className="gl-row" style={{ gap: 6 }}>
        <span className="gl-eyebrow" style={{ minWidth: 64 }}>Audience</span>
        {[
          { key: 'customer', label: 'Customer', count: customerAnnouncements.length },
          { key: 'staff',    label: 'Staff only', count: staffAnnouncements.length },
        ].map(({ key, label, count }) => (
          <button key={key} onClick={() => setAnnouncementTab(key)}
            aria-pressed={announcementTab === key}
            className={`gl-chip gl-chip--interactive ${announcementTab === key ? 'is-active' : ''}`}>
            {label} · {count}
          </button>
        ))}
      </div>

      <AnimatePresence>
        {showForm && isAdmin && (
          <motion.div initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }}
            className="gl-panel">
            <div className="gl-panel-head">
              <div>
                <span className="gl-eyebrow">Compose</span>
                <h3 className="gl-h3">New announcement</h3>
              </div>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Staff-only toggle */}
              <label className="gl-card gl-card--flat gl-row" htmlFor="ann-staff-only"
                style={{ padding: 14, gap: 10, cursor: 'pointer', background: 'var(--gl-surface-subtle)' }}>
                <input id="ann-staff-only" type="checkbox" checked={form.is_staff_only} onChange={sb('is_staff_only')}
                  style={{ width: 16, height: 16, accentColor: 'var(--gl-accent)' }} />
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>Staff only</span>
                <span className="gl-muted" style={{ fontSize: 12 }}>
                  {form.is_staff_only ? 'Visible to owner, manager, waiter and chef' : 'Shown to customers'}
                </span>
              </label>
              <div className="gl-field">
                <label className="gl-label" htmlFor="ann-title">Title *</label>
                <input id="ann-title" required value={form.title} onChange={sf('title')} className="gl-input" />
              </div>
              <div className="gl-field">
                <label className="gl-label" htmlFor="ann-message">Message *</label>
                <textarea id="ann-message" required value={form.message} onChange={sf('message')} rows={3} className="gl-textarea" />
              </div>
              <div className="gl-field">
                <span className="gl-label">Priority</span>
                <div className="gl-row" style={{ gap: 6 }}>
                  {['low', 'normal', 'high', 'urgent'].map(p => (
                    <button key={p} type="button" onClick={() => setForm(prev => ({ ...prev, priority: p }))}
                      aria-pressed={form.priority === p}
                      className={`gl-chip gl-chip--interactive ${form.priority === p ? 'is-active' : ''}`}
                      style={{ textTransform: 'capitalize' }}>{p}</button>
                  ))}
                </div>
              </div>
              {/* Festival toggle */}
              <div className="gl-card gl-card--flat" style={{ padding: 14, background: 'var(--gl-surface-subtle)' }}>
                <label className="gl-row" htmlFor="ann-festival" style={{ gap: 10, cursor: 'pointer' }}>
                  <input id="ann-festival" type="checkbox" checked={form.is_festival} onChange={sb('is_festival')}
                    style={{ width: 16, height: 16, accentColor: 'var(--gl-accent)' }} />
                  <span className="gl-row" style={{ gap: 6, fontSize: 13, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>
                    <Star size={13} /> Festival offer
                  </span>
                </label>
                {form.is_festival && (
                  <div className="gl-field" style={{ marginTop: 10 }}>
                    <label className="gl-label" htmlFor="ann-festival-name">Festival name</label>
                    <input id="ann-festival-name" type="text" placeholder="e.g. Christmas Special"
                      value={form.festival_name} onChange={sf('festival_name')} className="gl-input" />
                  </div>
                )}
              </div>
              {/* Offer toggle — customer announcements only */}
              {!form.is_staff_only && (
                <div className="gl-card gl-card--flat" style={{ padding: 14, background: 'var(--gl-surface-subtle)' }}>
                  <label className="gl-row" htmlFor="ann-offer" style={{ gap: 10, cursor: 'pointer' }}>
                    <input id="ann-offer" type="checkbox" checked={form.has_offer} onChange={sb('has_offer')}
                      style={{ width: 16, height: 16, accentColor: 'var(--gl-accent)' }} />
                    <span className="gl-row" style={{ gap: 6, fontSize: 13, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>
                      <Star size={13} /> Attach an offer / discount
                    </span>
                  </label>
                  {form.has_offer && (
                    <div style={{ marginTop: 12 }}>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="gl-field">
                          <label className="gl-label" htmlFor="ann-discount">Discount % *</label>
                          <input id="ann-discount" type="number" min="1" max="100" required
                            value={form.offer_discount} onChange={sf('offer_discount')} placeholder="e.g. 20" className="gl-input" />
                        </div>
                        <div className="gl-field">
                          <span className="gl-label">Apply to</span>
                          <div className="gl-row" style={{ gap: 6 }}>
                            {['all', 'selected'].map(s => (
                              <button key={s} type="button" onClick={() => setForm(p => ({ ...p, offer_scope: s, offer_item_ids: [] }))}
                                aria-pressed={form.offer_scope === s}
                                className={`gl-chip gl-chip--interactive ${form.offer_scope === s ? 'is-active' : ''}`}>
                                {s === 'all' ? 'All items' : 'Pick items'}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                      {form.offer_scope === 'selected' && (
                        <div className="gl-field" style={{ marginTop: 12 }}>
                          <span className="gl-label">Menu items · {form.offer_item_ids.length} selected</span>
                          <div style={{ maxHeight: 190, overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 6, padding: 8, background: 'var(--gl-surface)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-sm)' }}>
                            {menuItems.map(item => {
                              const id = item._id || item.id;
                              const picked = form.offer_item_ids.includes(id);
                              return (
                                <button key={id} type="button" onClick={() => toggleOfferItem(id)} aria-pressed={picked}
                                  className={`gl-chip gl-chip--interactive ${picked ? 'is-active' : ''}`}
                                  style={{ justifyContent: 'flex-start', minWidth: 0 }}>
                                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              {/* Schedule toggle */}
              <div className="gl-card gl-card--flat" style={{ padding: 14, background: 'var(--gl-surface-subtle)' }}>
                <label className="gl-row" htmlFor="ann-scheduled" style={{ gap: 10, cursor: 'pointer' }}>
                  <input id="ann-scheduled" type="checkbox" checked={form.is_scheduled} onChange={sb('is_scheduled')}
                    style={{ width: 16, height: 16, accentColor: 'var(--gl-accent)' }} />
                  <span className="gl-row" style={{ gap: 6, fontSize: 13, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>
                    <Calendar size={13} /> Schedule for later
                  </span>
                </label>
                {form.is_scheduled && (
                  <div className="gl-field" style={{ marginTop: 10 }}>
                    <label className="gl-label" htmlFor="ann-schedule-date">Date &amp; time</label>
                    <input id="ann-schedule-date" type="datetime-local" value={form.scheduled_date}
                      onChange={sf('scheduled_date')} required={form.is_scheduled}
                      min={new Date(Date.now() + 60000).toISOString().slice(0, 16)}
                      className="gl-input" style={{ width: 'auto' }} />
                    <p className="gl-help">Visible from this date and time.</p>
                  </div>
                )}
              </div>
              <div className="gl-row" style={{ gap: 8, paddingTop: 4 }}>
                <button type="submit" className="gl-btn gl-btn-primary">
                  {form.is_scheduled ? 'Schedule' : 'Post now'}
                </button>
                <button type="button" onClick={() => setShowForm(false)} className="gl-btn gl-btn-ghost">Cancel</button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map(i => <div key={i} className="gl-skeleton" style={{ height: 92, borderRadius: 'var(--gl-r-md)' }} />)}
        </div>
      ) : (
        <div className="space-y-3">
          {announcementTab === 'staff' && (
            <div className="gl-row" style={{ gap: 8, background: 'var(--gl-surface-subtle)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-sm)', padding: '10px 12px' }}>
              <span className="gl-badge gl-badge--neutral">Staff only</span>
              <span className="gl-muted" style={{ fontSize: 12 }}>Visible to owner, manager, waiter and chef</span>
            </div>
          )}
          {visibleAnnouncements.map(a => {
            const meta = PRIORITY[a.priority] || PRIORITY.normal;
            return (
              <div key={a._id} className="gl-card" style={{ borderLeft: `3px solid ${meta.ink}` }}>
                {/* nowrap on the outer row keeps delete pinned top-right; the badge
                    cluster wraps on its own so a long title never pushes it away. */}
                <div className="gl-row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'nowrap' }}>
                  <div className="gl-row" style={{ gap: 8, flex: '1 1 auto', minWidth: 0 }}>
                    <h4 style={{ fontSize: 15, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{a.title}</h4>
                    <span className="gl-badge" style={{ background: meta.soft, color: meta.ink, borderColor: meta.line, textTransform: 'uppercase' }}>{meta.label}</span>
                    {isStaffAnnouncement(a) && <span className="gl-badge gl-badge--neutral">Staff only</span>}
                    {a.is_festival && (
                      <span className="gl-badge gl-badge--warning">{a.festival_name || 'Festival offer'}</span>
                    )}
                    {a.has_offer && (
                      <span className="gl-badge gl-badge--success">
                        {a.offer_discount}% off · {a.offer_scope === 'all' ? 'All items' : (() => {
                          // offer_items may be { id, name } objects (backend-resolved) or raw IDs
                          const names = (a.offer_items || []).map(item => {
                            if (item?.name) return item.name;
                            return menuItems.find(m => (m._id || m.id) === item)?.name || null;
                          }).filter(Boolean);
                          if (names.length > 0) return names.slice(0, 2).join(', ') + (names.length > 2 ? ` +${names.length - 2}` : '');
                          return `${a.offer_items?.length || 0} item${(a.offer_items?.length || 0) !== 1 ? 's' : ''}`;
                        })()}
                      </span>
                    )}
                    {a.is_scheduled && a.scheduled_date && (
                      <span className="gl-badge gl-badge--info">
                        {new Date(a.scheduled_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} · {new Date(a.scheduled_date).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    )}
                  </div>
                  {isAdmin && (
                    <button onClick={() => handleDeleteClick(a)} aria-label={`Delete ${a.title}`}
                      className="gl-btn gl-btn-sm gl-btn-ghost" style={{ color: '#b91c1c', flexShrink: 0 }}>
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
                <p style={{ fontSize: 13, color: 'var(--gl-ink)', lineHeight: 1.6, marginTop: 8 }}>{a.message}</p>
                {/* Offer detail — prices on the left, the discounted price on the right */}
                {a.has_offer && a.offer_items && a.offer_items.length > 0 && (
                  <div style={{ marginTop: 12, background: 'var(--gl-success-soft)', border: '1px solid rgba(22, 163, 74, 0.24)', borderRadius: 'var(--gl-r-sm)', padding: '10px 12px' }}>
                    <div className="gl-row" style={{ justifyContent: 'space-between', gap: 8 }}>
                      <span className="gl-eyebrow" style={{ color: '#15803d' }}>Offer applies to</span>
                      <span className="gl-badge gl-badge--success">{a.offer_discount}% off</span>
                    </div>
                    {a.offer_items.includes('ALL') ? (
                      <div style={{ marginTop: 8 }}>
                        <p style={{ fontSize: 12, color: 'var(--gl-ink)' }}>All menu items — {a.offer_discount}% off at checkout</p>
                        {menuItems.length > 0 && (
                          <div style={{ marginTop: 8, maxHeight: 132, overflowY: 'auto', display: 'grid', gap: 4 }}>
                            {menuItems.slice(0, 8).map(mi => {
                              const discounted = (mi.price * (1 - a.offer_discount / 100)).toFixed(2);
                              return (
                                <div key={mi._id || mi.id} className="gl-row" style={{ justifyContent: 'space-between', gap: 8, fontSize: 11 }}>
                                  <span style={{ color: 'var(--gl-ink-muted)' }}>{mi.name}</span>
                                  <span className="gl-row" style={{ gap: 6 }}>
                                    <span style={{ color: 'var(--gl-ink-faint)', textDecoration: 'line-through' }}>₹{Number(mi.price || 0).toFixed(2)}</span>
                                    <span style={{ color: '#15803d', fontWeight: 700 }}>₹{discounted}</span>
                                  </span>
                                </div>
                              );
                            })}
                            {menuItems.length > 8 && <p className="gl-muted" style={{ fontSize: 11 }}>+{menuItems.length - 8} more items</p>}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div style={{ marginTop: 8, display: 'grid', gap: 4 }}>
                        {a.offer_items.map((item, idx) => {
                          // Backend resolves offer_items to { id, name }; older rows still carry raw IDs
                          const itemId = item?.id || item;
                          const itemName = item?.name || menuItems.find(m => (m._id || m.id) === itemId)?.name || null;
                          const mi = menuItems.find(m => (m._id || m.id) === itemId);
                          const discounted = mi ? (mi.price * (1 - a.offer_discount / 100)).toFixed(2) : null;
                          return (
                            <div key={itemId || idx} className="gl-row"
                              style={{ justifyContent: 'space-between', gap: 8, fontSize: 11, background: 'var(--gl-surface)', border: '1px solid rgba(22, 163, 74, 0.18)', borderRadius: 'var(--gl-r-xs)', padding: '5px 8px' }}>
                              <span style={{ fontWeight: 700, color: itemName ? 'var(--gl-ink-strong)' : 'var(--gl-ink-faint)', fontStyle: itemName ? 'normal' : 'italic' }}>
                                {itemName || 'Unknown item'}
                              </span>
                              <span className="gl-row" style={{ gap: 6 }}>
                                {mi && <span style={{ color: 'var(--gl-ink-faint)', textDecoration: 'line-through' }}>₹{Number(mi.price || 0).toFixed(2)}</span>}
                                <span style={{ color: '#15803d', fontWeight: 700 }}>{discounted ? `₹${discounted}` : `${a.offer_discount}% off`}</span>
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
                <p className="gl-muted" style={{ fontSize: 11, marginTop: 10 }}>
                  By {a.created_by?.name || 'Admin'} · {new Date(a.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                </p>
              </div>
            );
          })}
          {visibleAnnouncements.length === 0 && (
            <div className="gl-empty">
              <Megaphone size={30} style={{ color: 'var(--gl-ink-faint)' }} />
              <p className="gl-empty__title">No {announcementTab === 'staff' ? 'staff' : 'customer'} announcements</p>
              <p className="gl-muted">{isAdmin ? 'Post one to reach your audience instantly.' : 'New announcements appear here.'}</p>
            </div>
          )}
        </div>
      )}
      <ConfirmDialog
        open={!!annDelConfirm}
        title="Delete Announcement?"
        message={annDelConfirm?.title ? `Are you sure you want to delete "${annDelConfirm.title}"? This cannot be undone.` : 'Are you sure you want to delete this announcement?'}
        confirmText="Delete"
        onCancel={() => setAnnDelConfirm(null)}
        onConfirm={() => handleDelete(annDelConfirm?.id)}
      />
    </div>
  );
};

// ─── SHIFT LOGS ───────────────────────────────────────────────────────────────
const ShiftLogs = ({ user, isAdmin, onViewProfile }) => {
  const [shifts, setShifts] = useState([]);
  const [activeShift, setActiveShift] = useState(null);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState('today');
  const [roleFilter, setRoleFilter] = useState('all');
  const [msg, setMsg] = useState({ text: '', type: '' });
  // Calendar date lives here, not inside a render-time IIFE: a hook reached through
  // `isAdmin && (() => ...)()` changes hook order between roles, which React treats
  // as a crash-level violation.
  const [calDate, setCalDate] = useState('');
  // The day view runs its own query: the period chips scope the roster, but a date
  // picked from the calendar must still resolve when it sits outside that window.
  const [dayView, setDayView] = useState({ date: '', loading: false, rows: [] });

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [shiftsRes, activeRes] = await Promise.all([
        shiftsAPI.getAll(`?period=${period}`),
        shiftsAPI.getMyActive(),
      ]);
      setShifts(shiftsRes.data || []);
      setActiveShift(activeRes.data || null);
    } catch { setShifts([]); }
    finally { if (!silent) setLoading(false); }
  }, [period]);

  useEffect(() => { load(); }, [load]);
  useAutoRefresh(load, 15000);

  useEffect(() => {
    if (!calDate) { setDayView({ date: '', loading: false, rows: [] }); return; }
    let cancelled = false;
    setDayView({ date: calDate, loading: true, rows: [] });
    shiftsAPI.getAll(`?date=${calDate}`)
      .then(res => { if (!cancelled) setDayView({ date: calDate, loading: false, rows: res.data || [] }); })
      .catch(() => { if (!cancelled) setDayView({ date: calDate, loading: false, rows: [] }); });
    return () => { cancelled = true; };
  }, [calDate]);

  const flash = (text, type = 'success') => { setMsg({ text, type }); setTimeout(() => setMsg({ text: '', type: '' }), 3000); };

  const handleCheckIn = async () => {
    try { await shiftsAPI.checkIn(); flash('Checked in successfully!'); load(); }
    catch (err) { flash(err.message, 'error'); }
  };
  const handleCheckOut = async () => {
    if (!activeShift) return;
    try { await shiftsAPI.checkOut(activeShift._id); flash('Checked out!'); load(); }
    catch (err) { flash(err.message, 'error'); }
  };

  const formatDuration = (mins) => {
    if (!mins) return '—';
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  };

  // Filter by role
  const filteredShifts = roleFilter === 'all'
    ? shifts
    : shifts.filter(s => (s.user_id?.role || s.role) === roleFilter);

  // Analytics calculations
  const totalHours = filteredShifts.reduce((a, s) => a + (s.duration_minutes || 0), 0) / 60;
  const avgHours = filteredShifts.length ? totalHours / filteredShifts.length : 0;
  const activeCount = filteredShifts.filter(s => s.status === 'active').length;

  // One role map feeds the filter chips, the roster badge and the calendar rows.
  const ROLE_META = {
    waiter:  { label: 'Waiter',  ink: '#15803d', soft: 'var(--gl-success-soft)', line: 'rgba(22, 163, 74, 0.24)' },
    chef:    { label: 'Chef',    ink: '#c2410c', soft: 'var(--gl-accent-soft)',  line: 'var(--gl-accent-line)' },
    manager: { label: 'Manager', ink: '#1d4ed8', soft: 'var(--gl-info-soft)',    line: 'rgba(37, 99, 235, 0.24)' },
    owner:   { label: 'Owner',   ink: '#7e22ce', soft: '#f3e8ff',                line: 'rgba(126, 34, 206, 0.24)' },
  };
  const roleOf = (s) => s.user_id?.role || s.role;

  // Calendar view: everything on the picked date, grouped by person. Role filter
  // still applies so the day view never contradicts the roster above it.
  const dayRows = dayView.date === calDate ? dayView.rows : [];
  const dayShifts = roleFilter === 'all' ? dayRows : dayRows.filter(s => roleOf(s) === roleFilter);
  const dayLoading = !!calDate && (dayView.loading || dayView.date !== calDate);
  const dayGrouped = {};
  dayShifts.forEach(s => {
    const key = s.user_id?._id || s._id;
    if (!dayGrouped[key]) dayGrouped[key] = { name: s.user_id?.name || '—', role: roleOf(s) || '—', sessions: [] };
    dayGrouped[key].sessions.push(s);
  });

  return (
    <div className="space-y-4">
      {/* ── Header ── */}
      <div className="gl-section-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="gl-eyebrow">Team · attendance</span>
          <h2 className="gl-h2" style={{ marginTop: 2 }}>Shift logs</h2>
          <p className="gl-muted">
            {filteredShifts.length} {filteredShifts.length === 1 ? 'session' : 'sessions'} in the selected period · {activeCount} on shift now
          </p>
        </div>
        <div className="gl-row" style={{ gap: 8 }}>
          <button onClick={load} className="gl-btn gl-btn-secondary gl-btn-sm">
            <RefreshCw size={13} /> Refresh
          </button>
          <div className="gl-row" style={{ gap: 4 }}>
            {['today', 'weekly', 'monthly', 'yearly'].map(p => (
              <button key={p} onClick={() => setPeriod(p)}
                className={`gl-chip gl-chip--interactive ${period === p ? 'is-active' : ''}`}
                style={{ textTransform: 'capitalize' }}>{p}</button>
            ))}
          </div>
        </div>
      </div>

      <AnimatePresence>{msg.text && <Flash msg={msg} />}</AnimatePresence>

      {/* Personal shift status — Check In button removed, only Check Out when active */}
      {activeShift && (
        <div className="gl-panel" style={{ padding: 16, background: 'var(--gl-success-soft)', borderColor: 'rgba(22, 163, 74, 0.24)' }}>
          <div className="gl-row" style={{ justifyContent: 'space-between', gap: 12 }}>
            <div>
              <p style={{ fontSize: 13, fontWeight: 800, color: '#15803d' }}>Currently on shift</p>
              <p className="gl-muted" style={{ fontSize: 12, marginTop: 2 }}>
                Started {new Date(activeShift.check_in).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
            <button onClick={handleCheckOut} className="gl-btn gl-btn-danger gl-btn-sm">Check out</button>
          </div>
        </div>
      )}

      {/* Analytics cards */}
      <div className="grid grid-cols-3 gap-2 md:gap-4">
        {[
          { label: 'Total hours',   value: totalHours.toFixed(1) + 'h',  icon: Clock,     ink: 'var(--gl-accent-hover)', soft: 'var(--gl-accent-soft)' },
          { label: 'Avg / session', value: avgHours.toFixed(1) + 'h',    icon: BarChart3, ink: 'var(--gl-info)',         soft: 'var(--gl-info-soft)' },
          { label: 'On shift now',  value: activeCount,                  icon: Activity,  ink: '#15803d',                soft: 'var(--gl-success-soft)' },
        ].map(({ label, value, icon: Icon, ink, soft }) => (
          <div key={label} className="gl-kpi" style={{ minWidth: 0 }}>
            <div className="gl-row" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'nowrap' }}>
              <span className="gl-kpi__label" style={{ minWidth: 0 }}>{label}</span>
              {/* Icon chips eat the label's width in a 3-up grid on phones */}
              <span className="hidden sm:flex" style={{ width: 26, height: 26, borderRadius: 'var(--gl-r-xs)', background: soft, color: ink, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon size={14} />
              </span>
            </div>
            <span className="gl-kpi__value" style={{ color: ink, fontSize: 24 }}>{value}</span>
          </div>
        ))}
      </div>

      {/* Role filter buttons — only shown to admins; waiter/chef only see their own */}
      {isAdmin && (
        <div className="gl-row" style={{ gap: 6 }}>
          <span className="gl-eyebrow" style={{ minWidth: 44 }}>Filter</span>
          {['all', 'waiter', 'chef', 'manager', 'owner'].map(r => (
            <button key={r} onClick={() => setRoleFilter(r)}
              aria-pressed={roleFilter === r}
              className={`gl-chip gl-chip--interactive ${roleFilter === r ? 'is-active' : ''}`}
              style={{ textTransform: 'capitalize' }}>{r}</button>
          ))}
        </div>
      )}

      {/* Shifts table — a real table so every header belongs to its cells */}
      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2, 3].map(i => <div key={i} className="gl-skeleton" style={{ height: 54, borderRadius: 'var(--gl-r-sm)' }} />)}
        </div>
      ) : filteredShifts.length === 0 ? (
        <div className="gl-empty">
          <UserCheck size={30} style={{ color: 'var(--gl-ink-faint)' }} />
          <p className="gl-empty__title">No shift logs found</p>
          <p className="gl-muted">Sessions recorded during this period will appear here.</p>
        </div>
      ) : (
        <div className="gl-table-wrap">
          <table className="gl-table" style={{ minWidth: 660 }}>
            <thead>
              <tr>
                <th scope="col">Staff</th>
                <th scope="col">Role</th>
                <th scope="col">Check in</th>
                <th scope="col">Check out</th>
                <th scope="col" className="is-num">Duration</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredShifts.map(s => {
                // user_id may be null if user was deleted/re-seeded (broken reference)
                const staffName = s.user_id?.name || null;
                const staffRole = roleOf(s) || '—';
                const displayName = staffName || `(${staffRole})`;
                const canOpenProfile = s.user_id && s.user_id._id;
                const roleMeta = ROLE_META[staffRole];
                const openProfile = () => { if (canOpenProfile && onViewProfile) onViewProfile(s.user_id); };
                return (
                  <tr key={s._id}
                    onClick={openProfile}
                    onKeyDown={e => { if (canOpenProfile && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openProfile(); } }}
                    tabIndex={canOpenProfile ? 0 : undefined}
                    style={{ cursor: canOpenProfile ? 'pointer' : 'default', opacity: canOpenProfile ? 1 : 0.7 }}>
                    <td>
                      <div className="gl-row" style={{ gap: 10, flexWrap: 'nowrap' }}>
                        <span style={{ width: 30, height: 30, borderRadius: 'var(--gl-r-pill)', overflow: 'hidden', border: '1px solid var(--gl-line)', flexShrink: 0 }}>
                          <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${staffName || staffRole || s._id}`} alt="" style={{ width: '100%', height: '100%' }} />
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <p style={{ fontSize: 13, fontWeight: 700, color: staffName ? 'var(--gl-ink-strong)' : 'var(--gl-ink-muted)', fontStyle: staffName ? 'normal' : 'italic' }}>{displayName}</p>
                          <p className="gl-muted" style={{ fontSize: 11 }}>{s.date}</p>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="gl-badge"
                        style={roleMeta ? { background: roleMeta.soft, color: roleMeta.ink, borderColor: roleMeta.line, textTransform: 'capitalize' } : { textTransform: 'capitalize' }}>
                        {staffRole}
                      </span>
                    </td>
                    <td style={{ fontWeight: 600, color: 'var(--gl-ink)', fontVariantNumeric: 'tabular-nums' }}>
                      {s.check_in ? new Date(s.check_in).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—'}
                    </td>
                    <td style={{ fontWeight: 600, color: 'var(--gl-ink)', fontVariantNumeric: 'tabular-nums' }}>
                      {/* Open sessions read as an em dash: the Status column already
                          says Active, so a second pill just repeats itself. */}
                      {s.check_out
                        ? new Date(s.check_out).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
                        : <span style={{ color: 'var(--gl-ink-faint)' }}>—</span>}
                    </td>
                    <td className="is-num" style={{ fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{formatDuration(s.duration_minutes)}</td>
                    <td>
                      <span className={`gl-badge ${s.status === 'active' ? 'gl-badge--success' : 'gl-badge--neutral'}`} style={{ textTransform: 'capitalize' }}>{s.status}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}


      {/* ── Day view — pick a date, see every session that day ── */}
      {isAdmin && (
        <div className="gl-panel">
          <div className="gl-panel-head">
            <div>
              <span className="gl-eyebrow">Day view</span>
              <h3 className="gl-h3">Shift calendar</h3>
            </div>
            <input type="date" value={calDate} onChange={e => setCalDate(e.target.value)}
              aria-label="Shift calendar date"
              className="gl-input" style={{ width: 'auto', minWidth: 158 }} />
          </div>
          {!calDate ? (
            <p className="gl-muted" style={{ textAlign: 'center', padding: '26px 0' }}>
              Pick a date to see every shift logged that day.
            </p>
          ) : dayLoading ? (
            <div className="space-y-2">
              {[0, 1].map(i => <div key={i} className="gl-skeleton" style={{ height: 96, borderRadius: 'var(--gl-r-md)' }} />)}
            </div>
          ) : dayShifts.length === 0 ? (
            <div className="gl-empty" style={{ padding: '26px 16px' }}>
              <Calendar size={26} style={{ color: 'var(--gl-ink-faint)' }} />
              <p className="gl-empty__title">No shifts on this day</p>
              <p className="gl-muted">
                Nothing recorded for {new Date(calDate + 'T12:00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="gl-eyebrow">
                {Object.keys(dayGrouped).length} {Object.keys(dayGrouped).length === 1 ? 'staff member' : 'staff members'} · {dayShifts.length} {dayShifts.length === 1 ? 'session' : 'sessions'} on {new Date(calDate + 'T12:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}
              </p>
              {Object.entries(dayGrouped).map(([personKey, g]) => {
                const roleMeta = ROLE_META[g.role];
                const totalMins = g.sessions.reduce((a, s) => a + (s.duration_minutes || 0), 0);
                return (
                  <div key={personKey} className="gl-card gl-card--flat">
                    <div className="gl-row" style={{ justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
                      <div className="gl-row" style={{ gap: 10, flexWrap: 'nowrap' }}>
                        <span style={{ width: 32, height: 32, borderRadius: 'var(--gl-r-pill)', overflow: 'hidden', border: '1px solid var(--gl-line)', flexShrink: 0 }}>
                          <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${g.name}`} alt="" style={{ width: '100%', height: '100%' }} />
                        </span>
                        <div>
                          <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{g.name}</p>
                          <span className="gl-badge"
                            style={roleMeta
                              ? { background: roleMeta.soft, color: roleMeta.ink, borderColor: roleMeta.line, textTransform: 'capitalize' }
                              : { textTransform: 'capitalize' }}>
                            {g.role}
                          </span>
                        </div>
                      </div>
                      <p className="gl-muted" style={{ fontSize: 11 }}>
                        {g.sessions.length} {g.sessions.length === 1 ? 'session' : 'sessions'}
                      </p>
                    </div>
                    <div style={{ display: 'grid', gap: 6 }}>
                      {g.sessions.map((s, j) => (
                        <div key={s._id || j} className="gl-row"
                          style={{
                            justifyContent: 'space-between', alignItems: 'center', gap: 10,
                            background: j % 2 ? 'var(--gl-surface)' : 'var(--gl-surface-sunken)',
                            border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-sm)', padding: '8px 12px',
                          }}>
                          <div className="gl-row" style={{ gap: 8, flexWrap: 'nowrap', fontSize: 12, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                            <span style={{ color: '#15803d' }}>
                              In {s.check_in ? new Date(s.check_in).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—'}
                            </span>
                            <span style={{ color: 'var(--gl-ink-faint)' }}>→</span>
                            {s.check_out ? (
                              <span style={{ color: '#b91c1c' }}>
                                Out {new Date(s.check_out).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            ) : (
                              <span className="gl-badge gl-badge--success">On shift</span>
                            )}
                          </div>
                          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--gl-ink)', fontVariantNumeric: 'tabular-nums' }}>
                            {formatDuration(s.duration_minutes)}
                          </span>
                        </div>
                      ))}
                    </div>
                    <p className="gl-muted" style={{ fontSize: 11, fontWeight: 700, textAlign: 'right', marginTop: 8 }}>
                      Total {(totalMins / 60).toFixed(1)}h
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

    </div>
  );
};

// Roles the owner can grant to an account created from the sign-in portal
const ACCOUNT_APPROVAL_ROLES = [
  { value: 'customer', label: 'Customer' },
  { value: 'manager', label: 'Manager' },
  { value: 'waiter', label: 'Waiter' },
  { value: 'chef', label: 'Chef' },
  { value: 'delivery', label: 'Rider' },
  { value: 'servant', label: 'Servant' },
  { value: 'helper', label: 'Helper' },
  { value: 'cleaner', label: 'Cleaner' },
  { value: 'security', label: 'Security' },
];

// ─── STAFF MANAGEMENT ─────────────────────────────────────────────────────────
const StaffManagement = ({ currentUserRole, onViewProfile }) => {
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [delConfirm, setDelConfirm] = useState(null);
  const [msg, setMsg] = useState({ text: '', type: '' });
  const [roleFilter, setRoleFilter] = useState('all');
  // Accounts created from the sign-in portal's "Create Account" form waiting for
  // the owner to grant access (owner-only).
  const [pendingAccounts, setPendingAccounts] = useState([]);
  const [pendingRoles, setPendingRoles] = useState({});
  const [pendingBusy, setPendingBusy] = useState('');
  const [mfaBusy, setMfaBusy] = useState('');
  const [allTables, setAllTables] = useState([]);
  const [activeShiftIds, setActiveShiftIds] = useState(new Set()); // user IDs currently on shift
  const [waiterTableMap, setWaiterTableMap] = useState({}); // waiterId → [tableIds]
  const [form, setForm] = useState({
    name: '', email: '', phone: '', password: '', role: 'waiter',
    dob: '', gender: '', address: '', city: '', state: '', pincode: '',
    emergency_contact_name: '', emergency_contact_phone: '',
    joining_date: '', id_proof_type: '', id_proof_number: '',
    salary: '', bank_account: '', ifsc_code: '',
  });
  const [selectedTableIds, setSelectedTableIds] = useState([]); // for waiter assignment
  const sf = f => e => setForm(p => ({ ...p, [f]: e.target.value }));

  const allowedRoles = currentUserRole === 'owner'
    ? ['manager', 'waiter', 'chef', 'delivery', 'servant', 'helper', 'cleaner', 'security']
    : ['waiter', 'chef', 'delivery', 'servant', 'helper', 'cleaner', 'security'];
  const roleTitle = (r) => r === 'delivery' ? 'rider' : r;

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const queries = allowedRoles.map(r => usersAPI.getAll(`?role=${r}`));
      const results = await Promise.all(queries);
      const allStaff = results.flatMap(r => r.data || []);
      setStaff(allStaff);

      // Load all tables + build waiter→tables map
      const tablesRes = await tablesAPI.getAll();
      const tables = tablesRes.data || [];
      setAllTables(tables);
      const map = {};
      for (const t of tables) {
        if (t.waiter_id) {
          const capId = t.waiter_id._id || t.waiter_id;
          if (!map[capId]) map[capId] = [];
          map[capId].push(t._id);
        }
      }
      setWaiterTableMap(map);

      // Fetch currently active shifts to show real-time availability
      try {
        const activeRes = await shiftsAPI.getActive();
        const activeIds = new Set((activeRes.data || []).map(s => String(s.user_id?._id || s.user_id)));
        setActiveShiftIds(activeIds);
      } catch { setActiveShiftIds(new Set()); }
    } catch { setStaff([]); }
    finally { if (!silent) setLoading(false); }
  }, []);

  const loadPending = useCallback(async () => {
    if (currentUserRole !== 'owner') return;
    try {
      const res = await usersAPI.getPending();
      setPendingAccounts(res.data || []);
    } catch { setPendingAccounts([]); }
  }, [currentUserRole]);

  useEffect(() => { load(); }, []);
  useEffect(() => { loadPending(); }, [loadPending]);
  useAutoRefresh(loadPending, 20000);
  const flash = (text, type = 'success') => { setMsg({ text, type }); setTimeout(() => setMsg({ text: '', type: '' }), 3000); };

  // Owner grants (or rejects) access to an account created from the sign-in portal
  const decideAccount = async (u, approved) => {
    setPendingBusy(u._id);
    try {
      const requestedRole = ACCOUNT_APPROVAL_ROLES.some(r => r.value === u.role) ? u.role : 'customer';
      const role = pendingRoles[u._id] || requestedRole;
      const res = await usersAPI.decideApproval(u._id, approved ? { approved: true, role } : { approved: false });
      flash(res?.message || (approved ? `${u.name}'s access granted` : 'Account request rejected'));
      setPendingRoles(p => { const next = { ...p }; delete next[u._id]; return next; });
      await loadPending();
      if (approved) load(true);
    } catch (err) { flash(err.message || 'Could not update the account', 'error'); }
    finally { setPendingBusy(''); }
  };

  // Owner removes a staff member's authenticator app so they can enroll a new
  // device at their next sign-in (two-step login TOTP reset).
  const resetUserMfa = async (u) => {
    if (!window.confirm(`Reset the authenticator app for ${u.name}? They will set up two-step verification again at their next sign-in.`)) return;
    setMfaBusy(u._id);
    try {
      const res = await usersAPI.resetMfa(u._id);
      flash(res?.message || `${u.name}'s authenticator app was reset`);
      load(true);
    } catch (err) { flash(err.message || 'Could not reset the authenticator app', 'error'); }
    finally { setMfaBusy(''); }
  };

  const openAdd = () => {
    setEditTarget(null);
    setSelectedTableIds([]);
    setForm({ name: '', email: '', phone: '', password: '', role: allowedRoles[0], dob: '', gender: '', address: '', city: '', state: '', pincode: '', emergency_contact_name: '', emergency_contact_phone: '', joining_date: '', id_proof_type: '', id_proof_number: '', salary: '', bank_account: '', ifsc_code: '' });
    setShowForm(true);
  };

  const openEdit = (u) => {
    setEditTarget(u);
    // Load current table assignments for this waiter
    const currentTableIds = (waiterTableMap[u._id] || []);
    setSelectedTableIds(currentTableIds);
    setForm({ name: u.name, email: u.email || '', phone: u.phone || '', password: '', role: u.role, dob: u.dob ? u.dob.split('T')[0] : '', gender: u.gender || '', address: u.address || '', city: u.city || '', state: u.state || '', pincode: u.pincode || '', emergency_contact_name: u.emergency_contact_name || '', emergency_contact_phone: u.emergency_contact_phone || '', joining_date: u.joining_date ? u.joining_date.split('T')[0] : '', id_proof_type: u.id_proof_type || '', id_proof_number: u.id_proof_number || '', salary: u.salary || '', bank_account: u.bank_account || '', ifsc_code: u.ifsc_code || '' });
    setShowForm(true);
  };

  const toggleTableSelection = (tableId) => {
    setSelectedTableIds(prev =>
      prev.includes(tableId) ? prev.filter(id => id !== tableId) : [...prev, tableId]
    );
  };

  const [dupEmailAlert, setDupEmailAlert] = useState(null); // { name, role, email }

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Pre-check: if adding (not editing), detect duplicate email in already-loaded staff list
    if (!editTarget && form.email.trim()) {
      const existing = staff.find(u => u.email?.toLowerCase() === form.email.trim().toLowerCase());
      if (existing) {
        setDupEmailAlert({ name: existing.name, role: existing.role, email: existing.email });
        return;
      }
    }

    try {
      const { password, ...rest } = form;
      let savedUser;
      if (editTarget) {
        const res = await usersAPI.update(editTarget._id, rest);
        savedUser = res.data;
        flash('Staff updated successfully');
      } else {
        const res = await usersAPI.create({ ...rest, password });
        savedUser = res.data;
        flash(`${form.role} added successfully`);
      }

      // If role is waiter, handle table assignments
      if (form.role === 'waiter' && savedUser?._id) {
        const waiterId = savedUser._id;

        // 1. Unassign tables currently owned by this waiter that are no longer selected
        const previousTableIds = editTarget ? (waiterTableMap[editTarget._id] || []) : [];
        const toUnassign = previousTableIds.filter(id => !selectedTableIds.includes(id));
        for (const tid of toUnassign) {
          await tablesAPI.assignWaiter(tid, null);
        }

        // 2. Assign newly selected tables to this waiter
        for (const tid of selectedTableIds) {
          await tablesAPI.assignWaiter(tid, waiterId);
        }
      }

      setShowForm(false);
      load();
    } catch (err) {
      // Backend may also detect duplicate email — show popup for that too
      if (err.message?.toLowerCase().includes('email') && err.message?.toLowerCase().includes('exist')) {
        setDupEmailAlert({ name: '(existing staff)', role: 'unknown', email: form.email });
      } else {
        flash(err.message, 'error');
      }
    }
  };

  const toggleActive = async (u) => {
    try {
      await usersAPI.toggleStatus(u._id, !u.is_active, 'Temporarily disabled by manager');
      flash(`${u.name} ${u.is_active ? 'disabled' : 'enabled'}`);
      load();
    } catch (err) { flash(err.message, 'error'); }
  };

  const handleDelete = async (id) => {
    try { await usersAPI.delete(id); flash('Staff removed'); setDelConfirm(null); load(); }
    catch (err) { flash(err.message, 'error'); }
  };

  // One tint per role so the roster can be scanned without reading the label.
  const roleChip = {
    manager:  'bg-blue-50 text-blue-700 border-blue-200',
    waiter:   'bg-emerald-50 text-emerald-700 border-emerald-200',
    chef:     'bg-orange-50 text-orange-700 border-orange-200',
    delivery: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    servant:  'bg-violet-50 text-violet-700 border-violet-200',
    helper:   'bg-pink-50 text-pink-700 border-pink-200',
    cleaner:  'bg-cyan-50 text-cyan-700 border-cyan-200',
    security: 'bg-amber-50 text-amber-800 border-amber-300',
  };
  // Bare text colour for places that only need the ink (e.g. the duplicate-email dialog)
  const roleText = {
    manager: 'text-blue-700', waiter: 'text-emerald-700', chef: 'text-orange-700', delivery: 'text-indigo-700',
    servant: 'text-violet-700', helper: 'text-pink-700', cleaner: 'text-cyan-700',
    security: 'text-amber-800',
  };
  // Shared column-header type so the six roster columns stay in step
  const thStyle = { fontSize: 10, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)' };

  const filteredStaff = roleFilter === 'all' ? staff : staff.filter(u => u.role === roleFilter);

  // Tables available for waiter assignment (show all tables, mark which waiter has them)
  const getTableOwnerName = (tableId) => {
    for (const [capId, tableIds] of Object.entries(waiterTableMap)) {
      if (tableIds.includes(tableId)) {
        const cap = staff.find(s => s._id === capId);
        if (cap && (!editTarget || capId !== editTarget._id)) return cap.name;
      }
    }
    return null;
  };

  return (
    <div className="space-y-4 md:space-y-8">
      <div className="gl-section-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="gl-eyebrow">Team roster</span>
          <h2 className="gl-h2" style={{ marginTop: 2, display: 'flex', alignItems: 'center', gap: 10 }}>
            <Users size={26} style={{ color: 'var(--gl-accent)' }} />Staff Management
          </h2>
          <p className="gl-muted">{currentUserRole === 'owner' ? 'Manage all managers, waiters, chefs & riders' : 'Manage waiters, chefs & riders'}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button onClick={() => { load(); loadPending(); }} className="gl-btn gl-btn-secondary">
            <RefreshCw size={13} /> <span className="hidden sm:inline">Refresh</span>
          </button>
          <button onClick={openAdd} className="gl-btn gl-btn-primary">
            <Plus size={14} /> Add Staff
          </button>
        </div>
      </div>

      <AnimatePresence>{msg.text && <Flash msg={msg} />}</AnimatePresence>

      {/* Account Requests — accounts created from the sign-in portal cannot sign
          in until the owner approves (and optionally picks their role) here. */}
      {currentUserRole === 'owner' && pendingAccounts.length > 0 && (
        <div style={{ background: 'var(--gl-warning-soft)', border: '1px solid rgba(217,119,6,.3)', borderRadius: 'var(--gl-r-lg)', padding: 16 }}>
          <div className="flex items-center gap-2 mb-3 flex-wrap">
            <UserCheck size={16} style={{ color: '#b45309' }} />
            <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: '#92400e' }}>
              Account Requests ({pendingAccounts.length})
            </span>
            <span className="gl-muted ml-auto" style={{ fontSize: 10 }}>Grant access before they can sign in</span>
          </div>
          <div className="space-y-2">
            {pendingAccounts.map(u => (
              <div key={u._id} className="flex flex-wrap items-center gap-3"
                style={{ background: 'var(--gl-surface)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-md)', padding: '10px 12px' }}>
                <div className="min-w-0 flex-1">
                  <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--gl-ink)' }}>{u.name}</p>
                  <p className="truncate" style={{ fontSize: 11, color: 'var(--gl-ink-muted)' }}>{u.email}</p>
                  {u.created_at && (
                    <p style={{ fontSize: 10, color: 'var(--gl-ink-faint)' }}>Requested {new Date(u.created_at).toLocaleString()}</p>
                  )}
                </div>
                <select
                  aria-label={`Role for ${u.name}`}
                  value={pendingRoles[u._id] || (ACCOUNT_APPROVAL_ROLES.some(r => r.value === u.role) ? u.role : 'customer')}
                  onChange={e => setPendingRoles(p => ({ ...p, [u._id]: e.target.value }))}
                  className="gl-select" style={{ width: 130 }}
                  disabled={pendingBusy === u._id}
                >
                  {ACCOUNT_APPROVAL_ROLES.map(r => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
                <div className="flex items-center gap-1.5">
                  <button onClick={() => decideAccount(u, true)} disabled={pendingBusy === u._id}
                    className="gl-btn gl-btn-primary" style={{ padding: '6px 10px' }}>
                    <CheckCircle size={13} /> Approve
                  </button>
                  <button onClick={() => decideAccount(u, false)} disabled={pendingBusy === u._id}
                    className="gl-btn gl-btn-secondary" style={{ padding: '6px 10px', color: '#b91c1c', borderColor: 'rgba(185,28,28,.3)' }}>
                    <XCircle size={13} /> Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Role filter chips */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {['all', ...allowedRoles].map(r => (
          <button key={r} onClick={() => setRoleFilter(r)}
            className={`gl-chip gl-chip--interactive ${roleFilter === r ? 'is-active' : ''}`}>
            {r === 'all' ? 'All' : roleTitle(r)}
            {r !== 'all' && (
              <span style={{ opacity: .65 }}>{staff.filter(u => u.role === r).length}</span>
            )}
          </button>
        ))}
        <span className="gl-muted ml-auto" style={{ fontSize: 10, fontWeight: 700 }}>{filteredStaff.length} shown</span>
      </div>

      {/* Add/Edit Staff Modal */}
      {/* Portalled: the dashboard wrapper animates transform, which would
          otherwise become the containing block for this fixed overlay. */}
      {createPortal(
      <AnimatePresence>
        {showForm && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="gl-modal-backdrop">
            <motion.div initial={{ scale: 0.94, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.94, opacity: 0 }}
              className="gl-modal" style={{ maxWidth: 520, padding: 0, maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
              <div className="flex items-start justify-between gap-3 px-5 py-4" style={{ borderBottom: '1px solid var(--gl-line)' }}>
                <div className="min-w-0">
                  <p className="gl-eyebrow" style={{ marginBottom: 2 }}>{editTarget ? 'Update record' : 'New team member'}</p>
                  <h3 className="gl-h3" style={{ fontSize: 18 }}>{editTarget ? `Edit ${editTarget.name}` : 'Add New Staff'}</h3>
                </div>
                <button onClick={() => setShowForm(false)} aria-label="Close"
                  className="shrink-0"
                  style={{ width: 32, height: 32, display: 'grid', placeItems: 'center', borderRadius: 10, background: 'var(--gl-surface-sunken)', border: '1px solid var(--gl-line)', color: 'var(--gl-ink-muted)' }}>
                  <X size={16} />
                </button>
              </div>
              <form onSubmit={handleSubmit} className="space-y-4" style={{ padding: 20, overflowY: 'auto' }}>
                <div>
                  <label className="gl-label" htmlFor="staff-name">Full name *</label>
                  <input id="staff-name" type="text" required value={form.name} onChange={sf('name')} placeholder="e.g. Arjun Singh"
                    autoComplete="name" className="gl-input" />
                </div>
                <div>
                  <label className="gl-label" htmlFor="staff-email">Email *</label>
                  <div className="relative">
                    <input id="staff-email" type="email" required value={form.email} onChange={sf('email')} placeholder="staff@biryanibox.com"
                      autoComplete="email" className="gl-input" style={{ paddingRight: 48 }} />
                    <div className="absolute top-1/2 -translate-y-1/2 flex items-center justify-center"
                      style={{ right: 8, width: 30, height: 30, borderRadius: 8, background: 'var(--gl-accent-soft)', border: '1px solid var(--gl-accent-line)', color: 'var(--gl-accent)' }}>
                      <Mail size={13} />
                    </div>
                  </div>
                </div>
                <div>
                  <label className="gl-label" htmlFor="staff-phone">Mobile number *</label>
                  <input id="staff-phone" type="tel" value={form.phone} onChange={sf('phone')} placeholder="+1-555-000-0000" required
                    autoComplete="tel" className="gl-input" />
                </div>
                <div>
                  <label className="gl-label" htmlFor="staff-role">Role *</label>
                  <div className="relative">
                    <select id="staff-role" value={form.role} onChange={sf('role')} className="gl-select" style={{ paddingRight: 36 }}>
                      {allowedRoles.map(r => (
                        <option key={r} value={r} className="capitalize">{r === 'delivery' ? 'Rider' : r.charAt(0).toUpperCase() + r.slice(1)}</option>
                      ))}
                    </select>
                    <ChevronDown size={16} className="absolute top-1/2 -translate-y-1/2 pointer-events-none" style={{ right: 12, color: 'var(--gl-ink-faint)' }} />
                  </div>
                </div>
                {!editTarget && (
                  <div>
                    <label className="gl-label" htmlFor="staff-password">Password *</label>
                    <PasswordField id="staff-password" value={form.password} onChange={sf('password')} placeholder="Min 8 characters" required />
                  </div>
                )}

                {/* Waiter Table Assignment Section */}
                {form.role === 'waiter' && (
                  <div className="space-y-3" role="group" aria-labelledby="staff-zone-heading" style={{
                    background: 'var(--gl-success-soft)', border: '1px solid rgba(22,163,74,.24)',
                    borderRadius: 'var(--gl-r-md)', padding: 16,
                  }}>
                    <div className="flex items-center gap-2">
                      <Shield size={14} style={{ color: '#15803d' }} />
                      <span id="staff-zone-heading" style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: '#15803d' }}>
                        Table zone assignment
                      </span>
                    </div>
                    <p className="gl-muted" style={{ fontSize: 10 }}>Select which tables this waiter will manage. Only this waiter will receive notifications for these tables.</p>
                    {allTables.length === 0 ? (
                      <p className="gl-muted" style={{ fontSize: 10, fontStyle: 'italic' }}>No tables available yet. Add tables first from the Table Status module.</p>
                    ) : (
                      <div className="grid grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
                        {allTables.map(t => {
                          const isSelected = selectedTableIds.includes(t._id);
                          const ownerName = getTableOwnerName(t._id);
                          const isOwnedByOther = !!ownerName;
                          return (
                            <button
                              key={t._id}
                              type="button"
                              onClick={() => toggleTableSelection(t._id)}
                              aria-pressed={isSelected}
                              className="text-center transition-all"
                              style={{
                                padding: 10,
                                borderRadius: 'var(--gl-r-sm)',
                                background: isSelected ? 'var(--gl-success-soft)' : isOwnedByOther ? 'var(--gl-warning-soft)' : 'var(--gl-surface)',
                                border: `1px solid ${isSelected ? 'rgba(22,163,74,.5)' : isOwnedByOther ? 'rgba(217,119,6,.3)' : 'var(--gl-line)'}`,
                                color: isSelected ? '#15803d' : isOwnedByOther ? '#92400e' : 'var(--gl-ink-muted)',
                              }}
                            >
                              <p style={{ fontSize: 10, fontWeight: 800 }}>{t.label}</p>
                              {t.type === 'vip' && <p style={{ fontSize: 8, color: '#b45309' }}>VIP</p>}
                              {isSelected && <p style={{ fontSize: 8, color: '#15803d' }}>✓ Selected</p>}
                              {isOwnedByOther && !isSelected && (
                                <p className="truncate" style={{ fontSize: 8, color: '#b45309' }}>{ownerName}</p>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {selectedTableIds.length > 0 && (
                      <p style={{ fontSize: 10, fontWeight: 700, color: '#15803d' }}>
                        {selectedTableIds.length} table{selectedTableIds.length !== 1 ? 's' : ''} selected
                      </p>
                    )}
                    {selectedTableIds.length === 0 && (
                      <p className="gl-muted" style={{ fontSize: 10, fontStyle: 'italic' }}>No tables selected — this waiter will handle Delivery & Pickup only.</p>
                    )}
                  </div>
                )}

                <details>
                  <summary className="cursor-pointer flex items-center gap-2"
                    style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-accent-hover)', listStyle: 'none' }}>
                    <Plus size={12} /> Additional details (optional)
                  </summary>
                  <div className="space-y-3" style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--gl-line)' }}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 md:gap-3">
                      {[
                        { label: 'Date of Birth', field: 'dob', type: 'date' },
                        { label: 'Joining Date', field: 'joining_date', type: 'date' },
                        { label: 'City', field: 'city', type: 'text' },
                        { label: 'Salary (₹)', field: 'salary', type: 'number' },
                      ].map(({ label, field, type }) => (
                        <div key={field}>
                          <label className="gl-label" htmlFor={`staff-${field}`}>{label}</label>
                          <input id={`staff-${field}`} type={type} value={form[field]} onChange={sf(field)} className="gl-input" />
                        </div>
                      ))}
                    </div>
                  </div>
                </details>
                <div className="flex gap-3" style={{ paddingTop: 8 }}>
                  <button type="button" onClick={() => setShowForm(false)}
                    className="gl-btn gl-btn-secondary gl-btn-block">Cancel</button>
                  <button type="submit" className="gl-btn gl-btn-primary gl-btn-block">
                    <Save size={15} />{editTarget ? 'Update Staff' : 'Create Staff'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body)}

      {/* Staff table */}
      {loading ? (
        <div className="flex justify-center py-20">
          <Loader size={28} className="animate-spin" style={{ color: 'var(--gl-accent)' }} />
        </div>
      ) : (
        <div style={{ background: 'var(--gl-surface)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-lg)', overflow: 'hidden' }}>
          {/* Column Headers — hidden on mobile, shown md+ */}
          <div className="hidden md:flex items-center px-6 py-3"
            style={{ background: 'var(--gl-surface-sunken)', borderBottom: '1px solid var(--gl-line)' }}>
            <div className="flex-1 min-w-0" style={thStyle}>Staff member</div>
            <div className="w-[15%]" style={thStyle}>Role</div>
            <div className="w-[15%]" style={thStyle}>Mobile number</div>
            <div className="w-[10%]" style={thStyle}>Status</div>
            <div className="w-[10%]" style={thStyle}>Availability</div>
            <div className="w-[120px] text-right pr-1" style={thStyle}>Actions</div>
          </div>
          <div className="divide-y divide-slate-100">
            {filteredStaff.map(u => {
              const assignedTables = u.role === 'waiter'
                ? allTables.filter(t => (t.waiter_id?._id || t.waiter_id) === u._id)
                : [];
              return (
                <div key={u._id} className="flex flex-col md:flex-row md:items-center px-4 md:px-6 py-4 md:py-5 hover:bg-slate-50 group gap-3 md:gap-0 transition-colors">
                  <button
                    onClick={() => onViewProfile && onViewProfile(u)}
                    className="flex items-center gap-4 flex-1 min-w-0 text-left"
                  >
                    <div className="w-11 h-11 rounded-full overflow-hidden shrink-0"
                      style={{ border: '1px solid var(--gl-accent-line)', background: 'var(--gl-surface-sunken)' }}>
                      <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${u.name}`} alt="" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-slate-900 group-hover:text-orange-600 transition-colors">{u.name}</p>
                      <p className="gl-muted" style={{ fontSize: 10 }}>{u.email}</p>
                      {u.role === 'waiter' && (
                        <p style={{ fontSize: 10, color: '#15803d', marginTop: 2 }}>
                          {assignedTables.length > 0
                            ? `🪑 ${assignedTables.map(t => t.label).join(', ')}`
                            : '🚗 Delivery & Pickup'}
                        </p>
                      )}
                      {/* Mobile-only inline badges */}
                      <div className="flex items-center gap-2 mt-1.5 md:hidden flex-wrap">
                        <span className={`gl-badge ${roleChip[u.role] ? `border ${roleChip[u.role]}` : 'gl-badge--neutral'}`}>{roleTitle(u.role)}</span>
                        <span className={`gl-badge ${u.is_active ? 'gl-badge--success' : 'gl-badge--error'}`}>{u.is_active ? 'Active' : 'Disabled'}</span>
                        {(() => { const onShift = activeShiftIds.has(String(u._id)); return <span className="flex items-center gap-1" style={{ fontSize: 9, fontWeight: 800, textTransform: 'uppercase', color: onShift ? '#15803d' : 'var(--gl-ink-faint)' }}><span className={`w-1.5 h-1.5 rounded-full`} style={{ background: onShift ? '#16a34a' : 'var(--gl-line-strong)' }}/>{onShift ? 'On Shift' : 'Off Shift'}</span>; })()}
                        {u.phone && <span className="gl-muted" style={{ fontSize: 9 }}>📞 {u.phone}</span>}
                      </div>
                    </div>
                  </button>
                  {/* Desktop-only columns */}
                  <div className="hidden md:block w-[15%]">
                    <span className={`gl-badge ${roleChip[u.role] ? `border ${roleChip[u.role]}` : 'gl-badge--neutral'}`}>{roleTitle(u.role)}</span>
                  </div>
                  <div className="hidden md:block w-[15%] text-slate-600" style={{ fontSize: 12 }}>{u.phone || '—'}</div>
                  <div className="hidden md:block w-[10%]">
                    <span className={`gl-badge ${u.is_active ? 'gl-badge--success' : 'gl-badge--error'}`}>
                      {u.is_active ? 'Active' : 'Disabled'}
                    </span>
                  </div>
                  <div className="hidden md:flex w-[10%] items-center gap-1.5">
                    {(() => { const onShift = activeShiftIds.has(String(u._id)); return (<>
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ background: onShift ? '#16a34a' : 'var(--gl-line-strong)', boxShadow: onShift ? '0 0 0 3px rgba(22,163,74,.14)' : 'none' }} />
                      <span style={{ fontSize: 9, fontWeight: 800, textTransform: 'uppercase', color: onShift ? '#15803d' : 'var(--gl-ink-faint)' }}>
                        {onShift ? 'On Shift' : 'Off Shift'}
                      </span>
                    </>); })()}
                  </div>
                  <div className="flex items-center gap-1 md:gap-2 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-all">
                    {onViewProfile && (
                      <button onClick={() => onViewProfile(u)} className="p-2 flex items-center justify-center rounded-lg border bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-600 hover:text-white transition-all" title="View Profile" aria-label={`View ${u.name}'s profile`}>
                        <Eye size={13} />
                      </button>
                    )}
                    <button onClick={() => openEdit(u)} className="p-2 flex items-center justify-center rounded-lg border bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-600 hover:text-white transition-all" title="Edit" aria-label={`Edit ${u.name}`}><Edit2 size={13} /></button>
                    <button onClick={() => toggleActive(u)}
                      className={`p-2 flex items-center justify-center rounded-lg border transition-all ${u.is_active ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-500 hover:text-white' : 'bg-green-50 text-green-700 border-green-200 hover:bg-green-600 hover:text-white'}`}
                      title={u.is_active ? 'Disable' : 'Enable'} aria-label={u.is_active ? `Disable ${u.name}` : `Enable ${u.name}`}>
                      {u.is_active ? <ToggleLeft size={13} /> : <ToggleRight size={13} />}
                    </button>
                    {currentUserRole === 'owner' && u.mfa_enabled && (
                      <button onClick={() => resetUserMfa(u)} disabled={mfaBusy === u._id}
                        className="p-2 flex items-center justify-center rounded-lg border bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-600 hover:text-white transition-all disabled:opacity-50"
                        title="Reset 2FA" aria-label={`Reset two-step login for ${u.name}`}>
                        <Shield size={13} />
                      </button>
                    )}
                    {currentUserRole === 'owner' && (
                      <button onClick={() => setDelConfirm(u)} className="p-2 flex items-center justify-center rounded-lg border bg-red-50 text-red-600 border-red-200 hover:bg-red-600 hover:text-white transition-all" title="Delete" aria-label={`Remove ${u.name}`}><Trash2 size={13} /></button>
                    )}
                  </div>
                </div>
              );
            })}
            {filteredStaff.length === 0 && (
              <div className="gl-empty" style={{ border: 'none', borderRadius: 0, background: 'transparent' }}>
                <Users size={40} style={{ opacity: 0.25 }} />
                <p className="gl-empty__title">No staff found for this role</p>
                <p className="gl-muted" style={{ fontSize: 12 }}>Try a different filter or add a team member.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Delete confirm */}
      {createPortal(
      <AnimatePresence>
        {delConfirm && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="gl-modal-backdrop">
            <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} exit={{ scale: 0.9 }}
              className="gl-modal" style={{ maxWidth: 400, textAlign: 'center' }}>
              <div className="flex items-center justify-center mx-auto" style={{
                width: 56, height: 56, marginBottom: 18, borderRadius: 16,
                background: 'var(--gl-error-soft)', border: '1px solid rgba(220,38,38,.24)', color: 'var(--gl-error)',
              }}>
                <Trash2 size={28} />
              </div>
              <h3 className="gl-h3" style={{ textAlign: 'center', marginBottom: 6 }}>Remove Staff?</h3>
              <p className="gl-muted" style={{ fontSize: 13, lineHeight: 1.6, textAlign: 'center', marginBottom: 22 }}>
                This will permanently remove <strong style={{ color: 'var(--gl-ink-strong)' }}>{delConfirm.name}</strong> ({delConfirm.role}).
              </p>
              <div className="flex gap-3">
                <button onClick={() => setDelConfirm(null)} className="gl-btn gl-btn-secondary gl-btn-block">Cancel</button>
                <button onClick={() => handleDelete(delConfirm._id)} className="gl-btn gl-btn-danger gl-btn-block">Delete</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body)}

      {/* Duplicate email popup */}
      {createPortal(
      <AnimatePresence>
        {dupEmailAlert && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="gl-modal-backdrop">
            <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} exit={{ scale: 0.9 }}
              className="gl-modal" style={{ maxWidth: 420, textAlign: 'center' }}>
              <div className="flex items-center justify-center mx-auto" style={{
                width: 56, height: 56, marginBottom: 18, borderRadius: 16, fontSize: 26,
                background: 'var(--gl-warning-soft)', border: '1px solid rgba(217,119,6,.26)',
              }}>
                ⚠️
              </div>
              <h3 className="gl-h3" style={{ textAlign: 'center', marginBottom: 6 }}>Email Already Registered</h3>
              <p className="gl-muted" style={{ fontSize: 13, lineHeight: 1.6, textAlign: 'center', marginBottom: 16 }}>
                This email address is already in use by an existing staff member:
              </p>
              <div className="space-y-2" style={{
                background: 'var(--gl-warning-soft)', border: '1px solid rgba(217,119,6,.26)',
                borderRadius: 'var(--gl-r-md)', padding: 14, textAlign: 'left',
              }}>
                <div className="flex items-center justify-between gap-3">
                  <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)' }}>Name</span>
                  <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--gl-ink-strong)' }}>{dupEmailAlert.name}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)' }}>Role</span>
                  <span className={`capitalize ${roleText[dupEmailAlert.role] || 'text-orange-700'}`} style={{ fontSize: 13, fontWeight: 800 }}>{dupEmailAlert.role}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)' }}>Email</span>
                  <span className="break-all" style={{ fontSize: 11, fontWeight: 700, color: '#b45309' }}>{dupEmailAlert.email}</span>
                </div>
              </div>
              <p className="gl-muted" style={{ fontSize: 11, marginTop: 14 }}>Please use a different email address to add this staff member.</p>
              <button onClick={() => setDupEmailAlert(null)} className="gl-btn gl-btn-primary gl-btn-block" style={{ marginTop: 18 }}>
                OK, Use Different Email
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body)}
    </div>
  );
};


const LeaveModule = ({ user }) => {
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [msg, setMsg] = useState({ text: '', type: '' });
  const [form, setForm] = useState({ from_date: '', to_date: '', leave_type: 'casual', reason: '' });
  const sf = f => e => setForm(p => ({ ...p, [f]: e.target.value }));

  const isStaff = ['waiter', 'chef'].includes(user.role);
  const isManager = user.role === 'manager';
  const isOwner = user.role === 'owner';
  const canApprove = isManager || isOwner;

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await leavesAPI.getAll();
      setLeaves(res.data || []);
    } catch { setLeaves([]); }
    finally { if (!silent) setLoading(false); }
  }, []);

  useEffect(() => { load(); }, []);
  const flash = (text, type = 'success') => { setMsg({ text, type }); setTimeout(() => setMsg({ text: '', type: '' }), 3000); };

  const handleApply = async (e) => {
    e.preventDefault();
    try {
      await leavesAPI.apply(form);
      flash('Leave application submitted!');
      setShowForm(false);
      setForm({ from_date: '', to_date: '', leave_type: 'casual', reason: '' });
      load();
    } catch (err) { flash(err.message, 'error'); }
  };

  const handleApprove = async (id, status, remarks = '') => {
    try {
      await leavesAPI.updateStatus(id, { status, remarks });
      flash(`Leave ${status}!`);
      load();
    } catch (err) { flash(err.message, 'error'); }
  };

  const [leaveDelConfirm, setLeaveDelConfirm] = useState(null);
  const handleDelete = async (id) => {
    setLeaveDelConfirm(null);
    try { await leavesAPI.delete(id); flash('Leave request cancelled'); load(); }
    catch (err) { flash(err.message, 'error'); }
  };

  // Status and type both resolve to tokens once, then feed the tile border, the
  // row accent and the badge without any of them drifting apart.
  const LEAVE_STATUS = {
    pending:  { label: 'Pending',  ink: '#b45309', soft: 'var(--gl-warning-soft)', line: 'rgba(217, 119, 6, 0.26)' },
    approved: { label: 'Approved', ink: '#15803d', soft: 'var(--gl-success-soft)', line: 'rgba(22, 163, 74, 0.24)' },
    rejected: { label: 'Rejected', ink: '#b91c1c', soft: 'var(--gl-error-soft)',   line: 'rgba(220, 38, 38, 0.24)' },
  };
  const LEAVE_TYPE = {
    casual:    { label: 'Casual',    ink: 'var(--gl-ink-muted)' },
    sick:      { label: 'Sick',      ink: '#b91c1c' },
    emergency: { label: 'Emergency', ink: '#c2410c' },
    annual:    { label: 'Annual',    ink: '#1d4ed8' },
    unpaid:    { label: 'Unpaid',    ink: 'var(--gl-ink-muted)' },
  };
  const LEAVE_TYPE_KEYS = ['casual', 'sick', 'emergency', 'annual', 'unpaid'];

  // Permission check: can this user approve THIS leave?
  // leave.role is stored at creation time; fall back to leave.user_id?.role if populated
  const canApproveLeave = (leave) => {
    const leaveRole = leave.role || leave.user_id?.role || '';
    if (isOwner) return true;                                                   // owner approves all
    if (isManager) return ['waiter', 'chef'].includes(leaveRole);              // manager approves waiter/chef only
    return false;
  };

  // Stats
  const pending  = leaves.filter(l => l.status === 'pending').length;
  const approved = leaves.filter(l => l.status === 'approved').length;
  const rejected = leaves.filter(l => l.status === 'rejected').length;
  const myLeaves = leaves.filter(l => String(l.user_id?._id || l.user_id) === String(user._id));

  // Active filter for stat card clicks
  const [filterStatus, setFilterStatus] = useState('all');
  const displayedLeaves = filterStatus === 'all'
    ? leaves
    : filterStatus === 'mine'
      ? leaves.filter(l => String(l.user_id?._id || l.user_id) === String(user._id))
      : leaves.filter(l => l.status === filterStatus);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="gl-section-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="gl-eyebrow">Team · time off</span>
          <h2 className="gl-h2" style={{ marginTop: 2 }}>Leave module</h2>
          <p className="gl-muted">
            {isStaff ? 'Apply for leave and track the outcome' : 'Review and approve leave applications'}
            {' · '}{leaves.length} {leaves.length === 1 ? 'request' : 'requests'}
          </p>
        </div>
        <div className="gl-row" style={{ gap: 8 }}>
          <button onClick={load} className="gl-btn gl-btn-secondary gl-btn-sm">
            <RefreshCw size={13} /> Refresh
          </button>
          {!isOwner && (
            <button onClick={() => setShowForm(s => !s)} className="gl-btn gl-btn-primary gl-btn-sm">
              <Plus size={14} /> {showForm ? 'Close form' : 'Apply for leave'}
            </button>
          )}
        </div>
      </div>

      <AnimatePresence>{msg.text && <Flash msg={msg} />}</AnimatePresence>

      {/* Status tiles double as filters — click again to clear */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 md:gap-3">
        {[
          { label: 'Pending',         value: pending,         filter: 'pending',  ink: '#b45309', soft: 'var(--gl-warning-soft)' },
          { label: 'Approved',        value: approved,        filter: 'approved', ink: '#15803d', soft: 'var(--gl-success-soft)' },
          { label: 'Rejected',        value: rejected,        filter: 'rejected', ink: '#b91c1c', soft: 'var(--gl-error-soft)' },
          { label: 'My applications', value: myLeaves.length, filter: 'mine',     ink: 'var(--gl-accent-hover)', soft: 'var(--gl-accent-soft)' },
        ].map(({ label, value, filter, ink, soft }) => {
          const active = filterStatus === filter;
          return (
            <button key={filter} onClick={() => setFilterStatus(active ? 'all' : filter)}
              aria-pressed={active}
              className="gl-kpi"
              style={{
                textAlign: 'left', cursor: 'pointer', width: '100%',
                background: active ? soft : 'var(--gl-surface)',
                borderColor: active ? ink : 'var(--gl-line)',
              }}>
              <span className="gl-kpi__label" style={{ minWidth: 0 }}>{label}</span>
              <span className="gl-kpi__value" style={{ color: ink }}>{value}</span>
              <span className="gl-muted" style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                {active ? 'Filtering' : 'Filter'}
              </span>
            </button>
          );
        })}
      </div>

      {/* Apply form */}
      <AnimatePresence>
        {showForm && (
          <motion.div initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }}
            className="gl-panel">
            <div className="gl-panel-head">
              <div>
                <span className="gl-eyebrow">New request</span>
                <h3 className="gl-h3">Leave application</h3>
              </div>
            </div>
            <form onSubmit={handleApply} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="gl-field">
                <label className="gl-label" htmlFor="leave-from">From date *</label>
                <input id="leave-from" type="date" required value={form.from_date}
                  min={new Date().toISOString().split('T')[0]}
                  onChange={e => {
                    const newFrom = e.target.value;
                    setForm(p => ({
                      ...p,
                      from_date: newFrom,
                      // Auto-reset to_date if it would land before from_date
                      to_date: (p.to_date && p.to_date < newFrom) ? newFrom : p.to_date,
                    }));
                  }}
                  className="gl-input" />
              </div>
              <div className="gl-field">
                <label className="gl-label" htmlFor="leave-to">To date *</label>
                <input id="leave-to" type="date" required value={form.to_date}
                  min={form.from_date || new Date().toISOString().split('T')[0]}
                  onChange={sf('to_date')}
                  className="gl-input" />
              </div>
              <div className="gl-field">
                <label className="gl-label" htmlFor="leave-type">Leave type</label>
                <select id="leave-type" value={form.leave_type} onChange={sf('leave_type')} className="gl-select">
                  {LEAVE_TYPE_KEYS.map(t => (
                    <option key={t} value={t}>{LEAVE_TYPE[t].label}</option>
                  ))}
                </select>
              </div>
              <div className="gl-field sm:col-span-2">
                <label className="gl-label" htmlFor="leave-reason">Reason *</label>
                <textarea id="leave-reason" required value={form.reason} onChange={sf('reason')} rows={2}
                  placeholder="Briefly explain the absence…" className="gl-textarea" />
              </div>
              <div className="sm:col-span-2 gl-row" style={{ gap: 8 }}>
                <button type="submit" className="gl-btn gl-btn-primary">Submit application</button>
                <button type="button" onClick={() => setShowForm(false)} className="gl-btn gl-btn-ghost">Cancel</button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Leaves list */}
      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map(i => <div key={i} className="gl-skeleton" style={{ height: 148, borderRadius: 'var(--gl-r-md)' }} />)}
        </div>
      ) : (
        <div className="space-y-3">
          {filterStatus !== 'all' && (
            <div className="gl-row" style={{ justifyContent: 'space-between', gap: 8, background: 'var(--gl-surface-subtle)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-sm)', padding: '8px 12px' }}>
              <span className="gl-muted" style={{ fontSize: 12 }}>
                Showing <strong style={{ color: 'var(--gl-ink-strong)' }}>{filterStatus === 'mine' ? 'my applications' : filterStatus}</strong> · {displayedLeaves.length}
              </span>
              <button onClick={() => setFilterStatus('all')} className="gl-btn gl-btn-sm gl-btn-ghost">Clear filter</button>
            </div>
          )}
          {displayedLeaves.length === 0 ? (
            <div className="gl-empty">
              <Briefcase size={30} style={{ color: 'var(--gl-ink-faint)' }} />
              <p className="gl-empty__title">No {filterStatus === 'all' ? '' : filterStatus === 'mine' ? 'personal' : filterStatus} leave applications</p>
              <p className="gl-muted">Applications land here as soon as someone submits one.</p>
            </div>
          ) : (
            displayedLeaves.map(l => {
              const st = LEAVE_STATUS[l.status] || LEAVE_STATUS.pending;
              const lt = LEAVE_TYPE[l.leave_type];
              const mine = String(l.user_id?._id || l.user_id) === String(user._id);
              const metaLabel = { fontSize: 10, fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)' };
              const metaTile = { background: 'var(--gl-surface-subtle)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-sm)', padding: '8px 10px' };
              return (
                <div key={l._id} className="gl-card" style={{ borderLeft: `3px solid ${st.ink}` }}>
                  <div className="gl-row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                    <div className="gl-row" style={{ gap: 10, flexWrap: 'nowrap', minWidth: 0, alignItems: 'flex-start' }}>
                      <span style={{ width: 34, height: 34, borderRadius: 'var(--gl-r-pill)', overflow: 'hidden', border: '1px solid var(--gl-line)', flexShrink: 0 }}>
                        <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${l.user_id?.name || l._id}`} alt="" style={{ width: '100%', height: '100%' }} />
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{l.user_id?.name || 'Unknown'}</p>
                        <p style={{ fontSize: 11, color: 'var(--gl-ink-muted)', marginTop: 2 }}>
                          <span style={{ textTransform: 'capitalize' }}>{l.user_id?.role || l.role || '—'}</span>
                          {' · '}
                          <span style={{ fontWeight: 700, color: lt ? lt.ink : 'var(--gl-ink-muted)' }}>{lt ? lt.label : l.leave_type}</span>
                        </p>
                      </div>
                    </div>
                    <div className="gl-row" style={{ gap: 6, justifyContent: 'flex-end', marginLeft: 'auto' }}>
                      <span className="gl-badge" style={{ background: st.soft, color: st.ink, borderColor: st.line, textTransform: 'uppercase' }}>{st.label}</span>
                      {canApprove && canApproveLeave(l) && l.status === 'pending' && (
                        <>
                          <button onClick={() => handleApprove(l._id, 'approved')}
                            className="gl-btn gl-btn-sm" style={{ background: 'var(--gl-success-soft)', color: '#15803d', borderColor: 'rgba(22, 163, 74, 0.26)' }}>
                            <CheckCircle size={12} /> Approve
                          </button>
                          <button onClick={() => handleApprove(l._id, 'rejected')}
                            className="gl-btn gl-btn-sm" style={{ background: 'var(--gl-error-soft)', color: '#b91c1c', borderColor: 'rgba(220, 38, 38, 0.24)' }}>
                            <XCircle size={12} /> Reject
                          </button>
                        </>
                      )}
                      {mine && l.status === 'pending' && (
                        <button onClick={() => setLeaveDelConfirm(l._id)}
                          aria-label="Cancel leave request"
                          className="gl-btn gl-btn-sm gl-btn-ghost" style={{ color: '#b91c1c' }}>
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" style={{ marginTop: 12 }}>
                    <div style={metaTile}>
                      <span style={metaLabel}>Period</span>
                      <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--gl-ink-strong)', marginTop: 2 }}>
                        {new Date(l.from_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                        {' → '}
                        {new Date(l.to_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                      </p>
                    </div>
                    <div style={metaTile}>
                      <span style={metaLabel}>Days</span>
                      <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--gl-accent-hover)', marginTop: 2 }}>
                        {l.days} {Number(l.days) === 1 ? 'day' : 'days'}
                      </p>
                    </div>
                    <div style={metaTile}>
                      <span style={metaLabel}>Applied</span>
                      <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--gl-ink-strong)', marginTop: 2 }}>
                        {new Date(l.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </p>
                    </div>
                  </div>

                  <div style={{ ...metaTile, marginTop: 8 }}>
                    <span style={metaLabel}>Reason</span>
                    <p style={{ fontSize: 12, color: 'var(--gl-ink)', marginTop: 2, lineHeight: 1.5 }}>{l.reason}</p>
                  </div>

                  {l.approved_by && (
                    <p className="gl-muted" style={{ fontSize: 11, marginTop: 8 }}>
                      {l.status === 'approved' ? 'Approved' : 'Rejected'} by {l.approved_by?.name || '—'}
                      {l.approved_at ? ` · ${new Date(l.approved_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}` : ''}
                      {l.remarks ? ` · “${l.remarks}”` : ''}
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
      <ConfirmDialog
        open={!!leaveDelConfirm}
        title="Cancel Leave Request?"
        message="Are you sure you want to cancel this leave request? This action cannot be undone."
        confirmText="Yes, Cancel Leave"
        onCancel={() => setLeaveDelConfirm(null)}
        onConfirm={() => handleDelete(leaveDelConfirm)}
      />
    </div>
  );
};

// ─── CATERING PANEL (Owner/Manager) ──────────────────────────────────────────
const CateringPanel = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState({ text: '', type: '' });
  const [selected,       setSelected]       = useState(null);
  const [priceForm,      setPriceForm]      = useState('');
  const [quotationMsg,   setQuotationMsg]   = useState('');
  const [sendingQuote,   setSendingQuote]   = useState(false);
  const [filterStatus,   setFilterStatus]   = useState('all');
  const [catCancelConfirm, setCatCancelConfirm] = useState(null); // { id, name }
  const [showNewForm,    setShowNewForm]    = useState(false);
  const [newForm,        setNewForm]        = useState({
    customer_name: '', email: '', phone: '',
    event_type: 'Wedding', event_date: '', delivery_time: '',
    guest_count: '', venue: '', budget: '', notes: '',
  });
  const [savingNew, setSavingNew] = useState(false);
  const snf = f => e => setNewForm(p => ({ ...p, [f]: e.target.value }));
  const [editMenuOrderId, setEditMenuOrderId] = useState(null); // which confirmed order we're editing
  const [editMenuText, setEditMenuText] = useState(''); // free-text menu edit
  const [editNewPrice, setEditNewPrice] = useState(''); // recalculated price after menu edit
  const [savingMenuEdit, setSavingMenuEdit] = useState(false);
  const [cateringMenuItems, setCateringMenuItems] = useState([]); // live menu for price lookup

  // Load menu items for price calc (silently, once)
  useEffect(() => {
    menuAPI.getAll().then(r => setCateringMenuItems(r.data || [])).catch(() => {});
  }, []);

  // ── Auto-recalculate price when editMenuText or guest_count changes ──────────
  // Mirrors PACKAGES in Catering.jsx — keep the per-head rates in sync.
  const CATERING_PACKAGES = [
    { name: 'Basic Spread',   price_per_head: 1200 },
    { name: 'Premium Feast',  price_per_head: 1900 },
    { name: 'Royal Banquet',  price_per_head: 3000 },
  ];

  const recalcPrice = (menuText, guestCount) => {
    if (!menuText || !guestCount) return '';
    const guests = Number(guestCount) || 0;
    if (guests <= 0) return '';
    const raw = menuText.trim();
    // Package mode: "Package: Royal Banquet | Items: ..."
    if (raw.startsWith('Package:')) {
      const pkgName = raw.split('|')[0].replace('Package:', '').trim();
      const pkg = CATERING_PACKAGES.find(p => p.name.toLowerCase() === pkgName.toLowerCase());
      if (pkg) return String(Math.round(pkg.price_per_head * guests));
    }
    // Custom mode: parse item names and match to menu prices
    const itemsPart = raw.startsWith('Custom Menu:') ? raw.replace('Custom Menu:', '') : raw;
    const itemTokens = itemsPart.split(',').map(s => s.trim()).filter(Boolean);
    if (itemTokens.length === 0) return '';
    let totalCost = 0, matched = 0;
    itemTokens.forEach(token => {
      // token may be "Chicken Biryani ×3" or just "Chicken Biryani"
      const match = token.match(/^(.+?)(?:\s*[×x]\s*(\d+))?$/);
      const name = match ? match[1].trim() : token;
      const qty  = match && match[2] ? parseInt(match[2]) : 1;
      const mi = cateringMenuItems.find(m => m.name?.toLowerCase() === name.toLowerCase());
      if (mi && mi.price) { totalCost += mi.price * qty; matched++; }
    });
    if (matched === 0) return '';
    // price per item × qty, then multiply per guest (treat each token as a dish for all guests)
    const costPerHead = totalCost / (itemTokens.length || 1);
    return String(Math.round(costPerHead * guests));
  };

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try { const res = await cateringAPI.getAll(); setOrders(res.data || []); }
    catch { setOrders([]); }
    finally { if (!silent) setLoading(false); }
  }, []);

  useEffect(() => { load(); }, []);
  useAutoRefresh(load, 30000);
  const flash = (text, type = 'success') => { setMsg({ text, type }); setTimeout(() => setMsg({ text: '', type: '' }), 3000); };

  // ── 48-hour upcoming catering alert ───────────────────────────────────────
  const now48         = new Date();
  const cutoff48      = new Date(now48.getTime() + 48 * 60 * 60 * 1000);
  const upcomingOrders = orders.filter(o => {
    if (!o.event_date) return false;
    if (o.status === 'cancelled' || o.status === 'completed') return false;
    const evtDate = new Date(o.event_date);
    return evtDate >= now48 && evtDate <= cutoff48;
  });

  // Auto-flash notification when upcoming events exist (once per load)
  const [notifiedUpcoming, setNotifiedUpcoming] = useState(false);
  useEffect(() => {
    if (!notifiedUpcoming && upcomingOrders.length > 0) {
      flash(`⚠️ ${upcomingOrders.length} catering event${upcomingOrders.length > 1 ? 's' : ''} happening within 48 hours — review now!`, 'error');
      setNotifiedUpcoming(true);
    }
  }, [upcomingOrders.length]);

  const updateStatus = async (id, status) => {
    // Enforce: cannot confirm without a quotation
    if (status === 'confirmed') {
      const order = orders.find(o => o._id === id);
      if (!order?.total_price && !order?.quotation_message) {
        flash('Send a quotation email first before confirming this catering order.', 'error');
        return;
      }
    }
    // Cancel → show confirmation popup instead of direct action
    if (status === 'cancelled') {
      const order = orders.find(o => o._id === id);
      setCatCancelConfirm({ id, name: order?.customer_name || 'this order' });
      return;
    }
    try { await cateringAPI.updateStatus(id, status); flash(`Status updated to ${status}`); load(); }
    catch (err) { flash(err.message || 'Failed to update status', 'error'); }
  };

  const confirmCatCancel = async () => {
    if (!catCancelConfirm) return;
    const { id } = catCancelConfirm;
    setCatCancelConfirm(null);
    try { await cateringAPI.updateStatus(id, 'cancelled'); flash('Order cancelled — sorry message sent to customer.'); load(); }
    catch (err) { flash(err.message || 'Failed to cancel', 'error'); }
  };

  const handleNewOrder = async (e) => {
    e.preventDefault();
    if (!newForm.customer_name.trim() || !newForm.event_date || !newForm.guest_count) {
      flash('Name, event date, and guest count are required.', 'error'); return;
    }
    setSavingNew(true);
    try {
      await cateringAPI.create({ ...newForm, guest_count: Number(newForm.guest_count), status: 'pending' });
      flash('New catering order created!');
      setShowNewForm(false);
      setNewForm({ customer_name: '', email: '', phone: '', event_type: 'Wedding', event_date: '', delivery_time: '', guest_count: '', venue: '', budget: '', notes: '' });
      load();
    } catch (err) { flash(err.message || 'Failed to create order', 'error'); }
    finally { setSavingNew(false); }
  };

  const handleSendQuotation = async (id) => {
    const price = parseFloat(priceForm);
    if (!price || price <= 0) { flash('Enter a valid price', 'error'); return; }
    setSendingQuote(true);
    try {
      await cateringAPI.sendQuotation(id, { total_price: price, quotation_message: quotationMsg, status: 'confirmed' });
      flash('Quotation sent to customer email! Order confirmed.');
      setPriceForm(''); setQuotationMsg(''); setSelected(null);
      load();
    } catch (err) { flash(err.message || 'Failed to send quotation', 'error'); }
    finally { setSendingQuote(false); }
  };

  const handleSaveMenuEdit = async (id, guestCount) => {
    if (!editMenuText.trim()) { flash('Menu cannot be empty', 'error'); return; }
    setSavingMenuEdit(true);
    try {
      const updatePayload = { menu_selection: editMenuText };
      // If we have a recalculated price, update total_price too
      const calcPrice = editNewPrice ? parseFloat(editNewPrice) : null;
      if (calcPrice && calcPrice > 0) {
        updatePayload.total_price = calcPrice;
        updatePayload.quote_value = calcPrice;
      }
      await cateringAPI.update(id, updatePayload);
      flash(calcPrice ? `Menu updated! New price: ₹${calcPrice.toLocaleString()}` : 'Menu updated successfully!');
      setEditMenuOrderId(null);
      setEditMenuText('');
      setEditNewPrice('');
      load();
    } catch (err) { flash(err.message || 'Failed to update menu', 'error'); }
    finally { setSavingMenuEdit(false); }
  };

  const deleteOrder = async (id) => {
    try { await cateringAPI.delete(id); flash('Order deleted'); load(); }
    catch (err) { flash(err.message, 'error'); }
  };

  // Badge modifier per status, plus the soft tint used by the KPI filter buttons.
  const statusBadge = {
    pending:   'gl-badge--warning',
    confirmed: 'gl-badge--success',
    completed: 'gl-badge--info',
    cancelled: 'gl-badge--error',
  };
  const statusTone = {
    pending:   { bg: 'var(--gl-warning-soft)', fg: '#b45309' },
    confirmed: { bg: 'var(--gl-success-soft)', fg: '#15803d' },
    completed: { bg: 'var(--gl-info-soft)',    fg: '#1d4ed8' },
    cancelled: { bg: 'var(--gl-error-soft)',   fg: '#b91c1c' },
  };

  const totalRevenue = orders.filter(o => o.status === 'confirmed' || o.status === 'completed')
    .reduce((a, o) => a + (o.total_price || 0), 0);

  const filtered = filterStatus === 'all' ? orders : orders.filter(o => o.status === filterStatus);

  return (
    <div className="space-y-6">
      <div className="gl-section-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="gl-eyebrow">Events</span>
          <h2 className="gl-h2" style={{ marginTop: 2 }}>Catering Orders</h2>
          <p className="gl-muted">
            {orders.length} total orders · ₹{totalRevenue.toLocaleString()} confirmed revenue
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={load} className="gl-btn gl-btn-secondary">
            <RefreshCw size={14} /> Refresh
          </button>
          <button onClick={() => setShowNewForm(s => !s)} className="gl-btn gl-btn-primary">
            <Plus size={14} /> {showNewForm ? 'Close form' : 'New catering order'}
          </button>
        </div>
      </div>

      <AnimatePresence>{msg.text && <Flash msg={msg} />}</AnimatePresence>

      {/* ── New Catering Order Form ── */}
      <AnimatePresence>
        {showNewForm && (
          <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}
            className="gl-panel">
            <h3 className="gl-h3" style={{ marginBottom: 18 }}>New catering order</h3>
            <form onSubmit={handleNewOrder} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="gl-label">Customer Name *</label>
                <input required value={newForm.customer_name} onChange={snf('customer_name')} placeholder="Full name"
                  className="gl-input w-full" />
              </div>
              <div>
                <label className="gl-label">Email</label>
                <input type="email" value={newForm.email} onChange={snf('email')} placeholder="customer@email.com"
                  className="gl-input w-full" />
              </div>
              <div>
                <label className="gl-label">Phone</label>
                <input type="tel" value={newForm.phone} onChange={snf('phone')} placeholder="+91 98765 43210"
                  className="gl-input w-full" />
              </div>
              <div>
                <label className="gl-label">Event Type</label>
                <select value={newForm.event_type} onChange={snf('event_type')}
                  className="gl-input w-full appearance-none">
                  {['Wedding','Birthday','Corporate','Anniversary','Engagement','Festival','Other'].map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="gl-label">Event Date *</label>
                <input type="date" required value={newForm.event_date} onChange={snf('event_date')}
                  min={new Date().toISOString().split('T')[0]}
                  className="gl-input w-full" />
              </div>
              <div>
                <label className="gl-label">Delivery Time</label>
                <input type="time" value={newForm.delivery_time} onChange={snf('delivery_time')}
                  className="gl-input w-full" />
              </div>
              <div>
                <label className="gl-label">Guest Count *</label>
                <input type="number" required min="1" value={newForm.guest_count} onChange={snf('guest_count')} placeholder="e.g. 150"
                  className="gl-input w-full" />
              </div>
              <div>
                <label className="gl-label">Venue</label>
                <input value={newForm.venue} onChange={snf('venue')} placeholder="Event hall or address"
                  className="gl-input w-full" />
              </div>
              <div>
                <label className="gl-label">Customer Budget (₹)</label>
                <input type="number" min="0" value={newForm.budget} onChange={snf('budget')} placeholder="e.g. 5000"
                  className="gl-input w-full" />
              </div>
              <div className="md:col-span-2 lg:col-span-3">
                <label className="gl-label">Notes / Special Requests</label>
                <textarea value={newForm.notes} onChange={snf('notes')} rows={2} placeholder="Menu preferences, dietary requirements, special arrangements…"
                  className="gl-input w-full resize-none" />
              </div>
              <div className="md:col-span-2 lg:col-span-3 flex gap-3">
                <button type="submit" disabled={savingNew} className="gl-btn gl-btn-primary">
                  {savingNew ? <><RefreshCw size={13} className="animate-spin" /> Saving…</> : <><Plus size={13} /> Create order</>}
                </button>
                <button type="button" onClick={() => setShowNewForm(false)} className="gl-btn gl-btn-secondary">
                  Cancel
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── 48-Hour Upcoming Catering Alert Container ───────────────────── */}
      {upcomingOrders.length > 0 && (
        <div className="gl-card overflow-hidden" style={{ padding: 0, borderColor: 'var(--gl-accent-line)' }}>
          {/* Header bar */}
          <div className="flex items-center justify-between gap-3 px-5 py-3"
            style={{ background: 'var(--gl-accent-soft)', borderBottom: '1px solid var(--gl-accent-line)' }}>
            <div className="flex items-center gap-2 min-w-0">
              <span style={{ fontSize: 16 }}>⚠️</span>
              <div className="min-w-0">
                <p style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-accent-hover)' }}>Happening within 48 hours</p>
                <p className="gl-muted" style={{ fontSize: 11, fontWeight: 600 }}>Action required — ensure all preparations are confirmed</p>
              </div>
            </div>
            <span className="gl-badge shrink-0" style={{ background: 'var(--gl-accent)', color: '#ffffff', fontWeight: 800 }}>
              {upcomingOrders.length} Alert{upcomingOrders.length > 1 ? 's' : ''}
            </span>
          </div>

          {/* Upcoming order cards */}
          <div className="p-4 space-y-3">
            {upcomingOrders.map(o => {
              const evtDate    = new Date(o.event_date);
              const hoursLeft  = Math.max(0, Math.round((evtDate - new Date()) / (1000 * 60 * 60)));
              const minsLeft   = Math.max(0, Math.round((evtDate - new Date()) / (1000 * 60)));
              const isToday    = evtDate.toDateString() === new Date().toDateString();
              const isTomorrow = evtDate.toDateString() === new Date(Date.now() + 86400000).toDateString();
              const dayLabel   = isToday ? '🔴 TODAY' : isTomorrow ? '🟡 TOMORROW' : '🟢 UPCOMING';
              const urgencyTone = isToday
                ? { borderColor: 'rgba(220,38,38,.35)', background: 'var(--gl-error-soft)' }
                : { borderColor: 'rgba(217,119,6,.3)', background: 'var(--gl-warning-soft)' };

              return (
                <div key={o._id} className="rounded-xl border p-4" style={urgencyTone}>
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="space-y-2 flex-1 min-w-0">
                      {/* Name + day badge */}
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`gl-badge ${isToday ? 'gl-badge--error' : 'gl-badge--warning'}`}>
                          {dayLabel}
                        </span>
                        <span className={`gl-badge capitalize ${o.status === 'confirmed' ? 'gl-badge--success' : 'gl-badge--warning'}`}>{o.status}</span>
                        <h4 style={{ fontSize: 14, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{o.contact_name || o.customer_name}</h4>
                      </div>

                      {/* Key details row */}
                      <div className="flex flex-wrap gap-3" style={{ fontSize: 11 }}>
                        <span className="text-slate-500">🍽 <span className="text-slate-900 font-bold">{o.event_type || 'Catering'}</span></span>
                        <span className="text-slate-500">👥 <span className="text-slate-900 font-bold">{o.guest_count || o.guests || '—'} guests</span></span>
                        {(o.email || o.contact_email) && (
                          <span className="text-slate-500">📧 <span className="text-slate-600">{o.email || o.contact_email}</span></span>
                        )}
                        {(o.phone || o.contact_phone) && (
                          <span className="text-slate-500">📞 <span className="text-slate-600">{o.phone || o.contact_phone}</span></span>
                        )}
                      </div>
                    </div>

                    {/* Countdown timer */}
                    <div className="text-center shrink-0" style={{
                      padding: '12px 16px', borderRadius: 'var(--gl-r-md)',
                      background: isToday ? 'var(--gl-error-soft)' : 'var(--gl-warning-soft)',
                      border: `1px solid ${isToday ? 'rgba(220,38,38,.3)' : 'rgba(217,119,6,.24)'}`,
                    }}>
                      <p style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.02em', color: isToday ? 'var(--gl-error)' : '#b45309' }}>
                        {hoursLeft < 1 ? `${minsLeft}m` : `${hoursLeft}h`}
                      </p>
                      <p style={{ fontSize: 9, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-muted)' }}>
                        {hoursLeft < 1 ? 'minutes' : 'hours'} left
                      </p>
                      <p className="gl-muted" style={{ fontSize: 10, marginTop: 2 }}>
                        {evtDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      </p>
                    </div>
                  </div>

                  {/* Quote status warning */}
                  {o.status === 'pending' && (
                    <div className="mt-3 flex items-center gap-2" style={{ padding: '8px 12px', borderRadius: 'var(--gl-r-sm)', background: 'var(--gl-error-soft)', border: '1px solid rgba(220,38,38,.2)' }}>
                      <span style={{ color: 'var(--gl-error)', fontSize: 12 }}>⚠</span>
                      <p style={{ fontSize: 11, fontWeight: 700, color: '#b91c1c' }}>No quotation sent yet — send quotation immediately!</p>
                    </div>
                  )}
                  {o.status === 'confirmed' && o.total_price > 0 && (
                    <div className="mt-3 flex items-center gap-2" style={{ padding: '8px 12px', borderRadius: 'var(--gl-r-sm)', background: 'var(--gl-success-soft)', border: '1px solid rgba(22,163,74,.2)' }}>
                      <span style={{ color: 'var(--gl-success)', fontSize: 12 }}>✓</span>
                      <p style={{ fontSize: 11, fontWeight: 700, color: '#15803d' }}>Confirmed · ₹{Number(o.total_price).toLocaleString()} · Ensure kitchen & staff are prepped.</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {['pending', 'confirmed', 'completed', 'cancelled'].map(s => {
          const tone = statusTone[s];
          const active = filterStatus === s;
          return (
            <button key={s} onClick={() => setFilterStatus(active ? 'all' : s)}
              className="gl-card text-center"
              style={{
                padding: 16,
                cursor: 'pointer',
                background: active ? tone.bg : undefined,
                borderColor: active ? tone.fg : undefined,
                boxShadow: active ? 'var(--gl-shadow-2)' : undefined,
              }}>
              <p style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-.02em', color: tone.fg }}>
                {orders.filter(o => o.status === s).length}
              </p>
              <p className="capitalize" style={{
                fontSize: 10, fontWeight: 800, letterSpacing: '.08em',
                textTransform: 'uppercase', color: 'var(--gl-ink-muted)', marginTop: 2,
              }}>{s}</p>
            </button>
          );
        })}
      </div>

      {loading ? <div className="flex justify-center py-20"><Loader size={28} className="animate-spin text-primary" /></div> : (
        <div className="space-y-4">
          {filtered.length === 0 ? (
            <div className="gl-empty">
              <Utensils size={34} style={{ opacity: 0.28, margin: '0 auto 10px' }} />
              <p className="gl-empty__title">No {filterStatus !== 'all' ? filterStatus : ''} catering orders</p>
              <p className="gl-muted" style={{ fontSize: 12, marginTop: 4 }}>Orders placed from the website land here for review and quotation.</p>
            </div>
          ) : filtered.map(o => (
            <div key={o._id} className="gl-card overflow-hidden" style={{ padding: 0 }}>
              {/* Header */}
              <div className="p-5 flex items-start justify-between gap-4 flex-wrap">
                <div className="flex-1 min-w-0 space-y-3" style={{ minWidth: 240 }}>

                  {/* Name + badges */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="gl-h3">{o.contact_name || o.customer_name}</h3>
                    <span className={`gl-badge capitalize ${statusBadge[o.status] || 'gl-badge--neutral'}`}>{o.status}</span>
                    {o.total_price > 0 && <span className="gl-badge gl-badge--accent">✓ Quoted: ₹{Number(o.total_price).toLocaleString()}</span>}
                  </div>

                  {/* Event info grid */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    {[
                      { label: 'Event Type', value: o.event_type || '—' },
                      { label: 'Event Date', value: o.event_date ? new Date(o.event_date).toLocaleDateString('en-US',{day:'numeric',month:'short',year:'numeric'}) : '—' },
                      { label: 'Guests', value: o.guest_count || o.guests || '—' },
                      { label: 'Final Quote', value: o.total_price > 0 ? `₹${Number(o.total_price).toLocaleString()}` : 'Pending', highlight: o.total_price > 0 },
                    ].map(({ label, value, highlight }) => (
                      <div key={label} style={{
                        background: highlight ? 'var(--gl-accent-soft)' : 'var(--gl-surface-sunken)',
                        border: `1px solid ${highlight ? 'var(--gl-accent-line)' : 'var(--gl-line)'}`,
                        borderRadius: 'var(--gl-r-sm)', padding: '8px 10px',
                      }}>
                        <p style={{ fontSize: 9, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)', marginBottom: 2 }}>{label}</p>
                        <p style={{ fontSize: 13, fontWeight: 800, color: highlight ? 'var(--gl-accent-hover)' : 'var(--gl-ink-strong)' }}>{value}</p>
                      </div>
                    ))}
                  </div>

                  {/* Contact */}
                  {(o.email || o.contact_email) && (
                    <p className="gl-muted" style={{ fontSize: 11 }}>
                      📧 {o.email || o.contact_email}
                      {(o.phone || o.contact_phone) && <span> · 📞 {o.phone || o.contact_phone}</span>}
                    </p>
                  )}

                  {/* ── Menu Selection ── */}
                  {o.menu_selection && (() => {
                    const raw = o.menu_selection || '';
                    const isPkg = raw.startsWith('Package:');
                    let pkgName = '', items = [];
                    if (isPkg) {
                      const parts = raw.split('|');
                      pkgName = parts[0]?.replace('Package:', '').trim();
                      items = (parts[1]?.replace('Items:', '').trim() || '').split(',').map(s => s.trim()).filter(Boolean);
                    } else {
                      items = raw.replace('Custom Menu:', '').trim().split(',').map(s => s.trim()).filter(Boolean);
                    }
                    return (
                      <div style={{ background: 'var(--gl-surface-sunken)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-md)', padding: 14 }}>
                        <div className="flex items-center justify-between gap-2">
                          <p style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)' }}>
                            {isPkg ? '📦 Package' : '🍽 Custom Menu'}
                          </p>
                          {isPkg && pkgName && (
                            <span className="gl-badge gl-badge--accent">{pkgName}</span>
                          )}
                        </div>
                        {items.length > 0 && (
                          <div className="flex flex-wrap gap-1.5" style={{ marginTop: 10 }}>
                            {items.map((item, idx) => (
                              <span key={idx} className="gl-chip" style={{ fontSize: 11 }}>{item}</span>
                            ))}
                          </div>
                        )}
                        {o.quote_value > 0 && (
                          <div className="flex items-center justify-between" style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--gl-line)' }}>
                            <p style={{ fontSize: 10, fontWeight: 700, color: 'var(--gl-ink-muted)' }}>Customer budget estimate</p>
                            <div className="text-right">
                              <p style={{ fontSize: 14, fontWeight: 800, color: '#b45309' }}>₹{Number(o.quote_value).toLocaleString()}</p>
                              {(o.guest_count || o.guests) > 0 && (
                                <p className="gl-muted" style={{ fontSize: 10 }}>₹{(o.quote_value / Number(o.guest_count || o.guests)).toFixed(2)} / guest</p>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Notes */}
                  {o.notes && (
                    <div style={{ background: 'var(--gl-surface-subtle)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-sm)', padding: '8px 12px' }}>
                      <p style={{ fontSize: 9, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)', marginBottom: 2 }}>Customer notes</p>
                      <p style={{ fontSize: 12, color: 'var(--gl-ink-muted)', fontStyle: 'italic' }}>"{o.notes}"</p>
                    </div>
                  )}
                  {o.quotation_message && (
                    <div style={{ background: 'var(--gl-accent-soft)', border: '1px solid var(--gl-accent-line)', borderRadius: 'var(--gl-r-sm)', padding: '8px 12px' }}>
                      <p style={{ fontSize: 9, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-accent-hover)', marginBottom: 2 }}>Quotation note sent</p>
                      <p style={{ fontSize: 12, color: 'var(--gl-ink-muted)' }}>{o.quotation_message}</p>
                    </div>
                  )}
                </div>

                {/* Actions — full width once the card content wraps on small screens. */}
                <div className="flex flex-col gap-2 shrink-0 w-full sm:w-[152px]">
                  {o.status === 'pending' && (
                    <>
                      <button onClick={() => { setSelected(selected === o._id ? null : o._id); if (selected !== o._id && o.quote_value > 0) setPriceForm(String(o.quote_value)); }}
                        className="gl-btn gl-btn-primary gl-btn-sm gl-btn-block">
                        ✉ Send quotation
                      </button>
                      <button onClick={() => updateStatus(o._id, 'confirmed')}
                        disabled={!o.total_price && !o.quotation_message}
                        title={!o.total_price ? 'Send quotation first' : 'Confirm'}
                        className="gl-btn gl-btn-sm gl-btn-block"
                        style={{ background: 'var(--gl-success-soft)', color: '#15803d', border: '1px solid rgba(22,163,74,.28)' }}>
                        {o.total_price ? '✓ Confirm' : '⚠ Needs quote'}
                      </button>
                    </>
                  )}
                  {o.status === 'confirmed' && (
                    <>
                      <button onClick={() => updateStatus(o._id, 'completed')}
                        className="gl-btn gl-btn-sm gl-btn-block"
                        style={{ background: 'var(--gl-info-soft)', color: '#1d4ed8', border: '1px solid rgba(37,99,235,.28)' }}>
                        ✓ Complete
                      </button>
                      <button onClick={() => {
                        if (editMenuOrderId === o._id) { setEditMenuOrderId(null); setEditMenuText(''); }
                        else { setEditMenuOrderId(o._id); setEditMenuText(o.menu_selection || ''); }
                      }}
                        className="gl-btn gl-btn-sm gl-btn-block"
                        style={{ background: 'var(--gl-accent-soft)', color: 'var(--gl-accent-hover)', border: '1px solid var(--gl-accent-line)' }}>
                        ✏ Edit menu
                      </button>
                    </>
                  )}
                  {o.status !== 'cancelled' && o.status !== 'completed' && (
                    <button onClick={() => updateStatus(o._id, 'cancelled')}
                      className="gl-btn gl-btn-sm gl-btn-block"
                      style={{ background: 'var(--gl-error-soft)', color: '#b91c1c', border: '1px solid rgba(220,38,38,.24)' }}>
                      ✕ Cancel
                    </button>
                  )}
                  <button onClick={() => deleteOrder(o._id)}
                    className="gl-btn gl-btn-sm gl-btn-ghost gl-btn-block" style={{ color: 'var(--gl-error)' }}>
                    Delete
                  </button>
                </div>
              </div>

              {/* ── Edit Menu Panel (after confirmation) ── */}
              {editMenuOrderId === o._id && (() => {
                const calcedPrice = recalcPrice(editMenuText, o.guest_count || o.guests);
                const currentPrice = o.total_price || o.quote_value || 0;
                const priceChanged = calcedPrice && Number(calcedPrice) !== Number(currentPrice);
                return (
                  <div className="px-5 pb-5 pt-4 space-y-4" style={{ borderTop: '1px solid var(--gl-accent-line)', background: 'var(--gl-surface-subtle)' }}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="gl-eyebrow" style={{ marginBottom: 0 }}>✏ Edit menu — confirmed order</p>
                      <button onClick={() => { setEditMenuOrderId(null); setEditMenuText(''); setEditNewPrice(''); }}
                        className="gl-btn gl-btn-sm gl-btn-ghost">✕ Close</button>
                    </div>

                    <div style={{ background: 'var(--gl-warning-soft)', border: '1px solid rgba(217,119,6,.24)', borderRadius: 'var(--gl-r-sm)', padding: '8px 12px' }}>
                      <p style={{ fontSize: 11, fontWeight: 700, color: '#b45309' }}>⚠ Editing a confirmed order — saving updates the menu and recalculates the price.</p>
                    </div>

                    {/* Menu text editor */}
                    <div>
                      <label className="gl-label">Menu Selection</label>
                      <textarea
                        value={editMenuText}
                        onChange={e => {
                          setEditMenuText(e.target.value);
                          const calc = recalcPrice(e.target.value, o.guest_count || o.guests);
                          setEditNewPrice(calc);
                        }}
                        rows={4}
                        placeholder="e.g. Package: Royal Banquet | Items: Mutton Biryani, Chicken Tikka, Dal Makhani"
                        className="gl-input gl-textarea w-full"
                      />
                      <p className="gl-muted" style={{ fontSize: 10, marginTop: 4 }}>
                        Use format: <span style={{ color: 'var(--gl-ink)' }}>Package: [Name] | Items: [item1, item2…]</span> or <span style={{ color: 'var(--gl-ink)' }}>Custom Menu: [item ×qty, …]</span>
                      </p>
                    </div>

                    {/* Live price recalculation block */}
                    <div className="grid grid-cols-3 gap-3" style={{
                      padding: 14, borderRadius: 'var(--gl-r-md)',
                      background: priceChanged ? 'var(--gl-success-soft)' : 'var(--gl-surface-sunken)',
                      border: `1px solid ${priceChanged ? 'rgba(22,163,74,.3)' : 'var(--gl-line)'}`,
                    }}>
                      <div>
                        <p style={{ fontSize: 9, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)', marginBottom: 2 }}>Guests</p>
                        <p style={{ fontSize: 18, fontWeight: 800, color: 'var(--gl-ink-strong)' }}>{o.guest_count || o.guests || '—'}</p>
                      </div>
                      <div>
                        <p style={{ fontSize: 9, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)', marginBottom: 2 }}>Current price</p>
                        <p style={{ fontSize: 18, fontWeight: 800, color: '#b45309' }}>{currentPrice > 0 ? `₹${Number(currentPrice).toLocaleString()}` : '—'}</p>
                      </div>
                      <div>
                        <p style={{ fontSize: 9, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: priceChanged ? '#15803d' : 'var(--gl-ink-faint)', marginBottom: 2 }}>New price</p>
                        {calcedPrice ? (
                          <p style={{ fontSize: 18, fontWeight: 800, color: priceChanged ? '#15803d' : 'var(--gl-ink-muted)' }}>
                            ₹{Number(calcedPrice).toLocaleString()}
                            {priceChanged && <span style={{ fontSize: 10, fontWeight: 700, marginLeft: 4 }}>↑ updated</span>}
                          </p>
                        ) : (
                          <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--gl-ink-faint)' }}>Auto-calc…</p>
                        )}
                      </div>
                    </div>

                    {/* Manual price override */}
                    <div>
                      <label className="gl-label">
                        Override price (₹) <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--gl-ink-muted)' }}>— leave blank to use the auto-calculated price</span>
                      </label>
                      <input
                        type="number" min="0"
                        value={editNewPrice}
                        onChange={e => setEditNewPrice(e.target.value)}
                        placeholder={calcedPrice || 'e.g. 3500'}
                        className="gl-input w-full"
                      />
                      {editNewPrice && Number(o.guest_count || o.guests) > 0 && (
                        <p style={{ fontSize: 10, fontWeight: 700, color: 'var(--gl-accent-hover)', marginTop: 4 }}>
                          = ₹{(Number(editNewPrice) / Number(o.guest_count || o.guests)).toFixed(2)} per guest
                        </p>
                      )}
                    </div>

                    <div className="flex gap-2 flex-wrap">
                      <button onClick={() => handleSaveMenuEdit(o._id, o.guest_count || o.guests)} disabled={savingMenuEdit}
                        className="gl-btn gl-btn-primary">
                        {savingMenuEdit
                          ? <><RefreshCw size={13} className="animate-spin" /> Saving…</>
                          : <>✓ Save menu {editNewPrice ? `& update price to ₹${Number(editNewPrice).toLocaleString()}` : 'changes'}</>
                        }
                      </button>
                      <button onClick={() => { setEditMenuOrderId(null); setEditMenuText(''); setEditNewPrice(''); }}
                        className="gl-btn gl-btn-secondary">Cancel</button>
                    </div>
                  </div>
                );
              })()}

              {/* ── Quotation Form ── */}
              {selected === o._id && (
                <div className="px-5 pb-5 pt-4 space-y-4" style={{ borderTop: '1px solid var(--gl-accent-line)', background: 'var(--gl-accent-soft)' }}>
                  <p className="gl-eyebrow" style={{ marginBottom: 0 }}>✉ Quotation — sent to customer &amp; confirms the order</p>

                  {/* Summary row */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 md:gap-3">
                    {[
                      { label: 'Guests', value: o.guest_count || o.guests || '—', color: 'var(--gl-ink-strong)' },
                      { label: 'Customer estimate', value: o.quote_value > 0 ? `₹${Number(o.quote_value).toLocaleString()}` : '—', color: '#b45309' },
                      { label: 'Est. per head', value: o.quote_value > 0 && (o.guest_count || o.guests) > 0 ? `₹${(o.quote_value / Number(o.guest_count || o.guests)).toFixed(2)}` : '—', color: '#15803d' },
                    ].map(s => (
                      <div key={s.label} style={{ background: 'var(--gl-surface)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-sm)', padding: '10px 12px' }}>
                        <p style={{ fontSize: 9, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)', marginBottom: 2 }}>{s.label}</p>
                        <p style={{ fontSize: 18, fontWeight: 800, color: s.color }}>{s.value}</p>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="gl-label" htmlFor={`cat-quote-${o._id}`}>
                        Your quote (₹) *
                        {o.quote_value > 0 && <span style={{ fontSize: 11, fontWeight: 500, color: '#b45309', marginLeft: 4 }}>· customer estimated ₹{Number(o.quote_value).toLocaleString()}</span>}
                      </label>
                      <input id={`cat-quote-${o._id}`} type="number" value={priceForm} onChange={e => setPriceForm(e.target.value)}
                        placeholder={o.quote_value ? String(o.quote_value) : 'e.g. 2500'}
                        className="gl-input w-full" />
                      {priceForm && Number(o.guest_count || o.guests) > 0 && (
                        <p style={{ fontSize: 10, fontWeight: 700, color: 'var(--gl-accent-hover)', marginTop: 4 }}>
                          = ₹{(Number(priceForm) / Number(o.guest_count || o.guests)).toFixed(2)} per guest
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="gl-label" htmlFor={`cat-quote-msg-${o._id}`}>Message to Customer</label>
                      <textarea id={`cat-quote-msg-${o._id}`} value={quotationMsg} onChange={e => setQuotationMsg(e.target.value)} rows={3}
                        placeholder="e.g. Includes serving staff, cutlery, setup…"
                        className="gl-input gl-textarea w-full" />
                    </div>
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    <button onClick={() => handleSendQuotation(o._id)} disabled={sendingQuote}
                      className="gl-btn gl-btn-primary">
                      {sendingQuote ? <><RefreshCw size={13} className="animate-spin" /> Sending…</> : '✓ Send quotation & confirm'}
                    </button>
                    <button onClick={() => { setSelected(null); setPriceForm(''); setQuotationMsg(''); }}
                      className="gl-btn gl-btn-secondary">Cancel</button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Cancel Confirmation Dialog */}
      <AnimatePresence>
        {catCancelConfirm && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="gl-modal-backdrop">
            <motion.div initial={{ scale: 0.92, y: 16 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.92, y: 16 }}
              className="gl-modal" style={{ maxWidth: 400, textAlign: 'center' }}>
              <div style={{
                width: 60, height: 60, margin: '0 auto 16px', borderRadius: '50%',
                background: 'var(--gl-error-soft)', border: '1px solid rgba(220,38,38,.22)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26,
              }}>😔</div>
              <h3 className="gl-h3">Cancel this catering order?</h3>
              <p className="gl-muted" style={{ fontSize: 13, marginTop: 6 }}>
                Cancelling <strong style={{ color: 'var(--gl-ink-strong)' }}>{catCancelConfirm.name}</strong>'s order will:
              </p>
              <div style={{
                marginTop: 14, textAlign: 'left', borderRadius: 'var(--gl-r-sm)',
                background: 'var(--gl-error-soft)', border: '1px solid rgba(220,38,38,.2)', padding: '10px 12px',
              }}>
                <p style={{ fontSize: 12, color: '#b91c1c', fontWeight: 600 }}>✕ Mark the order as cancelled</p>
                <p style={{ fontSize: 12, color: '#b91c1c', fontWeight: 600, marginTop: 4 }}>✉ Send a sincere apology email to the customer</p>
              </div>
              <div className="flex gap-3" style={{ marginTop: 20 }}>
                <button onClick={() => setCatCancelConfirm(null)} className="gl-btn gl-btn-secondary gl-btn-block">Keep order</button>
                <button onClick={confirmCatCancel} className="gl-btn gl-btn-danger gl-btn-block">Cancel &amp; apologise</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
const PasswordField = ({ id, value, onChange, placeholder, required, autoComplete = 'new-password', invalid }) => {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input id={id} type={show ? 'text' : 'password'} value={value} onChange={onChange}
        placeholder={placeholder} required={required} autoComplete={autoComplete}
        className={`gl-input${invalid ? ' is-invalid' : ''}`} style={{ paddingRight: 44 }} />
      <button type="button" onClick={() => setShow(s => !s)}
        className="absolute top-1/2 -translate-y-1/2"
        style={{ right: 12, color: 'var(--gl-ink-faint)' }}
        aria-label={show ? 'Hide password' : 'Show password'}>
        <Eye size={16} />
      </button>
    </div>
  );
};

// ─── MENU MASTER ─────────────────────────────────────────────────────────────
const MenuMaster = ({ menu: ctxMenu, updateMenuStock, toggleMenuAvailability, ingredients, updateIngredientStock }) => {
  const [menuItems, setMenuItems] = useState([]);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [msg, setMsg] = useState({ text: '', type: '' });
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: '', category: 'Biryani', price: '', description: '', image_url: '',
    spice_level: 1, is_veg: false, is_halal: true,
    stock: 100,
  });
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageError, setImageError] = useState('');
  const fileInputRef = useRef(null);
  const sf = f => e => setForm(p => ({ ...p, [f]: e.target.value }));
  const sb = f => e => setForm(p => ({ ...p, [f]: e.target.checked }));

  const flash = (text, type = 'success') => { setMsg({ text, type }); setTimeout(() => setMsg({ text: '', type: '' }), 3000); };

  // Sync from context
  useEffect(() => { setMenuItems(ctxMenu || []); }, [ctxMenu]);

  const categories = ['Appetizers', 'Beverages', 'Biryani', 'Curries', 'Desserts', 'Dosa', 'Pulao', 'Street Style', 'Tiffins'];

  const filtered = menuItems.filter(item => {
    const matchSearch = !search || item.name.toLowerCase().includes(search.toLowerCase()) || (item.category || '').toLowerCase().includes(search.toLowerCase());
    const matchCat = catFilter === 'all' || item.category === catFilter;
    return matchSearch && matchCat;
  });

  const openAdd = () => {
    setEditItem(null);
    setImageError('');
    setForm({ name: '', category: 'Biryani', price: '', description: '', image_url: '', spice_level: 1, is_veg: false, is_halal: true, stock: 100 });
    setShowAddModal(true);
  };

  const openEdit = (item) => {
    setEditItem(item);
    setImageError('');
    setForm({
      name: item.name, category: item.category, price: item.price,
      description: item.description || '', image_url: item.image_url || '',
      spice_level: item.spice_level ?? 1,
      is_veg: item.is_veg || false, is_halal: item.is_halal !== false,
      stock: item.stock || 100,
    });
    setShowAddModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = { ...form, price: parseFloat(form.price), spice_level: Number(form.spice_level), stock: Number(form.stock) };
      if (editItem) {
        await menuAPI.update(editItem._id || editItem.id, payload);
        flash('Item updated!');
      } else {
        await menuAPI.create(payload);
        flash('Item added to menu!');
      }
      setShowAddModal(false);
      // Refresh via API
      const res = await menuAPI.getAll();
      setMenuItems(res.data || []);
    } catch (err) { flash(err.message, 'error'); }
    finally { setSubmitting(false); }
  };

  const [menuDelConfirm, setMenuDelConfirm] = useState(null);
  const handleDeleteClick = (id) => setMenuDelConfirm(id);
  const handleDelete = async (id) => {
    setMenuDelConfirm(null);
    try {
      await menuAPI.delete(id);
      setMenuItems(prev => prev.filter(i => (i._id || i.id) !== id));
      flash('Item removed');
    } catch (err) { flash(err.message, 'error'); }
  };

  // Uploads the picked file straight to Supabase Storage and keeps the returned
  // public URL in form state; the item is only saved when the form is submitted.
  const handleImagePick = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // allow re-picking the same file after a failed upload
    if (!file) return;
    if (!/^image\//.test(file.type)) { setImageError('Choose a JPG, PNG, WebP or AVIF image.'); return; }
    if (file.size > 5 * 1024 * 1024) { setImageError('Image must be 5 MB or smaller.'); return; }

    setImageError('');
    setUploadingImage(true);
    try {
      const res = await menuAPI.uploadImage(file);
      const url = res?.data?.url;
      if (!url) throw new Error('Upload did not return an image URL.');
      setForm(p => ({ ...p, image_url: url }));
    } catch (err) {
      setImageError(err.message || 'Upload failed.');
    } finally {
      setUploadingImage(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <span className="gl-eyebrow">Menu</span>
          <h2 className="gl-h2" style={{ marginTop: 2 }}>Menu Master</h2>
          <p className="gl-muted">{menuItems.length} items · {filtered.length} shown</p>
        </div>
        <button onClick={openAdd} className="gl-btn gl-btn-primary">
          <Plus size={14} /> Add item
        </button>
      </div>

      <AnimatePresence>{msg.text && <Flash msg={msg} />}</AnimatePresence>

      {/* Search + category filters */}
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text" placeholder="Search items by name or category…"
            value={search} onChange={e => setSearch(e.target.value)}
            className="gl-input w-full" style={{ paddingLeft: 38, paddingRight: 34 }}
          />
          {search && (
            <button onClick={() => setSearch('')} aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700">
              <X size={14} />
            </button>
          )}
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {['all', ...categories].map(c => (
            <button key={c} onClick={() => setCatFilter(c)}
              className={`gl-chip shrink-0 ${catFilter === c ? 'is-active' : ''}`}>
              {c}
            </button>
          ))}
        </div>
      </div>

      {/* Menu grid */}
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4" style={{ alignItems: 'stretch' }}>
        {filtered.map(item => {
          const id = item._id || item.id;
          const avail = item.is_available ?? item.available ?? true;
          return (
            <div key={id} className="gl-card gl-card--interactive flex flex-col" style={{ padding: 0, overflow: 'hidden' }}>
              {/* Photo band: uploaded image when present, otherwise the curated
                  local fallback that menuImage.js already knows how to resolve. */}
              <div style={{ position: 'relative', height: 140, background: 'var(--gl-surface-sunken)' }}>
                <img
                  src={resolveMenuImage(item)}
                  alt={item.name}
                  loading="lazy"
                  decoding="async"
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
                {/* Solid pills — the soft tints are unreadable on a photo. */}
                <span className="gl-badge" style={{ position: 'absolute', top: 8, left: 8, background: 'rgba(255,255,255,0.94)', color: 'var(--gl-ink-strong)', borderColor: 'var(--gl-line-strong)', boxShadow: 'var(--gl-shadow-1)' }}>
                  {item.category}
                </span>
                <span className="gl-badge" style={{ position: 'absolute', top: 8, right: 8, background: 'rgba(255,255,255,0.94)', color: avail ? '#15803d' : 'var(--gl-ink-muted)', borderColor: avail ? 'rgba(22,163,74,.28)' : 'var(--gl-line-strong)', boxShadow: 'var(--gl-shadow-1)' }}>
                  {avail ? 'Available' : 'Off menu'}
                </span>
              </div>
              <div className="flex flex-col" style={{ padding: 16, flex: 1 }}>
                <div className="flex items-start justify-between gap-3">
                  <h4 className="truncate" style={{ fontSize: 15, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{item.name}</h4>
                  <span className={`gl-badge shrink-0 ${item.is_veg ? 'gl-badge--success' : 'gl-badge--warning'}`}>
                    <span style={{ width: 6, height: 6, borderRadius: 999, background: item.is_veg ? 'var(--gl-success)' : 'var(--gl-accent)' }} />
                    {item.is_veg ? 'Veg' : 'Non-veg'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2" style={{ marginTop: 10 }}>
                  <span style={{ fontSize: 20, fontWeight: 800, color: 'var(--gl-accent)', letterSpacing: '-.02em' }}>
                    ₹{(item.price || 0).toFixed(0)}
                  </span>
                  <SpiceMeter level={item.spice_level ?? 1} size={14} showLabel />
                </div>
                {/* Rendered once: the description used to appear twice per card. */}
                <p className="gl-muted" style={{
                  fontSize: 12, lineHeight: 1.5, marginTop: 8, minHeight: 36,
                  display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
                }}>
                  {item.description || 'No description yet.'}
                </p>
                <div className="flex items-center gap-2" style={{ marginTop: 'auto', paddingTop: 14 }}>
                  <button onClick={() => toggleMenuAvailability(id)}
                    className={`gl-btn gl-btn-sm flex-1 ${avail ? 'gl-btn-secondary' : 'gl-btn-primary'}`}>
                    {avail ? 'Disable' : 'Enable'}
                  </button>
                  <button onClick={() => openEdit(item)} title="Edit menu item" aria-label="Edit menu item"
                    className="gl-btn gl-btn-secondary gl-btn-sm">
                    <Edit2 size={13} />
                  </button>
                  <button onClick={() => handleDeleteClick(id)} title="Delete menu item" aria-label="Delete menu item"
                    className="gl-btn gl-btn-sm"
                    style={{ color: 'var(--gl-error)', border: '1px solid rgba(220,38,38,.24)', background: 'rgba(220,38,38,.06)' }}>
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
        {filtered.length === 0 && (
          <div className="gl-empty col-span-full">
            <FileText size={30} style={{ opacity: 0.4 }} />
            <p className="gl-empty__title">{search ? 'No items match your search' : 'No menu items yet'}</p>
            <p className="gl-muted" style={{ fontSize: 12 }}>
              {search ? 'Try a different name or category.' : 'Use “Add item” to build the menu.'}
            </p>
          </div>
        )}
      </div>

      {/* Add/Edit Item Modal */}
      <AnimatePresence>
        {showAddModal && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="gl-modal-backdrop" style={{ alignItems: 'flex-start', overflowY: 'auto' }}>
            <motion.div initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.96, opacity: 0 }}
              className="gl-modal" style={{ padding: 0, maxWidth: 620, margin: '0 auto', background: 'var(--gl-surface)' }}>
              <div className="flex items-center justify-between p-6" style={{ borderBottom: '1px solid var(--gl-line)' }}>
                <h3 className="gl-h3">{editItem ? 'Edit menu item' : 'Add new item'}</h3>
                <button onClick={() => setShowAddModal(false)} aria-label="Close"
                  className="gl-btn gl-btn-ghost gl-btn-sm" style={{ width: 32, padding: 0 }}>
                  <X size={16} />
                </button>
              </div>
              <form onSubmit={handleSubmit} className="p-6 space-y-4">
                {/* Dish photo — uploaded to Supabase Storage, URL saved on the item */}
                <div>
                  <label className="gl-label">Dish photo</label>
                  <div className="flex items-center gap-3">
                    <div style={{ position: 'relative', width: 92, height: 92, borderRadius: 'var(--gl-r-md)', overflow: 'hidden', border: '1px solid var(--gl-line)', background: 'var(--gl-surface-sunken)', flexShrink: 0 }}>
                      {form.image_url ? (
                        <img src={form.image_url} alt="Selected dish" loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                      ) : (
                        <span style={{ display: 'flex', height: '100%', width: '100%', alignItems: 'center', justifyContent: 'center', color: 'var(--gl-ink-faint)' }}>
                          <Utensils size={22} />
                        </span>
                      )}
                      {uploadingImage && (
                        <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,.74)' }}>
                          <Loader size={18} className="animate-spin" style={{ color: 'var(--gl-accent)' }} />
                        </span>
                      )}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="flex items-center gap-2 flex-wrap">
                        <button type="button" onClick={() => fileInputRef.current?.click()} disabled={uploadingImage}
                          className="gl-btn gl-btn-secondary gl-btn-sm">
                          <Upload size={13} /> {form.image_url ? 'Replace photo' : 'Upload photo'}
                        </button>
                        {form.image_url && (
                          <button type="button" disabled={uploadingImage}
                            onClick={() => { setImageError(''); setForm(p => ({ ...p, image_url: '' })); }}
                            className="gl-btn gl-btn-ghost gl-btn-sm" style={{ color: 'var(--gl-error)' }}>
                            <X size={13} /> Remove
                          </button>
                        )}
                      </div>
                      <p className={imageError ? 'gl-error-text' : 'gl-help'} style={{ marginTop: 6 }}>
                        {imageError || 'JPG, PNG, WebP or AVIF · up to 5 MB · stored in Supabase'}
                      </p>
                    </div>
                  </div>
                  <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif"
                    onChange={handleImagePick} style={{ display: 'none' }} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <label className="gl-label">Item Name *</label>
                    <input required type="text" value={form.name} onChange={sf('name')} placeholder="e.g. Chicken Biryani"
                      className="gl-input w-full" />
                  </div>
                  <div>
                    <label className="gl-label">Category *</label>
                    <select required value={form.category} onChange={sf('category')}
                      className="gl-input w-full">
                      {categories.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="gl-label">Price (₹) *</label>
                    <input required type="number" min="0" step="0.5" value={form.price} onChange={sf('price')} placeholder="0.00"
                      className="gl-input w-full" />
                  </div>
                  <div className="col-span-2">
                    <label className="gl-label">Spice level</label>
                    <SpicePicker value={Number(form.spice_level)} onChange={v => setForm(p => ({ ...p, spice_level: v }))} />
                  </div>
                  <div className="col-span-2">
                    <label className="gl-label">Description</label>
                    <textarea value={form.description} onChange={sf('description')} rows={2} placeholder="Short description..."
                      className="gl-input w-full" />
                  </div>
                  <div className="flex items-center gap-6">
                    <label className="flex items-center gap-2 cursor-pointer">
                      {/* Veg / Non-Veg radio buttons */}
                      <button type="button" onClick={() => setForm(p => ({ ...p, is_veg: true, is_halal: false }))}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl border text-xs font-black whitespace-nowrap transition-all ${form.is_veg ? 'bg-green-50 border-green-500 text-green-700' : 'bg-white border-slate-200 text-slate-500 hover:text-green-700'}`}>
                        <span className="w-2.5 h-2.5 rounded-full bg-green-500 shrink-0" /> VEG
                      </button>
                      <button type="button" onClick={() => setForm(p => ({ ...p, is_veg: false }))}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl border text-xs font-black whitespace-nowrap transition-all ${!form.is_veg ? 'bg-orange-50 border-orange-500 text-orange-700' : 'bg-white border-slate-200 text-slate-500 hover:text-orange-700'}`}>
                        <span className="w-2.5 h-2.5 rounded-full bg-orange-500 shrink-0" /> NON-VEG
                      </button>
                    </label>
                    {!form.is_veg && (
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={form.is_halal} onChange={sb('is_halal')} className="w-4 h-4 rounded accent-primary" />
                        <span className="text-sm text-slate-700 font-bold">Halal</span>
                      </label>
                    )}
                  </div>
                </div>
                <div className="flex gap-3 pt-2">
                  <button type="button" onClick={() => setShowAddModal(false)}
                    className="gl-btn gl-btn-secondary flex-1">
                    Cancel
                  </button>
                  <button type="submit" disabled={submitting}
                    className="gl-btn gl-btn-primary flex-1">
                    {submitting ? <Loader size={15} className="animate-spin" /> : <Save size={15} />}
                    {editItem ? 'UPDATE ITEM' : 'ADD ITEM'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Ingredient Manager */}
      <IngredientManager ingredients={ingredients} updateIngredientStock={updateIngredientStock} />

      {/* Waste Management */}
      <WasteManagement ingredients={ingredients} />

      <ConfirmDialog
        open={!!menuDelConfirm}
        title="Remove Menu Item?"
        message="Are you sure you want to remove this menu item? This action cannot be undone."
        confirmText="Remove Item"
        onCancel={() => setMenuDelConfirm(null)}
        onConfirm={() => handleDelete(menuDelConfirm)}
      />
    </div>
  );
};

// ─── WASTE MANAGEMENT ─────────────────────────────────────────────────────────
const WasteManagement = ({ ingredients }) => {
  const [entries, setEntries] = useState([]);
  const [wasteType, setWasteType] = useState('ingredients'); // 'ingredients' | 'food_items'
  const [menuItems, setMenuItems] = useState([]);
  const [form, setForm] = useState({ ingredient_id: '', quantity: '', reason: 'spoilage', notes: '', waste_date: '' });
  const [showForm, setShowForm] = useState(false);
  const [msg, setMsg] = useState({ text: '', type: 'success' });
  const [wasteLoading, setWasteLoading] = useState(true);
  const [wasteFilter, setWasteFilter] = useState('all'); // 'all' | 'ingredient' | 'menu_item'
  const [wasteDelConfirm, setWasteDelConfirm] = useState(null);

  const loadWaste = useCallback(async () => {
    setWasteLoading(true);
    try { const r = await wasteAPI.getAll(); setEntries(r.data || []); }
    catch {} finally { setWasteLoading(false); }
  }, []);

  useEffect(() => {
    loadWaste();
    menuAPI.getAll().then(r => setMenuItems(r.data || [])).catch(() => {});
  }, [loadWaste]);

  const REASONS = ['spoilage', 'overcooking', 'expiry', 'spillage', 'quality_reject', 'other'];

  const flash = (t, type = 'success') => { setMsg({ text: t, type }); setTimeout(() => setMsg({ text: '', type: 'success' }), 3000); };

  const handleAdd = async (e) => {
    e.preventDefault();
    let item_name, unit, unit_cost_at_time, ingredient_id, menu_item_id, item_type;
    if (wasteType === 'ingredients') {
      const ing = ingredients.find(i => (i._id || i.id) === form.ingredient_id);
      if (!ing) return;
      item_name = ing.name; unit = ing.unit;
      unit_cost_at_time = ing.unit_cost || ing.unitCost || 0;
      ingredient_id = ing._id || ing.id; item_type = 'ingredient';
    } else { // food_items
      const mi = menuItems.find(i => (i._id || i.id) === form.ingredient_id);
      if (!mi) return;
      item_name = mi.name; unit = 'pcs';
      unit_cost_at_time = mi.price || 0;
      menu_item_id = mi._id || mi.id; item_type = 'menu_item';
    }
    try {
      await wasteAPI.create({
        ingredient_id, menu_item_id, item_type, item_name,
        quantity_wasted: Number(form.quantity), unit,
        unit_cost_at_time, reason: form.reason, notes: form.notes,
        waste_date: form.waste_date || new Date().toISOString(),
      });
      setForm({ ingredient_id: '', quantity: '', reason: 'spoilage', notes: '', waste_date: '' });
      setShowForm(false);
      flash(`Waste logged: ${item_name} — ${form.quantity} ${unit}`);
      loadWaste();
    } catch (err) { flash('Failed to log waste: ' + (err.message || 'Error'), 'error'); }
  };

  const handleDelete = async (id) => {
    try { await wasteAPI.delete(id); setEntries(prev => prev.filter(e => (e._id||e.id) !== id)); flash('Entry deleted'); }
    catch (err) { flash('Delete failed: ' + (err.message || 'Error'), 'error'); }
  };

  const filteredEntries = wasteFilter === 'all' ? entries : entries.filter(e => (e.item_type || 'ingredient') === wasteFilter);
  const totalCost = filteredEntries.reduce((s, e) => s + (e.total_loss || e.cost || 0), 0);
  const byReason = REASONS.map(r => ({ reason: r, count: filteredEntries.filter(e => e.reason === r).length, cost: filteredEntries.filter(e => e.reason === r).reduce((s, e) => s + (e.total_loss || e.cost || 0), 0) })).filter(r => r.count > 0);

  return (
    <div className="space-y-6 mt-12">
      <div className="gl-section-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="gl-eyebrow">Kitchen</span>
          <h3 className="gl-h3" style={{ marginTop: 2, display: 'flex', alignItems: 'center', gap: 7 }}>
            <Trash2 size={17} style={{ color: 'var(--gl-error)' }} />
            Waste Management
          </h3>
          <p className="gl-muted">Track ingredient and food waste, and what it costs the kitchen.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {[['all', 'All'], ['ingredient', 'Inventory waste'], ['menu_item', 'Food waste']].map(([val, label]) => (
              <button key={val} type="button" onClick={() => setWasteFilter(val)}
                className={`gl-chip shrink-0 ${wasteFilter === val ? 'is-active' : ''}`}>{label}</button>
            ))}
          </div>
          <button onClick={() => setShowForm(s => !s)} className="gl-btn gl-btn-primary">
            <Plus size={14} /> {showForm ? 'Close form' : 'Log waste'}
          </button>
        </div>
      </div>

      {msg.text && (
        <p className={`gl-badge ${msg.type === 'error' ? 'gl-badge--error' : 'gl-badge--success'}`}
          style={{ padding: '8px 12px', fontSize: 12 }}>
          {msg.text}
        </p>
      )}

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'Total entries', value: filteredEntries.length, color: 'var(--gl-error)' },
          { label: 'Total loss', value: `₹${totalCost.toFixed(0)}`, color: 'var(--gl-accent)' },
          { label: 'This week', value: filteredEntries.filter(e => new Date(e.date) > new Date(Date.now() - 7*86400000)).length, color: '#b45309' },
          { label: 'Top reason', value: (byReason.sort((a,b)=>b.count-a.count)[0]?.reason || '—').replace('_', ' '), color: 'var(--gl-ink)' },
        ].map(c => (
          <div key={c.label} className="gl-card" style={{ padding: 16, textAlign: 'center' }}>
            <p className="gl-muted" style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase' }}>{c.label}</p>
            <p className="capitalize" style={{ marginTop: 4, fontSize: 22, fontWeight: 800, color: c.color, letterSpacing: '-.02em' }}>{c.value}</p>
          </div>
        ))}
      </div>

      {/* Log Waste Form */}
      <AnimatePresence>
        {showForm && (
          <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}
            className="gl-panel">
            <h4 className="gl-h3" style={{ marginBottom: 16 }}>Log waste entry</h4>
            <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
              <div>
                {/* Type selector */}
          <div className="flex gap-1.5 mb-2">
            {[['ingredients', 'Ingredients'], ['food_items', 'Food items']].map(([val, label]) => (
              <button key={val} type="button" onClick={() => { setWasteType(val); setForm(p => ({ ...p, ingredient_id: '' })); }}
                className={`gl-chip ${wasteType === val ? 'is-active' : ''}`}>{label}</button>
            ))}
          </div>
                <label className="gl-label">{wasteType === 'ingredients' ? 'Ingredient' : 'Food Item'} *</label>
                <select required value={form.ingredient_id} onChange={e => setForm(p => ({ ...p, ingredient_id: e.target.value }))}
                  className="gl-input w-full">
                  <option value="">Select {wasteType === 'ingredients' ? 'ingredient' : 'food item'}...</option>
                  {wasteType === 'ingredients'
                    ? ingredients.map(i => <option key={i._id || i.id} value={i._id || i.id}>{i.name} ({i.unit})</option>)
                    : menuItems.map(i => <option key={i._id || i.id} value={i._id || i.id}>{i.name} (₹{i.price})</option>)
                  }
                </select>
              </div>
              <div>
                <label className="gl-label">Quantity Wasted *</label>
                <input type="number" required min="0.01" step="0.01" value={form.quantity} onChange={e => setForm(p => ({ ...p, quantity: e.target.value }))}
                  className="gl-input w-full" />
              </div>
              <div>
                <label className="gl-label">Reason *</label>
                <select value={form.reason} onChange={e => setForm(p => ({ ...p, reason: e.target.value }))}
                  className="gl-input w-full">
                  {REASONS.map(r => <option key={r} value={r}>{r.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase())}</option>)}
                </select>
              </div>
              <div>
                <label className="gl-label">Notes</label>
                <input type="text" value={form.notes} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))} placeholder="Optional details..."
                  className="gl-input w-full" />
              </div>
              <div>
                <label className="gl-label" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Calendar size={11} /> Date of Waste
                </label>
                <input type="date" value={form.waste_date}
                  max={new Date().toISOString().split('T')[0]}
                  onChange={e => setForm(p => ({ ...p, waste_date: e.target.value }))}
                  placeholder="Leave blank for today"
                  className="gl-input w-full" />
              </div>
              <div className="md:col-span-2 flex gap-3">
                <button type="submit" className="gl-btn gl-btn-primary"><Plus size={13} /> Log waste</button>
                <button type="button" onClick={() => setShowForm(false)} className="gl-btn gl-btn-secondary">Cancel</button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Waste Log Table */}
      {filteredEntries.length > 0 ? (
        <div className="gl-table-wrap">
          <table className="gl-table" style={{ minWidth: 620 }}>
            <thead>
              <tr>
                <th>Date</th>
                <th>Item</th>
                <th>Qty</th>
                <th>Reason</th>
                <th className="is-num">Loss</th>
                <th>Notes</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filteredEntries.slice(0, 20).map(e => (
                <tr key={e._id || e.id}>
                  <td className="whitespace-nowrap" style={{ color: 'var(--gl-ink-muted)', fontSize: 12 }}>
                    {new Date(e.created_at || e.date).toLocaleDateString(undefined, { day: '2-digit', month: 'short' })}
                  </td>
                  <td style={{ fontWeight: 700, color: 'var(--gl-ink)' }}>{e.item_name || e.ingredient_name}</td>
                  <td className="whitespace-nowrap">{e.quantity_wasted || e.quantity} {e.unit}</td>
                  <td><span className="gl-badge gl-badge--error capitalize">{(e.reason||'').replace('_',' ')}</span></td>
                  <td className="is-num" style={{ fontWeight: 700, color: 'var(--gl-error)' }}>₹{(e.total_loss || e.cost || 0).toFixed(2)}</td>
                  <td style={{ color: 'var(--gl-ink-muted)', fontSize: 12 }}>{e.notes || '—'}</td>
                  <td style={{ textAlign: 'right', width: 48 }}>
                    <button onClick={() => setWasteDelConfirm(e._id || e.id)} aria-label="Delete waste entry"
                      className="gl-btn gl-btn-sm gl-btn-ghost" style={{ color: 'var(--gl-error)', width: 30, padding: 0 }}>
                      <Trash2 size={13} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="gl-empty">
          <Trash2 size={30} style={{ opacity: 0.4 }} />
          <p className="gl-empty__title">No waste logged yet</p>
          <p className="gl-muted" style={{ fontSize: 12 }}>Use “Log waste” to record the first entry.</p>
        </div>
      )}

      <ConfirmDialog
        open={!!wasteDelConfirm}
        title="Delete waste entry?"
        message="This removes the entry from the loss report. It cannot be undone."
        confirmText="Delete entry"
        onCancel={() => setWasteDelConfirm(null)}
        onConfirm={() => { const id = wasteDelConfirm; setWasteDelConfirm(null); handleDelete(id); }}
      />
    </div>
  );
};
const IngredientManager = ({ ingredients, updateIngredientStock }) => {
  const [localIngredients, setLocalIngredients] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [newIng, setNewIng] = useState({ name: '', unit: 'kg', stock: 0, min_stock: 0, unit_cost: 0, category: 'other' });
  const [editForm, setEditForm] = useState({ name: '', unit: 'kg', stock: 0, min_stock: 0, unit_cost: 0 });
  const [msg, setMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => { setLocalIngredients(ingredients); }, [ingredients]);

  const flash = (text) => { setMsg(text); setTimeout(() => setMsg(''), 3000); };

  const handleAdd = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await ingredientsAPI.create({ ...newIng, stock: Number(newIng.stock), min_stock: Number(newIng.min_stock), unit_cost: Number(newIng.unit_cost) });
      flash('Ingredient added!');
      setShowAdd(false);
      setNewIng({ name: '', unit: 'kg', stock: 0, min_stock: 0, unit_cost: 0, category: 'other' });
      const res = await ingredientsAPI.getAll();
      setLocalIngredients(res.data || []);
    } catch (err) { flash(err.message); }
    finally { setSubmitting(false); }
  };

  const openEdit = (ing) => {
    setEditItem(ing);
    setEditForm({ name: ing.name, unit: ing.unit || 'kg', stock: ing.stock || 0, min_stock: ing.min_stock || ing.minStock || 0, unit_cost: ing.unit_cost || ing.unitCost || 0 });
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    const id = editItem._id || editItem.id;
    try {
      await ingredientsAPI.update(id, { ...editForm, stock: Number(editForm.stock), min_stock: Number(editForm.min_stock), unit_cost: Number(editForm.unit_cost) });
      flash('Ingredient updated!');
      setEditItem(null);
      const res = await ingredientsAPI.getAll();
      setLocalIngredients(res.data || []);
    } catch (err) { flash(err.message); }
    finally { setSubmitting(false); }
  };

  const [ingrDelConfirm, setIngrDelConfirm] = useState(null);
  const handleDeleteIngredientClick = (id) => setIngrDelConfirm(id);
  const handleDelete = async (id) => {
    setIngrDelConfirm(null);
    try {
      await ingredientsAPI.delete(id);
      setLocalIngredients(prev => prev.filter(i => (i._id || i.id) !== id));
      flash('Ingredient deleted.');
    } catch (err) { flash(err.message); }
  };

  const UNITS = ['kg', 'g', 'liters', 'ml', 'units', 'pieces', 'pounds', 'gallons'];

  const ING_GROUPS = [
    { key:'all',        label:'All',               emoji:'📦' },
    { key:'chicken',    label:'Chicken',            emoji:'🍗' },
    { key:'mutton',     label:'Mutton & Beef',      emoji:'🥩' },
    { key:'seafood',    label:'Seafood',            emoji:'🦐' },
    { key:'dairy',      label:'Dairy',              emoji:'🥛' },
    { key:'vegetables', label:'Vegetables',         emoji:'🥦' },
    { key:'spices',     label:'Spices & Herbs',     emoji:'🌶' },
    { key:'staples',    label:'Salt · Sugar · Oil', emoji:'🧂' },
    { key:'rice',       label:'Rice & Grains',      emoji:'🌾' },
    { key:'sauces',     label:'Sauces',             emoji:'🫗' },
    { key:'beverages',  label:'Beverages',          emoji:'🥤' },
    { key:'dry',        label:'Dry Goods',          emoji:'🧺' },
    { key:'other',      label:'Other',              emoji:'📦' },
  ];
  const [ingGroup, setIngGroup] = useState('all');
  const groupedIngs = ingGroup === 'all' ? localIngredients : localIngredients.filter(i => (i.category||'other') === ingGroup);
  // Group chips only earn their space once ingredients are actually categorised —
  // a strip offering one real bucket ("Other") is just noise.
  const ingGroupCounts = ING_GROUPS
    .map(g => ({ ...g, count: g.key === 'all'
      ? localIngredients.length
      : localIngredients.filter(i => (i.category || 'other') === g.key).length }))
    .filter((g, i) => i === 0 || g.count > 0);
  const showGroupChips = ingGroupCounts.length > 2;
  const FORM_FIELDS = [
    { l: 'Name', f: 'name', t: 'text' },
    { l: 'Stock', f: 'stock', t: 'number' },
    { l: 'Min Stock (Reorder Level)', f: 'min_stock', t: 'number' },
    { l: 'Unit Cost (₹)', f: 'unit_cost', t: 'number' },
  ];

  return (
    <div className="space-y-6 mt-10">
      {/* Header */}
      <div className="gl-section-head">
        <div>
          <span className="gl-eyebrow">Kitchen</span>
          <h3 className="gl-h3" style={{ marginTop: 2, display: 'flex', alignItems: 'center', gap: 7 }}>
            <Package size={17} style={{ color: 'var(--gl-accent)' }} />
            Ingredients
          </h3>
          <p className="gl-muted">
            {localIngredients.length} ingredients · {localIngredients.filter(i => (i.stock || 0) < (i.min_stock || i.minStock || 0)).length} below reorder level
          </p>
        </div>
        <button onClick={() => setShowAdd(s => !s)} className="gl-btn gl-btn-primary">
          <Plus size={14} /> {showAdd ? 'Close form' : 'Add ingredient'}
        </button>
      </div>

      {/* `msg` is a plain string here, so the old `msg.text` guard never rendered. */}
      {msg && <p className="gl-badge gl-badge--success" style={{ padding: '8px 12px', fontSize: 12 }}>{msg}</p>}

      {/* Category chips — the old dark pill strip was commented out; this is the
          same filter rebuilt on gl-chip, so stock can be scanned group by group. */}
      {showGroupChips && (
        <div className="gl-row" style={{ gap: 6, flexWrap: 'wrap' }}>
          {ingGroupCounts.map(g => (
            <button key={g.key} type="button" onClick={() => setIngGroup(g.key)}
              aria-pressed={ingGroup === g.key}
              className={`gl-chip gl-chip--interactive ${ingGroup === g.key ? 'is-active' : ''}`}>
              {g.label} · {g.count}
            </button>
          ))}
        </div>
      )}

      {/* Add Form */}
      <AnimatePresence>
        {showAdd && (
          <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}
            className="gl-panel">
            <h4 className="gl-h3" style={{ marginBottom: 16 }}>New ingredient</h4>
            <form onSubmit={handleAdd} className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
              {FORM_FIELDS.map(({ l, f, t }) => (
                <div key={f}>
                  <label className="gl-label">{l}</label>
                  <input type={t} required value={newIng[f]} onChange={e => setNewIng(p => ({ ...p, [f]: e.target.value }))}
                    className="gl-input w-full" />
                </div>
              ))}
              <div>
                <label className="gl-label">Unit</label>
                <select value={newIng.unit} onChange={e => setNewIng(p => ({ ...p, unit: e.target.value }))}
                  className="gl-input w-full">
                  {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
                </select>
              </div>
              <div className="md:col-span-full flex gap-3">
                <button type="submit" disabled={submitting} className="gl-btn gl-btn-primary">
                  {submitting ? <Loader size={13} className="animate-spin" /> : <Save size={13} />} Save
                </button>
                <button type="button" onClick={() => setShowAdd(false)} className="gl-btn gl-btn-secondary">Cancel</button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Edit Modal */}
      <AnimatePresence>
        {editItem && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="gl-modal-backdrop">
            <motion.div initial={{ scale: 0.92 }} animate={{ scale: 1 }} exit={{ scale: 0.92 }}
              className="gl-modal my-4" style={{ padding: 0, maxWidth: 520, background: 'var(--gl-surface)' }}>
              <div className="flex items-center justify-between p-6" style={{ borderBottom: '1px solid var(--gl-line)' }}>
                <h3 className="gl-h3">Edit ingredient</h3>
                <button onClick={() => setEditItem(null)} aria-label="Close"
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 transition-colors">
                  <X size={16} />
                </button>
              </div>
              <form onSubmit={handleUpdate} className="grid grid-cols-2 gap-4 p-6">
                {FORM_FIELDS.map(({ l, f, t }) => (
                  <div key={f} className={f === 'name' ? 'col-span-2' : ''}>
                    <label className="gl-label">{l}</label>
                    <input type={t} required value={editForm[f]} onChange={e => setEditForm(p => ({ ...p, [f]: e.target.value }))}
                      className="gl-input w-full" />
                  </div>
                ))}
                <div>
                  <label className="gl-label">Unit</label>
                  <select value={editForm.unit} onChange={e => setEditForm(p => ({ ...p, unit: e.target.value }))}
                    className="gl-input w-full">
                    {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
                <div className="col-span-2 flex gap-3 pt-2">
                  <button type="button" onClick={() => setEditItem(null)}
                    className="gl-btn gl-btn-secondary flex-1">Cancel</button>
                  <button type="submit" disabled={submitting}
                    className="gl-btn gl-btn-primary flex-1">
                    {submitting ? <Loader size={14} className="animate-spin" /> : <Save size={14} />} Update
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Ingredient Cards */}
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {groupedIngs.map(ing => {
          const id = ing._id || ing.id;
          const stock = typeof ing.stock === 'number' ? ing.stock : 0;
          const min = ing.min_stock || ing.minStock || 0;
          const cost = ing.unit_cost || ing.unitCost || 0;
          const pct = Math.min(100, (stock / Math.max(min * 2, 1)) * 100);
          const isLow = stock < min;
          return (
            <div key={id} className="gl-card gl-card--interactive flex flex-col">
              <div className="flex justify-between items-start gap-3">
                <div className="min-w-0">
                  <h4 className="truncate" style={{ fontSize: 15, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{ing.name}</h4>
                  <p className="gl-muted" style={{ fontSize: 11, marginTop: 2, textTransform: 'uppercase', letterSpacing: '.06em' }}>{ing.unit}</p>
                </div>
                <span className={`gl-badge shrink-0 ${isLow ? 'gl-badge--error' : 'gl-badge--success'}`}>
                  {isLow ? 'Reorder' : 'In stock'}
                </span>
              </div>

              {/* Stock bar */}
              <div style={{ height: 6, borderRadius: 999, overflow: 'hidden', marginTop: 12, background: 'var(--gl-surface-sunken)' }}>
                <div style={{
                  height: '100%', width: `${pct}%`, borderRadius: 999,
                  background: isLow ? 'var(--gl-error)' : 'var(--gl-success)',
                  transition: 'width .2s ease',
                }} />
              </div>

              {/* Stats row */}
              <div className="grid grid-cols-3 gap-2" style={{ marginTop: 12 }}>
                {[
                  { label: 'Stock', value: stock, color: 'var(--gl-ink-strong)' },
                  { label: 'Min', value: min, color: isLow ? 'var(--gl-error)' : 'var(--gl-ink-strong)' },
                  { label: 'Cost', value: `₹${cost}`, color: 'var(--gl-accent)' },
                ].map(s => (
                  <div key={s.label} style={{ background: 'var(--gl-surface-sunken)', borderRadius: 'var(--gl-r-sm)', padding: '8px 6px', textAlign: 'center' }}>
                    <p style={{ fontSize: 9, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)' }}>{s.label}</p>
                    <p style={{ fontSize: 14, fontWeight: 800, color: s.color }}>{s.value}</p>
                  </div>
                ))}
              </div>

              {/* Last Updated */}
              {(ing.updatedAt || ing.updated_at || ing.createdAt || ing.created_at) && (
                <p style={{ fontSize: 10, color: 'var(--gl-ink-faint)', marginTop: 10, display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Clock size={10} />
                  Updated {new Date(ing.updatedAt || ing.updated_at || ing.createdAt || ing.created_at).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })}
                </p>
              )}

              {/* Actions */}
              <div className="flex items-center gap-2" style={{ marginTop: 'auto', paddingTop: 14 }}>
                <button onClick={() => openEdit(ing)} className="gl-btn gl-btn-secondary gl-btn-sm flex-1">
                  <Edit2 size={12} /> Update
                </button>
                <button onClick={() => handleDeleteIngredientClick(id)} title="Delete ingredient" aria-label="Delete ingredient"
                  className="gl-btn gl-btn-sm"
                  style={{ color: 'var(--gl-error)', border: '1px solid rgba(220,38,38,.24)', background: 'rgba(220,38,38,.06)' }}>
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          );
        })}
        {groupedIngs.length === 0 && (
          <div className="gl-empty col-span-full">
            <Package size={30} style={{ opacity: 0.4 }} />
            <p className="gl-empty__title">{ingGroup==="all"?"No ingredients yet":"No items in this group"}</p>
            <p className="gl-muted" style={{ fontSize: 12 }}>Use “Add ingredient” to build the inventory list.</p>
          </div>
        )}
      </div>
      <ConfirmDialog
        open={!!ingrDelConfirm}
        title="Delete Ingredient?"
        message="Are you sure you want to delete this ingredient? Stock data will be permanently lost."
        confirmText="Delete Ingredient"
        onCancel={() => setIngrDelConfirm(null)}
        onConfirm={() => handleDelete(ingrDelConfirm)}
      />
    </div>
  );
};

// ─── ORDER BOOKING (live orders panel + POS) ─────────────────────────────────
const OrderBookingPanel = ({ orders, user, updateOrderStatus, confirmOrder, deleteOrder, waiterTableNumbers, liveDeliveries = [], focusOrder, generateOrderBill }) => {
  // Augment each delivery order with its live delivery record for dispatch gating
  const ordersWithDelivery = React.useMemo(() => {
    if (!liveDeliveries.length) return orders;
    const dlvMap = {};
    liveDeliveries.forEach(d => {
      const oid = d.order_id?._id || d.order_id;
      if (oid) dlvMap[String(oid)] = d;
    });
    return orders.map(o =>
      o.order_type === 'delivery' ? { ...o, delivery: dlvMap[String(o._id)] || o.delivery || null } : o
    );
  }, [orders, liveDeliveries]);
  const [filterStatus, setFilterStatus] = useState('all');

  // A ready-order alert should reveal the order even if a status chip was active.
  useEffect(() => {
    if (focusOrder?.orderNumber) setFilterStatus('all');
  }, [focusOrder]);

  // Declare BEFORE useMemo to avoid temporal dead zone
  const isDeliveryWaiter = user.role === 'waiter' && (!waiterTableNumbers || waiterTableNumbers.length === 0);
  const isDineInWaiter   = user.role === 'waiter' && waiterTableNumbers && waiterTableNumbers.length > 0;

  // For waiters: filter orders to ONLY show their zone (dine-in: their tables; delivery waiter: delivery+pickup)
  const waiterFiltered = React.useMemo(() => {
    if (user.role !== 'waiter') return ordersWithDelivery;
    const parseTableNum = (raw) => { const m = String(raw || '').match(/\d+/); return m ? parseInt(m[0]) : NaN; };
    if (isDeliveryWaiter) {
      return ordersWithDelivery.filter(o => ['delivery','pickup','takeaway'].includes(o.order_type));
    }
    // Dine-in waiter: only their assigned tables
    return ordersWithDelivery.filter(o => {
      if (['delivery','pickup','takeaway'].includes(o.order_type)) return false; // not their zone
      const tNum = parseTableNum(o.table_number);
      const waiterIdMatch = o.waiter_id && ((o.waiter_id._id || o.waiter_id) === user._id || (o.waiter_id._id || o.waiter_id) === user.id);
      return (waiterTableNumbers || []).includes(tNum) || waiterIdMatch;
    });
  }, [ordersWithDelivery, user, isDeliveryWaiter, waiterTableNumbers]);

  const filtered = (filterStatus === 'all' ? waiterFiltered : waiterFiltered.filter(o => o.status === filterStatus));

  // Count orders needing confirmation
  const pendingConfirmCount = ordersWithDelivery.filter(o => o.status === 'pending_confirmation').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="gl-eyebrow">Order booking</span>
          <h2 className="gl-h2" style={{ marginTop: 2 }}>Orders</h2>
          <p className="gl-muted">
            {orders.length} orders
            {pendingConfirmCount > 0 && (
              <span className="gl-badge gl-badge--warning" style={{ marginLeft: 8 }}>
                {pendingConfirmCount} awaiting confirmation
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {['all', 'pending_confirmation', 'pending', 'start_cooking', 'completed_cooking', 'at_counter', 'dispatched', 'served', 'paid', 'cancelled'].map(s => (
            <button key={s} onClick={() => setFilterStatus(s)}
              className={`gl-chip gl-chip--interactive ${filterStatus === s ? 'is-active' : ''}`}>
              {s === 'pending_confirmation' ? `Confirm${pendingConfirmCount > 0 ? ` (${pendingConfirmCount})` : ''}` : (STATUS_LABELS[s] || s)}
            </button>
          ))}
        </div>
      </div>

      {/* Waiter Zone Banner */}
      {user.role === 'waiter' && (
        <div className={`flex items-center gap-3 px-5 py-3 rounded-2xl border ${isDeliveryWaiter ? 'bg-blue-50 border-blue-200' : 'bg-emerald-50 border-emerald-200'}`}>
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center text-lg ${isDeliveryWaiter ? 'bg-blue-100' : 'bg-emerald-100'}`}>
            {isDeliveryWaiter ? '🚗' : '🪑'}
          </div>
          <div>
            <p className={`text-xs font-black uppercase tracking-widest ${isDeliveryWaiter ? 'text-blue-700' : 'text-emerald-700'}`}>
              Your Zone · {isDeliveryWaiter ? 'Delivery & Pickup Waiter' : `Tables ${waiterTableNumbers.map(n => `Table ${n}`).join(', ')}`}
            </p>
            <p className="gl-muted" style={{ fontSize: 10, marginTop: 2 }}>
              {isDeliveryWaiter
                ? 'Delivery orders: Start → Done → AT Counter → Dispatch → Paid. Pickup/Takeaway orders: Start → Done → At Counter → Mark Collected.'
                : `You see and manage orders for your assigned tables only. Flow: Serve → Generate Bill → Bill Paid. Buttons on other-zone tables are locked.`}
            </p>
          </div>
          <div className={`ml-auto px-3 py-1.5 rounded-xl text-[10px] font-black uppercase border ${isDeliveryWaiter ? 'bg-blue-100 border-blue-200 text-blue-700' : 'bg-emerald-100 border-emerald-200 text-emerald-700'}`}>
            {orders.length} order{orders.length !== 1 ? 's' : ''} in zone
          </div>
        </div>
      )}

      <div className="gl-panel" style={{ padding: 0, overflow: 'hidden' }}>
        <OrderTable orders={filtered} user={user} onStatusUpdate={updateOrderStatus} onConfirmOrder={confirmOrder} onDelete={deleteOrder} statusColors={STATUS_COLORS} waiterTableNumbers={waiterTableNumbers} focusOrder={focusOrder} onGenerateBill={generateOrderBill} />
      </div>
    </div>
  );
};

// ─── OVERVIEW — Enhanced Command Hub ──────────────────────────────────────────
const DISH_COLORS = [
  '#f97316','#3b82f6','#22c55e','#a855f7','#ec4899',
  '#14b8a6','#f59e0b','#ef4444','#6366f1','#84cc16',
  '#06b6d4','#d946ef','#fb923c','#34d399','#818cf8',
];

const Overview = ({ orders }) => {
  const [period,        setPeriod]        = useState('week');   // day|week|month|year|custom
  const [customFrom,    setCustomFrom]    = useState('');
  const [customTo,      setCustomTo]      = useState('');
  const [hubData,       setHubData]       = useState(null);
  const [hubLoading,    setHubLoading]    = useState(true);
  const [calDate,       setCalDate]       = useState('');
  const [showAllDishes, setShowAllDishes] = useState(false);
  const [showCancelled, setShowCancelled] = useState(false);
  const [activeSection, setActiveSection] = useState('pipeline'); // pipeline|cancelled

  const loadHub = useCallback(async (silent = false) => {
    if (!silent) setHubLoading(true);
    try {
      let url = `/dashboard/command-hub?period=${period}`;
      if (period === 'custom' && customFrom && customTo) {
        url += `&from=${customFrom}&to=${customTo}`;
      }
      if (calDate) url += `&calendar_date=${calDate}`;
      const BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
      const token = localStorage.getItem('bb_token');
      const res = await fetch(`${BASE}${url}`, {
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }
      });
      const json = await res.json();
      if (json.success) setHubData(json.data);
    } catch {}
    finally { if (!silent) setHubLoading(false); }
  }, [period, customFrom, customTo, calDate]);

  useEffect(() => { loadHub(false); }, [loadHub]);
  useAutoRefresh(loadHub, 30000);

  // Local analytics from the passed orders prop (for instant display while API loads)
  const localAnalytics = useMemo(() => {
    const itemFreq = {};
    orders.forEach(o => (o.items || []).forEach(i => {
      itemFreq[i.name] = (itemFreq[i.name] || 0) + (i.quantity || 1);
    }));
    const topItems = Object.entries(itemFreq)
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count }));
    return { topItems };
  }, [orders]);

  const d = hubData;

  // Format chart label based on period
  const chartLabel = (pt) => {
    if (!pt) return '';
    if (pt._id.hour !== undefined) return `${pt._id.hour}:00`;
    if (pt._id.day) return `${pt._id.month}/${pt._id.day}`;
    return `${pt._id.year}/${pt._id.month}`;
  };

  // Stage colors are hex because they fill both a dot (style) and a meter (style) —
  // Tailwind class names cannot cross that boundary.
  const pipelineStats = d ? [
    { label: 'Pending',        value: d.pipeline.pending + (d.pipeline.pending_confirmation || 0), hex: '#f59e0b' },
    { label: 'Cooking',        value: d.pipeline.start_cooking,     hex: '#ea580c' },
    { label: 'Ready to serve', value: d.pipeline.completed_cooking, hex: '#2563eb' },
    { label: 'Served',         value: d.pipeline.served,            hex: '#16a34a' },
    { label: 'Paid',           value: d.pipeline.paid,              hex: '#0d9488' },
    { label: 'Cancelled',      value: d.pipeline.cancelled,         hex: '#dc2626' },
  ] : [];

  const maxPipeline = pipelineStats.reduce((m, s) => Math.max(m, s.value), 1);

  const displayedDishes = d
    ? (showAllDishes ? d.top_dishes_all : d.top_dishes)
    : localAnalytics.topItems.slice(0, 5).map(x => ({ name: x.name, total_qty: x.count }));

  const topDishes10 = d ? d.top_dishes_10 : localAnalytics.topItems.slice(0, 10).map(x => ({ name: x.name, total_qty: x.count }));
  const totalDishQty = topDishes10.reduce((s, x) => s + (x.total_qty || 0), 0) || 1;

  // Revenue chart
  // Revenue = strictly paid orders only
  const chartPoints = d?.revenue_chart || [];
  const maxRev = Math.max(...chartPoints.map(p => p.revenue), 1);

  const makeSmoothPath = (pts, W, H) => {
    if (pts.length === 0) return { line: '', area: '', xs: [], ys: [] };
    const xs = pts.map((_, i) => i * (W / Math.max(pts.length - 1, 1)));
    const ys = pts.map(p => H - Math.max(2, (p.revenue / maxRev) * (H - 10)) + 5);
    let line = `M ${xs[0]},${ys[0]}`;
    for (let i = 1; i < pts.length; i++) {
      const cp1x = xs[i - 1] + (xs[i] - xs[i - 1]) * 0.4;
      const cp2x = xs[i] - (xs[i] - xs[i - 1]) * 0.4;
      line += ` C ${cp1x},${ys[i-1]} ${cp2x},${ys[i]} ${xs[i]},${ys[i]}`;
    }
    const area = `${line} L ${xs[pts.length-1]},${H} L ${xs[0]},${H} Z`;
    return { line, area, xs, ys };
  };

  return (
    <div className="space-y-5">
      {/* ── Header ── */}
      <div className="gl-section-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="gl-eyebrow">Command hub</span>
          <h2 className="gl-h2" style={{ marginTop: 2 }}>Business intelligence</h2>
          <p className="gl-muted">Live figures straight from the database — refreshed every 30 seconds.</p>
        </div>
        <button onClick={() => loadHub(false)} className="gl-btn gl-btn-secondary gl-btn-sm">
          <RefreshCw size={13} /> Refresh
        </button>
      </div>

      {/* ── Period Selector ── */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { key: 'day',   label: 'Today' },
          { key: 'week',  label: 'This week' },
          { key: 'month', label: 'This month' },
          { key: 'year',  label: 'This year' },
          { key: 'custom',label: 'Custom' },
        ].map(p => (
          <button key={p.key} onClick={() => setPeriod(p.key)}
            className={`gl-chip gl-chip--interactive ${period === p.key ? 'is-active' : ''}`}>
            {p.label}
          </button>
        ))}
        {period === 'custom' && (
          <div className="flex items-center gap-2 flex-wrap">
            <input type="date" value={customFrom} onChange={e => setCustomFrom(e.target.value)}
              aria-label="From date" className="gl-input" style={{ flex: '1 1 130px', maxWidth: 160 }} />
            <span className="gl-muted">to</span>
            <input type="date" value={customTo} onChange={e => setCustomTo(e.target.value)}
              aria-label="To date" className="gl-input" style={{ flex: '1 1 130px', maxWidth: 160 }} />
          </div>
        )}
      </div>

      {/* ── KPI Cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-5">
        {[
          { label: 'Revenue',         value: d ? `₹${d.revenue.toFixed(0)}` : '…',              icon: DollarSign,   ink: '#15803d',                soft: 'var(--gl-success-soft)' },
          { label: 'Total orders',    value: d ? d.total_all_orders : '…',                       icon: OrderIcon,    ink: 'var(--gl-accent-hover)', soft: 'var(--gl-accent-soft)'  },
          { label: 'Avg order value', value: d ? `₹${d.avg_order_value.toFixed(0)}` : '…',        icon: TrendingUp,   ink: 'var(--gl-info)',         soft: 'var(--gl-info-soft)'    },
          { label: 'Paid orders',     value: d ? d.paid_count : '…',                             icon: CheckCircle2, ink: '#b45309',                soft: 'var(--gl-warning-soft)' },
        ].map((stat, idx) => (
          <MotionDiv key={idx} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: idx * 0.06 }}
            className="gl-kpi" style={{ minWidth: 0 }}>
            <div className="gl-row" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'nowrap' }}>
              <span className="gl-kpi__label" style={{ minWidth: 0 }}>{stat.label}</span>
              {/* Icon chips eat the label's width in a 2-up grid on phones */}
              <span className="hidden sm:flex" style={{ width: 28, height: 28, borderRadius: 'var(--gl-r-xs)', background: stat.soft, color: stat.ink, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <stat.icon size={14} />
              </span>
            </div>
            {hubLoading ? (
              <div className="gl-skeleton" style={{ height: 30, width: 96 }} />
            ) : (
              <span className="gl-kpi__value" style={{ color: stat.ink }}>{stat.value}</span>
            )}
          </MotionDiv>
        ))}
      </div>

      {/* ── Revenue Trend Chart — paid orders only ── */}
      <div className="gl-panel">
        <div className="flex items-start justify-between gap-4 flex-wrap mb-6">
          <div>
            <p className="gl-eyebrow">Sales chart</p>
            <div className="flex items-baseline gap-2" style={{ marginTop: 4 }}>
              <span className="gl-kpi__value" style={{ fontSize: 30 }}>
                {d ? `₹${d.revenue.toLocaleString('en-US', { maximumFractionDigits: 0 })}` : '—'}
              </span>
              <span className="gl-muted" style={{ fontWeight: 700 }}>total earned</span>
            </div>
            <p className="gl-muted" style={{ marginTop: 2 }}>
              {period === 'day' ? 'Hour-by-hour breakdown for today' : period === 'week' ? 'Each dot = one day of sales (last 7 days)' : period === 'month' ? 'Each dot = one day this month' : period === 'year' ? 'Each dot = one month this year' : 'Sales for selected date range'}
            </p>
          </div>
          {d && chartPoints.length > 0 && (() => {
            const peak = chartPoints.reduce((m, p) => p.revenue > m.revenue ? p : m, chartPoints[0]);
            const totalOrders = chartPoints.reduce((s, p) => s + p.orders, 0);
            const trend = chartPoints.length > 1
              ? ((chartPoints[chartPoints.length - 1].revenue - chartPoints[0].revenue) / (chartPoints[0].revenue || 1) * 100).toFixed(0)
              : null;
            return (
              <div className="flex gap-5 text-right">
                <div>
                  <p className="gl-eyebrow" style={{ color: 'var(--gl-ink-faint)' }}>Best day</p>
                  <p style={{ fontSize: 15, fontWeight: 800, marginTop: 3, color: 'var(--gl-accent-hover)', fontVariantNumeric: 'tabular-nums' }}>
                    ₹{peak.revenue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </p>
                  <p className="gl-muted" style={{ fontSize: 10 }}>{chartLabel(peak)}</p>
                </div>
                {trend !== null && (
                  <div>
                    <p className="gl-eyebrow" style={{ color: 'var(--gl-ink-faint)' }}>Trend</p>
                    <p style={{ fontSize: 15, fontWeight: 800, marginTop: 3, color: Number(trend) >= 0 ? '#15803d' : '#be123c', fontVariantNumeric: 'tabular-nums' }}>
                      {Number(trend) >= 0 ? '↑' : '↓'} {Math.abs(trend)}%
                    </p>
                    <p className="gl-muted" style={{ fontSize: 10 }}>{Number(trend) >= 0 ? 'growing' : 'declining'}</p>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
        {hubLoading ? (
          <div className="space-y-2">
            <div className="gl-skeleton" style={{ height: 128 }} />
            <div className="flex justify-between">{[1,2,3,4,5].map(i => <div key={i} className="gl-skeleton" style={{ height: 12, width: 40 }} />)}</div>
          </div>
        ) : chartPoints.length === 0 ? (
          <div className="gl-empty" style={{ padding: '40px 16px' }}>
            <BarChart3 size={36} style={{ opacity: 0.25 }} />
            <p className="gl-empty__title">No revenue data for this period</p>
            <p className="gl-muted" style={{ fontSize: 12 }}>Revenue is recorded when orders are marked as paid.</p>
          </div>
        ) : (() => {
          const W = 560, H = 130;
          const { line, area, xs, ys } = makeSmoothPath(chartPoints, W, H);
          const yTicks = [0, 0.25, 0.5, 0.75, 1];
          const step = Math.ceil(chartPoints.length / 7);
          const xLabels = chartPoints.filter((_, i) => i === 0 || i === chartPoints.length - 1 || i % step === 0);
          // Axis labels are HTML positioned as a percentage of the plot box. SVG <text> would
          // scale with the viewBox and become unreadable on a phone.
          const GUTTER = 44;
          const gridY = (frac) => H - frac * (H - 10) + 5;
          const pctY = (frac) => `${(gridY(frac) / (H + 32)) * 100}%`;
          const pctX = (x) => `${((GUTTER + x) / (W + GUTTER)) * 100}%`;
          return (
            <div>
              <div style={{ position: 'relative' }}>
                <div aria-hidden="true" style={{ position: 'absolute', left: 0, top: 0, height: '100%', width: `${(GUTTER / (W + GUTTER)) * 100}%` }}>
                  {yTicks.map((frac, i) => (
                    <span key={i} style={{ position: 'absolute', right: 6, top: pctY(frac), transform: 'translateY(-50%)', fontSize: 9, fontWeight: 700, lineHeight: 1, color: 'var(--gl-ink-faint)', fontVariantNumeric: 'tabular-nums' }}>
                      ₹{frac === 0 ? '0' : (maxRev * frac).toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                    </span>
                  ))}
                </div>
                <svg width="100%" viewBox={`-${GUTTER} 0 ${W + GUTTER} ${H + 32}`} style={{ display: 'block', height: 'auto' }} role="img" aria-label="Revenue over the selected period">
                  <defs>
                    <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%"   stopColor="#EA580C" stopOpacity="0.28" />
                      <stop offset="70%"  stopColor="#EA580C" stopOpacity="0.07" />
                      <stop offset="100%" stopColor="#EA580C" stopOpacity="0"    />
                    </linearGradient>
                    <filter id="lineGlow">
                      <feGaussianBlur stdDeviation="2" result="blur" />
                      <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
                    </filter>
                  </defs>
                  {yTicks.map((frac, i) => (
                    <line key={i} x1="0" y1={gridY(frac)} x2={W} y2={gridY(frac)}
                      stroke={frac === 0 ? 'rgba(15,23,42,0.16)' : 'rgba(15,23,42,0.06)'}
                      strokeWidth={frac === 0 ? 1.5 : 1} strokeDasharray={frac === 0 ? 'none' : '4,6'}
                      vectorEffect="non-scaling-stroke" />
                  ))}
                  <path d={area} fill="url(#revGrad)" />
                  <path d={line} fill="none" stroke="#EA580C" strokeWidth="2.5"
                    strokeLinecap="round" strokeLinejoin="round" filter="url(#lineGlow)" vectorEffect="non-scaling-stroke" />
                  {xs && xs.map((x, i) => (
                    <g key={i}>
                      <circle cx={x} cy={ys[i]} r="3" fill="#FFFFFF" stroke="#EA580C" strokeWidth="2" vectorEffect="non-scaling-stroke">
                        <title>{chartLabel(chartPoints[i])}: ₹{chartPoints[i].revenue.toFixed(0)} ({chartPoints[i].orders} order{chartPoints[i].orders !== 1 ? 's' : ''})</title>
                      </circle>
                      <line x1={x} y1={ys[i]} x2={x} y2={H + 5} stroke="rgba(234,88,12,0.14)" strokeWidth="1" strokeDasharray="2,3" vectorEffect="non-scaling-stroke" />
                    </g>
                  ))}
                </svg>
              </div>
              {/* Percentage tops inside the label overlay are relative to the plot box only,
                  so the x-axis row must live outside that box. */}
              {xs && (
                <div style={{ position: 'relative', height: 14 }} aria-hidden="true">
                  {xLabels.map((pt) => {
                    const idx = chartPoints.indexOf(pt);
                    const isLast = idx === chartPoints.length - 1;
                    return (
                      <span key={idx} style={{ position: 'absolute', left: pctX(xs[idx]), transform: isLast ? 'translateX(-100%)' : 'translateX(-50%)', fontSize: 9, fontWeight: 700, color: 'var(--gl-ink-faint)', whiteSpace: 'nowrap' }}>
                        {chartLabel(pt)}
                      </span>
                    );
                  })}
                </div>
              )}
              <div className="grid grid-cols-3 gap-2 md:gap-3" style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--gl-line)' }}>
                <div className="text-center">
                  <p className="gl-eyebrow" style={{ color: 'var(--gl-ink-faint)' }}>Orders paid</p>
                  <p style={{ fontSize: 18, fontWeight: 800, marginTop: 3, color: 'var(--gl-ink-strong)', fontVariantNumeric: 'tabular-nums' }}>{chartPoints.reduce((s, p) => s + p.orders, 0)}</p>
                  <p className="gl-muted" style={{ fontSize: 10 }}>completed sales</p>
                </div>
                <div className="text-center">
                  <p className="gl-eyebrow" style={{ color: 'var(--gl-ink-faint)' }}>Avg per day</p>
                  <p style={{ fontSize: 18, fontWeight: 800, marginTop: 3, color: 'var(--gl-ink-strong)', fontVariantNumeric: 'tabular-nums' }}>₹{chartPoints.length > 0 ? (d.revenue / chartPoints.length).toFixed(0) : '0'}</p>
                  <p className="gl-muted" style={{ fontSize: 10 }}>daily average</p>
                </div>
                <div className="text-center">
                  <p className="gl-eyebrow" style={{ color: 'var(--gl-ink-faint)' }}>Best single day</p>
                  <p style={{ fontSize: 18, fontWeight: 800, marginTop: 3, color: 'var(--gl-accent-hover)', fontVariantNumeric: 'tabular-nums' }}>₹{maxRev.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</p>
                  <p className="gl-muted" style={{ fontSize: 10 }}>{chartLabel(chartPoints.reduce((m, p) => p.revenue > m.revenue ? p : m, chartPoints[0]))}</p>
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      {/* ── Order Pipeline + Calendar ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
        {/* Order Pipeline */}
        <div className="gl-panel">
          <div className="gl-panel-head">
            <h3 className="gl-h3" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ width: 28, height: 28, borderRadius: 'var(--gl-r-xs)', background: 'var(--gl-warning-soft)', color: '#b45309', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Zap size={14} />
              </span>
              Order pipeline
            </h3>
            <div className="flex gap-1.5">
              <button onClick={() => setActiveSection('pipeline')}
                className={`gl-chip gl-chip--interactive ${activeSection === 'pipeline' ? 'is-active' : ''}`}>
                Pipeline
              </button>
              <button onClick={() => setActiveSection('cancelled')}
                className={`gl-chip gl-chip--interactive ${activeSection === 'cancelled' ? 'is-active' : ''} flex items-center gap-1.5`}>
                Cancelled {d && d.cancelled_count > 0 && <span className="gl-badge gl-badge--error" style={{ padding: '1px 6px' }}>{d.cancelled_count}</span>}
              </button>
            </div>
          </div>

          {activeSection === 'pipeline' ? (
            <div className="space-y-3.5">
              {hubLoading ? (
                [1,2,3,4,5,6].map(i => <div key={i} className="gl-skeleton" style={{ height: 40 }} />)
              ) : (
                pipelineStats.map(s => (
                  <div key={s.label}>
                    <div className="flex justify-between items-center" style={{ marginBottom: 6, gap: 12 }}>
                      <div className="flex items-center" style={{ gap: 8, minWidth: 0 }}>
                        <span style={{ width: 7, height: 7, borderRadius: 'var(--gl-r-pill)', background: s.hex, flexShrink: 0 }} />
                        <span className="gl-eyebrow" style={{ color: 'var(--gl-ink-muted)' }}>{s.label}</span>
                      </div>
                      <span style={{ fontSize: 15, fontWeight: 800, color: 'var(--gl-ink-strong)', fontVariantNumeric: 'tabular-nums' }}>{s.value}</span>
                    </div>
                    <div style={{ height: 7, background: 'var(--gl-surface-sunken)', borderRadius: 'var(--gl-r-pill)', overflow: 'hidden' }}>
                      <MotionDiv initial={{ width: 0 }}
                        animate={{ width: `${(s.value / maxPipeline) * 100}%` }}
                        transition={{ duration: 0.8 }}
                        style={{ height: '100%', background: s.hex, borderRadius: 'var(--gl-r-pill)' }} />
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : (
            /* Cancelled orders list */
            <div>
              {hubLoading ? (
                <div className="gl-skeleton" style={{ height: 160 }} />
              ) : !d || d.cancelled_count === 0 ? (
                <div className="gl-empty" style={{ padding: '32px 16px' }}>
                  <CheckCircle2 size={32} style={{ opacity: 0.25 }} />
                  <p className="gl-empty__title">No cancelled orders</p>
                  <p className="gl-muted" style={{ fontSize: 12 }}>Nothing was cancelled in this period.</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  <p className="gl-eyebrow" style={{ color: '#be123c', marginBottom: 12 }}>
                    {d.cancelled_count} cancelled order{d.cancelled_count !== 1 ? 's' : ''}
                  </p>
                  {d.cancelled_orders.map(o => (
                    <div key={o._id} className="flex items-center justify-between" style={{ background: 'var(--gl-error-soft)', border: '1px solid #fecdd3', borderRadius: 'var(--gl-r-md)', padding: '10px 14px', gap: 12 }}>
                      <div style={{ minWidth: 0 }}>
                        <p style={{ fontSize: 13, fontWeight: 800, color: 'var(--gl-ink-strong)' }}>#{o.order_number}</p>
                        <p className="gl-muted" style={{ fontSize: 10 }}>
                          {o.customer?.name || 'Walk-in'} · {o.order_type}
                          {o.table_number ? ` · Table ${o.table_number}` : ''}
                        </p>
                        <p style={{ fontSize: 10, fontWeight: 700, color: '#b91c1c' }}>
                          🚫 {cancelReasonShort(o)}
                          {o.cancelled_at ? ` · ${new Date(o.cancelled_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}` : ''}
                        </p>
                        <p className="gl-muted" style={{ fontSize: 10, opacity: 0.75 }}>
                          Placed {new Date(o.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                      <span style={{ fontSize: 14, fontWeight: 800, color: '#be123c', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>₹{(o.total || 0).toFixed(0)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Calendar — Sales by date */}
        <div className="gl-panel">
          <div className="gl-panel-head">
            <h3 className="gl-h3" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ width: 28, height: 28, borderRadius: 'var(--gl-r-xs)', background: 'var(--gl-accent-soft)', color: 'var(--gl-accent)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Calendar size={14} />
              </span>
              Sales calendar
            </h3>
          </div>
          <div className="flex items-center gap-3 mb-4">
            <input type="date" value={calDate} onChange={e => setCalDate(e.target.value)}
              aria-label="Sales calendar date" className="gl-input flex-1" />
            {calDate && (
              <button onClick={() => setCalDate('')} aria-label="Clear date"
                className="gl-btn gl-btn-ghost" style={{ width: 42, height: 42, padding: 0, justifyContent: 'center', color: '#be123c', flexShrink: 0 }}>
                <X size={15} />
              </button>
            )}
          </div>
          {!calDate ? (
            <div className="gl-empty" style={{ padding: '32px 16px' }}>
              <Calendar size={32} style={{ opacity: 0.25 }} />
              <p className="gl-muted" style={{ fontSize: 12 }}>Pick a date to see every order placed that day</p>
            </div>
          ) : hubLoading ? (
            <div className="gl-skeleton" style={{ height: 160 }} />
          ) : !d?.calendar_orders?.length ? (
            <div className="gl-empty" style={{ padding: '28px 16px' }}>
              <p className="gl-empty__title">No orders on {new Date(calDate + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between" style={{ marginBottom: 12, gap: 12, flexWrap: 'wrap' }}>
                <p className="gl-eyebrow" style={{ color: 'var(--gl-accent)' }}>
                  {d.calendar_orders.length} orders · ₹{(d.calendar_paid_total || 0).toFixed(0)} paid
                </p>
                <p className="gl-muted" style={{ fontSize: 10, fontWeight: 700 }}>
                  {new Date(calDate + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}
                </p>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {d.calendar_orders.map(o => (
                  <div key={o._id} className="flex items-center justify-between" style={{ background: 'var(--gl-surface-sunken)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-md)', padding: '10px 14px', gap: 12 }}>
                    <div style={{ minWidth: 0 }}>
                      <p style={{ fontSize: 13, fontWeight: 800, color: 'var(--gl-ink-strong)' }}>#{o.order_number}</p>
                      <p className="gl-muted capitalize" style={{ fontSize: 10 }}>
                        {o.customer?.name || 'Walk-in'} · {o.order_type}
                      </p>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <p style={{ fontSize: 14, fontWeight: 800, color: 'var(--gl-accent-hover)', fontVariantNumeric: 'tabular-nums' }}>₹{(o.total || 0).toFixed(0)}</p>
                      <span key={o.status} className={`micro-status-pop gl-badge border ${STATUS_COLORS[o.status] || 'gl-badge--neutral'}`} style={{ marginTop: 3 }}>
                        {STATUS_LABELS[o.status] || o.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Top Dishes ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
        {/* Bar list + Show More */}
        <div className="gl-panel">
          <div className="gl-panel-head">
            <h3 className="gl-h3" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ width: 28, height: 28, borderRadius: 'var(--gl-r-xs)', background: 'var(--gl-accent-soft)', color: 'var(--gl-accent)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <BarChart3 size={14} />
              </span>
              Top dishes
            </h3>
            {d && d.top_dishes_all && d.top_dishes_all.length > 5 && (
              <button onClick={() => setShowAllDishes(s => !s)} className="gl-btn gl-btn-ghost gl-btn-sm">
                <Eye size={12} /> {showAllDishes ? 'Show less' : `See all (${d.top_dishes_all.length})`}
              </button>
            )}
          </div>
          {hubLoading ? (
            [1,2,3,4,5].map(i => <div key={i} className="gl-skeleton" style={{ height: 40, marginBottom: 8 }} />)
          ) : displayedDishes.length === 0 ? (
            <p className="gl-muted" style={{ fontSize: 13, padding: '24px 0', textAlign: 'center' }}>No dish data for this period</p>
          ) : (
            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {displayedDishes.map((dish, i) => {
                const pct = totalDishQty > 0 ? ((dish.total_qty || 0) / totalDishQty) * 100 : 0;
                const col = DISH_COLORS[i % DISH_COLORS.length];
                return (
                  <div key={dish.name || i}>
                    <div className="flex items-center justify-between" style={{ marginBottom: 5, gap: 12 }}>
                      <div className="flex items-center min-w-0" style={{ gap: 8 }}>
                        <span style={{ width: 8, height: 8, borderRadius: 'var(--gl-r-pill)', background: col, flexShrink: 0 }} />
                        <span className="truncate" style={{ fontSize: 13, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{dish.name}</span>
                      </div>
                      <div className="flex items-center shrink-0" style={{ gap: 10 }}>
                        <span className="gl-muted" style={{ fontSize: 11, fontVariantNumeric: 'tabular-nums' }}>{dish.total_qty}×</span>
                        {dish.total_revenue > 0 && (
                          <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--gl-accent-hover)', fontVariantNumeric: 'tabular-nums' }}>₹{dish.total_revenue.toFixed(0)}</span>
                        )}
                      </div>
                    </div>
                    <div style={{ height: 6, background: 'var(--gl-surface-sunken)', borderRadius: 'var(--gl-r-pill)', overflow: 'hidden' }}>
                      <MotionDiv initial={{ width: 0 }} animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.6, delay: i * 0.04 }}
                        style={{ height: '100%', background: col, borderRadius: 'var(--gl-r-pill)' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Pie chart — top 10 */}
        <div className="gl-panel">
          <div className="gl-panel-head">
            <h3 className="gl-h3" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ width: 28, height: 28, borderRadius: 'var(--gl-r-xs)', background: 'var(--gl-accent-soft)', color: 'var(--gl-accent)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <PieChart size={14} />
              </span>
              Top 10 distribution
            </h3>
          </div>
          {hubLoading ? (
            <div className="gl-skeleton" style={{ height: 192 }} />
          ) : topDishes10.length === 0 ? (
            <p className="gl-muted" style={{ fontSize: 13, padding: '32px 0', textAlign: 'center' }}>No orders yet in this period</p>
          ) : (() => {
            const tot  = topDishes10.reduce((s, i) => s + (i.total_qty || 0), 0) || 1;
            let   ang  = 0;
            const segs = topDishes10.map((item, idx) => {
              const span = ((item.total_qty || 0) / tot) * 360;
              const seg  = { ...item, span, start: ang, color: DISH_COLORS[idx % DISH_COLORS.length] };
              ang += span;
              return seg;
            });
            const SZ = 180, R = 70, cx = 90, cy = 90;
            const pt = (a, r) => ({ x: cx + r * Math.cos((a - 90) * Math.PI / 180), y: cy + r * Math.sin((a - 90) * Math.PI / 180) });
            return (
              <div className="flex items-start gap-5 flex-wrap">
                <svg width={SZ} height={SZ} className="shrink-0">
                  {segs.map((s, i) => {
                    if (s.span < 0.5) return null;
                    // One dish owning the whole circle makes the arc degenerate (start === end),
                    // so draw a plain disc instead of an invisible sector.
                    if (s.span >= 359.5) {
                      return (
                        <circle key={i} cx={cx} cy={cy} r={R} fill={s.color} opacity="0.88">
                          <title>{s.name}: {s.total_qty}× (100%)</title>
                        </circle>
                      );
                    }
                    const p1 = pt(s.start, R), p2 = pt(s.start + s.span, R);
                    return (
                      <path key={i} d={`M${cx},${cy}L${p1.x},${p1.y}A${R},${R} 0 ${s.span > 180 ? 1 : 0} 1 ${p2.x},${p2.y}Z`}
                        fill={s.color} opacity="0.88">
                        <title>{s.name}: {s.total_qty}× ({((s.total_qty / tot) * 100).toFixed(0)}%)</title>
                      </path>
                    );
                  })}
                  <circle cx={cx} cy={cy} r={R * 0.42} fill="#FFFFFF" stroke="var(--gl-line)" strokeWidth="1" />
                  <text x={cx} y={cy - 2} textAnchor="middle" fill="#0F172A" fontSize="15" fontWeight="800">{tot}</text>
                  <text x={cx} y={cy + 12} textAnchor="middle" fill="#94A3B8" fontSize="8" fontWeight="700" letterSpacing=".08em">ORDERS</text>
                </svg>
                <div className="flex-1 space-y-1.5 min-w-0 max-h-48 overflow-y-auto pr-1">
                  {segs.map((s, i) => (
                    <div key={i} className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span style={{ width: 8, height: 8, borderRadius: 'var(--gl-r-pill)', background: s.color, flexShrink: 0 }} />
                        <span className="truncate" style={{ fontSize: 12, color: 'var(--gl-ink)' }}>{s.name}</span>
                      </div>
                      <span className="shrink-0" style={{ fontSize: 12, fontWeight: 800, color: 'var(--gl-ink-strong)', fontVariantNumeric: 'tabular-nums' }}>
                        {s.total_qty}× ({((s.total_qty / tot) * 100).toFixed(0)}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
};


// ─── FINANCE CENTER ───────────────────────────────────────────────────────────
const FinanceCenter = ({ orders }) => {
  const [budgetEntries, setBudgetEntries] = useState([]);
  const [wasteEntries,  setWasteEntries]  = useState([]);
  const [showBudgetForm, setShowBudgetForm] = useState(false);
  const [budgetForm, setBudgetForm] = useState({ label: '', amount: '', type: 'expense', category: 'other', date: new Date().toISOString().slice(0, 10), notes: '' });
  const [msg, setMsg] = useState({ text: '', type: 'success' });
  const [importBills,   setImportBills]   = useState(false);
  const [xlsxRows,      setXlsxRows]      = useState([]);  // parsed rows from Excel
  const [xlsxErrors,    setXlsxErrors]    = useState([]);
  const [xlsxUploading, setXlsxUploading] = useState(false);
  const [xlsxResult,    setXlsxResult]    = useState(null); // { imported, skipped, errors }
  const [period, setPeriod] = useState('all');
  const [loadingFinance, setLoadingFinance] = useState(true);
  const budgetCsvDl = useDownloadFX();

  const flash = (text, type = 'success') => { setMsg({ text, type }); setTimeout(() => setMsg({ text: '', type: 'success' }), 3500); };

  // ── Load budget + waste from DB ───────────────────────────────────────────
  const loadFinance = useCallback(async () => {
    setLoadingFinance(true);
    try {
      const [bRes, wRes] = await Promise.all([budgetAPI.getAll(), wasteAPI.getAll()]);
      setBudgetEntries(bRes.data || []);
      setWasteEntries(wRes.data || []);
    } catch (err) { console.error('Finance load error:', err.message); }
    finally { setLoadingFinance(false); }
  }, []);

  useEffect(() => { loadFinance(); }, [loadFinance]);

  const now = new Date();

  const filterByPeriod = (date) => {
    const d = new Date(date);
    if (period === 'today')   { const t = new Date(now); t.setHours(0,0,0,0); return d >= t; }
    if (period === 'week')    return d >= new Date(now - 7*86400000);
    if (period === 'month')   { const m = new Date(now); m.setDate(1); m.setHours(0,0,0,0); return d >= m; }
    if (period === 'quarter') { const q = new Date(now); q.setMonth(q.getMonth() - 3); q.setHours(0,0,0,0); return d >= q; }
    if (period === 'year')    { const y = new Date(now.getFullYear(), 0, 1); return d >= y; }
    return true; // 'all'
  };

  // Revenue from paid orders
  const paidOrders = orders.filter(o => o.status === 'paid' && filterByPeriod(o.created_at || o.timestamp));
  const revenue = paidOrders.reduce((s, o) => s + (o.total || 0), 0);
  const avgOrderValue = paidOrders.length > 0 ? revenue / paidOrders.length : 0;

  // Budget rows expose `entry_type` from the API; older/imported rows used `type`.
  const entryType = (e) => e.entry_type || e.type;

  // `table_number` already reads "Table 2" on some rows and bare "2" on others.
  const tableLabel = (o) => {
    const t = o.table_number;
    if (!t) return 'Takeaway';
    return /^table\b/i.test(String(t)) ? String(t) : `Table ${t}`;
  };

  // Budget entries
  const filteredBudget = budgetEntries.filter(e => filterByPeriod(e.date || e.created_at));
  const totalExpenses = filteredBudget.filter(e => entryType(e) === 'expense').reduce((s, e) => s + (e.amount || 0), 0);
  const otherIncome   = filteredBudget.filter(e => entryType(e) === 'income').reduce((s, e) => s + (e.amount || 0), 0);
  // The old tile counts read `e.type` directly, so they always showed 0 for API rows.
  const expenseCount  = filteredBudget.filter(e => entryType(e) === 'expense').length;
  const incomeCount   = filteredBudget.filter(e => entryType(e) === 'income').length;

  // Wastage losses — from DB (total_loss field)
  const filteredWaste = wasteEntries.filter(e => filterByPeriod(e.created_at || e.date));
  const wasteLoss = filteredWaste.reduce((s, e) => s + (e.total_loss || e.cost || 0), 0);

  // Net Profit = Revenue + Other Income - Expenses - Wastage
  const netProfit = revenue + otherIncome - totalExpenses - wasteLoss;
  const totalIncome = revenue + otherIncome;
  const profitMargin = totalIncome > 0 ? (netProfit / totalIncome) * 100 : 0;
  const isProfit = netProfit >= 0;

  const handleAddBudget = async (e) => {
    e.preventDefault();
    try {
      await budgetAPI.create({
        title:      budgetForm.label,
        amount:     Number(budgetForm.amount),
        entry_type: budgetForm.type,
        category:   budgetForm.category || 'other',
        date:       budgetForm.date,
        notes:      budgetForm.notes || '',
      });
      setBudgetForm({ label: '', amount: '', type: 'expense', category: 'other', date: new Date().toISOString().slice(0, 10), notes: '' });
      setShowBudgetForm(false);
      flash(`${budgetForm.type === 'expense' ? 'Expense' : 'Income'} of ₹${budgetForm.amount} added!`);
      loadFinance();
    } catch (err) { flash(err.message || 'Failed to add entry', 'error'); }
  };

  const deleteBudget = async (id) => {
    try {
      await budgetAPI.delete(id);
      setBudgetEntries(prev => prev.filter(e => e._id !== id && e.id !== id));
      flash('Entry deleted');
    } catch (err) { flash(err.message || 'Failed to delete', 'error'); }
  };

  // Revenue last 7 days
  const last7 = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (6 - i)); d.setHours(0, 0, 0, 0);
    const next = new Date(d); next.setDate(next.getDate() + 1);
    const rev = orders.filter(o => o.status === 'paid' && new Date(o.created_at || o.timestamp) >= d && new Date(o.created_at || o.timestamp) < next)
      .reduce((s, o) => s + (o.total || 0), 0);
    return { day: d.toLocaleDateString(undefined, { weekday: 'short' }), rev };
  });
  const maxRev = Math.max(...last7.map(d => d.rev), 1);

  const periodLabels = { all: 'All time', today: 'Today', week: 'This week', month: 'This month', quarter: 'This quarter', year: 'This year' };

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="gl-section-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="gl-eyebrow">Money</span>
          <h2 className="gl-h2" style={{ marginTop: 2 }}>Finance Center</h2>
          <p className="gl-muted">
            {orders.filter(o => o.status === 'paid').length} paid orders · revenue tracked automatically, expenses added by hand or imported from bills
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button onClick={() => setImportBills(s => !s)} className="gl-btn gl-btn-secondary">
            <FileText size={14} /> {importBills ? 'Close import' : 'Import bills'}
          </button>
          <button onClick={loadFinance} className="gl-btn gl-btn-secondary">
            <RefreshCw size={14} /> Refresh
          </button>
          <button onClick={() => setShowBudgetForm(s => !s)} className="gl-btn gl-btn-primary">
            <Plus size={14} /> {showBudgetForm ? 'Close form' : 'Add entry'}
          </button>
        </div>
      </div>

      {/* ── Excel Import Panel ── */}
      <AnimatePresence>
        {importBills && (
          <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}
            className="gl-panel space-y-5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="gl-h3" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <FileText size={17} style={{ color: 'var(--gl-accent)' }} />Import budget entries
              </h4>
              <button onClick={() => { setImportBills(false); setXlsxRows([]); setXlsxErrors([]); setXlsxResult(null); }}
                className="gl-btn gl-btn-sm gl-btn-ghost" aria-label="Close import"><X size={16} /></button>
            </div>

            {/* Step 1 — Download Template */}
            <div style={{ background: 'var(--gl-info-soft)', border: '1px solid rgba(37,99,235,.2)', borderRadius: 'var(--gl-r-md)', padding: 16 }}>
              <p className="gl-eyebrow" style={{ color: '#1d4ed8', marginBottom: 4 }}>Step 1 — Download template</p>
              <p className="gl-muted" style={{ fontSize: 12, marginBottom: 12 }}>Download the CSV template, fill it in, then upload it back.</p>
              <button
                onClick={() => budgetCsvDl.run(async () => {
                  // Generate CSV template
                  const headers = ['title','amount','entry_type','category','date','period','notes'];
                  const sample = [
                    ['Gas Bill - March','2500','expense','utilities','2026-03-01','monthly','Monthly gas bill'],
                    ['Staff Salary','45000','expense','salary','2026-03-01','monthly','March salaries'],
                    ['Catering Income','15000','income','other','2026-03-05','one-time','Corporate event'],
                    ['Vegetable Supplies','3200','expense','supplies','2026-03-10','weekly','Weekly veggie purchase'],
                  ];
                  const csv = [headers, ...sample].map(r => r.join(',')).join('\n');
                  const blob = new Blob([csv], { type: 'text/csv' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a'); a.href = url;
                  a.download = 'aotms_erp_budget_template.csv';
                  document.body.appendChild(a); a.click();
                  document.body.removeChild(a); URL.revokeObjectURL(url);
                  return true;
                })}
                disabled={budgetCsvDl.status === 'busy'}
                aria-live="polite"
                className="gl-btn gl-btn-secondary gl-btn-sm">
                <DownloadStatusIcon status={budgetCsvDl.status} size={14} /> {downloadStatusLabel(budgetCsvDl.status, 'Download CSV template')}
              </button>
              {/* Column guide */}
              <div className="grid grid-cols-2 gap-2" style={{ marginTop: 12 }}>
                {[
                  ['title', 'Entry name (required)'],
                  ['amount', 'Numeric amount (required)'],
                  ['entry_type', '"expense" or "income" (required)'],
                  ['category', 'rent / salary / utilities / supplies / marketing / maintenance / equipment / other'],
                  ['date', 'YYYY-MM-DD format'],
                  ['period', 'daily / weekly / monthly / yearly / one-time'],
                  ['notes', 'Optional notes'],
                ].map(([col, desc]) => (
                  <div key={col} style={{ background: 'var(--gl-surface)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-sm)', padding: '6px 10px' }}>
                    <p style={{ fontSize: 10, fontWeight: 800, color: 'var(--gl-accent-hover)' }}>{col}</p>
                    <p className="gl-muted" style={{ fontSize: 10 }}>{desc}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Step 2 — Upload File */}
            <div style={{ background: 'var(--gl-surface-subtle)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-md)', padding: 16 }}>
              <p className="gl-eyebrow" style={{ marginBottom: 10 }}>Step 2 — Upload your file</p>
              <label style={{
                display: 'block', textAlign: 'center', cursor: 'pointer', padding: 28,
                border: '2px dashed var(--gl-line-strong)', borderRadius: 'var(--gl-r-md)', background: 'var(--gl-surface)',
              }}>
                <FileText size={26} style={{ margin: '0 auto 6px', color: 'var(--gl-ink-faint)' }} />
                <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--gl-ink)' }}>Click to browse or drop a file</p>
                <p className="gl-muted" style={{ fontSize: 10, marginTop: 2 }}>.csv or .xlsx supported</p>
                <input type="file" accept=".csv,.xlsx,.xls" className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setXlsxErrors([]); setXlsxRows([]); setXlsxResult(null);
                    const ext = file.name.split('.').pop().toLowerCase();
                    try {
                      if (ext === 'csv') {
                        // Parse CSV natively
                        const text = await file.text();
                        const lines = text.trim().split('\n');
                        const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g,''));
                        const rows = lines.slice(1).filter(l => l.trim()).map(line => {
                          const vals = line.split(',').map(v => v.trim().replace(/^"|"$/g,''));
                          return Object.fromEntries(headers.map((h, i) => [h, vals[i] || '']));
                        });
                        setXlsxRows(rows);
                      } else {
                        // Load xlsx from CDN and parse
                        if (!window.XLSX) {
                          await new Promise((res, rej) => {
                            const s = document.createElement('script');
                            s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
                            s.onload = res; s.onerror = rej;
                            document.head.appendChild(s);
                          });
                        }
                        const data = await file.arrayBuffer();
                        const wb = window.XLSX.read(data, { type: 'array' });
                        const ws = wb.Sheets[wb.SheetNames[0]];
                        const rows = window.XLSX.utils.sheet_to_json(ws, { raw: false, defval: '' });
                        setXlsxRows(rows);
                      }
                    } catch (err) {
                      setXlsxErrors([`Failed to parse file: ${err.message}`]);
                    }
                  }}
                />
              </label>
            </div>

            {/* Preview parsed rows */}
            {xlsxRows.length > 0 && !xlsxResult && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{xlsxRows.length} rows parsed — preview</p>
                  <button
                    disabled={xlsxUploading}
                    onClick={async () => {
                      setXlsxUploading(true);
                      setXlsxErrors([]);
                      try {
                        const result = await budgetAPI.bulkImport(xlsxRows);
                        setXlsxResult(result);
                        setXlsxRows([]);
                        loadFinance();
                      } catch (err) {
                        setXlsxErrors([err.message || 'Import failed']);
                      } finally { setXlsxUploading(false); }
                    }}
                    className="gl-btn gl-btn-primary gl-btn-sm">
                    {xlsxUploading ? <><Loader size={13} className="animate-spin" /> Importing…</> : <>⬆ Import {xlsxRows.length} entries</>}
                  </button>
                </div>
                <div className="gl-table-wrap" style={{ maxHeight: 220, overflowY: 'auto' }}>
                  <table className="gl-table" style={{ minWidth: 640 }}>
                    <thead>
                      <tr>
                        {['#','Title','Amount','Type','Category','Date'].map(h => (
                          <th key={h}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {xlsxRows.slice(0, 20).map((row, i) => (
                        <tr key={i}>
                          <td style={{ color: 'var(--gl-ink-faint)' }}>{i + 1}</td>
                          <td style={{ fontWeight: 600 }} className="truncate">{row.title || row.Title || '—'}</td>
                          <td style={{ fontWeight: 800, color: 'var(--gl-accent)' }}>₹{row.amount || row.Amount || 0}</td>
                          <td>
                            <span className={`gl-badge capitalize ${(row.entry_type || row['Entry Type'] || 'expense').toLowerCase() === 'income' ? 'gl-badge--success' : 'gl-badge--error'}`}>
                              {row.entry_type || row['Entry Type'] || 'expense'}
                            </span>
                          </td>
                          <td style={{ color: 'var(--gl-ink-muted)' }}>{row.category || row.Category || 'other'}</td>
                          <td style={{ color: 'var(--gl-ink-muted)' }}>{row.date || row.Date || 'today'}</td>
                        </tr>
                      ))}
                      {xlsxRows.length > 20 && (
                        <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--gl-ink-muted)' }}>…and {xlsxRows.length - 20} more rows</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Success result */}
            {xlsxResult && (
              <div style={{ background: 'var(--gl-success-soft)', border: '1px solid rgba(22,163,74,.26)', borderRadius: 'var(--gl-r-md)', padding: 20 }}>
                <p style={{ fontSize: 14, fontWeight: 800, color: '#15803d', marginBottom: 8 }}>✓ Import complete</p>
                <div className="flex gap-6">
                  {[
                    { label: 'Imported', val: xlsxResult.imported, color: '#15803d' },
                    ...(xlsxResult.skipped > 0 ? [{ label: 'Skipped', val: xlsxResult.skipped, color: '#b45309' }] : []),
                  ].map(s => (
                    <div key={s.label}>
                      <p style={{ fontSize: 9, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)' }}>{s.label}</p>
                      <p style={{ fontSize: 20, fontWeight: 800, color: s.color }}>{s.val}</p>
                    </div>
                  ))}
                </div>
                {xlsxResult.errors?.length > 0 && (
                  <div style={{ marginTop: 10 }}>
                    {xlsxResult.errors.map((e, i) => <p key={i} style={{ fontSize: 10, color: 'var(--gl-error)' }}>⚠ {e}</p>)}
                  </div>
                )}
                <button onClick={() => { setXlsxResult(null); setImportBills(false); }}
                  className="gl-btn gl-btn-secondary gl-btn-sm" style={{ marginTop: 12 }}>
                  Close
                </button>
              </div>
            )}

            {/* Errors */}
            {xlsxErrors.length > 0 && (
              <div style={{ background: 'var(--gl-error-soft)', border: '1px solid rgba(220,38,38,.22)', borderRadius: 'var(--gl-r-md)', padding: 16 }}>
                <p style={{ fontSize: 12, fontWeight: 800, color: '#b91c1c', marginBottom: 4 }}>Import errors</p>
                {xlsxErrors.map((e, i) => <p key={i} style={{ fontSize: 10, color: '#b91c1c' }}>• {e}</p>)}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add budget entry form */}
      <AnimatePresence>
        {showBudgetForm && (
          <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}
            className="gl-panel">
            <div className="flex flex-wrap items-center justify-between gap-2" style={{ marginBottom: 16 }}>
              <h4 className="gl-h3">New budget entry</h4>
              <button type="button" onClick={() => setShowBudgetForm(false)} className="gl-btn gl-btn-sm gl-btn-ghost" aria-label="Close form"><X size={16} /></button>
            </div>
            <form onSubmit={handleAddBudget} className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
              <div>
                <label className="gl-label" htmlFor="fin-entry-label">Label *</label>
                <input id="fin-entry-label" required value={budgetForm.label} onChange={e => setBudgetForm(p => ({ ...p, label: e.target.value }))} placeholder="e.g. Gas bill, Salary…"
                  className="gl-input w-full" />
              </div>
              <div>
                <label className="gl-label" htmlFor="fin-entry-amount">Amount (₹) *</label>
                <input id="fin-entry-amount" required type="number" min="0.01" step="0.01" value={budgetForm.amount} onChange={e => setBudgetForm(p => ({ ...p, amount: e.target.value }))}
                  className="gl-input w-full" />
              </div>
              <div>
                {/* A button group is not a form control, so this is a plain label. */}
                <p className="gl-label">Type</p>
                <div className="flex gap-2">
                  {[['expense', '📤 Expense'], ['income', '📥 Income']].map(([val, label]) => (
                    <button key={val} type="button" onClick={() => setBudgetForm(p => ({ ...p, type: val }))}
                      className={`gl-chip gl-chip--interactive flex-1 justify-center ${budgetForm.type === val ? 'is-active' : ''}`}>{label}</button>
                  ))}
                </div>
              </div>
              <div>
                <label className="gl-label" htmlFor="fin-entry-date">Date</label>
                <input id="fin-entry-date" type="date" value={budgetForm.date} onChange={e => setBudgetForm(p => ({ ...p, date: e.target.value }))}
                  className="gl-input w-full" />
              </div>
              <div className="md:col-span-2 flex gap-3">
                <button type="submit" className="gl-btn gl-btn-primary"><Plus size={13} /> Add entry</button>
                <button type="button" onClick={() => setShowBudgetForm(false)} className="gl-btn gl-btn-secondary">Cancel</button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Period filter */}
      <div className="flex gap-1.5 flex-wrap">
        {Object.entries(periodLabels).map(([val, label]) => (
          <button key={val} onClick={() => setPeriod(val)}
            className={`gl-chip gl-chip--interactive ${period === val ? 'is-active' : ''}`}>{label}</button>
        ))}
      </div>

      {msg.text && <p className={`gl-badge ${msg.type === 'error' ? 'gl-badge--error' : 'gl-badge--success'}`} style={{ padding: '8px 12px', fontSize: 12 }}>{msg.text}</p>}

      {/* Net profit / loss banner */}
      <div className="gl-card relative overflow-hidden" style={{
        padding: 28,
        background: isProfit ? 'var(--gl-success-soft)' : 'var(--gl-error-soft)',
        borderColor: isProfit ? 'rgba(22,163,74,.28)' : 'rgba(220,38,38,.26)',
      }}>
        <p className="gl-eyebrow" style={{ color: isProfit ? '#15803d' : '#b91c1c' }}>
          Net {isProfit ? 'profit' : 'loss'} · {periodLabels[period]}
        </p>
        <p style={{ fontSize: 54, fontWeight: 800, letterSpacing: '-.03em', lineHeight: 1.05, color: isProfit ? '#15803d' : 'var(--gl-error)' }}>
          {isProfit ? '+' : '−'}₹{Math.abs(netProfit).toFixed(0)}
        </p>
        <div className="flex items-center gap-3 flex-wrap" style={{ marginTop: 10 }}>
          <span className={`gl-badge ${isProfit ? 'gl-badge--success' : 'gl-badge--error'}`}>{profitMargin.toFixed(1)}% margin</span>
          <span className="gl-muted" style={{ fontSize: 12 }}>
            {isProfit ? 'Healthy' : 'Below break-even'}
            {wasteLoss > 0 && ` · ₹${wasteLoss.toFixed(0)} wastage deducted`}
          </span>
        </div>
        <div style={{
          position: 'absolute', right: 24, top: '50%', transform: 'translateY(-50%)',
          width: 56, height: 56, borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: isProfit ? '#16a34a' : '#dc2626', color: '#ffffff',
          boxShadow: '0 12px 26px -14px rgba(15,23,42,.5)',
        }}>
          {isProfit ? <TrendingUp size={26} /> : <TrendingDown size={26} />}
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Revenue (orders)', value: `₹${revenue.toFixed(0)}`, sub: `${paidOrders.length} paid orders`, color: '#15803d', icon: TrendingUp },
          { label: 'Total expenses', value: `₹${totalExpenses.toFixed(0)}`, sub: `${expenseCount} entries`, color: 'var(--gl-error)', icon: TrendingDown },
          { label: 'Other income', value: `₹${otherIncome.toFixed(0)}`, sub: `${incomeCount} entries`, color: '#1d4ed8', icon: DollarSign },
          { label: 'Avg order value', value: `₹${avgOrderValue.toFixed(0)}`, sub: 'per paid order', color: '#b45309', icon: BarChart3 },
        ].map(({ label, value, sub, color, icon: Icon }) => (
          <div key={label} className="gl-card">
            <div className="flex items-center gap-2">
              <Icon size={13} style={{ color }} />
              <p className="gl-eyebrow" style={{ marginBottom: 0, fontSize: 9 }}>{label}</p>
            </div>
            <p style={{ marginTop: 8, fontSize: 26, fontWeight: 800, letterSpacing: '-.02em', color }}>{value}</p>
            <p className="gl-muted" style={{ fontSize: 11, marginTop: 2 }}>{sub}</p>
          </div>
        ))}
      </div>

      {/* Wastage — always visible, deducted from profit */}
      <div className="gl-card flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-4">
          <div style={{
            width: 40, height: 40, borderRadius: 12, flexShrink: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: wasteLoss > 0 ? 'var(--gl-accent-soft)' : 'var(--gl-surface-sunken)',
            color: wasteLoss > 0 ? 'var(--gl-accent)' : 'var(--gl-ink-faint)',
          }}>
            <Trash2 size={18} />
          </div>
          <div>
            <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>Wastage losses</p>
            <p className="gl-muted" style={{ fontSize: 12 }}>
              {filteredWaste.length} waste entries · automatically deducted from net profit
            </p>
          </div>
        </div>
        <div className="text-right">
          <p style={{ fontSize: 22, fontWeight: 800, color: wasteLoss > 0 ? 'var(--gl-accent)' : 'var(--gl-ink-faint)' }}>
            {wasteLoss > 0 ? '−' : ''}₹{wasteLoss.toFixed(0)}
          </p>
          {wasteLoss === 0 && <p className="gl-muted" style={{ fontSize: 10 }}>No waste logged</p>}
        </div>
      </div>

      {/* Revenue last 7 days */}
      <div className="gl-panel">
        <div className="gl-panel-head">
          <div>
            <h4 className="gl-h3">Revenue — last 7 days</h4>
            <p className="gl-muted">Paid orders only</p>
          </div>
        </div>
        <div className="flex items-end gap-2" style={{ height: 150, marginTop: 16 }}>
          {last7.map((d, i) => (
            <div key={i} className="flex-1 flex flex-col items-center gap-1.5 h-full" style={{ justifyContent: 'flex-end' }}>
              <p style={{ fontSize: 9, fontWeight: 800, color: d.rev > 0 ? 'var(--gl-accent-hover)' : 'var(--gl-ink-faint)' }}>
                {d.rev > 0 ? `₹${d.rev.toFixed(0)}` : '—'}
              </p>
              <div style={{
                width: '100%', flex: 1, display: 'flex', alignItems: 'flex-end',
                background: 'var(--gl-surface-sunken)', borderRadius: 6, overflow: 'hidden',
              }}>
                <div style={{
                  width: '100%',
                  height: `${d.rev > 0 ? Math.max((d.rev / maxRev) * 100, 6) : 0}%`,
                  background: 'var(--gl-accent)', borderRadius: '6px 6px 0 0', transition: 'height .5s ease',
                }} />
              </div>
              <p style={{ fontSize: 9, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--gl-ink-faint)' }}>{d.day}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Profit breakdown */}
      <div className="gl-panel">
        <div className="gl-panel-head">
          <div>
            <h4 className="gl-h3">Profit &amp; loss breakdown</h4>
            <p className="gl-muted">{periodLabels[period]}</p>
          </div>
        </div>
        <div style={{ marginTop: 12 }}>
          {[
            { label: 'Revenue from orders', value: revenue },
            { label: 'Other income (budget)', value: otherIncome },
            { label: 'Total expenses (budget)', value: -totalExpenses },
            { label: 'Wastage losses', value: -wasteLoss },
          ].map(({ label, value }) => (
            <div key={label} className="flex items-center justify-between" style={{ padding: '10px 0', borderBottom: '1px solid var(--gl-line)' }}>
              <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--gl-ink-muted)' }}>{label}</p>
              {/* Tone follows the sign so a zero row reads neutral rather than "green profit". */}
              <p style={{ fontSize: 14, fontWeight: 800, color: value === 0 ? 'var(--gl-ink-faint)' : value > 0 ? '#15803d' : 'var(--gl-error)' }}>
                {value === 0 ? '₹0' : `${value > 0 ? '+' : '−'}₹${Math.abs(value).toFixed(0)}`}
              </p>
            </div>
          ))}
          <div className="flex items-center justify-between" style={{ paddingTop: 14, marginTop: 4, borderTop: '2px solid var(--gl-line-strong)' }}>
            <p style={{ fontSize: 14, fontWeight: 800, color: 'var(--gl-ink-strong)' }}>Net {isProfit ? 'profit' : 'loss'}</p>
            <p style={{ fontSize: 18, fontWeight: 800, color: isProfit ? '#15803d' : 'var(--gl-error)' }}>
              {isProfit ? '+' : '−'}₹{Math.abs(netProfit).toFixed(0)}
            </p>
          </div>
        </div>
      </div>

      {/* Budget entries */}
      <div className="gl-panel" style={{ padding: 0 }}>
        <div className="p-5 flex items-center justify-between gap-3 flex-wrap" style={{ borderBottom: '1px solid var(--gl-line)' }}>
          <div>
            <h4 className="gl-h3">Budget entries</h4>
            <p className="gl-muted">{filteredBudget.length} entries · expenses and other income</p>
          </div>
          <button onClick={() => setShowBudgetForm(true)} className="gl-btn gl-btn-secondary gl-btn-sm">
            <Plus size={13} /> Add entry
          </button>
        </div>
        {filteredBudget.length > 0 ? (
          <div className="gl-table-wrap" style={{ border: 0, borderRadius: 0 }}>
            <table className="gl-table" style={{ minWidth: 560 }}>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Label</th>
                  <th>Type</th>
                  <th className="is-num">Amount</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {filteredBudget.map(e => {
                  const t = entryType(e);
                  const isExpense = t === 'expense';
                  return (
                    <tr key={e._id || e.id}>
                      <td style={{ color: 'var(--gl-ink-muted)' }}>
                        {new Date(e.date || e.created_at).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: '2-digit' })}
                      </td>
                      <td style={{ fontWeight: 600 }}>
                        {e.title || e.label}
                        {e.category && <span className="gl-muted" style={{ fontSize: 10, marginLeft: 8 }}>{e.category}</span>}
                      </td>
                      <td>
                        <span className={`gl-badge capitalize ${isExpense ? 'gl-badge--error' : 'gl-badge--success'}`}>{t}</span>
                      </td>
                      <td className="is-num" style={{ fontWeight: 800, color: isExpense ? 'var(--gl-error)' : '#15803d' }}>
                        {isExpense ? '−' : '+'}₹{(e.amount || 0).toFixed(0)}
                      </td>
                      <td style={{ textAlign: 'right', width: 48 }}>
                        <button onClick={() => deleteBudget(e._id || e.id)} aria-label="Delete budget entry"
                          className="gl-btn gl-btn-sm gl-btn-ghost" style={{ color: 'var(--gl-error)', width: 30, padding: 0 }}>
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="gl-empty" style={{ border: 0 }}>
            <DollarSign size={32} style={{ opacity: 0.25, margin: '0 auto 10px' }} />
            <p className="gl-empty__title">No budget entries yet</p>
            <p className="gl-muted" style={{ fontSize: 12, marginTop: 4 }}>Add expenses or other income with the button above.</p>
          </div>
        )}
      </div>

      {/* Break-Even Analysis Chart */}
      {(() => {
        const fixedCosts = totalExpenses + wasteLoss;
        const variableCostRate = revenue > 0 ? (totalExpenses * 0.3) / Math.max(paidOrders.length, 1) : 0;
        const avgPrice = avgOrderValue;
        const contributionMargin = avgPrice - variableCostRate;
        const breakevenUnits = contributionMargin > 0 ? Math.ceil(fixedCosts / contributionMargin) : 0;
        const breakevenRevenue = breakevenUnits * avgPrice;
        const achieved = revenue >= breakevenRevenue;
        const progressPct = breakevenRevenue > 0 ? Math.min(100, (revenue / breakevenRevenue) * 100) : 100;

        // Chart points: revenue line vs fixed cost line
        const chartPoints = Array.from({ length: 11 }, (_, i) => {
          const units = i * Math.max(breakevenUnits * 1.5, paidOrders.length * 1.5) / 10;
          return {
            units: Math.round(units),
            revenueVal: units * avgPrice,
            costVal: fixedCosts + units * variableCostRate,
          };
        });
        const maxVal = Math.max(...chartPoints.map(p => Math.max(p.revenueVal, p.costVal)), 1);
        const chartH = 160;
        const chartW = 100; // percent units for SVG viewBox

        return (
          <div className="gl-panel">
            <div className="gl-panel-head">
              <div>
                <h4 className="gl-h3" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <BarChart2 size={17} style={{ color: 'var(--gl-accent)' }} />Break-even analysis
                </h4>
                <p className="gl-muted">Based on current revenue, expenses &amp; order data</p>
              </div>
              <span className={`gl-badge ${achieved ? 'gl-badge--success' : 'gl-badge--warning'}`}>
                {achieved ? '✓ Break-even achieved' : `⚠ ${breakevenUnits - paidOrders.length} orders to break-even`}
              </span>
            </div>

            {/* Progress bar */}
            <div className="mb-5" style={{ marginTop: 16 }}>
              <div className="flex justify-between" style={{ marginBottom: 6 }}>
                <span className="gl-muted" style={{ fontSize: 10, fontWeight: 700 }}>Revenue progress to break-even</span>
                <span className="gl-muted" style={{ fontSize: 10, fontWeight: 800, color: 'var(--gl-ink)' }}>{progressPct.toFixed(0)}%</span>
              </div>
              <div style={{ height: 10, borderRadius: 999, overflow: 'hidden', background: 'var(--gl-surface-sunken)' }}>
                <div style={{
                  height: '100%', width: `${progressPct}%`, borderRadius: 999,
                  background: achieved ? '#16a34a' : 'var(--gl-accent)', transition: 'width .5s ease',
                }} />
              </div>
              <div className="flex justify-between" style={{ marginTop: 6 }}>
                <span className="gl-muted" style={{ fontSize: 10 }}>₹{revenue.toFixed(0)} earned</span>
                <span className="gl-muted" style={{ fontSize: 10 }}>Target ₹{breakevenRevenue.toFixed(0)}</span>
              </div>
            </div>

            {/* SVG line chart */}
            <div className="relative" style={{ height: chartH + 30 }}>
              <svg viewBox={`0 0 100 ${chartH}`} preserveAspectRatio="none" className="w-full" style={{ height: chartH }}>
                {/* Grid lines — non-scaling-stroke keeps hairlines honest when the
                    viewBox is stretched horizontally to the panel width. */}
                {[0.25, 0.5, 0.75, 1].map(f => (
                  <line key={f} x1="0" y1={chartH * (1 - f)} x2="100" y2={chartH * (1 - f)}
                    stroke="rgba(15,23,42,0.08)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                ))}
                {/* Revenue line (green) */}
                <polyline
                  points={chartPoints.map((p, i) => `${(i / 10) * 100},${chartH - (p.revenueVal / maxVal) * chartH}`).join(' ')}
                  fill="none" stroke="#16a34a" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                {/* Cost line (red) */}
                <polyline
                  points={chartPoints.map((p, i) => `${(i / 10) * 100},${chartH - (p.costVal / maxVal) * chartH}`).join(' ')}
                  fill="none" stroke="#dc2626" strokeWidth="2" strokeLinejoin="round" strokeDasharray="6,4" vectorEffect="non-scaling-stroke" />
                {/* Break-even vertical line */}
                {breakevenUnits > 0 && (() => {
                  const beX = Math.min(100, (breakevenUnits / (chartPoints[10]?.units || 1)) * 100);
                  return <line x1={beX} y1="0" x2={beX} y2={chartH} stroke="#e8890c" strokeWidth="1.5" strokeDasharray="6,4" vectorEffect="non-scaling-stroke" />;
                })()}
              </svg>
              {/* Legend */}
              <div className="flex items-center gap-4" style={{ marginTop: 8 }}>
                {[
                  { label: 'Revenue', color: '#16a34a', dashed: false },
                  { label: 'Total cost', color: '#dc2626', dashed: true },
                  { label: 'Break-even', color: 'var(--gl-accent)', dashed: false, vertical: true },
                ].map(l => (
                  <div key={l.label} className="flex items-center gap-1.5">
                    <span style={l.vertical
                      ? { width: 2, height: 12, background: l.color, display: 'inline-block' }
                      : { width: 16, height: 2, background: l.color, display: 'inline-block', borderTop: l.dashed ? '2px dashed #dc2626' : undefined }} />
                    <span className="gl-muted" style={{ fontSize: 10, fontWeight: 600 }}>{l.label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* KPI row */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3" style={{ marginTop: 16 }}>
              {[
                { label: 'Fixed costs', val: `₹${fixedCosts.toFixed(0)}`, color: 'var(--gl-error)' },
                { label: 'Break-even orders', val: breakevenUnits, color: 'var(--gl-accent)' },
                { label: 'Break-even revenue', val: `₹${breakevenRevenue.toFixed(0)}`, color: '#b45309' },
              ].map(({ label, val, color }) => (
                <div key={label} style={{ background: 'var(--gl-surface-sunken)', borderRadius: 'var(--gl-r-sm)', padding: '10px 8px', textAlign: 'center' }}>
                  <p style={{ fontSize: 18, fontWeight: 800, color }}>{val}</p>
                  <p style={{ fontSize: 9, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)', marginTop: 2 }}>{label}</p>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Revenue from paid orders */}
      <div className="gl-panel" style={{ padding: 0 }}>
        <div className="p-5" style={{ borderBottom: '1px solid var(--gl-line)' }}>
          <h4 className="gl-h3" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <TrendingUp size={17} style={{ color: '#15803d' }} />Revenue from orders
          </h4>
          <p className="gl-muted">{paidOrders.length} paid orders · ₹{revenue.toFixed(0)} total</p>
        </div>
        {paidOrders.length > 0 ? (
          <div className="gl-table-wrap" style={{ border: 0, borderRadius: 0 }}>
            <table className="gl-table" style={{ minWidth: 560 }}>
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Table</th>
                  <th>Items</th>
                  <th className="is-num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {paidOrders.slice(0, 20).map(o => (
                  <tr key={o._id || o.id}>
                    <td style={{ fontWeight: 600 }}>{o.order_number || `#${(o._id || o.id)?.slice(-5).toUpperCase()}`}</td>
                    <td style={{ color: 'var(--gl-ink-muted)' }}>{tableLabel(o)}</td>
                    <td style={{ color: 'var(--gl-ink-muted)' }}>{(o.items || []).length} item{(o.items || []).length === 1 ? '' : 's'}</td>
                    <td className="is-num" style={{ fontWeight: 800, color: '#15803d' }}>₹{(o.total || 0).toFixed(0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="gl-empty" style={{ border: 0 }}>
            <p className="gl-empty__title">No paid orders in this period</p>
            <p className="gl-muted" style={{ fontSize: 12, marginTop: 4 }}>Pick a wider period to see earlier revenue.</p>
          </div>
        )}
      </div>
    </div>
  );
};


// ════════════════════════════════════════════════════════════════════════════
//  RIDERS HUB — Owner/Manager manage delivery riders
// ════════════════════════════════════════════════════════════════════════════
const RidersPanel = ({ currentUserRole }) => {
  // loadOrders lives on the orders context, not in this component — calling it
  // bare threw a ReferenceError *after* a successful dispatch, so the order went
  // out but the panel flashed an error and never refreshed.
  const { loadOrders } = useOrders();
  const [riders,       setRiders]      = useState([]);
  const [deliveries,   setDeliveries]  = useState([]);
  const [loading,      setLoading]     = useState(true);
  const [showForm,     setShowForm]    = useState(false);
  const [delConfirm,   setDelConfirm]  = useState(null);
  const [msg,          setMsg]         = useState({ text: '', type: '' });
  const [activeRider,  setActiveRider] = useState(null);
  const [otpTarget,    setOtpTarget]   = useState(null);
  const [riderDels,    setRiderDels]   = useState([]);
  const [riderDelLoad, setRiderDelLoad] = useState(false);
  const [liveDeliveries, setLiveDeliveries] = useState([]);
  const [showMap,      setShowMap]     = useState(true);
  // mapReady gates marker placement — prevents race condition where liveDeliveries
  // arrives before Leaflet finishes initialising the map instance
  const [mapReady,     setMapReady]    = useState(false);
  const mapRef = useRef(null);
  const leafletMap = useRef(null);
  const markersRef = useRef([]);
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', vehicle_type: 'bike' });
  const sf = f => e => setForm(p => ({ ...p, [f]: e.target.value }));

  // Load live delivery locations from backend
  const loadLive = useCallback(async () => {
    try {
      const res = await deliveryAPI.getLiveLocations();
      setLiveDeliveries(res.data || []);
    } catch (err) {
      console.error('[RidersHub] live-locations error:', err.message);
    }
  }, []);

  // Init Leaflet map — window.L is guaranteed by index.html script tag
  useEffect(() => {
    if (!showMap || !mapRef.current || leafletMap.current) return;
    if (!window.L) { console.error('[RidersHub] Leaflet not loaded'); return; }
    const L = window.L;
    leafletMap.current = L.map(mapRef.current, { zoomControl: true }).setView([17.3850, 78.4867], 11);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap',
      maxZoom: 19,
    }).addTo(leafletMap.current);
    // Ensure container dimensions are finalised before tiles render
    requestAnimationFrame(() => {
      if (leafletMap.current) {
        leafletMap.current.invalidateSize();
        setMapReady(true);
      }
    });
    return () => {
      if (leafletMap.current) { leafletMap.current.remove(); leafletMap.current = null; }
      setMapReady(false);
    };
  }, [showMap]);

  // Place / refresh markers — prefer stored GPS coords, fall back to geocoding
  useEffect(() => {
    if (!mapReady || !leafletMap.current || !window.L) return;
    const L = window.L;
    markersRef.current.forEach(m => m.remove());
    markersRef.current = [];
    if (liveDeliveries.length === 0) return;

    const statusColor = { in_transit: '#22c55e', picked_up: '#f97316', assigned: '#3b82f6' };
    const statusEmoji = { in_transit: '🛵', picked_up: '📦', assigned: '⏳' };

    const placeMarker = (lat, lon, d) => {
      if (!leafletMap.current) return;
      const color = statusColor[d.status] || '#3b82f6';
      const emoji = statusEmoji[d.status] || '📦';
      const icon = L.divIcon({
        html: `<div style="background:${color};color:white;border-radius:50%;width:36px;height:36px;display:flex;align-items:center;justify-content:center;font-size:16px;border:3px solid white;box-shadow:0 2px 8px rgba(0,0,0,0.4)">${emoji}</div>`,
        className: '', iconSize: [36, 36], iconAnchor: [18, 18],
      });
      const marker = L.marker([lat, lon], { icon })
        .addTo(leafletMap.current)
        .bindPopup(`<b>${d.driver_id?.name || 'Rider'}</b><br>Order #${d.order_id?.order_number || '—'}<br>${d.delivery_address || ''}<br><i>${d.status.replace(/_/g,' ')}</i>`);
      markersRef.current.push(marker);
    };

    const geocodeAndPlace = async (d) => {
      const addr = d.delivery_address || d.order_id?.delivery_address || '';
      if (!addr) return;
      try {
        // Use backend proxy — browser cannot set User-Agent, Nominatim blocks localhost
        const res = await deliveryAPI.geocode(addr);
        const data = res.data || [];
        if (data[0] && leafletMap.current) placeMarker(parseFloat(data[0].lat), parseFloat(data[0].lon), d);
      } catch {}
    };

    liveDeliveries.forEach(d => {
      // Use stored GPS first (set by rider's location updates) — no geocoding needed
      if (d.rider_lat && d.rider_lng) {
        placeMarker(d.rider_lat, d.rider_lng, d);
      } else {
        geocodeAndPlace(d);
      }
    });

    setTimeout(() => {
      if (markersRef.current.length > 0 && leafletMap.current) {
        try {
          const group = L.featureGroup(markersRef.current);
          if (group.getBounds().isValid()) leafletMap.current.fitBounds(group.getBounds().pad(0.3));
        } catch {}
      }
    }, 1200);
  }, [liveDeliveries, mapReady]);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    // Fetch riders and deliveries independently — one failure must not wipe the other
    try {
      const ridersRes = await usersAPI.getAll('?role=delivery');
      setRiders(ridersRes.data || []);
    } catch (err) {
      console.error('[RidersHub] Failed to load riders:', err.message);
    }
    try {
      const delRes = await deliveryAPI.getAll();
      setDeliveries(delRes.data || []);
    } catch (err) {
      console.error('[RidersHub] Failed to load deliveries:', err.message);
    }
    if (!silent) setLoading(false);
  }, []);

  useEffect(() => { load(); loadLive(); }, []);
  useAutoRefresh(load, 20000);
  useAutoRefresh(loadLive, 10000);

  const flash = (text, type = 'success') => { setMsg({ text, type }); setTimeout(() => setMsg({ text: '', type: '' }), 3500); };

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await usersAPI.create({ ...form, role: 'delivery' });
      flash('Rider account created successfully');
      setShowForm(false);
      setForm({ name: '', email: '', phone: '', password: '', vehicle_type: 'bike' });
      load();
    } catch (err) { flash(err.message, 'error'); }
  };

  const handleToggle = async (rider) => {
    try {
      await usersAPI.toggleStatus(rider._id, !rider.is_active, 'Disabled by manager');
      flash(`${rider.name} ${rider.is_active ? 'disabled' : 'enabled'}`);
      load();
    } catch (err) { flash(err.message, 'error'); }
  };

  const handleDelete = async (id) => {
    try { await usersAPI.delete(id); flash('Rider removed'); setDelConfirm(null); load(); }
    catch (err) { flash(err.message, 'error'); }
  };

  const openRiderDrawer = async (rider) => {
    setActiveRider(rider);
    setRiderDelLoad(true);
    try {
      const res = await deliveryAPI.getAll(`?driver_id=${rider._id}`);
      setRiderDels(res.data || []);
    } catch { setRiderDels([]); }
    finally { setRiderDelLoad(false); }
  };

  // Which deliveries are "active" for a given rider
  const activeDelivery = (riderId) =>
    deliveries.find(d => String(d.driver_id?._id || d.driver_id) === String(riderId) && ['assigned','picked_up','in_transit'].includes(d.status));

  const totalForRider = (riderId) =>
    deliveries.filter(d => String(d.driver_id?._id || d.driver_id) === String(riderId) && d.status === 'delivered').length;

  // Presence dot colour per live delivery state
  const statusDot = {
    assigned: '#3b82f6', picked_up: '#f97316', in_transit: '#16a34a',
  };
  // Shared column-header type so the five roster columns stay in step
  const riderTh = { fontSize: 10, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)' };

  // Pending pickup orders — takeaway orders waiting at the counter (no rider needed).
  const pendingPickups    = deliveries.filter(d => d.status === 'pending' && ['pickup','takeaway'].includes(d.order_id?.order_type));
  const activeDeliveries  = deliveries.filter(d => ['assigned','picked_up','in_transit'].includes(d.status));
  const totalEarnings     = deliveries.filter(d => d.status === 'delivered').reduce((s, d) => s + (d.delivery_fee || 0), 0);
  // Delivery orders the counter marked AT Counter and hasn't dispatched yet.
  // The delivery row is created at cooking-done (may be unassigned) — dispatch
  // opens it to riders and issues the pickup OTP, then riders accept and pick up.
  const awaitingDispatch  = deliveries.filter(d =>
    !d.waiter_dispatched &&
    ['pending', 'assigned'].includes(d.status) &&
    d.order_id?.order_type === 'delivery' &&
    d.order_id?.status === 'at_counter'
  );
  // Dispatched by the manager, now waiting for a rider to accept.
  const pendingDeliveries = deliveries.filter(d =>
    d.status === 'pending' && d.waiter_dispatched && d.order_id?.order_type === 'delivery'
  );

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="gl-section-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="gl-eyebrow">Dispatch desk</span>
          <h2 className="gl-h2" style={{ marginTop: 2, display: 'flex', alignItems: 'center', gap: 10 }}>
            <Truck size={26} style={{ color: 'var(--gl-accent)' }} />Riders Hub
          </h2>
          <p className="gl-muted">
            {['owner', 'manager'].includes(currentUserRole)
              ? 'Manage delivery riders, track live deliveries and performance'
              : 'Dispatch delivery orders to riders and track live deliveries'}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button onClick={load} className="gl-btn gl-btn-secondary">
            <RefreshCw size={13} /> <span className="hidden sm:inline">Refresh</span>
          </button>
          {['owner', 'manager'].includes(currentUserRole) && (
            <button onClick={() => setShowForm(s => !s)} className="gl-btn gl-btn-primary">
              <Plus size={14} /> Add Rider
            </button>
          )}
        </div>
      </div>

      <AnimatePresence>{msg.text && <Flash msg={msg} />}</AnimatePresence>

      {/* KPI row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-4">
        {[
          { label: 'Total riders',      value: riders.length,            ink: 'var(--gl-accent-hover)', bg: 'var(--gl-accent-soft)',  icon: Truck    },
          { label: 'Active deliveries', value: activeDeliveries.length,  ink: '#15803d',               bg: 'var(--gl-success-soft)', icon: Activity },
          { label: 'Pending delivery',  value: pendingDeliveries.length, ink: '#b45309',               bg: 'var(--gl-warning-soft)', icon: Package  },
          ['owner', 'manager'].includes(currentUserRole)
            ? { label: 'Total paid out',    value: `₹${totalEarnings}`,          ink: '#1d4ed8', bg: 'var(--gl-info-soft)', icon: DollarSign }
            : { label: 'Ready to dispatch', value: awaitingDispatch.length, ink: '#1d4ed8', bg: 'var(--gl-info-soft)', icon: Truck },
        ].map(({ label, value, ink, bg, icon: Icon }) => (
          <div key={label} className="gl-card" style={{ background: bg, textAlign: 'center' }}>
            <Icon size={14} style={{ color: ink, margin: '0 auto 6px' }} />
            <p style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-.02em', color: ink }}>{value}</p>
            <p style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-muted)', marginTop: 2 }}>{label}</p>
          </div>
        ))}
      </div>

      {/* Delivery orders awaiting dispatch — chef marked cooking done, manager to dispatch */}
      {awaitingDispatch.length > 0 && (
        <div className="gl-panel" style={{ background: 'var(--gl-info-soft)', borderColor: 'rgba(37,99,235,.24)' }}>
          <div className="gl-panel-head">
            <h3 className="gl-h3" style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#1e40af' }}>
              <Truck size={15} />{awaitingDispatch.length} delivery order{awaitingDispatch.length !== 1 ? 's' : ''} ready to dispatch
            </h3>
            <span className="gl-badge gl-badge--info">Awaiting dispatch</span>
          </div>
          <div className="space-y-2">
            {awaitingDispatch.map(d => {
              const pm = d.order_id?.payment_method;
              const ps = d.order_id?.payment_status;
              // A card/UPI order is only prepaid once the gateway confirmed it —
              // the chosen method alone says nothing about whether money arrived.
              const isPrepaid = ps === 'paid';
              const isCod = ps === 'cod' || (!ps && pm === 'cash');
              return (
              <div key={d._id} className="flex items-center justify-between gap-4 flex-wrap" style={{
                background: 'var(--gl-surface)', border: '1px solid var(--gl-line)',
                borderRadius: 'var(--gl-r-md)', padding: '12px 16px',
              }}>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                    <p style={{ fontSize: 13, fontWeight: 800, color: 'var(--gl-ink-strong)' }}>Order #{d.order_id?.order_number || '—'}</p>
                    <span className="gl-badge gl-badge--info">🚗 Delivery</span>
                    {/* Payment status badge */}
                    {(pm || ps) && (
                      <span className={`gl-badge ${isPrepaid ? 'gl-badge--success' : 'gl-badge--warning'}`}>
                        {isPrepaid ? '✅ Prepaid' : isCod ? '💵 Cash on delivery' : '⚠️ Payment not completed'}
                      </span>
                    )}
                  </div>
                  <p className="gl-muted truncate" style={{ fontSize: 11 }}>{d.delivery_address || d.order_id?.delivery_address}</p>
                  <p style={{ fontSize: 10, fontWeight: 700, color: '#1d4ed8' }}>Rider: {d.driver_id?.name || 'Unassigned'} · Packed order is AT COUNTER — dispatch to riders</p>
                  {isCod && (
                    <p style={{ fontSize: 10, fontWeight: 800, color: '#b45309', marginTop: 2 }}>⚠ Rider must collect ₹{(d.order_id?.total || 0).toFixed(2)} cash on delivery</p>
                  )}
                </div>
                <button onClick={async () => {
                  try {
                    const res = await deliveryAPI.dispatch(d._id);
                    const otp = res?.data?.pickup_otp;
                    flash(res?.message || `Order dispatched!${otp ? ` Pickup OTP: ${otp}.` : ''}`);
                    setOtpTarget({ deliveryId: d._id || d.id, orderNumber: d.order_id?.order_number });
                    load(); await loadOrders();
                  }
                  catch (err) { flash(err.message || 'Failed to dispatch', 'error'); }
                }} className="gl-btn gl-btn-sm" style={{ background: '#2563eb', borderColor: '#2563eb', color: '#fff' }}>
                  <Truck size={12} /> Dispatch order
                </button>
              </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Dispatched delivery orders — waiting for a rider to accept */}
      {pendingDeliveries.length > 0 && (
        <div className="gl-panel" style={{ background: 'var(--gl-warning-soft)', borderColor: 'rgba(217,119,6,.24)' }}>
          <div className="gl-panel-head">
            <h3 className="gl-h3" style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#b45309' }}>
              <AlertTriangle size={15} />{pendingDeliveries.length} dispatched order{pendingDeliveries.length !== 1 ? 's' : ''} waiting for a rider to accept
            </h3>
            <span className="gl-badge gl-badge--warning">Awaiting rider</span>
          </div>
          <div className="space-y-2">
            {pendingDeliveries.slice(0, 5).map(d => (
              <div key={d._id} className="flex items-center justify-between gap-4 flex-wrap" style={{
                background: 'var(--gl-surface)', border: '1px solid var(--gl-line)',
                borderRadius: 'var(--gl-r-md)', padding: '12px 16px',
              }}>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <p style={{ fontSize: 13, fontWeight: 800, color: 'var(--gl-ink-strong)' }}>{d.order_id?.order_number || '—'}</p>
                    <span className="gl-badge gl-badge--info">🚗 Delivery</span>
                  </div>
                  <p className="gl-muted truncate" style={{ fontSize: 11 }}>{d.delivery_address || d.order_id?.delivery_address}</p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="gl-muted" style={{ fontSize: 11 }}>{d.customer_name}</span>
                  <button onClick={() => setOtpTarget({ deliveryId: d._id || d.id, orderNumber: d.order_id?.order_number })}
                    className="gl-btn gl-btn-sm" style={{ background: '#b45309', borderColor: '#b45309', color: '#fff' }}>
                    <Shield size={12} /> Pickup OTP
                  </button>
                  <span className="gl-badge gl-badge--warning">Waiting for rider</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active deliveries — counter shares the pickup OTP once the rider arrives */}
      {activeDeliveries.length > 0 && (
        <div className="gl-panel" style={{ background: 'var(--gl-success-soft)', borderColor: 'rgba(22,163,74,.24)' }}>
          <div className="gl-panel-head">
            <h3 className="gl-h3" style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#15803d' }}>
              <Shield size={15} />Pickup OTP — {activeDeliveries.length} active deliver{activeDeliveries.length === 1 ? 'y' : 'ies'}
            </h3>
            <span className="gl-badge gl-badge--success">Counter handover</span>
          </div>
          <div className="space-y-2">
            {activeDeliveries.map(d => {
              const dvId = d._id || d.id;
              const assigned = d.status === 'assigned';
              return (
                <div key={dvId} className="flex items-center justify-between gap-4 flex-wrap" style={{
                  background: 'var(--gl-surface)', border: '1px solid var(--gl-line)',
                  borderRadius: 'var(--gl-r-md)', padding: '12px 16px',
                }}>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                      <p style={{ fontSize: 13, fontWeight: 800, color: 'var(--gl-ink-strong)' }}>Order #{d.order_id?.order_number || '—'}</p>
                      <span className={`gl-badge ${d.status === 'in_transit' ? 'gl-badge--success' : d.status === 'picked_up' ? 'gl-badge--warning' : 'gl-badge--info'}`}>
                        {d.status === 'in_transit' ? '🛵 On the way' : d.status === 'picked_up' ? '📦 Picked up' : '🏍️ Rider assigned'}
                      </span>
                    </div>
                    <p className="gl-muted" style={{ fontSize: 11 }}>
                      {d.driver_id?.name || 'Rider'}
                      {d.reached_restaurant_at ? ` · reached the restaurant at ${new Date(d.reached_restaurant_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {d.pickup_otp_verified_at ? (
                      <span className="gl-badge gl-badge--success">✅ Pickup OTP verified</span>
                    ) : assigned ? (
                      <button onClick={() => setOtpTarget({ deliveryId: dvId, orderNumber: d.order_id?.order_number })}
                        className="gl-btn gl-btn-sm" style={{ background: '#b45309', borderColor: '#b45309', color: '#fff' }}>
                        <Shield size={12} /> Show pickup OTP
                      </button>
                    ) : (
                      <span className="gl-badge gl-badge--neutral">Picked up</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Pickup orders — no rider needed, customer collects */}
      {pendingPickups.length > 0 && (
        <div className="gl-panel" style={{ background: 'var(--gl-success-soft)', borderColor: 'rgba(22,163,74,.24)' }}>
          <div className="gl-panel-head">
            <h3 className="gl-h3" style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#15803d' }}>
              <Package size={15} />{pendingPickups.length} pickup order{pendingPickups.length !== 1 ? 's' : ''} — customer collecting
            </h3>
            <span className="gl-badge gl-badge--success">No rider needed</span>
          </div>
          <div className="space-y-2">
            {pendingPickups.slice(0, 5).map(d => (
              <div key={d._id} className="flex items-center justify-between gap-4 flex-wrap" style={{
                background: 'var(--gl-surface)', border: '1px solid var(--gl-line)',
                borderRadius: 'var(--gl-r-md)', padding: '12px 16px',
              }}>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <p style={{ fontSize: 13, fontWeight: 800, color: 'var(--gl-ink-strong)' }}>{d.order_id?.order_number || '—'}</p>
                    <span className="gl-badge gl-badge--success">📦 Pickup</span>
                  </div>
                  <p className="gl-muted" style={{ fontSize: 11 }}>{d.customer_name || 'Walk-in'}</p>
                </div>
                <span className="gl-badge gl-badge--neutral shrink-0">Counter collection</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Rider form — Owner & Manager only */}
      {['owner', 'manager'].includes(currentUserRole) && (
        <AnimatePresence>
          {showForm && (
            <motion.div initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }}
              className="gl-panel" style={{ borderColor: 'var(--gl-accent-line)' }}>
              <div className="gl-panel-head">
                <div>
                  <span className="gl-eyebrow">New rider</span>
                  <h3 className="gl-h3" style={{ marginTop: 2, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Truck size={17} style={{ color: 'var(--gl-accent)' }} />Create rider account
                  </h3>
                </div>
                <button onClick={() => setShowForm(false)} aria-label="Close form" className="shrink-0"
                  style={{ width: 32, height: 32, display: 'grid', placeItems: 'center', borderRadius: 10, background: 'var(--gl-surface-sunken)', border: '1px solid var(--gl-line)', color: 'var(--gl-ink-muted)' }}>
                  <X size={16} />
                </button>
              </div>
              <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                {[
                  { label: 'Full name', field: 'name',     type: 'text',     req: true,  ac: 'name' },
                  { label: 'Email',     field: 'email',    type: 'email',    req: true,  ac: 'email' },
                  { label: 'Phone',     field: 'phone',    type: 'tel',      req: false, ac: 'tel' },
                  { label: 'Password',  field: 'password', type: 'password', req: true,  ac: 'new-password' },
                ].map(({ label, field, type, req, ac }) => (
                  <div key={field}>
                    <label className="gl-label" htmlFor={`rider-${field}`}>{label}{req && ' *'}</label>
                    <input id={`rider-${field}`} type={type} required={req} value={form[field]} onChange={sf(field)}
                      autoComplete={ac} className="gl-input" />
                  </div>
                ))}
                <div>
                  <label className="gl-label" htmlFor="rider-vehicle_type">Vehicle type</label>
                  <select id="rider-vehicle_type" value={form.vehicle_type} onChange={sf('vehicle_type')} className="gl-select">
                    {['bike','bicycle','scooter','car'].map(v => (
                      <option key={v} value={v}>{v.charAt(0).toUpperCase() + v.slice(1)}</option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2 flex gap-3">
                  <button type="submit" className="gl-btn gl-btn-primary">Create account</button>
                  <button type="button" onClick={() => setShowForm(false)} className="gl-btn gl-btn-secondary">Cancel</button>
                </div>
              </form>
            </motion.div>
          )}
        </AnimatePresence>
      )}

      {/* Live Tracking Map */}
      <div className="gl-panel" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="flex items-center justify-between px-6 py-4 flex-wrap gap-3" style={{ borderBottom: '1px solid var(--gl-line)' }}>
          <div className="flex items-center gap-3">
            <MapPin size={18} style={{ color: 'var(--gl-accent)' }} />
            <div>
              <h3 className="gl-h3" style={{ fontSize: 13, letterSpacing: '.06em', textTransform: 'uppercase' }}>Live rider tracking</h3>
              <p className="gl-muted" style={{ fontSize: 10, marginTop: 2 }}>
                {liveDeliveries.length} active deliver{liveDeliveries.length === 1 ? 'y' : 'ies'} · refreshes every 10s
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {liveDeliveries.length > 0 && (
              <span className="gl-badge gl-badge--success" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span className="w-2 h-2 rounded-full animate-pulse" style={{ background: 'var(--gl-success)' }} />LIVE
              </span>
            )}
            <button onClick={() => setShowMap(m => !m)} className="gl-btn gl-btn-secondary gl-btn-sm" aria-expanded={showMap}>
              {showMap ? 'Hide' : 'Show'} map
            </button>
          </div>
        </div>
        {showMap && (
          <div className="relative">
            <div ref={mapRef} style={{ height: 380, width: '100%', background: 'var(--gl-surface-sunken)' }} />
            {liveDeliveries.length === 0 && (
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none"
                style={{ background: 'rgba(248,250,252,.86)', backdropFilter: 'blur(2px)' }}>
                <Truck size={36} style={{ color: 'var(--gl-ink-faint)', marginBottom: 8 }} />
                <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--gl-ink-muted)' }}>No active deliveries to track</p>
                <p className="gl-muted" style={{ fontSize: 11, marginTop: 4 }}>Map will populate when riders are on the road</p>
              </div>
            )}
          </div>
        )}
        {/* Active delivery legend */}
        {liveDeliveries.length > 0 && (
          <div className="px-6 py-3 flex flex-wrap gap-2" style={{ borderTop: '1px solid var(--gl-line)' }}>
            {liveDeliveries.map(d => (
              <span key={d._id}
                className={`gl-badge ${d.status === 'in_transit' ? 'gl-badge--success' : d.status === 'picked_up' ? 'gl-badge--warning' : 'gl-badge--info'}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span>{d.status === 'in_transit' ? '🛵' : d.status === 'picked_up' ? '📦' : '✅'}</span>
                <span>{d.driver_id?.name || 'Rider'}</span>
                <span style={{ opacity: .75 }}>→ #{d.order_id?.order_number || '—'}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Riders table */}
      {loading ? (
        <div className="flex justify-center py-20">
          <Loader size={28} className="animate-spin" style={{ color: 'var(--gl-accent)' }} />
        </div>
      ) : (
        <div style={{ background: 'var(--gl-surface)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-lg)', overflow: 'hidden' }}>
          {/* Column headers — hidden on mobile, shown md+ */}
          <div className="hidden md:flex items-center px-6 py-3"
            style={{ background: 'var(--gl-surface-sunken)', borderBottom: '1px solid var(--gl-line)' }}>
            <div className="flex-1 min-w-0" style={riderTh}>Rider</div>
            <div className="w-[14%]" style={riderTh}>Vehicle</div>
            <div className="w-[18%]" style={riderTh}>Status</div>
            <div className="w-[12%] text-center" style={riderTh}>Deliveries</div>
            <div className="w-[104px] text-right pr-1" style={riderTh}>Actions</div>
          </div>
          {riders.length === 0 ? (
            <div className="gl-empty" style={{ border: 'none', borderRadius: 0, background: 'transparent' }}>
              <Truck size={40} style={{ opacity: 0.25 }} />
              <p className="gl-empty__title">No riders yet</p>
              <p className="gl-muted" style={{ fontSize: 12 }}>Add a rider account to get started.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {riders.map(r => {
                const live    = activeDelivery(r._id);
                const count   = totalForRider(r._id);
                const statusCfg = live ? statusDot[live.status] : null;
                const liveBadge = live ? (live.status === 'in_transit' ? 'gl-badge--success' : live.status === 'picked_up' ? 'gl-badge--warning' : 'gl-badge--info') : '';
                const liveLabel = live ? (live.status === 'in_transit' ? 'On route' : live.status === 'picked_up' ? 'Picked up' : 'Assigned') : '';
                return (
                  <div key={r._id} className="flex flex-col md:flex-row md:items-center px-4 md:px-6 py-4 md:py-5 hover:bg-slate-50 group gap-3 md:gap-4 transition-colors">
                    {/* Avatar + name */}
                    <button onClick={() => openRiderDrawer(r)} className="flex items-center gap-4 flex-1 min-w-0 text-left">
                      <div className="relative shrink-0">
                        <div className="w-11 h-11 rounded-full overflow-hidden"
                          style={{ border: '1px solid var(--gl-accent-line)', background: 'var(--gl-surface-sunken)' }}>
                          <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${r.name}`} alt="" />
                        </div>
                        {live && (
                          <div className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full animate-pulse"
                            style={{ background: statusCfg || 'var(--gl-line-strong)', border: '2px solid var(--gl-surface)' }} />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-slate-900 group-hover:text-orange-600 transition-colors truncate">{r.name}</p>
                        <p className="gl-muted truncate" style={{ fontSize: 10 }}>{r.email}</p>
                        {r.phone && <p className="gl-muted" style={{ fontSize: 10 }}>📞 {r.phone}</p>}
                        {/* Mobile-only inline badges */}
                        <div className="flex items-center gap-2 mt-1.5 md:hidden flex-wrap">
                          <span className="gl-badge gl-badge--neutral capitalize">{r.vehicle_type || 'bike'}</span>
                          {live
                            ? <span className={`gl-badge ${liveBadge}`}>{liveLabel}</span>
                            : <span className={`gl-badge ${r.is_active ? 'gl-badge--neutral' : 'gl-badge--error'}`}>{r.is_active ? 'Idle' : 'Disabled'}</span>}
                          <span className="gl-muted" style={{ fontSize: 9, fontWeight: 700 }}>{count} delivered</span>
                        </div>
                      </div>
                    </button>

                    {/* Vehicle */}
                    <div className="hidden md:block w-[14%]">
                      <span className="gl-badge gl-badge--neutral capitalize">{r.vehicle_type || 'bike'}</span>
                    </div>

                    {/* Status */}
                    <div className="hidden md:block w-[18%]">
                      {live
                        ? <span className={`gl-badge ${liveBadge}`}>{liveLabel}</span>
                        : <span className={`gl-badge ${r.is_active ? 'gl-badge--neutral' : 'gl-badge--error'}`}>{r.is_active ? 'Idle' : 'Disabled'}</span>}
                    </div>

                    {/* Total deliveries */}
                    <div className="hidden md:block w-[12%] text-center">
                      <p style={{ fontSize: 14, fontWeight: 800, color: 'var(--gl-ink-strong)' }}>{count}</p>
                      <p style={{ fontSize: 9, color: 'var(--gl-ink-faint)' }}>deliveries</p>
                    </div>

                    {/* Actions — view always visible; edit/delete only for owner & manager */}
                    <div className="flex items-center gap-1 md:gap-2 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-all">
                      <button onClick={() => openRiderDrawer(r)}
                        className="p-2 flex items-center justify-center rounded-lg border bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-600 hover:text-white transition-all"
                        title="View profile" aria-label={`View ${r.name}'s rider profile`}>
                        <Eye size={13} />
                      </button>
                      {['owner', 'manager'].includes(currentUserRole) && (
                        <button onClick={() => handleToggle(r)}
                          className={`p-2 flex items-center justify-center rounded-lg border transition-all ${r.is_active ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-500 hover:text-white' : 'bg-green-50 text-green-700 border-green-200 hover:bg-green-600 hover:text-white'}`}
                          title={r.is_active ? 'Disable' : 'Enable'} aria-label={r.is_active ? `Disable ${r.name}` : `Enable ${r.name}`}>
                          {r.is_active ? <ToggleLeft size={13} /> : <ToggleRight size={13} />}
                        </button>
                      )}
                      {['owner', 'manager'].includes(currentUserRole) && (
                        <button onClick={() => setDelConfirm(r)}
                          className="p-2 flex items-center justify-center rounded-lg border bg-red-50 text-red-600 border-red-200 hover:bg-red-600 hover:text-white transition-all"
                          title="Delete" aria-label={`Remove ${r.name}`}>
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {otpTarget && (
        <PickupOtpModal
          deliveryId={otpTarget.deliveryId}
          orderNumber={otpTarget.orderNumber}
          onClose={() => setOtpTarget(null)}
        />
      )}

      {/* Delete confirm */}
      {/* Portalled: the dashboard wrapper animates transform, which would
          otherwise become the containing block for this fixed overlay. */}
      {createPortal(
      <AnimatePresence>
        {delConfirm && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="gl-modal-backdrop">
            <motion.div initial={{ scale: 0.92 }} animate={{ scale: 1 }} exit={{ scale: 0.92 }}
              className="gl-modal" style={{ maxWidth: 400, textAlign: 'center' }}>
              <div style={{
                width: 56, height: 56, margin: '0 auto 16px', borderRadius: '50%',
                background: 'var(--gl-error-soft)', border: '1px solid rgba(220,38,38,.22)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--gl-error)',
              }}>
                <Truck size={24} />
              </div>
              <h3 className="gl-h3">Remove rider?</h3>
              <p className="gl-muted" style={{ fontSize: 13, marginTop: 6 }}>
                This permanently removes <strong style={{ color: 'var(--gl-ink-strong)' }}>{delConfirm.name}</strong>.
              </p>
              <div className="flex gap-3" style={{ marginTop: 20 }}>
                <button onClick={() => setDelConfirm(null)} className="gl-btn gl-btn-secondary gl-btn-block">Cancel</button>
                <button onClick={() => handleDelete(delConfirm._id)} className="gl-btn gl-btn-danger gl-btn-block">Remove</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body)}

      {/* Rider detail drawer */}
      {createPortal(
      <AnimatePresence>
        {activeRider && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="gl-modal-backdrop"
            style={{ alignItems: 'stretch', justifyContent: 'flex-end', padding: 0 }}
            onClick={e => { if (e.target === e.currentTarget) setActiveRider(null); }}>
            <motion.div initial={{ x: 420 }} animate={{ x: 0 }} exit={{ x: 420 }} transition={{ type: 'spring', damping: 26 }}
              className="w-full max-w-md h-full flex flex-col overflow-hidden"
              style={{ background: 'var(--gl-surface)', borderLeft: '1px solid var(--gl-line)', boxShadow: 'var(--gl-shadow-3)' }}>
              {/* Header */}
              <div className="flex items-center gap-4 px-6 py-5" style={{ borderBottom: '1px solid var(--gl-line)' }}>
                <div className="w-16 h-16 rounded-2xl overflow-hidden shrink-0"
                  style={{ border: '1px solid var(--gl-accent-line)', background: 'var(--gl-surface-sunken)' }}>
                  <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${activeRider.name}`} alt="" className="w-full h-full" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="gl-h3 truncate" style={{ fontSize: 19 }}>{activeRider.name}</h3>
                  <p className="gl-muted truncate" style={{ fontSize: 11, marginTop: 2 }}>{activeRider.email}</p>
                  <div className="flex items-center gap-2 mt-2 flex-wrap">
                    <span className="gl-badge gl-badge--accent">Rider</span>
                    <span className="gl-badge gl-badge--neutral capitalize">{activeRider.vehicle_type || 'bike'}</span>
                    <span className={`gl-badge ${activeRider.is_active ? 'gl-badge--success' : 'gl-badge--error'}`}>
                      {activeRider.is_active ? 'Active' : 'Disabled'}
                    </span>
                  </div>
                </div>
                <button onClick={() => setActiveRider(null)} aria-label="Close rider profile" className="shrink-0"
                  style={{ width: 32, height: 32, display: 'grid', placeItems: 'center', borderRadius: 10, background: 'var(--gl-surface-sunken)', border: '1px solid var(--gl-line)', color: 'var(--gl-ink-muted)' }}>
                  <X size={16} />
                </button>
              </div>
              {/* Stats */}
              <div className="grid grid-cols-3 gap-2 px-6 py-5" style={{ borderBottom: '1px solid var(--gl-line)' }}>
                {[
                  { label: 'Total', value: riderDels.filter(d => d.status === 'delivered').length, ink: 'var(--gl-accent-hover)' },
                  { label: 'Earned', value: `₹${riderDels.filter(d => d.status === 'delivered').reduce((s, d) => s + (d.delivery_fee || 40), 0)}`, ink: '#15803d' },
                  { label: 'Phone', value: activeRider.phone || '—', ink: 'var(--gl-ink-muted)' },
                ].map(({ label, value, ink }) => (
                  <div key={label} style={{
                    background: 'var(--gl-surface-sunken)', border: '1px solid var(--gl-line)',
                    borderRadius: 'var(--gl-r-sm)', padding: 10, textAlign: 'center',
                  }}>
                    <p style={{ fontSize: 9, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)', marginBottom: 4 }}>{label}</p>
                    <p className="truncate" style={{ fontSize: 14, fontWeight: 800, color: ink }}>{value}</p>
                  </div>
                ))}
              </div>
              {/* Delivery history */}
              <div className="flex-1 overflow-y-auto px-6 py-5">
                <h4 className="gl-eyebrow" style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                  <Truck size={12} style={{ color: 'var(--gl-accent)' }} /> Delivery history
                </h4>
                {riderDelLoad ? (
                  <div className="flex justify-center py-10">
                    <Loader size={22} className="animate-spin" style={{ color: 'var(--gl-accent)' }} />
                  </div>
                ) : riderDels.length === 0 ? (
                  <div className="gl-empty" style={{ padding: '40px 16px' }}>
                    <Truck size={28} style={{ opacity: 0.25, marginBottom: 6 }} />
                    <p className="gl-empty__title" style={{ fontSize: 12 }}>No deliveries yet</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {riderDels.slice(0, 30).map(d => (
                      <div key={d._id} className="flex items-center justify-between gap-3" style={{
                        background: 'var(--gl-surface-subtle)', border: '1px solid var(--gl-line)',
                        borderRadius: 'var(--gl-r-sm)', padding: '12px 14px',
                      }}>
                        <div className="min-w-0 flex-1">
                          <p className="truncate" style={{ fontSize: 13, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>
                            {d.order_id?.order_number || `BOX-${(d._id || '').slice(-5).toUpperCase()}`}
                          </p>
                          <p className="gl-muted truncate" style={{ fontSize: 10 }}>{d.delivery_address}</p>
                          {d.delivered_at && (
                            <p style={{ fontSize: 10, color: 'var(--gl-ink-faint)' }}>
                              {new Date(d.delivered_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                            </p>
                          )}
                        </div>
                        <p className="shrink-0" style={{ fontSize: 13, fontWeight: 800, color: d.status === 'delivered' ? '#15803d' : 'var(--gl-ink-muted)' }}>
                          {d.status === 'delivered' ? `+₹${d.delivery_fee || 40}` : d.status}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body)}
    </div>
  );
};


// ════════════════════════════════════════════════════════════════════════════
//  STAFF PROFILE VIEW — Full page shown when clicking any staff member
// ════════════════════════════════════════════════════════════════════════════
const StaffProfileView = ({ staffUser, onBack }) => {
  const [allShifts,   setAllShifts]   = useState([]);
  const [leaves,      setLeaves]      = useState([]);
  const [staffOrders, setStaffOrders] = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [activeTab,   setActiveTab]   = useState('overview');
  const [period,      setPeriod]      = useState('monthly');

  const formatDuration = (mins) => {
    if (!mins) return '\u2014';
    const h = Math.floor(mins / 60); const m = mins % 60;
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  };

  useEffect(() => {
    if (!staffUser?._id) return;
    const load = async () => {
      setLoading(true);
      try {
        const [shiftsRes, leavesRes, ordersRes] = await Promise.all([
          shiftsAPI.getAll(`?user_id=${staffUser._id}`),   // ← fixed: user_id not userId; no period so all shifts returned
          leavesAPI.getAll(),
          ordersAPI.getAll(`?waiter_id=${staffUser._id}&chef_id=${staffUser._id}`).catch(() =>
            ordersAPI.getAll(`?waiter_id=${staffUser._id}`).catch(() => ({ data: [] }))
          ),
        ]);
        setAllShifts(shiftsRes.data || []);
        const all = leavesRes.data || [];
        setLeaves(all.filter(l => String(l.user_id?._id || l.user_id) === String(staffUser._id)));
        // fetch orders where this staff is waiter OR chef
        const [capRes, chefRes] = await Promise.allSettled([
          ordersAPI.getAll(`?waiter_id=${staffUser._id}`),
          ordersAPI.getAll(`?chef_id=${staffUser._id}`),
        ]);
        const capOrders  = capRes.status  === 'fulfilled' ? (capRes.value.data  || []) : [];
        const chefOrders = chefRes.status === 'fulfilled' ? (chefRes.value.data || []) : [];
        // merge unique
        const seen = new Set();
        const merged = [...capOrders, ...chefOrders].filter(o => {
          if (seen.has(o._id)) return false;
          seen.add(o._id); return true;
        });
        setStaffOrders(merged.sort((a,b) => new Date(b.created_at) - new Date(a.created_at)));
      } catch { }
      finally { setLoading(false); }
    };
    load();
  }, [staffUser._id]);

  // Real duration in minutes from check_in→check_out (or check_in→now for active shifts)
  const shiftMinutes = (s) => {
    if (s.check_out) return Math.round((new Date(s.check_out) - new Date(s.check_in)) / 60000);
    if (s.status === 'active' && s.check_in) return Math.round((Date.now() - new Date(s.check_in)) / 60000);
    return s.duration_minutes || 0;
  };

  // Period filter — client-side using real check_in timestamp
  const filteredShifts = useMemo(() => {
    const now = new Date();
    let cutoff = new Date(now); cutoff.setFullYear(cutoff.getFullYear() - 1);
    if (period === 'today')   { cutoff = new Date(now); cutoff.setHours(0,0,0,0); }
    if (period === 'weekly')  { cutoff = new Date(now); cutoff.setDate(cutoff.getDate() - 6); cutoff.setHours(0,0,0,0); }
    if (period === 'monthly') { cutoff = new Date(now); cutoff.setDate(1); cutoff.setHours(0,0,0,0); }
    return allShifts.filter(s => s.check_in && new Date(s.check_in) >= cutoff);
  }, [allShifts, period]);

  // KPIs — all computed from real check_in/check_out durations
  const totalHours    = filteredShifts.reduce((a, s) => a + shiftMinutes(s), 0) / 60;
  const uniqueDays    = new Set(filteredShifts.map(s => new Date(s.check_in).toDateString())).size;
  const totalSessions = filteredShifts.length;
  const avgHrsPerDay  = uniqueDays ? totalHours / uniqueDays : 0;

  // Graph bars — built from real check_in/check_out timestamps
  const graphBars = useMemo(() => {
    const now = new Date();
    if (period === 'today') {
      // 24-hour breakdown — place each shift in the hour it started
      const bars = Array.from({ length: 24 }, (_, h) => ({
        label: `${h}`, hours: 0,
        tip: `${String(h).padStart(2,'0')}:00 – ${String(h+1).padStart(2,'0')}:00`,
      }));
      filteredShifts.forEach(s => {
        if (!s.check_in) return;
        const h = new Date(s.check_in).getHours();
        bars[h].hours += shiftMinutes(s) / 60;
      });
      return bars;
    }
    if (period === 'weekly') {
      return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(now); d.setDate(d.getDate() - (6 - i)); d.setHours(0,0,0,0);
        const next = new Date(d); next.setDate(next.getDate() + 1);
        const ds = allShifts.filter(s => s.check_in && new Date(s.check_in) >= d && new Date(s.check_in) < next);
        const hours = ds.reduce((a, s) => a + shiftMinutes(s), 0) / 60;
        return {
          label: d.toLocaleDateString(undefined, { weekday: 'short' }),
          hours,
          tip: `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}: ${hours.toFixed(1)}h (${ds.length} shifts)`,
        };
      });
    }
    if (period === 'monthly') {
      const yr = now.getFullYear(); const mo = now.getMonth();
      const dim = new Date(yr, mo + 1, 0).getDate();
      return Array.from({ length: dim }, (_, i) => {
        const d = new Date(yr, mo, i + 1);
        const next = new Date(yr, mo, i + 2);
        const ds = allShifts.filter(s => s.check_in && new Date(s.check_in) >= d && new Date(s.check_in) < next);
        const hours = ds.reduce((a, s) => a + shiftMinutes(s), 0) / 60;
        return {
          label: String(i + 1),
          hours,
          tip: `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}: ${hours.toFixed(1)}h`,
        };
      });
    }
    // yearly — 12 monthly bars
    return Array.from({ length: 12 }, (_, i) => {
      const d = new Date(now); d.setDate(1); d.setMonth(d.getMonth() - (11 - i));
      const ms = allShifts.filter(s => {
        if (!s.check_in) return false;
        const sd = new Date(s.check_in);
        return sd.getMonth() === d.getMonth() && sd.getFullYear() === d.getFullYear();
      });
      const hours = ms.reduce((a, s) => a + shiftMinutes(s), 0) / 60;
      const lbl = d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
      return {
        label: lbl, hours,
        tip: `${lbl}: ${hours.toFixed(1)}h · ${new Set(ms.map(s => new Date(s.check_in).toDateString())).size}d · ${ms.length} shifts`,
      };
    });
  }, [allShifts, filteredShifts, period]);

  const maxBarH = Math.max(...graphBars.map(b => b.hours), 0.1);

  // One tint per role so the header badge is scannable at a glance
  const roleChip = {
    waiter:  'bg-emerald-50 text-emerald-700 border-emerald-200',
    chef:    'bg-orange-50 text-orange-700 border-orange-200',
    manager: 'bg-blue-50 text-blue-700 border-blue-200',
    owner:   'bg-violet-50 text-violet-700 border-violet-200',
  };
  const leaveChip = {
    pending:  'gl-badge--warning',
    approved: 'gl-badge--success',
    rejected: 'gl-badge--error',
  };
  const periodLabel = { today: 'Today', weekly: 'This Week', monthly: 'This Month', yearly: 'This Year' };
  const graphTitle  = { today: 'Hourly Breakdown — Today', weekly: 'Daily Breakdown — Last 7 Days', monthly: 'Daily Breakdown — This Month', yearly: 'Monthly Breakdown — Last 12 Months' };

  return (
    <div className="space-y-6">

      {/* Back */}
      <button onClick={onBack} className="gl-btn gl-btn-ghost gl-btn-sm" style={{ paddingLeft: 0 }}>
        <ChevronRight size={14} className="rotate-180" /> Back to list
      </button>

      {/* Profile header */}
      <div className="gl-panel">
        <div className="flex items-center gap-6 md:gap-8 flex-wrap">
          <div className="w-24 h-24 rounded-2xl overflow-hidden shrink-0"
            style={{ border: '1px solid var(--gl-accent-line)', background: 'var(--gl-surface-sunken)', boxShadow: 'var(--gl-shadow-2)' }}>
            <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${staffUser.name || staffUser._id}`} alt="" className="w-full h-full" />
          </div>
          <div className="flex-1 min-w-0">
            <span className="gl-eyebrow">Staff profile</span>
            <h2 className="gl-h2 truncate" style={{ marginTop: 2 }}>{staffUser.name || 'Staff member'}</h2>
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              <span className={`gl-badge capitalize ${roleChip[staffUser.role] ? `border ${roleChip[staffUser.role]}` : 'gl-badge--neutral'}`}>
                {staffUser.role || 'staff'}
              </span>
              <span className={`gl-badge ${staffUser.is_active !== false ? 'gl-badge--success' : 'gl-badge--error'}`}>
                {staffUser.is_active !== false ? 'Active' : 'Disabled'}
              </span>
              <span className="gl-badge gl-badge--neutral font-mono">BB-{(staffUser._id || '').slice(-6).toUpperCase()}</span>
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-2 mt-3 gl-muted" style={{ fontSize: 11 }}>
              {staffUser.email        && <span className="flex items-center gap-1.5"><Mail size={11} style={{ color: 'var(--gl-accent)' }} />{staffUser.email}</span>}
              {staffUser.phone        && <span className="flex items-center gap-1.5"><Phone size={11} style={{ color: 'var(--gl-accent)' }} />{staffUser.phone}</span>}
              {staffUser.city         && <span className="flex items-center gap-1.5"><MapPin size={11} style={{ color: 'var(--gl-accent)' }} />{staffUser.city}</span>}
              {staffUser.joining_date && <span className="flex items-center gap-1.5"><Calendar size={11} style={{ color: 'var(--gl-accent)' }} />Joined {new Date(staffUser.joining_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>}
              {/* `salary && …` printed a bare 0 for numeric-zero salaries — compare instead */}
              {Number(staffUser.salary) > 0 && <span className="flex items-center gap-1.5"><DollarSign size={11} style={{ color: 'var(--gl-accent)' }} />₹{Number(staffUser.salary).toLocaleString()}/mo</span>}
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><Loader size={28} className="animate-spin" style={{ color: 'var(--gl-accent)' }} /></div>
      ) : (
        <>
          {/* Period + Tab row */}
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex gap-1.5 flex-wrap">
              {['today','weekly','monthly','yearly'].map(p => (
                <button key={p} onClick={() => setPeriod(p)}
                  className={`gl-chip gl-chip--interactive ${period === p ? 'is-active' : ''}`}>
                  {p}
                </button>
              ))}
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {[{ id:'overview',label:'Overview' },{ id:'shifts',label:'Shifts' },{ id:'leaves',label:'Leaves' },{ id:'orders',label:'Order History' }].map(t => (
                <button key={t.id} onClick={() => setActiveTab(t.id)}
                  className={`gl-chip gl-chip--interactive ${activeTab === t.id ? 'is-active' : ''}`}>
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* KPI cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-4">
            {[
              { label:'Total shifts', value:totalSessions,               icon:UserCheck, ink:'var(--gl-accent-hover)', bg:'var(--gl-accent-soft)' },
              { label:'Days worked',  value:uniqueDays,                   icon:Calendar,  ink:'#1d4ed8', bg:'var(--gl-info-soft)' },
              { label:'Total hours',  value:totalHours.toFixed(1)+'h',   icon:Clock,     ink:'#15803d', bg:'var(--gl-success-soft)' },
              { label:'Avg hrs/day',  value:avgHrsPerDay.toFixed(1)+'h', icon:BarChart2, ink:'#b45309', bg:'var(--gl-warning-soft)' },
            ].map(({ label, value, icon:Icon, ink, bg }) => (
              <div key={label} className="gl-card" style={{ background: bg, textAlign: 'center' }}>
                <Icon size={14} style={{ color: ink, margin: '0 auto 6px' }} />
                <p style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-.02em', color: ink }}>{value}</p>
                <p style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-muted)', marginTop: 2 }}>{label}</p>
                <p style={{ fontSize: 9, color: 'var(--gl-ink-faint)', marginTop: 1 }}>{periodLabel[period]}</p>
              </div>
            ))}
          </div>

          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="space-y-6">

              {/* Bar chart */}
              <div className="gl-panel">
                <div className="gl-panel-head">
                  <h3 className="gl-h3" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <BarChart2 size={16} style={{ color: 'var(--gl-accent)' }} /> {graphTitle[period]}
                  </h3>
                  <span className="gl-badge gl-badge--accent">{totalHours.toFixed(1)}h total</span>
                </div>
                {/* Chart container — fixed height, flex row aligned to bottom */}
                <div style={{ height: 150, display: 'flex', alignItems: 'flex-end', gap: 2, padding: '0 4px' }}>
                  {graphBars.map((bar, i) => {
                    const pct = maxBarH > 0 ? (bar.hours / maxBarH) * 100 : 0;
                    const barH = Math.max(pct / 100 * 110, bar.hours > 0 ? 3 : 0);
                    return (
                      <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, position: 'relative' }}
                        className="group">
                        {/* Tooltip */}
                        {bar.hours > 0 && (
                          <div style={{ position: 'absolute', bottom: '100%', left: '50%', transform: 'translateX(-50%)', marginBottom: 6, zIndex: 20, pointerEvents: 'none' }}
                            className="opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                            <div style={{
                              background: 'var(--gl-surface)', border: '1px solid var(--gl-line-strong)',
                              color: 'var(--gl-ink-strong)', borderRadius: 8, padding: '4px 8px',
                              fontSize: 9, fontWeight: 800, whiteSpace: 'nowrap', boxShadow: 'var(--gl-shadow-2)',
                            }}>
                              {bar.tip}
                            </div>
                          </div>
                        )}
                        {/* Bar */}
                        <div style={{
                          width: '100%', height: barH, minHeight: bar.hours > 0 ? 3 : 0,
                          borderRadius: '3px 3px 0 0', transition: 'height .5s ease',
                          background: bar.hours > 0 ? 'var(--gl-accent)' : 'var(--gl-line)',
                        }}
                          className={bar.hours > 0 ? 'group-hover:opacity-80' : ''} />
                        {/* Label */}
                        <span style={{ fontSize: graphBars.length > 20 ? 6 : 8, color: 'var(--gl-ink-faint)', fontWeight: 700, textAlign: 'center', lineHeight: 1, marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', maxWidth: '100%' }}>
                          {bar.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, padding: '0 4px', fontSize: 9, fontWeight: 700, color: 'var(--gl-ink-faint)' }}>
                  <span>0h</span>
                  <span>{(maxBarH / 2).toFixed(1)}h</span>
                  <span>{maxBarH.toFixed(1)}h</span>
                </div>
              </div>

              {/* Leave summary + performance */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                <div className="gl-panel">
                  <div className="gl-panel-head">
                    <h3 className="gl-h3" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Briefcase size={15} style={{ color: 'var(--gl-accent)' }} />Leave summary
                    </h3>
                    <span className="gl-badge gl-badge--neutral">{leaves.length} records</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 md:gap-3">
                    {[
                      { label:'Total',    value:leaves.length,                                      ink:'var(--gl-ink-strong)' },
                      { label:'Approved', value:leaves.filter(l => l.status === 'approved').length,  ink:'#15803d' },
                      { label:'Pending',  value:leaves.filter(l => l.status === 'pending').length,   ink:'#b45309' },
                    ].map(({ label, value, ink }) => (
                      <div key={label} style={{ background: 'var(--gl-surface-sunken)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-md)', padding: 12, textAlign: 'center' }}>
                        <p style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-.02em', color: ink }}>{value}</p>
                        <p style={{ fontSize: 9, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--gl-ink-muted)', marginTop: 3 }}>{label}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="gl-panel">
                  <div className="gl-panel-head">
                    <h3 className="gl-h3" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Activity size={15} style={{ color: 'var(--gl-accent)' }} />Performance
                    </h3>
                    <span className="gl-badge gl-badge--accent">{periodLabel[period]}</span>
                  </div>
                  <div className="space-y-4">
                    {[
                      { label:'Days Worked', value:`${uniqueDays}d`, bar: period==='today'?Math.min(1,uniqueDays):period==='weekly'?Math.min(1,uniqueDays/7):period==='monthly'?Math.min(1,uniqueDays/26):Math.min(1,uniqueDays/312) },
                      { label:'Avg Hrs/Shift', value:totalSessions?`${(totalHours/totalSessions).toFixed(1)}h`:'—', bar:Math.min(1,(totalHours/Math.max(totalSessions,1))/10) },
                    ].map(({ label, bar, value }) => (
                      <div key={label}>
                        <div className="flex justify-between" style={{ fontSize: 11, fontWeight: 700, color: 'var(--gl-ink-muted)', marginBottom: 6 }}>
                          <span>{label}</span>
                          <span style={{ color: 'var(--gl-ink-strong)', fontWeight: 800 }}>{value}</span>
                        </div>
                        <div style={{ height: 8, background: 'var(--gl-line)', borderRadius: 999, overflow: 'hidden' }}>
                          <div className="transition-all duration-700" style={{ height: '100%', width: `${Math.max(bar*100,0)}%`, background: 'var(--gl-accent)', borderRadius: 999 }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SHIFTS TAB */}
          {activeTab === 'shifts' && (
            <div className="space-y-4">
              <div className="gl-card flex items-center justify-between flex-wrap gap-4">
                <div className="flex items-center gap-6">
                  {[
                    { label:'Shifts',  value:totalSessions,               ink:'var(--gl-accent-hover)' },
                    { label:'Days',    value:uniqueDays,                  ink:'#1d4ed8' },
                    { label:'Hours',   value:totalHours.toFixed(1)+'h',   ink:'#15803d' },
                    { label:'Avg/Day', value:avgHrsPerDay.toFixed(1)+'h', ink:'#b45309' },
                  ].map(({ label, value, ink }) => (
                    <div key={label} className="text-center">
                      <p style={{ fontSize: 18, fontWeight: 800, letterSpacing: '-.02em', color: ink }}>{value}</p>
                      <p style={{ fontSize: 9, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)' }}>{label}</p>
                    </div>
                  ))}
                </div>
                <span className="gl-badge gl-badge--accent">{periodLabel[period]}</span>
              </div>
              <div className="gl-panel" style={{ padding: 0, overflow: 'hidden' }}>
                {/* Percentage columns can't survive a ~500px content well — scroll instead of crushing */}
                <div style={{ overflowX: 'auto' }}>
                <div style={{ minWidth: 640 }}>
                <div className="flex px-6 py-3" style={{ background: 'var(--gl-surface-sunken)', borderBottom: '1px solid var(--gl-line)', fontSize: 10, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)' }}>
                  <div className="w-[20%]">Date</div><div className="w-[10%]">Day</div><div className="w-[22%]">Check In</div><div className="w-[22%]">Check Out</div><div className="w-[16%]">Duration</div><div className="w-[10%]">Status</div>
                </div>
                <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
                  {filteredShifts.length === 0 ? (
                    <div style={{ padding: '48px 24px', textAlign: 'center' }}>
                      <Clock size={32} className="mx-auto mb-2" style={{ color: 'var(--gl-ink-faint)' }} />
                      <p style={{ fontSize: 12, fontWeight: 800, color: 'var(--gl-ink-muted)' }}>No shifts for {periodLabel[period].toLowerCase()}</p>
                    </div>
                  ) : filteredShifts.map(s => {
                    const ci = s.check_in  ? new Date(s.check_in)  : null;
                    const co = s.check_out ? new Date(s.check_out) : null;
                    const realMins = shiftMinutes(s);
                    return (
                      <div key={s._id} className="flex items-center px-6 py-3.5 transition-colors hover:bg-slate-50">
                        <div className="w-[20%]" style={{ fontSize: 13, fontWeight: 800, color: 'var(--gl-ink-strong)' }}>{s.date}</div>
                        <div className="w-[10%]" style={{ fontSize: 10, fontWeight: 800, color: 'var(--gl-ink-faint)' }}>{ci?ci.toLocaleDateString('en-IN',{weekday:'short'}):'—'}</div>
                        <div className="w-[22%] font-mono" style={{ fontSize: 12, color: 'var(--gl-ink-muted)' }}>{ci?ci.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'—'}</div>
                        <div className="w-[22%] font-mono" style={{ fontSize: 12, color: 'var(--gl-ink-muted)' }}>{co?co.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):<span className="animate-pulse" style={{ fontSize: 11, fontWeight: 800, color: '#15803d' }}>Active</span>}</div>
                        <div className="w-[16%]" style={{ fontSize: 13, fontWeight: 800, color: 'var(--gl-accent-hover)' }}>{formatDuration(realMins)}</div>
                        <div className="w-[10%]"><span className={`gl-badge ${s.status==='active'?'gl-badge--success':'gl-badge--neutral'}`}>{s.status}</span></div>
                      </div>
                    );
                  })}
                </div>
                </div>
                </div>
                {filteredShifts.length > 0 && (
                  <div className="flex justify-between px-6 py-3" style={{ background: 'var(--gl-surface-subtle)', borderTop: '1px solid var(--gl-line)', fontSize: 11, fontWeight: 700, color: 'var(--gl-ink-muted)' }}>
                    <span>{filteredShifts.length} records</span>
                    <span style={{ color: 'var(--gl-accent-hover)', fontWeight: 800 }}>{totalHours.toFixed(1)}h total, {uniqueDays} day{uniqueDays !== 1 ? 's' : ''}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* LEAVES TAB */}
          {activeTab === 'leaves' && (
            <div className="space-y-3">
              {leaves.length === 0 ? (
                <div className="gl-empty">
                  <Briefcase size={40} className="mx-auto mb-3" style={{ color: 'var(--gl-ink-faint)' }} />
                  <p className="gl-empty__title">No leave applications</p>
                </div>
              ) : leaves.map(l => (
                <div key={l._id} className="gl-panel" style={{ padding: 20 }}>
                  <div className="flex items-start justify-between gap-4 flex-wrap mb-3">
                    <div>
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--gl-ink-strong)', textTransform: 'capitalize' }}>{l.leave_type} leave</span>
                        <span className={`gl-badge ${leaveChip[l.status] || 'gl-badge--neutral'}`}>{l.status}</span>
                      </div>
                      <p style={{ fontSize: 11, color: 'var(--gl-ink-muted)' }}>
                        {new Date(l.from_date).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})} to {new Date(l.to_date).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}
                        <span style={{ marginLeft: 8, fontWeight: 800, color: 'var(--gl-accent-hover)' }}>({l.days} day{l.days!==1?'s':''})</span>
                      </p>
                    </div>
                    <p style={{ fontSize: 10, color: 'var(--gl-ink-faint)' }}>Applied: {new Date(l.created_at).toLocaleDateString()}</p>
                  </div>
                  <div style={{ background: 'var(--gl-surface-sunken)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-md)', padding: 12, marginBottom: 12 }}>
                    <p style={{ fontSize: 9, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)', marginBottom: 4 }}>Reason</p>
                    <p style={{ fontSize: 12, color: 'var(--gl-ink)' }}>{l.reason}</p>
                  </div>
                  {l.approved_by && (
                    <div className="flex items-center gap-2 flex-wrap" style={{
                      fontSize: 11, fontWeight: 700, padding: '8px 12px', borderRadius: 'var(--gl-r-md)',
                      background: l.status==='approved' ? 'var(--gl-success-soft)' : 'var(--gl-error-soft)',
                      border: `1px solid ${l.status==='approved' ? 'rgba(22,163,74,.22)' : 'rgba(220,38,38,.22)'}`,
                      color: l.status==='approved' ? '#15803d' : '#b91c1c',
                    }}>
                      {l.status==='approved'?<CheckCircle size={12}/>:<XCircle size={12}/>}
                      <span>{l.status==='approved'?'Approved':'Rejected'} by {l.approved_by?.name}</span>
                      {l.approved_at && <span style={{ color: 'var(--gl-ink-faint)', marginLeft: 4 }}>· {new Date(l.approved_at).toLocaleDateString()}</span>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* ORDERS TAB */}
          {activeTab === 'orders' && (
            <div className="space-y-4">
              <div className="gl-section-head" style={{ marginBottom: 0 }}>
                <h3 className="gl-h3" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <ClipboardList size={16} style={{ color: 'var(--gl-accent)' }} /> Order history
                </h3>
                <span className="gl-badge gl-badge--neutral">{staffOrders.length} total order{staffOrders.length === 1 ? '' : 's'}</span>
              </div>
              {staffOrders.length === 0 ? (
                <div className="gl-empty">
                  <ClipboardList size={40} className="mx-auto mb-3" style={{ color: 'var(--gl-ink-faint)' }} />
                  <p className="gl-empty__title">No orders found for this staff</p>
                </div>
              ) : (
                <div className="gl-panel" style={{ padding: 0, overflow: 'hidden' }}>
                  <div style={{ overflowX: 'auto' }}>
                  <div style={{ minWidth: 760 }}>
                  <div className="flex px-6 py-3" style={{ background: 'var(--gl-surface-sunken)', borderBottom: '1px solid var(--gl-line)', fontSize: 10, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)' }}>
                    <div className="w-[18%]">Order #</div>
                    <div className="w-[16%]">Date</div>
                    <div className="w-[12%]">Type</div>
                    <div className="w-[10%]">Table</div>
                    <div className="w-[12%]">Total</div>
                    <div className="w-[14%]">Role</div>
                    <div className="w-[18%]">Status</div>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
                    {staffOrders.map(o => {
                      const isChef    = String(o.chef_id?._id    || o.chef_id)    === String(staffUser._id);
                      const isWaiter = String(o.waiter_id?._id || o.waiter_id) === String(staffUser._id);
                      const roleLabel = isChef && isWaiter ? 'Chef+Cap' : isChef ? 'Chef' : 'Waiter';
                      return (
                        <div key={o._id} className="flex items-center px-6 py-3.5 transition-colors hover:bg-slate-50">
                          <div className="w-[18%] truncate" style={{ fontSize: 12, fontWeight: 800, color: 'var(--gl-accent-hover)', whiteSpace: 'nowrap', paddingRight: 10 }}>#{o.order_number}</div>
                          <div className="w-[16%]" style={{ fontSize: 11, color: 'var(--gl-ink-muted)', whiteSpace: 'nowrap' }}>{new Date(o.created_at).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'2-digit'})}</div>
                          <div className="w-[12%]">
                            <span className="gl-badge gl-badge--neutral" style={{ textTransform: 'uppercase', whiteSpace: 'nowrap' }}>{(o.order_type||'dine-in').replace('_','-')}</span>
                          </div>
                          <div className="w-[10%]" style={{ fontSize: 12, color: 'var(--gl-ink-muted)' }}>{o.table_number || '—'}</div>
                          <div className="w-[12%]" style={{ fontSize: 13, fontWeight: 800, color: 'var(--gl-ink-strong)' }}>₹{o.total}</div>
                          <div className="w-[14%]">
                            <span className="gl-badge gl-badge--accent" style={{ textTransform: 'uppercase', whiteSpace: 'nowrap' }}>{roleLabel}</span>
                          </div>
                          <div className="w-[18%]">
                            <span key={o.status} className={`micro-status-pop gl-badge border ${STATUS_COLORS[o.status] || 'gl-badge--neutral'}`} style={{ whiteSpace: 'nowrap' }}>{STATUS_LABELS[o.status] || o.status}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  </div>
                  </div>
                  <div className="flex justify-between px-6 py-3" style={{ background: 'var(--gl-surface-subtle)', borderTop: '1px solid var(--gl-line)', fontSize: 11, fontWeight: 700, color: 'var(--gl-ink-muted)' }}>
                    <span>{staffOrders.length} order{staffOrders.length === 1 ? '' : 's'} total</span>
                    <span style={{ color: 'var(--gl-accent-hover)', fontWeight: 800 }}>₹{staffOrders.reduce((s,o) => s+(o.total||0),0).toFixed(2)} handled</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
//  CUSTOMERS PANEL
// ══════════════════════════════════════════════════════════════════════════════
const CustomersPanel = () => {
  const [customers,   setCustomers]   = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [search,      setSearch]      = useState('');
  const [selected,    setSelected]    = useState(null);
  const [custOrders,  setCustOrders]  = useState([]);
  const [ordLoading,  setOrdLoading]  = useState(false);
  const custCsvDl = useDownloadFX();

  const loadCustomers = (silent = false) => {
    if (!silent) setLoading(true);
    usersAPI.getCustomers()
      .then(r => setCustomers(r.data || []))
      .catch(() => setCustomers([]))
      .finally(() => { if (!silent) setLoading(false); });
  };
  useEffect(() => { loadCustomers(false); }, []);
  useAutoRefresh(loadCustomers, 30000);

  // Badge modifier per order status — one place to keep the colour in sync.
  const CUST_ORDER_BADGE = {
    pending_confirmation: 'gl-badge--warning',
    pending:              'gl-badge--warning',
    start_cooking:        'gl-badge--info',
    completed_cooking:    'gl-badge--info',
    served:               'gl-badge--success',
    paid:                 'gl-badge--success',
    cancelled:            'gl-badge--error',
  };

  const openCustomer = async (c) => {
    setSelected(c);
    setOrdLoading(true);
    try {
      const r = await ordersAPI.getAll(`?customer_id=${c._id}`);
      setCustOrders(r.data || []);
    } catch { setCustOrders([]); }
    setOrdLoading(false);
  };

  const filtered = customers.filter(c =>
    !search || c.name?.toLowerCase().includes(search.toLowerCase()) ||
    c.email?.toLowerCase().includes(search.toLowerCase()) ||
    c.phone?.includes(search)
  );

  // CSV export is a client-side blob download — no server round-trip needed.
  const downloadCsv = () => custCsvDl.run(async () => {
    const headers = ['Name', 'Email', 'Phone', 'Orders', 'Loyalty Points', 'Status', 'Joined'];
    const rows = customers.map(u => [
      u.name || '',
      u.email || '',
      u.phone || '',
      u.order_count || 0,
      u.loyalty_points || 0,
      u.is_active ? 'Active' : 'Inactive',
      u.created_at ? new Date(u.created_at).toLocaleDateString('en-IN') : '',
    ]);
    const csv = [headers, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aotms_erp_customers.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return true;
  });

  if (selected) {
    const totalSpent = custOrders.filter(o => o.status === 'paid').reduce((s, o) => s + (o.total || 0), 0);
    const statTiles = [
      { label: 'Total orders',   value: custOrders.length,                                  ink: 'var(--gl-accent-hover)' },
      { label: 'Paid orders',    value: custOrders.filter(o => o.status === 'paid').length,  ink: '#15803d' },
      { label: 'Total spent',    value: `₹${totalSpent.toFixed(0)}`,                         ink: '#b45309' },
      { label: 'Loyalty points', value: selected.loyalty_points || 0,                        ink: '#1d4ed8' },
    ];
    const meta = { fontSize: 12, color: 'var(--gl-ink-muted)', display: 'inline-flex', alignItems: 'center', gap: 6 };
    return (
      <div className="space-y-5">
        <div>
          <button onClick={() => setSelected(null)} className="gl-btn gl-btn-sm gl-btn-ghost">
            <ChevronRight size={14} style={{ transform: 'rotate(180deg)' }} /> Back to customers
          </button>
        </div>

        {/* Customer header + lifetime numbers */}
        <div className="gl-panel">
          <div className="gl-row" style={{ gap: 14, flexWrap: 'nowrap', alignItems: 'flex-start' }}>
            <span style={{ width: 64, height: 64, borderRadius: 'var(--gl-r-md)', overflow: 'hidden', border: '1px solid var(--gl-line)', flexShrink: 0 }}>
              <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${selected.name || selected._id}`} alt="" style={{ width: '100%', height: '100%' }} />
            </span>
            <div style={{ minWidth: 0 }}>
              <span className="gl-eyebrow">Customer</span>
              <h2 className="gl-h2" style={{ marginTop: 2 }}>{selected.name || 'Unknown'}</h2>
              <div className="gl-row" style={{ gap: 14, marginTop: 6 }}>
                {selected.email && <span style={meta}><Mail size={12} /> {selected.email}</span>}
                {selected.phone && <span style={meta}><Phone size={12} /> {selected.phone}</span>}
                <span style={meta}>
                  <Calendar size={12} />
                  Joined {new Date(selected.created_at || Date.now()).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" style={{ marginTop: 16 }}>
            {statTiles.map(({ label, value, ink }) => (
              <div key={label} className="gl-kpi">
                <span className="gl-kpi__label" style={{ minWidth: 0 }}>{label}</span>
                <span className="gl-kpi__value" style={{ color: ink, fontSize: 22 }}>{value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Order history */}
        <div>
          <div className="gl-section-head">
            <div>
              <span className="gl-eyebrow">Purchase history</span>
              <h3 className="gl-h3">Order history</h3>
            </div>
            <span className="gl-muted" style={{ fontSize: 12 }}>
              {custOrders.length} {custOrders.length === 1 ? 'order' : 'orders'}
            </span>
          </div>
          {ordLoading ? (
            <div className="space-y-2">
              {[0, 1, 2, 3].map(i => <div key={i} className="gl-skeleton" style={{ height: 46, borderRadius: 'var(--gl-r-sm)' }} />)}
            </div>
          ) : custOrders.length === 0 ? (
            <div className="gl-empty">
              <ClipboardList size={30} style={{ color: 'var(--gl-ink-faint)' }} />
              <p className="gl-empty__title">No orders yet</p>
              <p className="gl-muted">Once this guest orders, the history shows up here.</p>
            </div>
          ) : (
            <>
              <div className="gl-table-wrap">
                <table className="gl-table" style={{ minWidth: 720 }}>
                  <thead>
                    <tr>
                      <th scope="col">Order</th>
                      <th scope="col">Date</th>
                      <th scope="col">Type</th>
                      <th scope="col">Table</th>
                      <th scope="col" className="is-num">Total</th>
                      <th scope="col">Status</th>
                      <th scope="col" className="is-num">Rating</th>
                    </tr>
                  </thead>
                  <tbody>
                    {custOrders.map(o => (
                      <tr key={o._id}>
                        <td style={{ fontWeight: 700, color: 'var(--gl-accent-hover)' }}>#{o.order_number}</td>
                        <td style={{ color: 'var(--gl-ink-muted)' }}>
                          {new Date(o.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' })}
                        </td>
                        <td>
                          <span className="gl-badge gl-badge--neutral" style={{ textTransform: 'capitalize' }}>
                            {(o.order_type || 'dine-in').replace('_', '-')}
                          </span>
                        </td>
                        <td style={{ color: 'var(--gl-ink-muted)' }}>{o.table_number || '—'}</td>
                        <td className="is-num" style={{ fontWeight: 700, color: 'var(--gl-ink-strong)' }}>₹{o.total}</td>
                        <td>
                          <span className={`gl-badge ${CUST_ORDER_BADGE[o.status] || 'gl-badge--neutral'}`} style={{ textTransform: 'capitalize' }}>
                            {(o.status || '—').replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="is-num" style={{ fontWeight: 700, color: o.rating ? '#b45309' : 'var(--gl-ink-faint)' }}>
                          {o.rating ? `★ ${o.rating}` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="gl-muted" style={{ fontSize: 12, marginTop: 8, textAlign: 'right' }}>
                ₹{totalSpent.toFixed(2)} paid across {custOrders.filter(o => o.status === 'paid').length}{' '}
                {custOrders.filter(o => o.status === 'paid').length === 1 ? 'order' : 'orders'}
              </p>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="gl-section-head" style={{ marginBottom: 0 }}>
        <div>
          <span className="gl-eyebrow">Partners · guests</span>
          <h2 className="gl-h2" style={{ marginTop: 2 }}>Customers</h2>
          <p className="gl-muted">
            {customers.length} registered {customers.length === 1 ? 'customer' : 'customers'}
            {search.trim() ? ` · ${filtered.length} matching` : ''}
          </p>
        </div>
        <div className="gl-row" style={{ gap: 8 }}>
          <button onClick={loadCustomers} className="gl-btn gl-btn-secondary gl-btn-sm">
            <RefreshCw size={13} /> Refresh
          </button>
          <button onClick={downloadCsv} disabled={custCsvDl.status === 'busy'} aria-live="polite"
            className="gl-btn gl-btn-sm" style={{ background: 'var(--gl-success-soft)', color: '#15803d', borderColor: 'rgba(22, 163, 74, 0.26)' }}>
            <DownloadStatusIcon status={custCsvDl.status} size={13} /> {downloadStatusLabel(custCsvDl.status, 'Export CSV')}
          </button>
        </div>
      </div>

      {/* Search sits on its own row so the header never crowds on phones */}
      <div style={{ position: 'relative', maxWidth: 380 }}>
        <Search size={14} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--gl-ink-faint)' }} />
        <input id="customer-search" name="customer-search" value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search by name, email or phone…" aria-label="Search customers"
          className="gl-input" style={{ paddingLeft: 34 }} />
      </div>

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2, 3, 4].map(i => <div key={i} className="gl-skeleton" style={{ height: 52, borderRadius: 'var(--gl-r-sm)' }} />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="gl-empty">
          <Users size={30} style={{ color: 'var(--gl-ink-faint)' }} />
          <p className="gl-empty__title">No customers found</p>
          <p className="gl-muted">
            {search.trim() ? 'Try a shorter search term.' : 'Customers appear here after their first sign-up.'}
          </p>
        </div>
      ) : (
        <div className="gl-table-wrap">
          <table className="gl-table" style={{ minWidth: 760 }}>
            <thead>
              <tr>
                <th scope="col">Customer</th>
                <th scope="col">Email</th>
                <th scope="col">Phone</th>
                <th scope="col" className="is-num">Orders</th>
                <th scope="col" className="is-num">Points</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(c => (
                <tr key={c._id} onClick={() => openCustomer(c)}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCustomer(c); } }}
                  tabIndex={0} style={{ cursor: 'pointer' }}>
                  <td>
                    <div className="gl-row" style={{ gap: 10, flexWrap: 'nowrap' }}>
                      <span style={{ width: 30, height: 30, borderRadius: 'var(--gl-r-pill)', overflow: 'hidden', border: '1px solid var(--gl-line)', flexShrink: 0 }}>
                        <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${c.name || c._id}`} alt="" style={{ width: '100%', height: '100%' }} />
                      </span>
                      <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{c.name || '—'}</span>
                    </div>
                  </td>
                  <td style={{ fontSize: 12, color: 'var(--gl-ink-muted)', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {c.email || '—'}
                  </td>
                  <td style={{ fontSize: 12, color: 'var(--gl-ink-muted)' }}>{c.phone || '—'}</td>
                  <td className="is-num" style={{ fontWeight: 700, color: 'var(--gl-accent-hover)' }}>{c.order_count || 0}</td>
                  <td className="is-num" style={{ fontWeight: 700, color: '#b45309' }}>{c.loyalty_points || 0}</td>
                  <td>
                    {c.is_active !== false
                      ? <span className="gl-badge gl-badge--success">Active</span>
                      : <span className="gl-badge gl-badge--error">Inactive</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
//  MY PROFILE PANEL — Comprehensive self-profile for owner/manager/waiter/chef
// ══════════════════════════════════════════════════════════════════════════════
const MyProfilePanel = ({ user }) => {
  const { user: authUser, updateUser } = useAuth();
  const [tab, setTab]                 = useState('profile');
  const [editing, setEditing]         = useState(false);
  const [saving, setSaving]           = useState(false);
  const [msg, setMsg]                 = useState({ text: '', type: '' });
  const [shiftStats, setShiftStats]   = useState({ total: 0, hours: 0, today: 0 });
  const [orderStats, setOrderStats]   = useState({ total: 0, paid: 0 });

  const [form, setForm] = useState({
    name:  user.name  || '',
    phone: user.phone || '',
    dob:   user.dob   ? user.dob.split('T')[0] : '',
    gender: user.gender || '',
    address: user.address || '',
    city:    user.city    || '',
    state:   user.state   || '',
    emergency_contact_name:  user.emergency_contact_name  || '',
    emergency_contact_phone: user.emergency_contact_phone || '',
  });
  const sf = f => e => setForm(p => ({ ...p, [f]: e.target.value }));

  const [pwForm, setPwForm] = useState({ current_password: '', new_password: '', confirm_password: '' });
  const spw = f => e => setPwForm(p => ({ ...p, [f]: e.target.value }));

  const flash = (text, type = 'success') => {
    setMsg({ text, type });
    setTimeout(() => setMsg({ text: '', type: '' }), 3500);
  };

  // Load stats
  useEffect(() => {
    shiftsAPI.getAll(`?user_id=${user._id}`).then(r => {
      const s = r.data || [];
      const today = new Date(); today.setHours(0,0,0,0);
      const hrs = s.reduce((a, sh) => {
        if (!sh.check_in) return a;
        const co = sh.check_out ? new Date(sh.check_out) : new Date();
        return a + (co - new Date(sh.check_in)) / 3600000;
      }, 0);
      setShiftStats({ total: s.length, hours: hrs.toFixed(1), today: s.filter(sh => sh.check_in && new Date(sh.check_in) >= today).length });
    }).catch(() => {});

    ordersAPI.getAll(`?waiter_id=${user._id}`).then(r => {
      const o = r.data || [];
      setOrderStats({ total: o.length, paid: o.filter(x => x.status === 'paid').length });
    }).catch(() => {});
  }, [user._id]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await usersAPI.updateMe(form);
      // Refresh auth context so navbar/header name updates immediately
      if (updateUser) updateUser({ name: form.name, phone: form.phone, ...form });
      flash('Profile updated successfully!');
      setEditing(false);
      // Update name in the form in case it changed
      setForm(p => ({ ...p }));
    } catch (err) { flash(err.message || 'Failed to update profile', 'error'); }
    finally { setSaving(false); }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (pwForm.new_password !== pwForm.confirm_password) {
      flash('New passwords do not match', 'error'); return;
    }
    if (pwForm.new_password.length < 8) {
      flash('Password must be at least 8 characters', 'error'); return;
    }
    setSaving(true);
    try {
      await usersAPI.changeMyPassword({ current_password: pwForm.current_password, new_password: pwForm.new_password });
      flash('Password changed successfully!');
      setPwForm({ current_password: '', new_password: '', confirm_password: '' });
    } catch (err) { flash(err.message || 'Failed to change password', 'error'); }
    finally { setSaving(false); }
  };

  // Light tints so the role reads on a white panel and matches Staff Profile
  const roleChip = {
    owner:    'bg-violet-50 text-violet-700 border-violet-200',
    manager:  'bg-blue-50 text-blue-700 border-blue-200',
    waiter:   'bg-emerald-50 text-emerald-700 border-emerald-200',
    chef:     'bg-orange-50 text-orange-700 border-orange-200',
    delivery: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  };

  const TABS = [
    { id: 'profile',  label: 'My Profile',      icon: User },
    { id: 'security', label: 'Password',         icon: Shield },
    { id: 'stats',    label: 'My Stats',         icon: BarChart2 },
  ];

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Profile hero */}
      <div className="gl-panel">
        <div className="flex items-center gap-6 flex-wrap">
          {/* Avatar */}
          <div className="relative shrink-0">
            <div className="w-24 h-24 rounded-2xl overflow-hidden"
              style={{ border: '1px solid var(--gl-accent-line)', background: 'var(--gl-surface-sunken)', boxShadow: 'var(--gl-shadow-2)' }}>
              <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${user.name || user._id}`} alt="" className="w-full h-full" />
            </div>
            <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full" aria-hidden="true"
              style={{ background: '#16a34a', border: '2px solid var(--gl-surface)' }} />
          </div>

          {/* Info */}
          <div className="flex-1 min-w-0">
            <span className="gl-eyebrow">My account</span>
            <div className="flex items-center gap-2 flex-wrap" style={{ marginTop: 2 }}>
              <h2 className="gl-h2 truncate">{form.name || user.name}</h2>
              <span className={`gl-badge capitalize border ${roleChip[user.role] || 'gl-badge--neutral'}`}>{user.role}</span>
              {user.is_verified && <span className="gl-badge gl-badge--success">Verified</span>}
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-2 mt-3 gl-muted" style={{ fontSize: 11 }}>
              <span className="flex items-center gap-1.5"><Mail size={11} style={{ color: 'var(--gl-accent)' }} />{user.email}</span>
              {(form.phone || user.phone) && <span className="flex items-center gap-1.5"><Phone size={11} style={{ color: 'var(--gl-accent)' }} />{form.phone || user.phone}</span>}
              {(form.city || user.city) && <span className="flex items-center gap-1.5"><MapPin size={11} style={{ color: 'var(--gl-accent)' }} />{form.city || user.city}</span>}
            </div>
          </div>

          {/* Employee ID — own row on mobile so the name keeps its width */}
          <div className="flex flex-col items-start gap-1.5 shrink-0 w-full md:w-auto md:items-end">
            <span className="gl-badge gl-badge--neutral font-mono">BB-{(user._id || '').slice(-6).toUpperCase()}</span>
            <span className="gl-muted" style={{ fontSize: 10 }}>
              {user.joining_date
                ? `Since ${new Date(user.joining_date).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}`
                : 'Joining date not set'}
            </span>
          </div>
        </div>

        {/* Quick stats */}
        <div className="grid grid-cols-3 gap-2 md:gap-4" style={{ marginTop: 20, paddingTop: 18, borderTop: '1px solid var(--gl-line)' }}>
          {[
            { label: 'Total shifts',  value: shiftStats.total,       ink: 'var(--gl-accent-hover)' },
            { label: 'Hours worked',  value: shiftStats.hours + 'h', ink: '#15803d' },
            { label: 'Orders served', value: orderStats.total,       ink: '#b45309' },
          ].map(({ label, value, ink }) => (
            <div key={label} style={{ background: 'var(--gl-surface-sunken)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-md)', padding: '14px 6px', textAlign: 'center' }}>
              <p style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-.02em', color: ink }}>{value}</p>
              <p style={{ fontSize: 9, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--gl-ink-muted)', marginTop: 3 }}>{label}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Flash */}
      <AnimatePresence>{msg.text && <Flash msg={msg} />}</AnimatePresence>

      {/* Tabs */}
      <div className="flex gap-1.5 flex-wrap">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`gl-chip gl-chip--interactive ${tab === t.id ? 'is-active' : ''}`}>
            <t.icon size={13} /> {t.label}
          </button>
        ))}
      </div>

      {/* ── PROFILE TAB ─────────────────────────────────────────── */}
      {tab === 'profile' && (
        <div className="gl-panel">
          <div className="gl-panel-head">
            <div>
              <span className="gl-eyebrow">Details</span>
              <h3 className="gl-h3">Personal information</h3>
            </div>
            <button onClick={() => setEditing(e => !e)}
              className={`gl-btn gl-btn-sm ${editing ? 'gl-btn-secondary' : 'gl-btn-primary'}`}>
              {editing ? <><X size={13} /> Cancel</> : <><Edit2 size={13} /> Edit profile</>}
            </button>
          </div>

          {editing ? (
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                {/* Name */}
                <div>
                  <label htmlFor="profile-name" className="gl-label">Full Name *</label>
                  <input id="profile-name" required value={form.name} onChange={sf('name')} autoComplete="name"
                    className="gl-input" />
                </div>
                {/* Phone */}
                <div>
                  <label htmlFor="profile-phone" className="gl-label">Phone</label>
                  <input id="profile-phone" value={form.phone} onChange={sf('phone')} placeholder="+1 555 000 0000" autoComplete="tel"
                    className="gl-input" />
                </div>
                {/* DOB */}
                <div>
                  <label htmlFor="profile-dob" className="gl-label">Date of Birth</label>
                  <input id="profile-dob" type="date" value={form.dob} onChange={sf('dob')}
                    className="gl-input" />
                </div>
                {/* Gender */}
                <div>
                  <label htmlFor="profile-gender" className="gl-label">Gender</label>
                  <select id="profile-gender" value={form.gender} onChange={sf('gender')} className="gl-select">
                    <option value="">Select</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                {/* Address */}
                <div className="md:col-span-2">
                  <label htmlFor="profile-address" className="gl-label">Address</label>
                  <input id="profile-address" value={form.address} onChange={sf('address')} placeholder="Street address" autoComplete="street-address"
                    className="gl-input" />
                </div>
                {/* City */}
                <div>
                  <label htmlFor="profile-city" className="gl-label">City</label>
                  <input id="profile-city" value={form.city} onChange={sf('city')} autoComplete="address-level2"
                    className="gl-input" />
                </div>
                {/* State */}
                <div>
                  <label htmlFor="profile-state" className="gl-label">State</label>
                  <input id="profile-state" value={form.state} onChange={sf('state')} autoComplete="address-level1"
                    className="gl-input" />
                </div>
                {/* Emergency Contact Name */}
                <div>
                  <label htmlFor="profile-ec-name" className="gl-label">Emergency Contact Name</label>
                  <input id="profile-ec-name" value={form.emergency_contact_name} onChange={sf('emergency_contact_name')} autoComplete="off"
                    className="gl-input" />
                </div>
                {/* Emergency Contact Phone */}
                <div>
                  <label htmlFor="profile-ec-phone" className="gl-label">Emergency Contact Phone</label>
                  <input id="profile-ec-phone" value={form.emergency_contact_phone} onChange={sf('emergency_contact_phone')} autoComplete="off"
                    className="gl-input" />
                </div>
              </div>
              <div className="flex gap-3 flex-wrap" style={{ paddingTop: 6 }}>
                <button type="submit" disabled={saving} className="gl-btn gl-btn-primary">
                  {saving ? <Loader size={13} className="animate-spin" /> : <Save size={13} />}
                  {saving ? 'Saving…' : 'Save changes'}
                </button>
                <button type="button" onClick={() => setEditing(false)} className="gl-btn gl-btn-secondary">Cancel</button>
              </div>
            </form>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
              {[
                { label: 'Full Name',        value: user.name },
                { label: 'Email',            value: user.email },
                { label: 'Phone',            value: form.phone || user.phone || '—' },
                { label: 'Role',             value: user.role ? user.role.charAt(0).toUpperCase() + user.role.slice(1) : '—' },
                { label: 'Employee ID',      value: `BB-${(user._id||'').slice(-6).toUpperCase()}` },
                { label: 'Date of Birth',    value: (form.dob||user.dob) ? new Date(form.dob||user.dob).toLocaleDateString('en-US',{day:'numeric',month:'long',year:'numeric'}) : '—' },
                { label: 'Gender',           value: (form.gender||user.gender) ? (form.gender||user.gender).charAt(0).toUpperCase()+(form.gender||user.gender).slice(1) : '—' },
                { label: 'City',             value: form.city || user.city || '—' },
                { label: 'State',            value: form.state || user.state || '—' },
                { label: 'Address',          value: form.address || user.address || '—' },
                { label: 'Emergency Contact',value: (form.emergency_contact_name||user.emergency_contact_name) || '—' },
                { label: 'Emergency Phone',  value: (form.emergency_contact_phone||user.emergency_contact_phone) || '—' },
                { label: 'Joining Date',     value: user.joining_date ? new Date(user.joining_date).toLocaleDateString('en-US',{day:'numeric',month:'long',year:'numeric'}) : '—' },
                { label: 'Salary',           value: user.salary ? `₹${Number(user.salary).toLocaleString()}/mo` : '—' },
              ].map(({ label, value }) => (
                <div key={label} style={{ background: 'var(--gl-surface-sunken)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-md)', padding: '11px 14px', minWidth: 0 }}>
                  <p style={{ fontSize: 9, fontWeight: 800, letterSpacing: '.07em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)', marginBottom: 3 }}>{label}</p>
                  <p className="truncate" title={String(value)} style={{ fontSize: 13, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{value}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── SECURITY TAB ────────────────────────────────────────── */}
      {tab === 'security' && (
        <div className="space-y-4">
        <div className="gl-panel">
          <div className="gl-panel-head">
            <div>
              <span className="gl-eyebrow">Security</span>
              <h3 className="gl-h3">Change password</h3>
            </div>
          </div>
          {/* Password form + tips sit side by side so the panel doesn't read half-empty */}
          <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_250px] items-start" style={{ gap: 20 }}>
            <form onSubmit={handleChangePassword} className="space-y-4">
              {/* Hidden username so password managers can pair the credential */}
              <input type="email" name="username" autoComplete="username" value={user.email || ''} readOnly
                tabIndex={-1} aria-hidden="true" style={{ display: 'none' }} />
              <div>
                <label htmlFor="pw-current" className="gl-label">Current password *</label>
                <PasswordField id="pw-current" value={pwForm.current_password} onChange={spw('current_password')}
                  placeholder="Enter current password" required autoComplete="current-password" />
              </div>
              <div>
                <label htmlFor="pw-new" className="gl-label">New password *</label>
                <PasswordField id="pw-new" value={pwForm.new_password} onChange={spw('new_password')}
                  placeholder="At least 6 characters" required />
              </div>
              <div>
                <label htmlFor="pw-confirm" className="gl-label">Confirm new password *</label>
                <PasswordField id="pw-confirm" value={pwForm.confirm_password} onChange={spw('confirm_password')}
                  placeholder="Repeat new password" required
                  invalid={Boolean(pwForm.confirm_password && pwForm.new_password !== pwForm.confirm_password)} />
                {pwForm.confirm_password && pwForm.new_password !== pwForm.confirm_password && (
                  <p className="gl-error-text" style={{ marginTop: 6 }}>Passwords do not match</p>
                )}
              </div>
              <button type="submit" disabled={saving || (pwForm.confirm_password && pwForm.new_password !== pwForm.confirm_password)}
                className="gl-btn gl-btn-primary">
                {saving ? <Loader size={13} className="animate-spin" /> : <Shield size={13} />}
                {saving ? 'Updating…' : 'Update password'}
              </button>
            </form>

            <div style={{ background: 'var(--gl-surface-sunken)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-md)', padding: '14px 16px' }}>
              <p style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.07em', textTransform: 'uppercase', color: 'var(--gl-ink-muted)', marginBottom: 8 }}>Security tips</p>
              <ul className="gl-muted" style={{ fontSize: 12, lineHeight: 1.9 }}>
                <li>• Use at least 8 characters with a mix of letters and numbers</li>
                <li>• Never share your password with anyone</li>
                <li>• Change your password every 90 days</li>
              </ul>
            </div>
          </div>
        </div>
        <TwoStepSecurity variant="gl" />
        </div>
      )}

      {/* ── STATS TAB ───────────────────────────────────────────── */}
      {tab === 'stats' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
            {[
              { label: 'Total shifts',    value: shiftStats.total,       icon: UserCheck,     ink: 'var(--gl-accent-hover)', soft: 'var(--gl-accent-soft)'  },
              { label: 'Hours logged',    value: shiftStats.hours + 'h', icon: Clock,         ink: '#15803d',                soft: 'var(--gl-success-soft)' },
              { label: "Today's shifts",  value: shiftStats.today,       icon: Activity,      ink: '#1d4ed8',                soft: 'var(--gl-info-soft)'    },
              { label: 'Orders handled', value: orderStats.total,        icon: ClipboardList, ink: '#b45309',                soft: 'var(--gl-warning-soft)' },
            ].map(({ label, value, icon: Icon, ink, soft }) => (
              <div key={label} className="gl-card" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 16, minWidth: 0 }}>
                <div style={{ width: 38, height: 38, borderRadius: 'var(--gl-r-sm)', background: soft, color: ink, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Icon size={17} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <p style={{ fontSize: 9, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</p>
                  <p style={{ fontSize: 21, fontWeight: 800, letterSpacing: '-.02em', color: ink }}>{value}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Account info summary */}
          <div className="gl-panel">
            <div className="gl-panel-head">
              <div>
                <span className="gl-eyebrow">Overview</span>
                <h3 className="gl-h3">Account summary</h3>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {[
                { label: 'Account status', value: user.is_active !== false ? 'Active' : 'Disabled', tone: user.is_active !== false ? 'gl-badge--success' : 'gl-badge--error' },
                { label: 'Verified email',  value: user.is_verified ? 'Verified' : 'Pending',        tone: user.is_verified ? 'gl-badge--success' : 'gl-badge--warning' },
                { label: 'Last check-in',   value: user.last_checkin_at ? new Date(user.last_checkin_at).toLocaleDateString() : '—', tone: 'gl-badge--neutral' },
              ].map(({ label, value, tone }) => (
                <div key={label} style={{ background: 'var(--gl-surface-sunken)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-md)', padding: '11px 14px', minWidth: 0 }}>
                  <p style={{ fontSize: 9, fontWeight: 800, letterSpacing: '.07em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)', marginBottom: 6 }}>{label}</p>
                  <span className={`gl-badge ${tone}`}>{value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
//  MAIN DASHBOARD
// ══════════════════════════════════════════════════════════════════════════════
const Dashboard = () => {
  const { user, logout } = useAuth();
const navigate = useNavigate();
  const {
    orders, menu, ingredients,
    updateOrderStatus: ctxUpdateStatus, deleteOrder,
    updateOrderEstimate: ctxUpdateEstimate,
    generateOrderBill: ctxGenerateOrderBill,
    updateMenuStock, toggleMenuAvailability, updateIngredientStock,
    getFinancialMetrics, loadOrders,
  } = useOrders();

  const defaultTab = user.role === 'chef' ? 'kitchen' : user.role === 'waiter' ? 'tables' : 'overview';
  const [liveDeliveries, setLiveDeliveries] = React.useState([]);

  // Load delivery records for dispatch gating
  React.useEffect(() => {
    const loadDeliveries = async () => {
      try {
        const r = await deliveryAPI.getAll();
        setLiveDeliveries(r.data || []);
      } catch {}
    };
    loadDeliveries();
    const interval = setInterval(loadDeliveries, 15000);
    return () => clearInterval(interval);
  }, []);
  // ── URL tab history: back/forward navigates between tabs ──────────────────
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (() => {
    const urlTab = searchParams.get('tab');
    if (urlTab) return urlTab;
    try { return localStorage.getItem(`bb_dashboard_tab_${user.role}`) || defaultTab; } catch { return defaultTab; }
  })();
  const [activeTab, setActiveTab] = useState(initialTab);
  const [financial, setFinancial] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [unreadAnnouncements, setUnreadAnnouncements] = useState(0);
  const [profileViewUser, setProfileViewUser] = useState(null);
  const [waiterTableNumbers, setWaiterTableNumbers] = useState([]);
  const [waiterTablesReady, setWaiterTablesReady] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [kitchenFocus, setKitchenFocus] = useState(null);
  const [orderFocus, setOrderFocus] = useState(null);
  // Check-in gate for non-owner staff
  const [checkedIn, setCheckedIn] = useState(
    user.role === 'owner' || user.role === 'customer'
  );

  // Load check-in status for staff roles
  useEffect(() => {
    if (['manager','waiter','chef','delivery'].includes(user.role)) {
      shiftsAPI.getMyActive()
        .then(r => setCheckedIn(!!(r.data)))
        .catch(() => setCheckedIn(false));
    }
  }, [user.role]);

  // Poll check-in status every 30s so it auto-unlocks when they check in
  useAutoRefresh(() => {
    if (['manager','waiter','chef','delivery'].includes(user.role)) {
      shiftsAPI.getMyActive()
        .then(r => setCheckedIn(!!(r.data)))
        .catch(() => {});
    }
  }, 15000);

  // Load waiter's assigned tables for zone-aware filtering
  useEffect(() => {
    if (user.role === 'waiter') {
      tablesAPI.getMyTables()
        .then(res => setWaiterTableNumbers((res.data || []).map(t => parseInt(t.table_number)).filter(n => !isNaN(n))))
        .catch(() => setWaiterTableNumbers([]))
        .finally(() => setWaiterTablesReady(true));
    }
  }, [user.role]);

  // The counter account is the waiter with no tables assigned (waiter 4) — the
  // same rule the backend uses. Its role chip reads COUNTER; the name is untouched.
  const roleLabel = user.role === 'waiter' && waiterTablesReady && waiterTableNumbers.length === 0
    ? 'counter'
    : user.role;

  const TITLE_MAP = {
    overview: 'Command Hub', pos: 'Order Booking', orders: 'Orders',
    kitchen: 'My Kitchen', menu: 'Menu Master', tables: 'Table Status',
    reservations: 'Reservations', catering: 'Catering Orders', feedback: 'Feedback Box',
    review_management: 'Review Management',
    announcements: 'Announcements', leaves: 'Leave Module', shifts: 'Shift Logs',
    staffmgmt: 'Staff Management', finance: 'Finance Center', riders: 'Riders Hub', waste_chef: 'Waste Log',
    customers: 'Customers',
    automation: 'WhatsApp Automation',
    my_orders: 'My Orders', waiter_bonus: 'My Bonus', chef_orders: 'Order History', staff: 'My Profile',
  };

  useEffect(() => {
    let cancelled = false;
    // Only owner and manager are authorized to call financials endpoint
    if (['owner', 'manager'].includes(user.role)) {
      getFinancialMetrics?.().then(r => { if (!cancelled && r?.revenue != null) setFinancial(r); }).catch(() => {});
    }
    return () => { cancelled = true; };
  }, [orders]);

  // Soft refresh
  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try { await loadOrders(); } catch {}
    setTimeout(() => setRefreshing(false), 600);
  }, [loadOrders]);

  // Accept / Reject a dine-in pending_confirmation order (owner + manager + dine-in waiter for their tables)
  const confirmOrder = useCallback(async (id, action) => {
    try {
      await ordersAPI.confirmOrder(id, action);
      handleRefresh();
    } catch (err) {
      console.error('[confirmOrder]', err.message);
    }
  }, [handleRefresh]);

  // Role-aware status update: chef can only do start_cooking / completed_cooking
  // waiter/manager/owner can do served / paid / dispatched
  const updateOrderStatus = useCallback(async (id, status, extra = null) => {
    const CHEF_OK    = ['start_cooking', 'completed_cooking'];
    const WAITER_OK = ['start_cooking', 'completed_cooking', 'at_counter', 'dispatched', 'served', 'paid', 'cancelled'];
    if (user.role === 'chef'    && !CHEF_OK.includes(status))    return;
    if (user.role === 'waiter' && !WAITER_OK.includes(status)) return;

    // When dispatching a delivery order, dispatch its linked delivery record so
    // waiter_dispatched=true and riders can accept & pick up. The delivery row is
    // created when the chef marks cooking done, so it may be unassigned here.
    if (status === 'dispatched') {
      const orderObj = orders.find(o => o._id === id);
      if (orderObj && orderObj.order_type === 'delivery') {
        try {
          const allDeliveries = await deliveryAPI.getAll();
          const linked = (allDeliveries.data || []).find(
            d => (d.order_id?._id || d.order_id) === id
              && ['pending', 'assigned'].includes(d.status)
              && !d.waiter_dispatched
          );
          if (linked) {
            await deliveryAPI.dispatch(linked._id);
            // deliveryAPI.dispatch already sets the order to 'dispatched' in the
            // backend, so refresh the list instead of patching the order again.
            handleRefresh();
            return true;
          }
        } catch (err) {
          console.error('Delivery dispatch error:', err.message);
          return false;
        }
      }
    }

    return await ctxUpdateStatus(id, status, extra);
  }, [user.role, ctxUpdateStatus, orders, handleRefresh]);

  // Chef prep-time adjuster — nudge the ETA up/down in 10-minute steps
  // (state is patched optimistically by the orders context, no full refetch)
  const updateOrderEstimate = useCallback((id, delta) => ctxUpdateEstimate?.(id, delta), [ctxUpdateEstimate]);

  // Generate the guest's bill on WhatsApp (CASH / UPI ID / QR buttons) after Serve
  const generateOrderBill = useCallback(async (id) => {
    if (!['owner', 'manager', 'waiter'].includes(user.role)) {
      return { ok: false, sent: false, message: 'Only waiters, managers or owners can generate the bill.' };
    }
    return await ctxGenerateOrderBill(id);
  }, [user.role, ctxGenerateOrderBill]);

  const isAdmin = ['owner', 'manager'].includes(user.role);

  // Wrap tab change to also clear staff profile view
  // Stable logout handler — created once so Sidebar memo is never broken
  const handleLogout = useCallback(() => {
    logout();
    navigate('/');
  }, [logout, navigate]);

  const handleTabChange = useCallback((tab) => {
    setProfileViewUser(null);
    setActiveTab(tab);
    setSearchParams({ tab }, { replace: false });
    try { localStorage.setItem(`bb_dashboard_tab_${user.role}`, tab); } catch {}
  }, [user.role, setSearchParams]);

  // Kitchen alert popup / bell click → jump to My Kitchen with fresh orders,
  // pointing the kitchen at the order named in the notification.
  const openKitchen = useCallback((orderNumber) => {
    setKitchenFocus(orderNumber ? { orderNumber, at: Date.now() } : null);
    handleTabChange('kitchen');
    handleRefresh();
  }, [handleTabChange, handleRefresh]);

  // Waiter "Order Ready" alert → Orders screen, pointed at that order's row.
  const openOrders = useCallback((orderNumber) => {
    setOrderFocus(orderNumber ? { orderNumber, at: Date.now() } : null);
    handleTabChange('orders');
    handleRefresh();
  }, [handleTabChange, handleRefresh]);

  // A section under WhatsApp Automation: same tab, different `sub`. Kept in a
  // stable callback because the sidebar is memoised.
  const handleWaSub = useCallback((sub) => {
    setActiveTab('automation');
    setSearchParams({ tab: 'automation', sub }, { replace: false });
    try { localStorage.setItem(`bb_dashboard_tab_${user.role}`, 'automation'); } catch {}
  }, [user.role, setSearchParams]);

  // Sync tab when browser navigates back/forward
  const _urlTab = searchParams.get('tab');
  React.useEffect(() => {
    if (_urlTab && _urlTab !== activeTab) {
      setProfileViewUser(null);
      setActiveTab(_urlTab);
    }
  }, [_urlTab]);

  // Keep page body in crisp light slate while Admin Panel is open
  React.useEffect(() => {
    document.documentElement.classList.add('admin-light-body');
    document.body.classList.add('admin-light-body');
    return () => {
      document.documentElement.classList.remove('admin-light-body');
      document.body.classList.remove('admin-light-body');
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex admin-shell">
      <Sidebar activeTab={activeTab} setActiveTab={handleTabChange} waSub={searchParams.get('sub') || 'overview'} onWaSub={handleWaSub} user={user} roleLabel={roleLabel} unreadAnnouncements={unreadAnnouncements} onLogout={handleLogout} waiterTableNumbers={waiterTableNumbers} open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex-1 md:ml-64 flex flex-col min-h-screen min-w-0 bg-[#F8FAFC]">
        <Header title={profileViewUser ? `${profileViewUser.name || 'Staff'} — Profile` : (TITLE_MAP[activeTab] || '')} roleLabel={roleLabel} onRefresh={handleRefresh} loading={refreshing} onMenuToggle={() => setSidebarOpen(o => !o)} onOpenKitchen={openKitchen} onOpenOrders={openOrders} />
        <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6">
          {/* ── Shift Badge — hidden for owner ───────────────────────────── */}
          {user.role !== 'owner' && (
            <div className="flex justify-end mb-4">
              <ShiftCheckinBadge onShiftChange={setCheckedIn} />
            </div>
          )}

          {/* ── CHECK-IN GATE: staff must check in to access dashboard ──── */}
          {['manager','waiter','chef','delivery'].includes(user.role) && !checkedIn ? (
            <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4 md:px-8">
              <div className="w-20 h-20 bg-amber-50 border border-amber-200 rounded-3xl flex items-center justify-center mb-6 shadow-sm">
                <Shield size={36} className="text-amber-600" />
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mb-3">Check In Required</h2>
              <p className="text-slate-500 text-sm max-w-md mb-8">
                You must check in to access the dashboard. Use the <strong className="text-amber-600">Check In</strong> button above to start your shift.
              </p>
              <div className="bg-white border border-slate-200 rounded-2xl p-6 text-left max-w-sm w-full shadow-sm">
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">Logged in as</p>
                <p className="text-slate-900 font-extrabold text-lg">{user.name}</p>
                <p className="text-amber-700 text-xs font-bold uppercase mt-1">{user.role}</p>
              </div>
            </div>
          ) : (
          <>

          {/* ── Staff Profile Full Page View ─────────────────────────────── */}
          {profileViewUser ? (
            <StaffProfileView staffUser={profileViewUser} onBack={() => setProfileViewUser(null)} />
          ) : (
          <AnimatePresence mode="wait">

            {/* COMMAND HUB */}
            {activeTab === 'overview' && (
              <MotionDiv key="overview" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <KitchenFlowBar orders={orders} />
                <Overview orders={orders} financial={financial} />
              </MotionDiv>
            )}

            {/* ORDER BOOKING — POS only, no live orders table */}
            {activeTab === 'pos' && (
              <MotionDiv key="pos" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
                <KitchenFlowBar orders={orders} />
                <h3 className="text-lg font-black text-slate-900 mb-4 flex items-center gap-2"><Plus size={18} className="text-primary" />Place New Order</h3>
                <Suspense fallback={<ModuleFallback />}>
                  <POS user={user} />
                </Suspense>
              </MotionDiv>
            )}

            {/* LIVE ORDERS */}
            {activeTab === 'orders' && (
              <MotionDiv key="orders" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
                <KitchenFlowBar orders={orders} />
                <OrderBookingPanel orders={orders} user={user} updateOrderStatus={updateOrderStatus} confirmOrder={confirmOrder} deleteOrder={deleteOrder} waiterTableNumbers={waiterTableNumbers} liveDeliveries={liveDeliveries} focusOrder={orderFocus} generateOrderBill={generateOrderBill} />
              </MotionDiv>
            )}

            {/* CHEF KITCHEN */}
            {activeTab === 'kitchen' && (
              <MotionDiv key="kitchen" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
                <KitchenFlowBar orders={orders} />
                <ChefKitchenModule orders={orders} updateOrderStatus={updateOrderStatus} ingredients={ingredients} onEstimate={updateOrderEstimate} focusOrder={kitchenFocus} />
              </MotionDiv>
            )}

            {/* MENU MASTER */}
            {activeTab === 'menu' && (
              <MotionDiv key="menu" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
                <MenuMaster
                  menu={menu}
                  updateMenuStock={updateMenuStock}
                  toggleMenuAvailability={toggleMenuAvailability}
                  ingredients={ingredients}
                  updateIngredientStock={updateIngredientStock}
                />
              </MotionDiv>
            )}

            {/* TABLE STATUS */}
            {activeTab === 'tables' && (
              <MotionDiv key="tables" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <KitchenFlowBar orders={orders} />
                <TableStatus user={user} />
              </MotionDiv>
            )}

            {/* RESERVATIONS */}
            {activeTab === 'reservations' && (
              <MotionDiv key="reservations" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <KitchenFlowBar orders={orders} />
                <ReservationsPanel />
              </MotionDiv>
            )}

            {/* FEEDBACK BOX */}
            {activeTab === 'feedback' && isAdmin && (
              <MotionDiv key="feedback" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <FeedbackBox userRole={user.role} />
              </MotionDiv>
            )}

            {/* REVIEW MANAGEMENT — customer feedback + WhatsApp review automation */}
            {activeTab === 'review_management' && isAdmin && (
              <MotionDiv key="review_management" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <Suspense fallback={<ModuleFallback />}>
                  <ReviewManagement />
                </Suspense>
              </MotionDiv>
            )}

            {/* CATERING ORDERS */}
            {activeTab === 'catering' && isAdmin && (
              <MotionDiv key="catering" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <CateringPanel />
              </MotionDiv>
            )}

            {/* LEAVE MODULE */}
            {activeTab === 'leaves' && (
              <MotionDiv key="leaves" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <LeaveModule user={user} />
              </MotionDiv>
            )}

            {/* ANNOUNCEMENTS */}
            {activeTab === 'announcements' && (
              <MotionDiv key="announcements" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <AnnouncementsPanel isAdmin={isAdmin} />
              </MotionDiv>
            )}

            {/* SHIFT LOGS */}
            {activeTab === 'shifts' && (
              <MotionDiv key="shifts" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <ShiftLogs user={user} isAdmin={isAdmin} onViewProfile={setProfileViewUser} />
              </MotionDiv>
            )}

            {/* STAFF MANAGEMENT */}
            {activeTab === 'staffmgmt' && isAdmin && (
              <MotionDiv key="staffmgmt" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <StaffManagement currentUserRole={user.role} onViewProfile={setProfileViewUser} />
              </MotionDiv>
            )}

            {/* RIDERS HUB */}
            {activeTab === 'riders' && (isAdmin || user.role === 'waiter') && (
              <MotionDiv key="riders" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <RidersPanel currentUserRole={user.role} />
              </MotionDiv>
            )}

            {/* CUSTOMERS */}
            {activeTab === 'customers' && user.role === 'owner' && (
              <MotionDiv key="customers" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <CustomersPanel />
              </MotionDiv>
            )}

            {/* FINANCE CENTER */}
            {activeTab === 'finance' && isAdmin && (
              <MotionDiv key="finance" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <FinanceCenter orders={orders} />
              </MotionDiv>
            )}

            {/* WHATSAPP AUTOMATION — standalone module behind one tab */}
            {activeTab === 'automation' && isAdmin && (
              <MotionDiv key="automation" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <Suspense fallback={<ModuleFallback />}>
                  <WhatsAppAutomation
                    initialSub={searchParams.get('sub') || 'overview'}
                    onSubChange={handleWaSub}
                  />
                </Suspense>
              </MotionDiv>
            )}

            {/* WAITER MY ORDERS */}
            {activeTab === 'my_orders' && user.role === 'waiter' && (
              <MotionDiv key="my_orders" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <KitchenFlowBar orders={orders} />
                <WaiterMyOrders user={user} allOrders={orders} waiterTableNumbers={waiterTableNumbers} />
              </MotionDiv>
            )}

            {/* WAITER BONUS MODULE */}
            {activeTab === 'waiter_bonus' && user.role === 'waiter' && (
              <MotionDiv key="waiter_bonus" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <WaiterBonusModule user={user} allOrders={orders} waiterTableNumbers={waiterTableNumbers} />
              </MotionDiv>
            )}

            {/* CHEF ORDER HISTORY */}
            {activeTab === 'chef_orders' && user.role === 'chef' && (
              <MotionDiv key="chef_orders" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <ChefOrderHistory user={user} allOrders={orders} />
              </MotionDiv>
            )}

            {/* CHEF WASTE LOG */}
            {activeTab === 'waste_chef' && user.role === 'chef' && (
              <MotionDiv key="waste_chef" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <WasteManagement ingredients={ingredients} />
              </MotionDiv>
            )}

            {/* MY PROFILE */}
            {activeTab === 'staff' && (
              <MotionDiv key="staff" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <MyProfilePanel user={user} />
              </MotionDiv>
            )}

          </AnimatePresence>
          )} {/* end profileViewUser conditional */}
          </> /* end checkedIn gate */
          )}
        </main>
      </div>
    </div>
  );
};


export default Dashboard;