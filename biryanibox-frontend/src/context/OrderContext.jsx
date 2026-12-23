import React, { useState, useEffect, useCallback, useContext } from 'react';
import { AuthContext, OrderContext } from './contexts';
import { menuAPI, ingredientsAPI, ordersAPI, normalizeIngredient, normalizeOrder } from '../services/api';
import { MOCK_MENU } from './menuData';
import { useVisibilityInterval } from '../utils/polling';

export const OrderProvider = ({ children }) => {
  const { user } = useContext(AuthContext) || {};
  const [orders, setOrders] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [menu, setMenu] = useState([]);
  const [loading, setLoading] = useState(false);
  const [customerNotification, setCustomerNotification] = useState(null);

  // ── Helper: get current user role from localStorage ────────────────────────
  const getUserRole = () => {
    try {
      const u = JSON.parse(localStorage.getItem('bb_user') || 'null');
      return u?.role || null;
    } catch { return null; }
  };
  const getUserId = () => {
    try {
      const u = JSON.parse(localStorage.getItem('bb_user') || 'null');
      return u?._id || u?.id || null;
    } catch { return null; }
  };

  // Load menu — public, no auth required
  useEffect(() => {
    menuAPI.getAll().then(res => {
      const items = (res.data || []).map(item => ({
        ...item,
        id: item._id || item.id,
        available: item.is_available ?? item.available ?? true,
        stock: item.stock ?? 99,
        category: item.category
          ? item.category.charAt(0).toUpperCase() + item.category.slice(1)
          : 'Biryani',
      }));
      setMenu(items.length > 0 ? items : MOCK_MENU);
    }).catch(() => {
      // Backend unavailable — use local menu data so customers can still browse
      setMenu(MOCK_MENU);
    });
  }, []);

  // Load ingredients — only for staff (customers don't need ingredient data).
  // Keyed on the signed-in user: this provider is already mounted when someone
  // logs in, so a mount-only fetch ran before the token existed and left the
  // chef's Ingredient Stock panel empty until a hard reload.
  useEffect(() => {
    const token = localStorage.getItem('bb_token');
    const role = user?.role || getUserRole();
    if (!token || !role || role === 'customer' || role === 'delivery') {
      setIngredients([]);
      return;
    }
    ingredientsAPI.getAll().then(res => {
      setIngredients(res.data.map(normalizeIngredient));
    }).catch(() => {});
  }, [user]);

  // Load orders — role-aware:
  //   customers  → GET /api/orders/history/:id  (their own orders only)
  //   staff      → GET /api/orders              (all orders for dashboard)
  const loadOrders = useCallback(() => {
    const token = localStorage.getItem('bb_token');
    // No token or explicitly cleared (e.g., after 401) — do not poll
    if (!token || token === 'undefined' || token === 'null') return;

    const role   = getUserRole();
    const userId = getUserId();

    // Delivery riders use the deliveries API, not orders
    if (role === 'delivery') return;

    if (role === 'customer') {
      // Customers only see their own orders — use the dedicated history endpoint
      if (!userId) return;
      ordersAPI.history(userId).then(res => {
        setOrders((Array.isArray(res.data) ? res.data : []).map(normalizeOrder));
      }).catch(() => {});
    } else {
      // Staff see all orders for the dashboard. Every panel filters this list
      // while it renders, so an answer that is not a list becomes an empty one
      // rather than a crash that would unmount the whole dashboard.
      ordersAPI.getAll().then(res => {
        setOrders((Array.isArray(res.data) ? res.data : []).map(normalizeOrder));
      }).catch(() => {});
    }
  }, []);

  // Initial load, then poll every 10 seconds only while the tab is visible so
  // dashboards stay in sync without background network traffic. Returning to
  // the tab refreshes immediately.
  useEffect(() => { loadOrders(); }, [loadOrders]);
  useVisibilityInterval(loadOrders, 10000);

  // Coupon system (kept local)
  const [coupons, setCoupons] = useState(() => {
    const saved = localStorage.getItem('bb_coupons');
    if (saved) return JSON.parse(saved);
    return [
      { code: 'BB-RX1-C1-HZAN', discount: 20, milestone: 1, usedDate: '2/4/2026' },
      { code: 'BB-RX1-C2-LKWH', discount: 20, milestone: 2, usedDate: '2/4/2026' },
      { code: 'BB-RX1-C3-5PFK', discount: 20, milestone: 3, usedDate: '2/4/2026' },
      { code: 'BB-RX1-C4-8TW7', discount: 20, milestone: 4, usedDate: '2/4/2026' },
      { code: 'BB-RX1-C5-VGK3', discount: 20, milestone: 5, usedDate: null },
    ];
  });
  useEffect(() => { localStorage.setItem('bb_coupons', JSON.stringify(coupons)); }, [coupons]);

  const availableCoupons = coupons.filter(c => !c.usedDate);
  const usedCoupons      = coupons.filter(c => !!c.usedDate);
  const deleteUsedCoupons = () => setCoupons(prev => prev.filter(c => !c.usedDate));
  const applyCoupon = (code) => {
    const found = coupons.find(c => c.code === code && !c.usedDate);
    if (!found) return { error: 'Invalid or already used coupon.' };
    const today = new Date().toLocaleDateString('en-US');
    setCoupons(prev => prev.map(c => c.code === code ? { ...c, usedDate: today } : c));
    return { success: true, discount: found.discount };
  };

  const dismissCustomerNotification = () => setCustomerNotification(null);

  // ── Create order via API ────────────────────────────────────────────────────
  // BUG FIX: Do NOT send waiter_id for customers — that's a staff-only field.
  // The backend auto-assigns the waiter based on the table.
  const createOrder = async (cart, table, waiter, customerName = null, deliveryParams = {}) => {
    try {
      const user = JSON.parse(localStorage.getItem('bb_user') || 'null');
      const {
        delivery_address, delivery_notes, distance_km, order_type,
        payment_method, customer_email, customer_phone, customer_name,
        knock_bell, pickup_extra_items, spiceness, special_instructions,
      } = deliveryParams;

      // order_type is now always passed inside deliveryParams from POS
      const isDelivery = order_type === 'delivery';
      const isPickup   = order_type === 'pickup' || order_type === 'takeaway';
      const resolvedOrderType = isDelivery ? 'delivery' : isPickup ? 'pickup' : 'dine-in';

      const payload = {
        items:          cart.map(i => ({ menu_item_id: i._id || i.id, quantity: i.quantity })),
        table_number:   table,
        order_type:     resolvedOrderType,
        customer_id:    user?.role === 'customer' ? (user._id || user.id) : undefined,
        payment_method: payment_method || undefined,
        delivery_address: delivery_address || undefined,
        delivery_notes:   delivery_notes   || undefined,
        distance_km:      distance_km      || undefined,
        // Extra delivery contact info
        customer_email: customer_email || undefined,
        customer_phone: customer_phone || undefined,
        customer_name:  customer_name  || undefined,
        // Delivery arrival preference & pickup extras
        knock_bell:          isDelivery ? (knock_bell !== undefined ? knock_bell : true) : undefined,
        pickup_extra_items:  isPickup   ? (pickup_extra_items || undefined) : undefined,
        // Kitchen preferences — carried for every order type
        spiceness:           spiceness ?? undefined,
        special_instructions: special_instructions || undefined,
      };

      const res      = await ordersAPI.create(payload);
      const newOrder = normalizeOrder(res.data);
      newOrder.items = cart;
      newOrder.isNew = true;
      setOrders(prev => [newOrder, ...prev]);
      setCustomerNotification({
        orderId:   newOrder.id,
        items:     cart,
        total:     newOrder.total,
        table,
        waiter,
        timestamp: newOrder.timestamp,
      });
      ingredientsAPI.getAll().then(r => setIngredients(r.data.map(normalizeIngredient))).catch(() => {});
      return { success: true, orderId: newOrder.id };
    } catch (err) {
      return { error: err.message };
    }
  };

  const updateOrderStatus = async (orderId, status, extra = null) => {
    try {
      const res = await ordersAPI.updateStatus(orderId, status, extra);
      // Use the full API response to update state — this carries served_by, delivery, etc.
      const updated = res?.data ? normalizeOrder(res.data) : null;
      setOrders(prev => prev.map(o => {
        if (o.id !== orderId) return o;
        if (updated) {
          // Merge: keep existing items/delivery (backend response may not have them)
          return {
            ...o,
            ...updated,
            items:    updated.items?.length ? updated.items : o.items,
            delivery: updated.delivery || o.delivery,
            isNew:    false,
          };
        }
        return { ...o, status, isNew: false };
      }));
      // Callers with a confirm step need to know whether it stuck.
      return updated || true;
    } catch (err) {
      console.error('updateOrderStatus error:', err.message);
      return null;
    }
  };

  // Waiters generate the guest's bill on WhatsApp after serving — the response
  // stamps bill_sent_at so the ticket flips from "Generate Bill" to "Bill Paid".
  const generateOrderBill = async (orderId) => {
    try {
      const res = await ordersAPI.generateBill(orderId);
      const updated = res?.data ? normalizeOrder(res.data) : null;
      if (updated) {
        setOrders(prev => prev.map(o => {
          if (o.id !== orderId) return o;
          return {
            ...o,
            ...updated,
            items: updated.items?.length ? updated.items : o.items,
          };
        }));
      }
      const delivery = res?.data?.delivery;
      const sent = delivery ? Boolean(delivery.sent) : true;
      return {
        ok: sent,
        sent,
        message: res?.message || (sent ? 'Bill sent on WhatsApp' : 'Bill generated, but WhatsApp delivery failed'),
        delivery: delivery || null,
      };
    } catch (err) {
      return { ok: false, sent: false, message: err.message || 'Could not generate bill' };
    }
  };

  const acknowledgeOrder = (orderId) => {
    setOrders(prev => prev.map(o => o.id === orderId ? { ...o, isNew: false } : o));
  };

  // Chef prep-time nudge (−10/+10) — flip the number optimistically, then confirm
  const updateOrderEstimate = async (orderId, delta) => {
    const clamp = (v) => Math.min(240, Math.max(5, v));
    setOrders(prev => prev.map(o =>
      (o.id === orderId || o._id === orderId)
        ? { ...o, estimated_cooking_minutes: clamp((o.estimated_cooking_minutes || 20) + delta) }
        : o
    ));
    try {
      const res = await ordersAPI.setEstimate(orderId, { delta });
      const eta = res?.data?.estimated_cooking_minutes;
      if (eta == null) return;
      setOrders(prev => prev.map(o =>
        (o.id === orderId || o._id === orderId) ? { ...o, estimated_cooking_minutes: eta } : o
      ));
    } catch (err) {
      console.error('updateOrderEstimate error:', err.message);
      loadOrders(); // roll back to the server's truth
    }
  };

  const deleteOrder = async (orderId) => {
    try {
      await ordersAPI.delete(orderId);
      setOrders(prev => prev.filter(o => o.id !== orderId));
    } catch (err) { console.error('deleteOrder error:', err.message); }
  };

  const updateMenuStock = async (itemId, stock) => {
    try {
      await menuAPI.updateStock(itemId, stock);
      setMenu(prev => prev.map(m => m.id === itemId ? { ...m, stock } : m));
    } catch (err) { console.error('updateMenuStock error:', err.message); }
  };

  const toggleMenuAvailability = async (itemId) => {
    try {
      const res = await menuAPI.toggleAvailability(itemId);
      setMenu(prev => prev.map(m => m.id === itemId ? { ...m, available: res.data.is_available, is_available: res.data.is_available } : m));
    } catch (err) { console.error('toggleMenuAvailability error:', err.message); }
  };

  const updateIngredientStock = async (ingredientId, amount) => {
    try {
      await ingredientsAPI.updateStock(ingredientId, amount);
      setIngredients(prev => prev.map(ing => ing.id === ingredientId ? { ...ing, stock: amount } : ing));
    } catch (err) { console.error('updateIngredientStock error:', err.message); }
  };

  const importIngredientsCSV = (data) => setIngredients(data);
  const exportIngredientsCSV = () => ingredients;

  const getFinancialMetrics = async () => {
    try {
      const res = await ordersAPI.financials();
      return {
        revenue:      res.data.revenue,
        costOfGoods:  res.data.costOfGoods,
        profit:       res.data.profit,
        profitMargin: res.data.profitMargin,
      };
    } catch {
      const revenue = orders.filter(o => o.status === 'paid').reduce((s, o) => s + o.total, 0);
      return { revenue, costOfGoods: 0, profit: revenue, profitMargin: 100 };
    }
  };

  const getReorderForecast = () =>
    ingredients.map(ing => ({
      ...ing,
      needsReorder:      ing.stock < ing.minStock,
      avgDailyUsage:     5,
      projectedRunDays:  ing.stock / 5,
      daysUntilReorder:  (ing.stock / 5) - (ing.reorderLeadDays || 3),
      daysRemaining:     ing.stock / 5,
    }));

  return (
    <OrderContext.Provider value={{
      orders, ingredients, menu, coupons,
      availableCoupons, usedCoupons, customerNotification,
      createOrder, updateOrderStatus, generateOrderBill, acknowledgeOrder, deleteOrder, updateOrderEstimate,
      deleteUsedCoupons, applyCoupon, dismissCustomerNotification,
      updateMenuStock, toggleMenuAvailability, updateIngredientStock,
      importIngredientsCSV, exportIngredientsCSV,
      getFinancialMetrics, getReorderForecast,
      loadOrders,
    }}>
      {children}
    </OrderContext.Provider>
  );
};