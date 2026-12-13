// End-to-end smoke test for the converted (Prisma) domains.
//
// Asserts the two things that matter after a migration:
//   1. every collection response still carries `_id`
//   2. auth (register / login / me) works against Postgres
//
// Usage: node scripts/smoke.js   (server must be running on PORT, default 5000)

const BASE = process.env.SMOKE_BASE_URL || `http://localhost:${process.env.PORT || 5000}`;
const prisma = require('../config/prisma');

let passed = 0;
let failed = 0;

const check = (name, condition, detail = '') => {
  if (condition) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}${detail ? ` -> ${detail}` : ''}`);
  }
};

const req = async (method, path, { token, body } = {}) => {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  let json = null;
  try { json = await res.json(); } catch { /* non-JSON */ }
  return { status: res.status, json };
};

const everyHasId = (rows) => Array.isArray(rows) && rows.length > 0 && rows.every(r => r && typeof r._id === 'string');

(async () => {
  const email = `smoke.${Date.now()}@biryanibox.test`;
  const password = 'SmokeTest123!';
  let createdId = null;
  const createdOrders = [];
  let createdIngredientId = null;
  let createdChefId = null;
  const createdFeedbackIds = [];
  const createdReviewIds = [];
  // High-water mark for notifications, so cleanup can delete what this run sent.
  let notifWatermark = new Date(0);
  // Phase 6.3 Batch A ids, so cleanup removes exactly what this run created.
  let aTableId = null;
  let aReservationId = null;
  let aCateringId = null;
  // Phase 6.3 Batch B ids.
  let bChefId = null;
  let bStationId = null;
  let bAssignmentId = null;
  let bShiftId = null;
  let bGiftCardId = null;
  // Phase 6.3 Batch C ids + the pricing config this run mutates.
  let cLeaveId = null;
  let cAnnouncementId = null;
  let cContactId = null;
  let cBudgetId = null;
  let cWasteIds = [];
  let cPriceId = null;
  let cPriceOrig = null;

  try {
    console.log(`\nTarget: ${BASE}\n`);

    // Everything the run notifies lands in real staff feeds (chefs, owner,
    // manager, table-less waiters, riders). Mark the high-water mark so the
    // cleanup can delete exactly the rows this run created.
    const notifStart = await prisma.notification.aggregate({ _max: { created_at: true } });
    notifWatermark = notifStart._max.created_at || new Date(0);

    // ── health ───────────────────────────────────────────────────────────────
    console.log('Health');
    const health = await req('GET', '/');
    check('GET / returns ok', health.status === 200 && health.json?.status === 'ok', `status=${health.status}`);

    // ── menu (Prisma read path, public) ──────────────────────────────────────
    console.log('\nMenu (public)');
    const menu = await req('GET', '/api/menu');
    check('GET /api/menu succeeds', menu.status === 200 && menu.json?.success === true, `status=${menu.status}`);
    check('menu returns rows', Array.isArray(menu.json?.data) && menu.json.data.length > 0, `count=${menu.json?.count}`);
    check('every menu row has _id', everyHasId(menu.json?.data));
    check('menu rows have no __v', !menu.json?.data?.some(r => '__v' in r));

    const search = await req('GET', '/api/menu?search=Biryani');
    check('GET /api/menu?search= returns matches', search.json?.success === true && search.json?.count > 0, `count=${search.json?.count}`);

    const firstId = menu.json?.data?.[0]?._id;
    const one = await req('GET', `/api/menu/${firstId}`);
    check('GET /api/menu/:id by _id works', one.status === 200 && one.json?.data?._id === firstId, `status=${one.status}`);

    const missing = await req('GET', '/api/menu/does-not-exist');
    check('unknown menu id -> 404', missing.status === 404, `status=${missing.status}`);

    // ── register ─────────────────────────────────────────────────────────────
    console.log('\nAuth: register');
    const register = await req('POST', '/api/auth/register', {
      body: { name: 'Smoke Test', email, password, role: 'customer' },
    });
    check('POST /api/auth/register -> 201', register.status === 201, `status=${register.status} ${register.json?.message || ''}`);
    check('register returns a token', typeof register.json?.token === 'string');
    check('register user has id', typeof register.json?.user?.id === 'string');
    check('register splits name into first_name', register.json?.user?.first_name === 'Smoke', `first_name=${register.json?.user?.first_name}`);
    createdId = register.json?.user?.id || null;

    const dup = await req('POST', '/api/auth/register', { body: { name: 'Dup', email, password } });
    check('duplicate email -> 409', dup.status === 409, `status=${dup.status}`);

    // ── login ────────────────────────────────────────────────────────────────
    console.log('\nAuth: login');
    const login = await req('POST', '/api/auth/login', { body: { email, password } });
    check('POST /api/auth/login -> 200', login.status === 200, `status=${login.status} ${login.json?.message || ''}`);
    check('login returns a token', typeof login.json?.token === 'string');

    const token = login.json?.token;
    const badLogin = await req('POST', '/api/auth/login', { body: { email, password: 'wrong-password' } });
    check('wrong password -> 401', badLogin.status === 401, `status=${badLogin.status}`);

    // ── protected reads ──────────────────────────────────────────────────────
    console.log('\nAuth: protected routes');
    const me = await req('GET', '/api/auth/me', { token });
    check('GET /api/auth/me -> 200', me.status === 200, `status=${me.status}`);
    check('/me returns _id', typeof me.json?.data?._id === 'string');
    check('/me _id matches login id', me.json?.data?._id === login.json?.user?.id, `${me.json?.data?._id} vs ${login.json?.user?.id}`);
    check('/me hides password_hash', me.json?.data && !('password_hash' in me.json.data));
    check('/me hides reset_token', me.json?.data && !('reset_token' in me.json.data));

    const usersMe = await req('GET', '/api/users/me', { token });
    check('GET /api/users/me -> 200', usersMe.status === 200, `status=${usersMe.status}`);
    check('/users/me returns _id', typeof usersMe.json?.data?._id === 'string');
    check('/users/me hides password_hash', usersMe.json?.data && !('password_hash' in usersMe.json.data));

    const refresh = await req('POST', '/api/auth/refresh', { token });
    check('POST /api/auth/refresh -> 200', refresh.status === 200 && typeof refresh.json?.token === 'string', `status=${refresh.status}`);

    const noToken = await req('GET', '/api/auth/me');
    check('missing token -> 401', noToken.status === 401, `status=${noToken.status}`);

    const badToken = await req('GET', '/api/auth/me', { token: 'not-a-real-token' });
    check('bad token -> 401', badToken.status === 401, `status=${badToken.status}`);

    // ── migrated data integrity ──────────────────────────────────────────────
    console.log('\nMigrated data');
    const dbUsers = await prisma.user.count();
    const dbMenu = await prisma.menuItem.count();
    // The Prisma seed (Phase 6.5) creates 16 demo accounts; the migrated Mongo
    // dataset had 24. Smoke registers one extra user, so 16 is the new floor.
    check('users table populated', dbUsers >= 16, `count=${dbUsers}`);
    check('menu_items table populated', dbMenu >= 59, `count=${dbMenu}`);

    const legacyRoles = await prisma.user.groupBy({ by: ['role'], _count: { _all: true } });
    const roleNames = legacyRoles.map(r => r.role).sort();
    check('legacy waiter/delivery roles preserved', roleNames.includes('waiter') && roleNames.includes('delivery'), roleNames.join(','));

    // ── cart (Phase 4) ───────────────────────────────────────────────────────
    console.log('\nCart');
    const cartEmpty = await req('GET', '/api/cart', { token });
    check('GET /api/cart -> 200', cartEmpty.status === 200, `status=${cartEmpty.status}`);

    const addToCart = await req('POST', '/api/cart/items', { token, body: { menu_item_id: firstId, quantity: 2 } });
    check('POST /api/cart/items -> 201', addToCart.status === 201, `status=${addToCart.status} ${addToCart.json?.message || ''}`);
    check('cart item has _id', typeof addToCart.json?.data?._id === 'string');

    const cart = await req('GET', '/api/cart', { token });
    check('cart lists the added item', cart.json?.data?.length === 1, `count=${cart.json?.data?.length}`);
    check('cart populates menu_item_id with _id', cart.json?.data?.[0]?.menu_item_id?._id === firstId, JSON.stringify(cart.json?.data?.[0]?.menu_item_id)?.slice(0, 80));
    check('cart menu_item_id carries name+price', typeof cart.json?.data?.[0]?.menu_item_id?.name === 'string' && typeof cart.json?.data?.[0]?.menu_item_id?.price === 'number');
    check('cart computes a total', typeof cart.json?.total === 'number' && cart.json.total > 0, `total=${cart.json?.total}`);

    const setQty = await req('PUT', `/api/cart/items/${firstId}`, { token, body: { quantity: 3 } });
    check('PUT /api/cart/items/:id -> 200', setQty.status === 200 && setQty.json?.data?.quantity === 3, `status=${setQty.status} qty=${setQty.json?.data?.quantity}`);

    const dupAdd = await req('POST', '/api/cart/items', { token, body: { menu_item_id: firstId, quantity: 1 } });
    check('re-adding increments instead of duplicating', dupAdd.status === 200 && dupAdd.json?.data?.quantity === 4, `status=${dupAdd.status} qty=${dupAdd.json?.data?.quantity}`);

    // ── addresses (Phase 4) ──────────────────────────────────────────────────
    console.log('\nAddresses');
    const addr = await req('POST', '/api/addresses', {
      token,
      body: { label: 'Home', street: '1 Test St', city: 'Chennai', state: 'TN', pincode: '600001', is_default: true },
    });
    check('POST /api/addresses -> 201', addr.status === 201, `status=${addr.status} ${addr.json?.message || ''}`);
    check('address has _id', typeof addr.json?.data?._id === 'string');
    check('address_line is built from structured fields', addr.json?.data?.address_line === '1 Test St, Chennai, TN, 600001', `address_line=${addr.json?.data?.address_line}`);

    const addrId = addr.json?.data?._id;
    const addrList = await req('GET', '/api/addresses', { token });
    check('GET /api/addresses lists it', addrList.status === 200 && addrList.json?.data?.length === 1, `count=${addrList.json?.data?.length}`);

    const addrDel = await req('DELETE', `/api/addresses/${addrId}`, { token });
    check('DELETE /api/addresses/:id -> 200', addrDel.status === 200, `status=${addrDel.status}`);

    // ── orders (Phase 4) ─────────────────────────────────────────────────────
    console.log('\nOrders');
    const orderList = await req('GET', '/api/orders', { token });
    check('GET /api/orders -> 200', orderList.status === 200 && orderList.json?.success === true, `status=${orderList.status}`);
    check('orders rows all carry _id', Array.isArray(orderList.json?.data) && orderList.json.data.every(o => typeof o._id === 'string'));
    check('orders rows have no __v', !orderList.json?.data?.some(o => '__v' in o));

    check('orders table populated', (await prisma.order.count()) >= 21, `count=${await prisma.order.count()}`);
    check('order_items table populated', (await prisma.orderItem.count()) >= 39, `count=${await prisma.orderItem.count()}`);

    // A migrated order must still resolve its line items and populated customer.
    const sampleOrder = await prisma.order.findFirst({ where: { customer_id: { not: null } }, orderBy: { created_at: 'asc' } });
    if (sampleOrder) {
      const sampleItems = await prisma.orderItem.count({ where: { order_id: sampleOrder.id } });
      check('migrated order keeps its line items', sampleItems > 0, `order=${sampleOrder.order_number} items=${sampleItems}`);
      const detailed = await req('GET', `/api/orders/${sampleOrder.id}`, { token });
      check('GET /api/orders/:id -> 200 with _id', detailed.status === 200 && detailed.json?.data?._id === sampleOrder.id, `status=${detailed.status}`);
    }

    const cleared = await req('DELETE', '/api/cart', { token });
    check('DELETE /api/cart -> 200', cleared.status === 200, `status=${cleared.status}`);

    const emptyValidate = await req('POST', '/api/checkout/validate', { token });
    check('checkout/validate rejects empty cart', emptyValidate.status === 400 && /empty/i.test(emptyValidate.json?.message || ''), `status=${emptyValidate.status} ${emptyValidate.json?.message || ''}`);

    // ── checkout (Phase 4: Prisma $transaction) ──────────────────────────────
    console.log('\nCheckout');
    await req('POST', '/api/cart/items', { token, body: { menu_item_id: firstId, quantity: 2 } });

    const ordersBefore = await prisma.order.count({ where: { customer_id: createdId } });
    const pointsBefore = await prisma.user.findUnique({ where: { id: createdId }, select: { loyalty_points: true } });

    const placed = await req('POST', '/api/checkout', { token, body: { order_type: 'dine-in', payment_method: 'cash' } });
    check('POST /api/checkout -> 201', placed.status === 201, `status=${placed.status} ${placed.json?.message || ''}`);
    const placedOrder = placed.json?.data?.order;
    check('checkout returns an order with _id', typeof placedOrder?._id === 'string');
    check('checkout assigns an order_number', /^BOX-\d+$/.test(placedOrder?.order_number || ''), `order_number=${placedOrder?.order_number}`);
    check('checkout computes subtotal and total', placedOrder?.subtotal > 0 && placedOrder?.total > 0, `subtotal=${placedOrder?.subtotal} total=${placedOrder?.total}`);
    if (placedOrder?._id) createdOrders.push(placedOrder._id);

    const placedItems = await prisma.orderItem.count({ where: { order_id: placedOrder?._id } });
    check('order items written in the same transaction', placedItems === 1, `items=${placedItems}`);

    const cartAfter = await req('GET', '/api/cart', { token });
    check('checkout clears the cart', cartAfter.json?.data?.length === 0, `count=${cartAfter.json?.data?.length}`);

    const pointsAfter = await prisma.user.findUnique({ where: { id: createdId }, select: { loyalty_points: true } });
    check('checkout awards loyalty points', pointsAfter.loyalty_points > pointsBefore.loyalty_points, `${pointsBefore.loyalty_points} -> ${pointsAfter.loyalty_points}`);

    const invoice = await req('GET', `/api/checkout/invoice/${placedOrder?._id}`, { token });
    check('GET /api/checkout/invoice/:id -> 200', invoice.status === 200 && /^INV-/.test(invoice.json?.data?.invoice_number || ''), `status=${invoice.status}`);
    check('invoice items carry _id', (invoice.json?.data?.items || []).every(i => typeof i._id === 'string'));

    // ── concurrency: two simultaneous checkouts on one cart ──────────────────
    // The transaction claims the cart by deleting it first, so exactly one
    // request can win and the loser sees 409 instead of minting a second order.
    await req('POST', '/api/cart/items', { token, body: { menu_item_id: firstId, quantity: 1 } });
    const [raceA, raceB] = await Promise.all([
      req('POST', '/api/checkout', { token, body: { order_type: 'dine-in', payment_method: 'cash' } }),
      req('POST', '/api/checkout', { token, body: { order_type: 'dine-in', payment_method: 'cash' } }),
    ]);
    const raceStatuses = [raceA.status, raceB.status].sort((a, b) => a - b);
    check('concurrent checkout: exactly one wins', raceStatuses[0] === 201 && raceStatuses[1] === 409, `statuses=${raceStatuses.join(',')}`);
    for (const r of [raceA, raceB]) {
      const id = r.json?.data?.order?._id;
      if (id) createdOrders.push(id);
    }
    const ordersAfter = await prisma.order.count({ where: { customer_id: createdId } });
    check('concurrent checkout creates one order, not two', ordersAfter === ordersBefore + 2, `before=${ordersBefore} after=${ordersAfter}`);

    // ── Phase 5a: ingredients / recipes / deliveries / dashboard ─────────────
    // These routes are role-gated. protect() re-reads the role from Postgres on
    // every request, so promoting this throwaway account is enough — the token
    // issued at login stays valid and no second login is needed.
    await prisma.user.update({ where: { id: createdId }, data: { role: 'owner' } });

    console.log('\nIngredients (Phase 5a)');
    const ingCreate = await req('POST', '/api/ingredients', {
      token,
      body: { name: `Smoke Spice ${Date.now()}`, unit: 'kg', stock: 10, min_stock: 5, unit_cost: 2.5, category: 'spice' },
    });
    check('POST /api/ingredients -> 201', ingCreate.status === 201, `status=${ingCreate.status} ${ingCreate.json?.message || ''}`);
    const ingId = ingCreate.json?.data?._id;
    check('ingredient has _id', typeof ingId === 'string');
    createdIngredientId = ingId || null;
    check('ingredient keeps the numeric stock', ingCreate.json?.data?.stock === 10, `stock=${ingCreate.json?.data?.stock}`);

    const ingList = await req('GET', '/api/ingredients', { token });
    check('GET /api/ingredients -> 200', ingList.status === 200 && ingList.json?.count > 0, `status=${ingList.status} count=${ingList.json?.count}`);
    check('ingredients rows all carry _id', everyHasId(ingList.json?.data));
    check('ingredients list includes the new row', (ingList.json?.data || []).some(i => i._id === ingId));

    const ingGet = await req('GET', `/api/ingredients/${ingId}`, { token });
    check('GET /api/ingredients/:id -> 200', ingGet.status === 200 && ingGet.json?.data?._id === ingId, `status=${ingGet.status}`);

    const ingMissing = await req('GET', '/api/ingredients/does-not-exist', { token });
    check('unknown ingredient -> 404 (P2025 mapped)', ingMissing.status === 404, `status=${ingMissing.status}`);

    const ingPatch = await req('PATCH', `/api/ingredients/${ingId}/stock`, { token, body: { stock: 3 } });
    check('PATCH /api/ingredients/:id/stock -> 200', ingPatch.status === 200 && ingPatch.json?.data?.stock === 3, `status=${ingPatch.status} stock=${ingPatch.json?.data?.stock}`);

    const forecast = await req('GET', '/api/ingredients/reorder-forecast', { token });
    const forecastRow = (forecast.json?.data || []).find(i => i._id === ingId);
    check('reorder-forecast flags stock below min_stock', forecastRow?.needsReorder === true, JSON.stringify(forecastRow)?.slice(0, 90));

    // reorder_lead_days never existed on the model; the whitelist must drop it
    // rather than let Prisma reject the unknown key.
    const ingPut = await req('PUT', `/api/ingredients/${ingId}`, { token, body: { stock: 20, reorder_lead_days: 5 } });
    check('PUT /api/ingredients/:id -> 200', ingPut.status === 200 && ingPut.json?.data?.stock === 20, `status=${ingPut.status} stock=${ingPut.json?.data?.stock}`);
    check('PUT drops unknown fields instead of throwing', !('reorder_lead_days' in (ingPut.json?.data || {})));

    console.log('\nRecipes (Phase 5a)');
    const recipePost = await req('POST', `/api/recipes/${firstId}`, { token, body: { ingredients: [{ ingredient_id: ingId, qty_per_serving: 0.25 }] } });
    check('POST /api/recipes/:menuItemId -> 201', recipePost.status === 201, `status=${recipePost.status} ${recipePost.json?.message || ''}`);
    check('recipe folds ingredient_id into an object', recipePost.json?.data?.[0]?.ingredient_id?._id === ingId, JSON.stringify(recipePost.json?.data?.[0]?.ingredient_id)?.slice(0, 80));
    check('recipe folds menu_item_id into an object', recipePost.json?.data?.[0]?.menu_item_id?._id === firstId, JSON.stringify(recipePost.json?.data?.[0]?.menu_item_id)?.slice(0, 80));
    check('recipe row carries _id', typeof recipePost.json?.data?.[0]?._id === 'string');

    const recipePut = await req('PUT', `/api/recipes/${firstId}`, { token, body: { ingredients: [{ ingredient_id: ingId, qty_per_serving: 0.5 }] } });
    check('PUT /api/recipes/:menuItemId replaces atomically', recipePut.status === 200 && recipePut.json?.data?.length === 1 && recipePut.json.data[0].qty_per_serving === 0.5, `status=${recipePut.status} len=${recipePut.json?.data?.length} qty=${recipePut.json?.data?.[0]?.qty_per_serving}`);

    const recipeGet = await req('GET', `/api/recipes/${firstId}`, { token });
    check('GET /api/recipes/:menuItemId -> 200', recipeGet.status === 200 && recipeGet.json?.data?.length === 1, `status=${recipeGet.status} len=${recipeGet.json?.data?.length}`);

    const recipeDel = await req('DELETE', `/api/recipes/${firstId}`, { token });
    check('DELETE /api/recipes/:menuItemId -> 200', recipeDel.status === 200, `status=${recipeDel.status}`);
    const recipeAfter = await req('GET', `/api/recipes/${firstId}`, { token });
    check('recipe rows are gone after delete', recipeAfter.json?.data?.length === 0, `len=${recipeAfter.json?.data?.length}`);

    const ingDel = await req('DELETE', `/api/ingredients/${ingId}`, { token });
    check('DELETE /api/ingredients/:id -> 200', ingDel.status === 200, `status=${ingDel.status}`);
    createdIngredientId = null;
    const ingGone = await req('GET', `/api/ingredients/${ingId}`, { token });
    check('deleted ingredient -> 404', ingGone.status === 404, `status=${ingGone.status}`);

    console.log('\nDeliveries (Phase 5a)');
    const deliveryCreate = await req('POST', '/api/deliveries', {
      token,
      body: { order_id: placedOrder?._id, delivery_address: '1 Test St, Chennai', customer_name: 'Smoke Test', customer_id: createdId, delivery_fee: 40 },
    });
    check('POST /api/deliveries -> 201', deliveryCreate.status === 201, `status=${deliveryCreate.status} ${deliveryCreate.json?.message || ''}`);
    const deliveryId = deliveryCreate.json?.data?._id;
    check('delivery has _id', typeof deliveryId === 'string');

    const deliveryDup = await req('POST', '/api/deliveries', { token, body: { order_id: placedOrder?._id, delivery_address: '1 Test St, Chennai' } });
    check('second delivery for the same order -> 409 (P2002 mapped)', deliveryDup.status === 409, `status=${deliveryDup.status}`);

    const deliveryGet = await req('GET', `/api/deliveries/${deliveryId}`, { token });
    check('GET /api/deliveries/:id -> 200', deliveryGet.status === 200 && deliveryGet.json?.data?._id === deliveryId, `status=${deliveryGet.status}`);
    check('delivery folds order_id into the order', deliveryGet.json?.data?.order_id?._id === placedOrder?._id, JSON.stringify(deliveryGet.json?.data?.order_id)?.slice(0, 80));

    const dispatchEarly = await req('PATCH', `/api/deliveries/${deliveryId}/dispatch`, { token });
    check('dispatch before a rider accepts -> 400', dispatchEarly.status === 400, `status=${dispatchEarly.status} ${dispatchEarly.json?.message || ''}`);

    const deliveryList = await req('GET', '/api/deliveries', { token });
    check('GET /api/deliveries -> 200', deliveryList.status === 200 && deliveryList.json?.success === true, `status=${deliveryList.status}`);
    check('delivery rows all carry _id', everyHasId(deliveryList.json?.data));
    check('deliveries list includes the new row', (deliveryList.json?.data || []).some(d => d._id === deliveryId));

    const deliveryStats = await req('GET', '/api/deliveries/stats', { token });
    check('GET /api/deliveries/stats -> 200', deliveryStats.status === 200 && typeof deliveryStats.json?.data?.total_deliveries === 'number', `status=${deliveryStats.status}`);

    console.log('\nDashboard (Phase 5a: raw SQL reports)');
    const hub = await req('GET', '/api/dashboard/command-hub?period=all', { token });
    const hubData = hub.json?.data;
    check('GET /api/dashboard/command-hub -> 200', hub.status === 200 && hub.json?.success === true, `status=${hub.status} ${hub.json?.message || ''}`);
    check('command-hub reports numeric revenue', typeof hubData?.revenue === 'number' && typeof hubData?.avg_order_value === 'number');
    check('command-hub returns a revenue chart array', Array.isArray(hubData?.revenue_chart));
    check('revenue chart points keep the _id shape', (hubData?.revenue_chart || []).every(p => p && typeof p._id === 'object' && typeof p.revenue === 'number' && typeof p.orders === 'number'));
    check('command-hub returns a numeric status pipeline', ['pending', 'pending_confirmation', 'start_cooking', 'completed_cooking', 'served', 'paid', 'cancelled', 'dispatched', 'delivered'].every(k => typeof hubData?.pipeline?.[k] === 'number'), JSON.stringify(hubData?.pipeline));
    check('command-hub returns top dishes', (hubData?.top_dishes_all || []).every(d => typeof d.total_qty === 'number' && typeof d.total_revenue === 'number'));
    check('command-hub reports a cancelled count', typeof hubData?.cancelled_count === 'number');

    // The split-brain check: the dashboard must see the orders this run created
    // through the Prisma checkout, not only the rows the ETL copied from Mongo.
    // A dashboard still reading Mongo would report the pre-run total.
    const dbOrderCount = await prisma.order.count();
    check('dashboard counts every order in Postgres', hubData?.total_all_orders === dbOrderCount, `dashboard=${hubData?.total_all_orders} db=${dbOrderCount}`);
    check('dashboard pipeline accounts for this run\'s pending orders', hubData?.pipeline?.pending >= 2, `pending=${hubData?.pipeline?.pending}`);

    const hubDay = await req('GET', '/api/dashboard/command-hub?period=day', { token });
    check('command-hub?period=day buckets by hour', (hubDay.json?.data?.revenue_chart || []).every(p => typeof p._id?.hour === 'number'), JSON.stringify(hubDay.json?.data?.revenue_chart?.[0]));

    const calDay = new Date().toISOString().slice(0, 10);
    const cal = await req('GET', `/api/dashboard/command-hub?period=all&calendar_date=${calDay}`, { token });
    check('command-hub calendar lists today\'s orders', (cal.json?.data?.calendar_orders || []).length >= 1, `len=${cal.json?.data?.calendar_orders?.length}`);
    check('calendar orders keep the _id alias', (cal.json?.data?.calendar_orders || []).every(o => typeof o._id === 'string'));

    const overview = await req('GET', '/api/dashboard/overview', { token });
    check('GET /api/dashboard/overview -> 200', overview.status === 200 && typeof overview.json?.data?.total_orders === 'number', `status=${overview.status}`);
    check('overview total_orders matches Postgres', overview.json?.data?.total_orders === dbOrderCount, `${overview.json?.data?.total_orders} vs ${dbOrderCount}`);
    check('overview counts customers', typeof overview.json?.data?.total_customers === 'number');

    const fin = await req('GET', '/api/dashboard/financials', { token });
    check('GET /api/dashboard/financials -> 200', fin.status === 200, `status=${fin.status} ${fin.json?.message || ''}`);
    check('financials returns revenue, cost and profit', typeof fin.json?.data?.revenue === 'number' && typeof fin.json?.data?.cost_of_goods === 'number' && typeof fin.json?.data?.gross_profit === 'number', JSON.stringify(fin.json?.data));
    check('financials counts the paid orders it summed', typeof fin.json?.data?.total_paid_orders === 'number');

    const revDaily = await req('GET', '/api/dashboard/revenue?period=daily', { token });
    check('GET /api/dashboard/revenue?period=daily -> 200', revDaily.status === 200 && Array.isArray(revDaily.json?.data), `status=${revDaily.status}`);
    check('revenue points keep the _id shape', (revDaily.json?.data || []).every(p => typeof p._id?.year === 'number' && typeof p.revenue === 'number'));

    const topItems = await req('GET', '/api/dashboard/top-items', { token });
    check('GET /api/dashboard/top-items -> 200', topItems.status === 200 && Array.isArray(topItems.json?.data), `status=${topItems.status}`);

    const staff = await req('GET', '/api/dashboard/staff-performance', { token });
    check('GET /api/dashboard/staff-performance -> 200', staff.status === 200 && Array.isArray(staff.json?.data?.waiters) && Array.isArray(staff.json?.data?.drivers), `status=${staff.status}`);

    const alerts = await req('GET', '/api/dashboard/inventory-alerts', { token });
    check('GET /api/dashboard/inventory-alerts -> 200', alerts.status === 200 && typeof alerts.json?.data?.total_alerts === 'number', `status=${alerts.status}`);
    check('inventory-alerts compares stock against min_stock', (alerts.json?.data?.low_menu_items || []).every(m => m.stock <= m.min_stock) && (alerts.json?.data?.low_ingredients || []).every(i => i.stock <= i.min_stock));

    // ── Phase 5b: feedback / reviews / notifications ──────────────────────────
    // These three domains moved off Mongoose last. Each block writes through the
    // API and then reads the row back from Postgres directly, so a route that
    // silently still used the Mongo collection would fail here.
    console.log('\nFeedback (Phase 5b)');

    const fbEmail = `Smoke.Feedback.${Date.now()}@BiryaniBox.Test`;
    const fbCreate = await req('POST', '/api/feedback', {
      body: {
        customer_name: 'Smoke Tester',
        customer_email: fbEmail,
        rating: 5,
        message: 'Smoke feedback — safe to delete',
        suggestion: 'Keep the biryani warm',
        category: 'Food Quality',
      },
    });
    check('POST /api/feedback -> 201', fbCreate.status === 201, `status=${fbCreate.status} ${fbCreate.json?.message || ''}`);
    const fbId = fbCreate.json?.data?._id;
    check('feedback has _id', typeof fbId === 'string');
    if (fbId) createdFeedbackIds.push(fbId);
    check('feedback category normalised to food', fbCreate.json?.data?.category === 'food', String(fbCreate.json?.data?.category));
    check('feedback email stored lowercased', fbCreate.json?.data?.customer_email === fbEmail.toLowerCase(), String(fbCreate.json?.data?.customer_email));

    const fbRow = fbId
      ? await prisma.feedback.findUnique({ where: { id: fbId }, select: { rating: true, category: true } })
      : null;
    check('feedback row landed in Postgres', fbRow?.rating === 5 && fbRow?.category === 'food', JSON.stringify(fbRow));

    // A customer_id left over from the Mongo era would violate the foreign key
    // where Mongoose accepted any ObjectId.
    const fbStale = await req('POST', '/api/feedback', {
      body: {
        customer_id: 'aaaaaaaaaaaaaaaaaaaaaaaa',
        customer_email: `smoke.stale.${Date.now()}@biryanibox.test`,
        rating: 3,
      },
    });
    check('feedback with an unknown customer_id still saves', fbStale.status === 201, `status=${fbStale.status} ${fbStale.json?.message || ''}`);
    if (fbStale.json?.data?._id) createdFeedbackIds.push(fbStale.json.data._id);
    check('unknown customer_id is dropped, not stored', fbStale.json?.data?.customer_id === null, JSON.stringify(fbStale.json?.data?.customer_id));

    const fbNoRating = await req('POST', '/api/feedback', { body: { customer_email: 'x@y.test' } });
    check('feedback without a rating -> 400', fbNoRating.status === 400, `status=${fbNoRating.status}`);

    const fbList = await req('GET', '/api/feedback', { token });
    check('GET /api/feedback -> 200 as owner', fbList.status === 200 && Array.isArray(fbList.json?.data), `status=${fbList.status}`);
    check('feedback rows all carry _id', everyHasId(fbList.json?.data) || fbList.json?.data?.length === 0);
    const fbListed = (fbList.json?.data || []).find(f => f._id === fbId);
    check('owner view carries the _role_* fields',
      fbListed?._role_label === 'Owner Reply' && fbListed?._role_is_read === false,
      JSON.stringify({ label: fbListed?._role_label, read: fbListed?._role_is_read }));

    const fbUnread = await req('GET', '/api/feedback?is_read=false', { token });
    check('GET /api/feedback?is_read=false filters on owner is_read',
      fbUnread.status === 200 && Array.isArray(fbUnread.json?.data) && fbUnread.json.data.every(f => f.is_read === false),
      `status=${fbUnread.status}`);

    const fbRead = await req('PATCH', `/api/feedback/${fbId}/read`, { token });
    check('PATCH /api/feedback/:id/read -> 200', fbRead.status === 200 && fbRead.json?.data?._role_is_read === true, `status=${fbRead.status}`);
    const fbReadRow = fbId ? await prisma.feedback.findUnique({ where: { id: fbId }, select: { is_read: true, read_by: true } }) : null;
    check('read flag persisted in Postgres', fbReadRow?.is_read === true && fbReadRow?.read_by === createdId, JSON.stringify(fbReadRow));

    const fbUnknownRead = await req('PATCH', '/api/feedback/aaaaaaaaaaaaaaaaaaaaaaaa/read', { token });
    check('read on an unknown feedback -> 404', fbUnknownRead.status === 404, `status=${fbUnknownRead.status}`);

    // mark-all-read is a bulk write over real rows too, so the owner-read
    // columns are snapshotted and put back: a smoke run must not change what a
    // manager sees in their feedback queue.
    const fbSnapshot = await prisma.feedback.findMany({
      select: { id: true, is_read: true, read_by: true, read_at: true },
    });
    const fbAllRead = await req('PATCH', '/api/feedback/mark-all-read', { token });
    check('PATCH /api/feedback/mark-all-read -> 200', fbAllRead.status === 200, `status=${fbAllRead.status}`);
    for (const row of fbSnapshot) {
      await prisma.feedback.updateMany({
        where: { id: row.id },
        data: { is_read: row.is_read, read_by: row.read_by, read_at: row.read_at },
      });
    }

    const fbDel = await req('DELETE', `/api/feedback/${fbId}`, { token });
    check('DELETE /api/feedback/:id -> 200', fbDel.status === 200, `status=${fbDel.status}`);
    check('feedback removed from Postgres', (await prisma.feedback.findUnique({ where: { id: fbId }, select: { id: true } })) === null);

    // ── reviews ───────────────────────────────────────────────────────────────
    console.log('\nReviews (Phase 5b)');
    const dishBefore = await prisma.menuItem.findUnique({ where: { id: firstId }, select: { rating: true } });

    const rvCreate = await req('POST', '/api/reviews', {
      token,
      body: { menu_item_id: firstId, rating: 4, review_text: 'Smoke review — safe to delete' },
    });
    check('POST /api/reviews -> 201', rvCreate.status === 201, `status=${rvCreate.status} ${rvCreate.json?.message || ''}`);
    const rvId = rvCreate.json?.data?._id;
    check('review has _id', typeof rvId === 'string');
    if (rvId) createdReviewIds.push(rvId);
    check('review populates menu_item_id with _id+name',
      rvCreate.json?.data?.menu_item_id?._id === firstId && typeof rvCreate.json?.data?.menu_item_id?.name === 'string',
      JSON.stringify(rvCreate.json?.data?.menu_item_id)?.slice(0, 90));
    check('review populates user_id with a name', typeof rvCreate.json?.data?.user_id?.name === 'string');
    check('a non-staff review cannot self-feature', rvCreate.json?.data?.is_featured === false, String(rvCreate.json?.data?.is_featured));

    const rvRow = rvId
      ? await prisma.review.findUnique({ where: { id: rvId }, select: { rating: true, menu_item_id: true } })
      : null;
    check('review row landed in Postgres', rvRow?.rating === 4 && rvRow?.menu_item_id === firstId, JSON.stringify(rvRow));

    const dishAfter = await prisma.menuItem.findUnique({ where: { id: firstId }, select: { rating: true } });
    check('menu item rating recomputed from the new review', dishAfter?.rating === 4, `before=${dishBefore?.rating} after=${dishAfter?.rating}`);

    const rvList = await req('GET', `/api/reviews?menu_item_id=${firstId}`, { token });
    check('GET /api/reviews?menu_item_id -> 200', rvList.status === 200 && Array.isArray(rvList.json?.data), `status=${rvList.status}`);
    check('reviews list includes the new row', (rvList.json?.data || []).some(r => r._id === rvId));
    check('review rows all carry _id', everyHasId(rvList.json?.data));

    const rvBad = await req('POST', '/api/reviews', { token, body: { menu_item_id: firstId, rating: 9 } });
    check('rating outside 1..5 -> 400', rvBad.status === 400, `status=${rvBad.status}`);

    const rvFeature = await req('PATCH', `/api/reviews/${rvId}/featured`, { token });
    check('PATCH /api/reviews/:id/featured toggles',
      rvFeature.status === 200 && rvFeature.json?.data?.is_featured === true,
      `status=${rvFeature.status} featured=${rvFeature.json?.data?.is_featured}`);

    const rvDel = await req('DELETE', `/api/reviews/${rvId}`, { token });
    check('DELETE /api/reviews/:id -> 200', rvDel.status === 200, `status=${rvDel.status}`);
    check('review removed from Postgres', (await prisma.review.findUnique({ where: { id: rvId }, select: { id: true } })) === null);
    // The average is only recomputed on create, so put the dish back as it was.
    await prisma.menuItem.updateMany({ where: { id: firstId }, data: { rating: dishBefore?.rating ?? 0 } });

    // ── notifications ─────────────────────────────────────────────────────────
    console.log('\nNotifications (Phase 5b)');
    const { notify, notifyMany } = require('../utils/notify');
    check('notifyMany([]) is a no-op, not an error', (await notifyMany([]))?.count === 0);
    // Mongoose dropped undeclared keys; Prisma raises "Unknown argument" and used
    // to fail the whole checkout on `order_id`. The helper must keep tolerating them.
    const extraFields = await notifyMany([{
      user_id: createdId, type: 'smoke', title: 'Extra fields', message: 'ignored keys',
      order_id: 'aaaaaaaaaaaaaaaaaaaaaaaa', link: '/nowhere', is_read: true,
    }]);
    check('notifyMany tolerates fields the table does not have', extraFields?.count === 1, `count=${extraFields?.count}`);

    const notif = await notify({ user_id: createdId, type: 'smoke', title: 'Smoke notification', message: 'Safe to delete' });
    const notifList = await req('GET', '/api/notifications', { token });
    check('GET /api/notifications -> 200', notifList.status === 200 && Array.isArray(notifList.json?.data), `status=${notifList.status}`);
    check('notification rows all carry _id', everyHasId(notifList.json?.data) || notifList.json?.data?.length === 0);
    check('new notification is listed', (notifList.json?.data || []).some(n => n._id === notif.id));
    check('unreadCount includes it', notifList.json?.unreadCount >= 1, `unread=${notifList.json?.unreadCount}`);

    const notifRead = await req('PATCH', `/api/notifications/${notif.id}/read`, { token });
    check('PATCH /api/notifications/:id/read -> 200', notifRead.status === 200, `status=${notifRead.status}`);
    const notifRow = await prisma.notification.findUnique({ where: { id: notif.id }, select: { is_read: true } });
    check('read flag persisted in Postgres', notifRow?.is_read === true, JSON.stringify(notifRow));

    const notifDel = await req('DELETE', `/api/notifications/${notif.id}`, { token });
    check('DELETE /api/notifications/:id -> 200', notifDel.status === 200, `status=${notifDel.status}`);
    check('notification removed from Postgres', (await prisma.notification.findUnique({ where: { id: notif.id }, select: { id: true } })) === null);

    // ── Phase 6.3 Batch A: tables / reservations / catering ──────────────────
    // Each block writes through the API and then reads the row back from
    // Postgres, so a route that silently still used the Mongo collection fails.
    console.log('\nTables (Phase 6.3 Batch A)');
    const tableList = await req('GET', '/api/tables');
    check('GET /api/tables -> 200 (public)', tableList.status === 200 && Array.isArray(tableList.json?.data), `status=${tableList.status}`);
    check('table rows all carry _id', everyHasId(tableList.json?.data));
    check('restaurant_tables table populated', (await prisma.restaurantTable.count()) > 0);

    const tableLabel = `Smoke Table ${Date.now()}`;
    const tableCreate = await req('POST', '/api/tables', { token, body: { label: tableLabel, capacity: 6, type: 'outdoor' } });
    check('POST /api/tables -> 201', tableCreate.status === 201, `status=${tableCreate.status} ${tableCreate.json?.message || ''}`);
    aTableId = tableCreate.json?.data?._id || null;
    check('table response carries _id', typeof aTableId === 'string');
    const tableRow = aTableId
      ? await prisma.restaurantTable.findUnique({ where: { id: aTableId }, select: { label: true, capacity: true, status: true } })
      : null;
    check('table row landed in Postgres', tableRow?.label === tableLabel && tableRow?.capacity === 6, JSON.stringify(tableRow));

    const tableStatus = await req('PATCH', `/api/tables/${aTableId}/status`, { token, body: { status: 'occupied' } });
    check('PATCH /api/tables/:id/status -> 200', tableStatus.status === 200 && tableStatus.json?.data?.status === 'occupied', `status=${tableStatus.status}`);
    check('table status persisted in Postgres',
      (await prisma.restaurantTable.findUnique({ where: { id: aTableId }, select: { status: true } }))?.status === 'occupied');

    // A table id that never existed: Mongo's findOneAndUpdate returned null,
    // Prisma throws P2025 — the route must still answer 404, not 500.
    const tableGhost = await req('PATCH', '/api/tables/aaaaaaaaaaaaaaaaaaaaaaaa/status', { token, body: { status: 'occupied' } });
    check('stale table id -> 404 (P2025 mapped)', tableGhost.status === 404, `status=${tableGhost.status}`);

    const tableDel = await req('DELETE', `/api/tables/${aTableId}`, { token });
    check('DELETE /api/tables/:id -> 200', tableDel.status === 200, `status=${tableDel.status}`);
    check('table deactivated in Postgres',
      (await prisma.restaurantTable.findUnique({ where: { id: aTableId }, select: { is_active: true } }))?.is_active === false);

    console.log('\nReservations (Phase 6.3 Batch A)');
    const resvName = `Smoke Reserver ${Date.now()}`;
    const resvCreate = await req('POST', '/api/reservations', {
      body: {
        customer_name: resvName,
        email: `resv.${Date.now()}@biryanibox.test`,
        phone: '5550002222',
        date: new Date(Date.now() + 5 * 86400000).toISOString(),
        time: '7:30 PM',
        guests: 4,
        notes: 'smoke reservation — safe to delete',
      },
    });
    check('POST /api/reservations -> 201', resvCreate.status === 201, `status=${resvCreate.status} ${resvCreate.json?.message || ''}`);
    aReservationId = resvCreate.json?.data?._id || null;
    check('reservation has _id', typeof aReservationId === 'string');
    const resvRow = aReservationId
      ? await prisma.reservation.findUnique({ where: { id: aReservationId }, select: { customer_name: true, guests: true, status: true, time: true } })
      : null;
    check('reservation row landed in Postgres',
      resvRow?.customer_name === resvName && resvRow?.guests === 4 && resvRow?.status === 'pending',
      JSON.stringify(resvRow));
    check('reservation keeps the string time field', resvRow?.time === '7:30 PM', String(resvRow?.time));

    const resvSearch = await req('GET', `/api/reservations/public/search?name=${encodeURIComponent('Smoke Reserver')}`);
    check('public search matches with contains/insensitive',
      resvSearch.status === 200 && (resvSearch.json?.data || []).some(r => r._id === aReservationId),
      `status=${resvSearch.status} count=${resvSearch.json?.count}`);

    const resvStatus = await req('PATCH', `/api/reservations/${aReservationId}/status`, { token, body: { status: 'confirmed' } });
    check('PATCH /api/reservations/:id/status -> 200', resvStatus.status === 200 && resvStatus.json?.data?.status === 'confirmed', `status=${resvStatus.status}`);
    check('reservation status persisted in Postgres',
      (await prisma.reservation.findUnique({ where: { id: aReservationId }, select: { status: true } }))?.status === 'confirmed');

    const resvGhost = await req('PATCH', '/api/reservations/aaaaaaaaaaaaaaaaaaaaaaaa/status', { token, body: { status: 'confirmed' } });
    check('stale reservation id -> 404 (P2025 mapped)', resvGhost.status === 404, `status=${resvGhost.status}`);

    const resvDel = await req('DELETE', `/api/reservations/${aReservationId}`, { token });
    check('DELETE /api/reservations/:id -> 200', resvDel.status === 200, `status=${resvDel.status}`);
    check('reservation removed from Postgres', (await prisma.reservation.findUnique({ where: { id: aReservationId }, select: { id: true } })) === null);
    aReservationId = null;

    console.log('\nCatering (Phase 6.3 Batch A)');
    const caterCreate = await req('POST', '/api/catering', {
      body: {
        customer_name: 'Smoke Caterer',
        email: `cater.${Date.now()}@biryanibox.test`,
        phone: '5550003333',
        event_type: 'Wedding',
        event_date: new Date(Date.now() + 10 * 86400000).toISOString(),
        guest_count: 60,
        venue: 'Chennai',
        menu_items: ['Chicken Biryani', 'Raita'],
        menu_selection: 'Premium Feast',
      },
    });
    check('POST /api/catering -> 201', caterCreate.status === 201, `status=${caterCreate.status} ${caterCreate.json?.message || ''}`);
    aCateringId = caterCreate.json?.data?._id || null;
    check('catering response carries _id', typeof aCateringId === 'string');
    const caterRow = aCateringId
      ? await prisma.cateringOrder.findUnique({ where: { id: aCateringId }, select: { guest_count: true, status: true, menu_items: true } })
      : null;
    check('catering row landed in Postgres',
      caterRow?.guest_count === 60 && caterRow?.status === 'pending',
      JSON.stringify({ guest_count: caterRow?.guest_count, status: caterRow?.status }));
    check('catering menu_items kept as a String[]',
      Array.isArray(caterRow?.menu_items) && caterRow.menu_items.length === 2,
      JSON.stringify(caterRow?.menu_items));

    const caterList = await req('GET', '/api/catering', { token });
    check('GET /api/catering -> 200 as owner', caterList.status === 200 && Array.isArray(caterList.json?.data), `status=${caterList.status}`);
    check('catering rows all carry _id', everyHasId(caterList.json?.data) || caterList.json?.data?.length === 0);
    check('catering list includes the new row', (caterList.json?.data || []).some(c => c._id === aCateringId));

    const caterPrice = await req('PATCH', `/api/catering/${aCateringId}/price`, { token, body: { total_price: 4200 } });
    check('PATCH /api/catering/:id/price -> 200', caterPrice.status === 200 && caterPrice.json?.data?.total_price === 4200, `status=${caterPrice.status}`);
    check('catering total_price persisted in Postgres',
      (await prisma.cateringOrder.findUnique({ where: { id: aCateringId }, select: { total_price: true } }))?.total_price === 4200);

    const caterGhost = await req('GET', '/api/catering/aaaaaaaaaaaaaaaaaaaaaaaa', { token });
    check('stale catering id -> 404', caterGhost.status === 404, `status=${caterGhost.status}`);

    const caterDel = await req('DELETE', `/api/catering/${aCateringId}`, { token });
    check('DELETE /api/catering/:id -> 200', caterDel.status === 200, `status=${caterDel.status}`);
    check('catering removed from Postgres', (await prisma.cateringOrder.findUnique({ where: { id: aCateringId }, select: { id: true } })) === null);
    aCateringId = null;

    // ── Phase 6.3 Batch B: kitchen, chefs, shifts, loyalty, gift cards ───────
    console.log('\nKitchen stations (Phase 6.3 Batch B)');
    const stationList = await req('GET', '/api/kitchen/stations', { token });
    check('GET /api/kitchen/stations -> 200', stationList.status === 200 && Array.isArray(stationList.json?.data), `status=${stationList.status}`);
    check('station rows all carry _id', everyHasId(stationList.json?.data) || stationList.json?.data?.length === 0);
    check('kitchen_stations table populated', (await prisma.kitchenStation.count()) > 0);

    const stationName = `Smoke Station ${Date.now()}`;
    const stationCreate = await req('POST', '/api/kitchen/stations', {
      token, body: { name: stationName, capacity: 3, handles_categories: ['biryani'], junk_field: 'dropped' },
    });
    check('POST /api/kitchen/stations -> 201', stationCreate.status === 201, `status=${stationCreate.status} ${stationCreate.json?.message || ''}`);
    bStationId = stationCreate.json?.data?._id || null;
    check('station response carries _id', typeof bStationId === 'string');
    check('station drops fields that are not columns', !('junk_field' in (stationCreate.json?.data || {})));
    const stationRow = bStationId
      ? await prisma.kitchenStation.findUnique({ where: { id: bStationId }, select: { name: true, capacity: true, handles_categories: true } })
      : null;
    check('station row landed in Postgres',
      stationRow?.name === stationName && stationRow?.capacity === 3 && stationRow?.handles_categories?.length === 1,
      JSON.stringify(stationRow));

    const stationPut = await req('PUT', `/api/kitchen/stations/${bStationId}`, { token, body: { capacity: 4 } });
    check('PUT /api/kitchen/stations/:id -> 200', stationPut.status === 200 && stationPut.json?.data?.capacity === 4, `status=${stationPut.status}`);
    check('station capacity persisted in Postgres',
      (await prisma.kitchenStation.findUnique({ where: { id: bStationId }, select: { capacity: true } }))?.capacity === 4);

    const stationGhost = await req('PUT', '/api/kitchen/stations/aaaaaaaaaaaaaaaaaaaaaaaa', { token, body: { capacity: 2 } });
    check('stale station id -> 404 (P2025 mapped)', stationGhost.status === 404, `status=${stationGhost.status}`);

    console.log('\nChefs + assignments (Phase 6.3 Batch B)');
    const bChefEmail = `chef.b.${Date.now()}@biryanibox.test`;
    const bChefCreate = await req('POST', '/api/chefs', {
      token, body: { name: 'Smoke Batch Chef', email: bChefEmail, password: 'ChefBatch123!', experience_years: '4' },
    });
    check('POST /api/chefs (batch B) -> 201', bChefCreate.status === 201, `status=${bChefCreate.status} ${bChefCreate.json?.message || ''}`);
    bChefId = bChefCreate.json?.data?.user?._id || null;
    check('chef profile response carries _id', typeof bChefCreate.json?.data?.profile?._id === 'string');
    check('chef experience_years coerced to a number',
      (await prisma.chefProfile.findUnique({ where: { user_id: bChefId }, select: { experience_years: true } }))?.experience_years === 4);

    const chefList = await req('GET', '/api/chefs', { token });
    check('GET /api/chefs -> 200', chefList.status === 200 && Array.isArray(chefList.json?.data), `status=${chefList.status}`);
    const chefListed = (chefList.json?.data || []).find(c => c._id === bChefCreate.json?.data?.profile?._id);
    check('chef list folds user_id into the user', chefListed?.user_id?._id === bChefId, JSON.stringify(chefListed?.user_id)?.slice(0, 80));

    const chefGet = await req('GET', `/api/chefs/${bChefId}`, { token });
    check('GET /api/chefs/:id -> 200', chefGet.status === 200 && chefGet.json?.data?._id, `status=${chefGet.status}`);
    check('chef detail folds user_id', chefGet.json?.data?.user_id?._id === bChefId);

    const chefStatus = await req('PATCH', `/api/chefs/${bChefId}/status`, { token, body: { status: 'on-break' } });
    check('PATCH /api/chefs/:id/status -> 200', chefStatus.status === 200 && chefStatus.json?.data?.status === 'on-break', `status=${chefStatus.status}`);
    check('chef status persisted in Postgres',
      (await prisma.chefProfile.findUnique({ where: { user_id: bChefId }, select: { status: true } }))?.status === 'on-break');

    const chefStatusGhost = await req('PATCH', '/api/chefs/aaaaaaaaaaaaaaaaaaaaaaaa/status', { token, body: { status: 'active' } });
    check('stale chef id -> 404 (P2025 mapped)', chefStatusGhost.status === 404, `status=${chefStatusGhost.status}`);

    const assignCreate = await req('POST', '/api/kitchen/assignments', {
      token, body: { order_id: placedOrder?._id, chef_id: bChefId, station_id: bStationId },
    });
    check('POST /api/kitchen/assignments -> 201', assignCreate.status === 201, `status=${assignCreate.status} ${assignCreate.json?.message || ''}`);
    bAssignmentId = assignCreate.json?.data?._id || null;
    check('assignment row landed in Postgres',
      (await prisma.chefOrderAssignment.findUnique({ where: { id: bAssignmentId }, select: { status: true, chef_id: true } }))?.chef_id === bChefId);

    const assignOrphan = await req('POST', '/api/kitchen/assignments', {
      token, body: { order_id: 'aaaaaaaaaaaaaaaaaaaaaaaa', chef_id: bChefId },
    });
    check('assignment with a stale order -> 400 (FK rejected)', assignOrphan.status === 400, `status=${assignOrphan.status}`);

    const assignCooking = await req('PATCH', `/api/kitchen/assignments/${bAssignmentId}/status`, { token, body: { status: 'cooking' } });
    check('PATCH assignment -> cooking -> 200', assignCooking.status === 200 && assignCooking.json?.data?.status === 'cooking', `status=${assignCooking.status}`);

    const assignDone = await req('PATCH', `/api/kitchen/assignments/${bAssignmentId}/status`, { token, body: { status: 'done' } });
    check('PATCH assignment -> done -> 200', assignDone.status === 200 && assignDone.json?.data?.status === 'done', `status=${assignDone.status}`);
    check('chef profile stats incremented in Postgres',
      (await prisma.chefProfile.findUnique({ where: { user_id: bChefId }, select: { orders_completed: true } }))?.orders_completed === 1);

    const queue = await req('GET', '/api/kitchen/queue', { token });
    check('GET /api/kitchen/queue -> 200', queue.status === 200 && Array.isArray(queue.json?.data) && typeof queue.json?.count === 'number', `status=${queue.status}`);
    const chefQueue = await req('GET', `/api/chefs/${bChefId}/queue`, { token });
    check('GET /api/chefs/:id/queue -> 200', chefQueue.status === 200 && Array.isArray(chefQueue.json?.data), `status=${chefQueue.status}`);

    const cShiftCreate = await req('POST', '/api/kitchen/shifts', {
      token, body: { chef_id: bChefId, date: new Date().toISOString(), start_time: '10:00', end_time: '18:00', station_id: bStationId },
    });
    check('POST /api/kitchen/shifts -> 201', cShiftCreate.status === 201, `status=${cShiftCreate.status} ${cShiftCreate.json?.message || ''}`);
    const cShiftId = cShiftCreate.json?.data?._id || null;
    check('chef shift row landed in Postgres',
      (await prisma.chefShift.findUnique({ where: { id: cShiftId }, select: { chef_id: true } }))?.chef_id === bChefId);

    const chefShifts = await req('GET', `/api/chefs/${bChefId}/shifts`, { token });
    const chefShiftRow = (chefShifts.json?.data || []).find(s => s._id === cShiftId);
    check('GET /api/chefs/:id/shifts -> 200', chefShifts.status === 200, `status=${chefShifts.status}`);
    check('chef shift folds station_id', chefShiftRow?.station_id?._id === bStationId, JSON.stringify(chefShiftRow?.station_id)?.slice(0, 80));

    const kitchenShifts = await req('GET', '/api/kitchen/shifts', { token });
    check('GET /api/kitchen/shifts -> 200', kitchenShifts.status === 200 && Array.isArray(kitchenShifts.json?.data), `status=${kitchenShifts.status}`);

    const cShiftPut = await req('PUT', `/api/kitchen/shifts/${cShiftId}`, { token, body: { end_time: '19:00' } });
    check('PUT /api/kitchen/shifts/:id -> 200', cShiftPut.status === 200 && cShiftPut.json?.data?.end_time === '19:00', `status=${cShiftPut.status}`);
    check('chef shift end_time persisted in Postgres',
      (await prisma.chefShift.findUnique({ where: { id: cShiftId }, select: { end_time: true } }))?.end_time === '19:00');

    const cShiftGhost = await req('PUT', '/api/kitchen/shifts/aaaaaaaaaaaaaaaaaaaaaaaa', { token, body: { end_time: '20:00' } });
    check('stale chef shift id -> 404 (P2025 mapped)', cShiftGhost.status === 404, `status=${cShiftGhost.status}`);

    const cShiftDel = await req('DELETE', `/api/kitchen/shifts/${cShiftId}`, { token });
    check('DELETE /api/kitchen/shifts/:id -> 200', cShiftDel.status === 200, `status=${cShiftDel.status}`);
    check('chef shift removed from Postgres', (await prisma.chefShift.findUnique({ where: { id: cShiftId }, select: { id: true } })) === null);

    const assignStation = await req('PATCH', `/api/kitchen/stations/${bStationId}/assign`, { token, body: { chef_id: bChefId } });
    check('PATCH station assign -> 200', assignStation.status === 200, `status=${assignStation.status}`);
    check('chef station_id persisted in Postgres',
      (await prisma.chefProfile.findUnique({ where: { user_id: bChefId }, select: { station_id: true } }))?.station_id === bStationId);

    const stationDetail = await req('GET', `/api/kitchen/stations/${bStationId}`, { token });
    check('GET /api/kitchen/stations/:id -> 200', stationDetail.status === 200 && stationDetail.json?.data?._id === bStationId, `status=${stationDetail.status}`);
    check('station detail nests the assigned chef', stationDetail.json?.data?.assigned_chef?.user_id?._id === bChefId);

    const load = await req('GET', '/api/kitchen/load', { token });
    check('GET /api/kitchen/load -> 200', load.status === 200 && Array.isArray(load.json?.data), `status=${load.status}`);
    const leaderboard = await req('GET', '/api/kitchen/leaderboard', { token });
    check('GET /api/kitchen/leaderboard -> 200', leaderboard.status === 200 && Array.isArray(leaderboard.json?.data), `status=${leaderboard.status}`);
    check('leaderboard folds user_id and station_id',
      (leaderboard.json?.data || []).every(p => (p.user_id === null || p.user_id?._id) && p._id));

    const performance = await req('GET', `/api/chefs/${bChefId}/performance`, { token });
    check('GET /api/chefs/:id/performance -> 200', performance.status === 200 && performance.json?.data?.orders_completed === 1, `status=${performance.status} ${JSON.stringify(performance.json?.data)}`);

    console.log('\nShifts (Phase 6.3 Batch B)');
    const checkin = await req('POST', '/api/shifts/checkin', { token, body: { notes: 'smoke shift' } });
    check('POST /api/shifts/checkin -> 201', checkin.status === 201, `status=${checkin.status} ${checkin.json?.message || ''}`);
    bShiftId = checkin.json?.data?._id || null;
    check('shift log row landed in Postgres',
      (await prisma.shiftLog.findUnique({ where: { id: bShiftId }, select: { status: true, user_id: true } }))?.user_id === createdId);

    const checkinAgain = await req('POST', '/api/shifts/checkin', { token });
    check('second check-in is idempotent',
      checkinAgain.status === 200 && checkinAgain.json?.message === 'Already checked in',
      `status=${checkinAgain.status} ${checkinAgain.json?.message || ''}`);

    const statusRead = await req('GET', '/api/shifts/checkin-status', { token });
    check('GET /api/shifts/checkin-status reflects the open shift', statusRead.json?.data?.is_checked_in === true, JSON.stringify(statusRead.json?.data));

    const shiftList = await req('GET', '/api/shifts', { token });
    check('GET /api/shifts -> 200', shiftList.status === 200 && typeof shiftList.json?.count === 'number', `status=${shiftList.status}`);
    const activeShifts = await req('GET', '/api/shifts/active', { token });
    check('GET /api/shifts/active -> 200', activeShifts.status === 200 && Array.isArray(activeShifts.json?.data), `status=${activeShifts.status}`);
    check('active shifts fold user_id', (activeShifts.json?.data || []).every(s => s.user_id === null || s.user_id?._id));

    const checkOut = await req('POST', '/api/shifts/checkout', { token, body: { notes: 'smoke done' } });
    check('POST /api/shifts/checkout -> 200', checkOut.status === 200, `status=${checkOut.status} ${checkOut.json?.message || ''}`);
    const closedShift = bShiftId
      ? await prisma.shiftLog.findUnique({ where: { id: bShiftId }, select: { status: true, duration_minutes: true } })
      : null;
    check('shift log closed in Postgres', closedShift?.status === 'completed' && typeof closedShift?.duration_minutes === 'number', JSON.stringify(closedShift));
    check('user check-in flag cleared in Postgres',
      (await prisma.user.findUnique({ where: { id: createdId }, select: { is_checked_in: true } }))?.is_checked_in === false);
    bShiftId = null;

    console.log('\nLoyalty (Phase 6.3 Batch B)');
    const tiers = await req('GET', '/api/loyalty/tiers');
    check('GET /api/loyalty/tiers -> 200', tiers.status === 200 && Array.isArray(tiers.json?.data), `status=${tiers.status}`);
    check('loyalty tiers carry _id', everyHasId(tiers.json?.data));
    check('loyalty tiers ordered by min_points',
      (tiers.json?.data || []).every((t, i, a) => i === 0 || a[i - 1].min_points <= t.min_points));

    const bPointsBefore = (await prisma.user.findUnique({ where: { id: createdId }, select: { loyalty_points: true } }))?.loyalty_points || 0;
    const earn = await req('POST', '/api/loyalty/earn', {
      token, body: { user_id: createdId, order_id: placedOrder?._id, rule: 'order_placed', order_total: 600 },
    });
    check('POST /api/loyalty/earn -> 201', earn.status === 201, `status=${earn.status} ${earn.json?.message || ''}`);
    check('earn returns 2 ledger rows (10 + 25 bonus)', Array.isArray(earn.json?.data) && earn.json.data.length === 2, `len=${earn.json?.data?.length}`);
    check('earn response rows carry _id', everyHasId(earn.json?.data));
    check('earn total is 35 points', earn.json?.total_points_earned === 35, String(earn.json?.total_points_earned));
    check('loyalty rows landed in Postgres',
      (await prisma.loyaltyTransaction.count({ where: { user_id: createdId } })) >= 2);
    check('points balance incremented in Postgres',
      (await prisma.user.findUnique({ where: { id: createdId }, select: { loyalty_points: true } }))?.loyalty_points === bPointsBefore + 35);

    const ledger = await req('GET', `/api/loyalty/${createdId}/transactions`, { token });
    check('GET /api/loyalty/:id/transactions -> 200', ledger.status === 200 && Array.isArray(ledger.json?.data), `status=${ledger.status}`);
    check('ledger folds order_id into the order',
      (ledger.json?.data || []).some(t => t.order_id && t.order_id._id === placedOrder?._id));

    const earnOrphan = await req('POST', '/api/loyalty/earn', {
      token, body: { user_id: 'aaaaaaaaaaaaaaaaaaaaaaaa', rule: 'order_placed' },
    });
    check('loyalty earn for a stale user -> 404, not 500', earnOrphan.status === 404, `status=${earnOrphan.status}`);

    const tiersForUser = await req('GET', `/api/loyalty/${createdId}`, { token });
    check('GET /api/loyalty/:id -> 200', tiersForUser.status === 200 && typeof tiersForUser.json?.data?.points === 'number', `status=${tiersForUser.status}`);
    check('current tier resolves from the Postgres tiers', typeof tiersForUser.json?.data?.current_tier?.name === 'string');

    console.log('\nGift cards (Phase 6.3 Batch B)');
    const giftEmail = `gift.${Date.now()}@biryanibox.test`;
    const giftCreate = await req('POST', '/api/gift-cards', {
      body: { denomination: 500, sender_name: 'Smoke Sender', receiver_name: 'Smoke Receiver', receiver_email: giftEmail.toUpperCase() },
    });
    check('POST /api/gift-cards -> 201', giftCreate.status === 201, `status=${giftCreate.status} ${giftCreate.json?.message || ''}`);
    bGiftCardId = giftCreate.json?.data?._id || null;
    const giftCode = giftCreate.json?.data?.code;
    check('gift card has _id and code', typeof bGiftCardId === 'string' && typeof giftCode === 'string');
    const giftRow = bGiftCardId
      ? await prisma.giftCard.findUnique({ where: { id: bGiftCardId }, select: { balance: true, receiver_email: true, expiry_date: true, email_sent: true } })
      : null;
    check('gift card row landed in Postgres', giftRow?.balance === 500, JSON.stringify(giftRow?.balance));
    check('gift card receiver_email lowercased', giftRow?.receiver_email === giftEmail.toLowerCase(), String(giftRow?.receiver_email));
    check('gift card got a one-year expiry', !!giftRow?.expiry_date);

    const validate = await req('GET', `/api/gift-cards/validate/${giftCode}`);
    check('GET /api/gift-cards/validate/:code -> 200', validate.status === 200 && validate.json?.data?.balance === 500, `status=${validate.status}`);

    const partial = await req('POST', '/api/gift-cards/redeem', { token, body: { code: giftCode, amount_to_use: 200, order_id: placedOrder?._id } });
    check('POST /api/gift-cards/redeem (partial) -> 200', partial.status === 200 && partial.json?.data?.remaining_balance === 300, `status=${partial.status}`);
    check('partial redeem keeps the card active', partial.json?.data?.status === 'active', String(partial.json?.data?.status));
    check('gift card balance persisted in Postgres',
      (await prisma.giftCard.findUnique({ where: { id: bGiftCardId }, select: { balance: true } }))?.balance === 300);
    check('gift card transaction landed in Postgres',
      (await prisma.giftCardTransaction.count({ where: { gift_card_id: bGiftCardId } })) === 1);

    const giftTxns = await req('GET', `/api/gift-cards/${bGiftCardId}/transactions`, { token });
    check('GET /api/gift-cards/:id/transactions -> 200', giftTxns.status === 200 && Array.isArray(giftTxns.json?.data), `status=${giftTxns.status}`);
    check('gift card transaction folds order_id',
      (giftTxns.json?.data || []).some(t => t.order_id?._id === placedOrder?._id));

    const full = await req('POST', '/api/gift-cards/redeem', { token, body: { code: giftCode } });
    check('full redeem marks the card used', full.status === 200 && full.json?.data?.status === 'used', `status=${full.status}`);
    const usedRow = await prisma.giftCard.findUnique({ where: { id: bGiftCardId }, select: { balance: true, status: true, redeemed_at: true } });
    check('used card state persisted in Postgres',
      usedRow?.balance === 0 && usedRow?.status === 'used' && !!usedRow?.redeemed_at, JSON.stringify(usedRow));

    const reuse = await req('POST', '/api/gift-cards/redeem', { token, body: { code: giftCode } });
    check('reusing a spent card -> 404', reuse.status === 404, `status=${reuse.status}`);

    console.log('\nLeaves (Phase 6.3 Batch C)');
    // One baseline for both ends, so the day count is exactly 3 and not racy.
    const leaveBase = Date.now();
    const leaveFrom = new Date(leaveBase);
    const leaveTo = new Date(leaveBase + 2 * 24 * 60 * 60 * 1000);
    const leaveCreate = await req('POST', '/api/leaves', {
      token,
      body: {
        from_date: leaveFrom.toISOString(),
        to_date: leaveTo.toISOString(),
        leave_type: 'sick',
        reason: 'Smoke test leave',
      },
    });
    check('POST /api/leaves -> 201', leaveCreate.status === 201, `status=${leaveCreate.status} ${leaveCreate.json?.message || ''}`);
    cLeaveId = leaveCreate.json?.data?._id || null;
    check('leave response carries _id', typeof cLeaveId === 'string');
    check('leave folds user_id into a populated user',
      leaveCreate.json?.data?.user_id?._id === createdId, JSON.stringify(leaveCreate.json?.data?.user_id));
    check('leave day count computed as before', leaveCreate.json?.data?.days === 3, String(leaveCreate.json?.data?.days));
    const leaveRow = cLeaveId
      ? await prisma.leave.findUnique({ where: { id: cLeaveId }, select: { user_id: true, status: true, days: true, leave_type: true } })
      : null;
    check('leave row landed in Postgres', leaveRow?.user_id === createdId && leaveRow?.days === 3, JSON.stringify(leaveRow));

    const leavesList = await req('GET', '/api/leaves', { token });
    check('GET /api/leaves -> 200', leavesList.status === 200 && Array.isArray(leavesList.json?.data), `status=${leavesList.status}`);
    check('leave list carries _id', (leavesList.json?.data || []).some(l => l._id === cLeaveId));

    const leaveApprove = await req('PATCH', `/api/leaves/${cLeaveId}/status`, { token, body: { status: 'approved', remarks: 'ok' } });
    check('PATCH /api/leaves/:id/status -> 200', leaveApprove.status === 200 && leaveApprove.json?.data?.status === 'approved', `status=${leaveApprove.status}`);
    check('leave folds approved_by', leaveApprove.json?.data?.approved_by?._id === createdId);
    const leaveApprovedRow = await prisma.leave.findUnique({ where: { id: cLeaveId }, select: { status: true, approved_by: true, approved_at: true } });
    check('leave approval persisted in Postgres',
      leaveApprovedRow?.status === 'approved' && leaveApprovedRow?.approved_by === createdId && !!leaveApprovedRow?.approved_at,
      JSON.stringify(leaveApprovedRow));

    const leaveGhost = await req('PATCH', '/api/leaves/aaaaaaaaaaaaaaaaaaaaaaaa/status', { token, body: { status: 'approved' } });
    check('stale leave id -> 404 (P2025 mapped)', leaveGhost.status === 404, `status=${leaveGhost.status}`);

    const leaveDelete = await req('DELETE', `/api/leaves/${cLeaveId}`, { token });
    check('DELETE /api/leaves/:id -> 200', leaveDelete.status === 200, `status=${leaveDelete.status}`);
    check('leave removed from Postgres', (await prisma.leave.count({ where: { id: cLeaveId } })) === 0);
    cLeaveId = null;

    console.log('\nAnnouncements (Phase 6.3 Batch C)');
    const annCreate = await req('POST', '/api/announcements', {
      token,
      body: {
        title: 'Smoke Announcement',
        message: 'Batch C conversion smoke test',
        target_roles: ['customer'],
        has_offer: true,
        offer_discount: '15',
        offer_scope: 'all',
      },
    });
    check('POST /api/announcements -> 201', annCreate.status === 201, `status=${annCreate.status} ${annCreate.json?.message || ''}`);
    cAnnouncementId = annCreate.json?.data?._id || null;
    check('announcement response carries _id', typeof cAnnouncementId === 'string');
    check('announcement keeps created_by as an id string',
      typeof annCreate.json?.data?.created_by === 'string', JSON.stringify(annCreate.json?.data?.created_by));
    check('announcement offer_discount coerced to a number', annCreate.json?.data?.offer_discount === 15, String(annCreate.json?.data?.offer_discount));
    const annRow = cAnnouncementId
      ? await prisma.announcement.findUnique({ where: { id: cAnnouncementId }, select: { target_roles: true, is_active: true, created_by: true, offer_discount: true } })
      : null;
    check('announcement row landed in Postgres with a String[] target_roles',
      Array.isArray(annRow?.target_roles) && annRow.target_roles.includes('customer') && annRow?.created_by === createdId,
      JSON.stringify(annRow));

    const annPublic = await req('GET', '/api/announcements');
    check('GET /api/announcements -> 200', annPublic.status === 200 && Array.isArray(annPublic.json?.data), `status=${annPublic.status}`);
    check('public feed shows the new customer announcement', (annPublic.json?.data || []).some(a => a._id === cAnnouncementId));

    const annAll = await req('GET', '/api/announcements/all', { token });
    check('GET /api/announcements/all -> 200', annAll.status === 200 && Array.isArray(annAll.json?.data), `status=${annAll.status}`);
    check('admin feed folds created_by into a user object',
      (annAll.json?.data || []).some(a => a._id === cAnnouncementId && a.created_by?._id === createdId));

    const annUpdate = await req('PUT', `/api/announcements/${cAnnouncementId}`, { token, body: { priority: 'high', is_active: false } });
    check('PUT /api/announcements/:id -> 200', annUpdate.status === 200 && annUpdate.json?.data?.priority === 'high', `status=${annUpdate.status}`);
    const annUpdatedRow = await prisma.announcement.findUnique({ where: { id: cAnnouncementId }, select: { priority: true, is_active: true } });
    check('announcement update persisted in Postgres',
      annUpdatedRow?.priority === 'high' && annUpdatedRow?.is_active === false, JSON.stringify(annUpdatedRow));

    const annGhost = await req('PUT', '/api/announcements/aaaaaaaaaaaaaaaaaaaaaaaa', { token, body: { priority: 'low' } });
    check('stale announcement id -> 404 (P2025 mapped)', annGhost.status === 404, `status=${annGhost.status}`);

    const annDelete = await req('DELETE', `/api/announcements/${cAnnouncementId}`, { token });
    check('DELETE /api/announcements/:id -> 200', annDelete.status === 200, `status=${annDelete.status}`);
    check('announcement removed from Postgres', (await prisma.announcement.count({ where: { id: cAnnouncementId } })) === 0);
    cAnnouncementId = null;

    console.log('\nContact messages (Phase 6.3 Batch C)');
    const contactEmail = `contact.${Date.now()}@biryanibox.test`;
    const contactCreate = await req('POST', '/api/contact', {
      body: {
        name: 'Smoke Guest',
        email: contactEmail,
        date_requested: new Date().toISOString(),
        guest_count: '6',
        message: 'Table for six please',
      },
    });
    check('POST /api/contact -> 201', contactCreate.status === 201, `status=${contactCreate.status} ${contactCreate.json?.message || ''}`);
    cContactId = contactCreate.json?.data?._id || null;
    check('contact response carries _id', typeof cContactId === 'string');
    check('contact guest_count coerced to a number', contactCreate.json?.data?.guest_count === 6, String(contactCreate.json?.data?.guest_count));
    const contactRow = cContactId
      ? await prisma.contactMessage.findUnique({ where: { id: cContactId }, select: { status: true, guest_count: true, date_requested: true } })
      : null;
    check('contact row landed in Postgres',
      contactRow?.status === 'new' && contactRow?.guest_count === 6 && contactRow?.date_requested instanceof Date,
      JSON.stringify(contactRow));

    const contactList = await req('GET', '/api/contact', { token });
    check('GET /api/contact -> 200', contactList.status === 200 && Array.isArray(contactList.json?.data), `status=${contactList.status}`);
    check('contact list carries _id', (contactList.json?.data || []).some(m => m._id === cContactId));

    const contactStatus = await req('PATCH', `/api/contact/${cContactId}/status`, { token, body: { status: 'read' } });
    check('PATCH /api/contact/:id/status -> 200', contactStatus.status === 200 && contactStatus.json?.data?.status === 'read', `status=${contactStatus.status}`);
    check('contact status persisted in Postgres',
      (await prisma.contactMessage.findUnique({ where: { id: cContactId }, select: { status: true } }))?.status === 'read');

    const contactGhost = await req('PATCH', '/api/contact/aaaaaaaaaaaaaaaaaaaaaaaa/status', { token, body: { status: 'replied' } });
    check('stale contact id -> 404 (P2025 mapped)', contactGhost.status === 404, `status=${contactGhost.status}`);

    const contactDelete = await req('DELETE', `/api/contact/${cContactId}`, { token });
    check('DELETE /api/contact/:id -> 200', contactDelete.status === 200, `status=${contactDelete.status}`);
    check('contact message removed from Postgres', (await prisma.contactMessage.count({ where: { id: cContactId } })) === 0);
    cContactId = null;

    console.log('\nBudget (Phase 6.3 Batch C)');
    const budgetCreate = await req('POST', '/api/budget', {
      token,
      body: { title: 'Smoke Rent', amount: '1500.50', entry_type: 'expense', category: 'rent', period: 'monthly', notes: 'batch c' },
    });
    check('POST /api/budget -> 201', budgetCreate.status === 201, `status=${budgetCreate.status} ${budgetCreate.json?.message || ''}`);
    cBudgetId = budgetCreate.json?.data?._id || null;
    check('budget response carries _id', typeof cBudgetId === 'string');
    check('budget amount coerced to a number', budgetCreate.json?.data?.amount === 1500.5, String(budgetCreate.json?.data?.amount));
    const budgetRow = cBudgetId
      ? await prisma.budgetEntry.findUnique({ where: { id: cBudgetId }, select: { amount: true, created_by: true, entry_type: true } })
      : null;
    check('budget row landed in Postgres with its owner',
      budgetRow?.amount === 1500.5 && budgetRow?.created_by === createdId && budgetRow?.entry_type === 'expense',
      JSON.stringify(budgetRow));

    const budgetList = await req('GET', '/api/budget', { token });
    check('GET /api/budget -> 200', budgetList.status === 200 && Array.isArray(budgetList.json?.data), `status=${budgetList.status}`);
    check('budget list folds created_by into a user object',
      (budgetList.json?.data || []).some(e => e._id === cBudgetId && e.created_by?._id === createdId));

    const budgetSummary = await req('GET', '/api/budget/summary', { token });
    check('GET /api/budget/summary -> 200', budgetSummary.status === 200 && typeof budgetSummary.json?.data?.totalExpenses === 'number', `status=${budgetSummary.status}`);
    check('budget summary totals include the new entry',
      budgetSummary.json?.data?.totalExpenses >= 1500.5, String(budgetSummary.json?.data?.totalExpenses));
    check('budget summary entries carry _id', everyHasId(budgetSummary.json?.data?.entries));

    const budgetUpdate = await req('PUT', `/api/budget/${cBudgetId}`, { token, body: { amount: 2000, category: 'utilities' } });
    check('PUT /api/budget/:id -> 200', budgetUpdate.status === 200 && budgetUpdate.json?.data?.amount === 2000, `status=${budgetUpdate.status}`);
    check('budget update persisted in Postgres',
      (await prisma.budgetEntry.findUnique({ where: { id: cBudgetId }, select: { amount: true, category: true } }))?.amount === 2000);

    const budgetGhost = await req('PUT', '/api/budget/aaaaaaaaaaaaaaaaaaaaaaaa', { token, body: { amount: 1 } });
    check('stale budget id -> 404 (P2025 mapped)', budgetGhost.status === 404, `status=${budgetGhost.status}`);

    const bulk = await req('POST', '/api/budget/bulk', {
      token,
      body: {
        rows: [
          { title: 'smoke-bulk-a', amount: 100, entry_type: 'income' },
          { title: '', amount: 5 },
          { title: 'smoke-bulk-b', amount: '250', entry_type: 'expense', category: 'nonsense', period: 'bogus' },
        ],
      },
    });
    check('POST /api/budget/bulk -> 201', bulk.status === 201, `status=${bulk.status} ${bulk.json?.message || ''}`);
    check('bulk import reports count + skipped row',
      bulk.json?.imported === 2 && bulk.json?.skipped === 1 && bulk.json?.errors?.length === 1,
      JSON.stringify({ imported: bulk.json?.imported, skipped: bulk.json?.skipped, errors: bulk.json?.errors }));
    const bulkRows = await prisma.budgetEntry.findMany({ where: { title: { startsWith: 'smoke-bulk-' } }, select: { category: true, period: true } });
    check('bulk rows landed in Postgres with fallback enum values',
      bulkRows.length === 2 && bulkRows.some(r => r.category === 'other' && r.period === 'one-time'),
      JSON.stringify(bulkRows));

    const budgetDelete = await req('DELETE', `/api/budget/${cBudgetId}`, { token });
    check('DELETE /api/budget/:id -> 200', budgetDelete.status === 200, `status=${budgetDelete.status}`);
    check('budget entry removed from Postgres', (await prisma.budgetEntry.count({ where: { id: cBudgetId } })) === 0);
    cBudgetId = null;
    await prisma.budgetEntry.deleteMany({ where: { title: { startsWith: 'smoke-bulk-' } } });

    console.log('\nWaste logs (Phase 6.3 Batch C)');
    const wasteCreate = await req('POST', '/api/waste', {
      token,
      body: {
        item_type: 'ingredient',
        item_name: 'Smoke Rice',
        quantity_wasted: '2.5',
        unit: 'kg',
        unit_cost_at_time: '80',
        reason: 'spoilage',
      },
    });
    check('POST /api/waste -> 201', wasteCreate.status === 201, `status=${wasteCreate.status} ${wasteCreate.json?.message || ''}`);
    const wasteId = wasteCreate.json?.data?._id || null;
    if (wasteId) cWasteIds.push(wasteId);
    check('waste response carries _id', typeof wasteId === 'string');
    check('waste total_loss computed server-side', wasteCreate.json?.data?.total_loss === 200, String(wasteCreate.json?.data?.total_loss));
    const wasteRow = wasteId
      ? await prisma.wasteLog.findUnique({ where: { id: wasteId }, select: { total_loss: true, logged_by: true, ingredient_id: true, quantity_wasted: true } })
      : null;
    check('waste row landed in Postgres',
      wasteRow?.total_loss === 200 && wasteRow?.logged_by === createdId && wasteRow?.ingredient_id === null,
      JSON.stringify(wasteRow));

    const wasteList = await req('GET', '/api/waste', { token });
    check('GET /api/waste -> 200', wasteList.status === 200 && Array.isArray(wasteList.json?.data), `status=${wasteList.status}`);
    check('waste list folds logged_by into a user object',
      (wasteList.json?.data || []).some(w => w._id === wasteId && w.logged_by?._id === createdId));
    check('waste list returns the running total_loss', typeof wasteList.json?.totalLoss === 'number');

    // A Mongo-era orphan id resolved to null through populate(); the FK must not
    // turn that into a 500, so the route nulls an unknown ingredient id.
    const wasteOrphan = await req('POST', '/api/waste', {
      token,
      body: { ingredient_id: 'aaaaaaaaaaaaaaaaaaaaaaaa', item_name: 'Ghost Rice', quantity_wasted: 1 },
    });
    check('waste log with a stale ingredient id -> 201 with ingredient_id null',
      wasteOrphan.status === 201 && wasteOrphan.json?.data?.ingredient_id === null,
      `status=${wasteOrphan.status} ingredient_id=${JSON.stringify(wasteOrphan.json?.data?.ingredient_id)}`);
    if (wasteOrphan.json?.data?._id) cWasteIds.push(wasteOrphan.json.data._id);

    const wasteDelete = await req('DELETE', `/api/waste/${wasteId}`, { token });
    check('DELETE /api/waste/:id -> 200', wasteDelete.status === 200, `status=${wasteDelete.status}`);
    check('waste log removed from Postgres', (await prisma.wasteLog.count({ where: { id: wasteId } })) === 0);
    cWasteIds = cWasteIds.filter(id => id !== wasteId);

    console.log('\nDelivery pricing (Phase 6.3 Batch C)');
    const priceConfig = await req('GET', '/api/delivery-pricing/config', { token });
    check('GET /api/delivery-pricing/config -> 200', priceConfig.status === 200 && !!priceConfig.json?.data, `status=${priceConfig.status}`);
    const cfg = priceConfig.json?.data || {};
    cPriceId = cfg._id || null;
    cPriceOrig = cPriceId
      ? {
          base_price: cfg.base_price,
          peak_hours: cfg.peak_hours,
          late_night_start: cfg.late_night_start,
          surge_active: cfg.surge_active,
          surge_multiplier: cfg.surge_multiplier,
        }
      : null;
    check('pricing config carries _id', typeof cPriceId === 'string');
    check('pricing peak_hours is a jsonb window array',
      Array.isArray(cfg.peak_hours) && cfg.peak_hours.every(w => typeof w.start === 'number' && typeof w.end === 'number'),
      JSON.stringify(cfg.peak_hours));

    const quote = await req('POST', '/api/delivery-pricing/calculate', {
      token,
      body: { destination: { lat: 16.51, lng: 80.64 }, orderValue: 100 },
    });
    check('POST /api/delivery-pricing/calculate -> 200', quote.status === 200 && typeof quote.json?.data?.deliveryFee === 'number', `status=${quote.status}`);
    check('pricing engine reads the Postgres config', quote.json?.data?.breakdown?.base === cfg.base_price, String(quote.json?.data?.breakdown?.base));

    const priceUpdate = await req('PUT', '/api/delivery-pricing/config', {
      token,
      body: {
        base_price: '35',
        peak_hours: [{ start: 11, end: 13 }],
        late_night_start: '23',
        surge_active: true,
        surge_multiplier: '1.5',
      },
    });
    check('PUT /api/delivery-pricing/config -> 200', priceUpdate.status === 200 && priceUpdate.json?.data?._id === cPriceId, `status=${priceUpdate.status}`);
    check('pricing update coerces strings to numbers',
      priceUpdate.json?.data?.base_price === 35 && priceUpdate.json?.data?.late_night_start === 23 && priceUpdate.json?.data?.surge_multiplier === 1.5,
      JSON.stringify({ base: priceUpdate.json?.data?.base_price, late: priceUpdate.json?.data?.late_night_start }));
    check('pricing peak_hours replaced with one window',
      Array.isArray(priceUpdate.json?.data?.peak_hours) && priceUpdate.json?.data?.peak_hours.length === 1);
    const priceRow = await prisma.deliveryPricing.findFirst({ where: { is_active: true }, select: { base_price: true, surge_active: true, peak_hours: true } });
    check('pricing config persisted in Postgres',
      priceRow?.base_price === 35 && priceRow?.surge_active === true && Array.isArray(priceRow?.peak_hours),
      JSON.stringify(priceRow));

    // ── Staff accounts: every User write must reach Postgres ─────────────────
    // These routes kept Mongoose `User` handles after the users table moved to
    // Postgres, so POST /api/chefs wrote the account to Mongo and the chef could
    // never sign in (auth.js reads Postgres). This pair of assertions is the
    // regression test for that: create, then actually log in as the new chef.
    console.log('\nStaff accounts (User writes reach Postgres)');
    const chefEmail = `chef.${Date.now()}@biryanibox.test`;
    const chefPassword = 'ChefSmoke123!';
    const chefCreate = await req('POST', '/api/chefs', {
      token,
      body: { name: 'Smoke Chef', email: chefEmail, phone: '5550001111', password: chefPassword },
    });
    check('POST /api/chefs -> 201', chefCreate.status === 201, `status=${chefCreate.status} ${chefCreate.json?.message || ''}`);
    createdChefId = chefCreate.json?.data?.user?._id || null;
    check('chef response carries _id', typeof createdChefId === 'string');
    check('chef response hides password_hash', !('password_hash' in (chefCreate.json?.data?.user || {})));

    const chefRow = createdChefId
      ? await prisma.user.findUnique({ where: { id: createdChefId }, select: { role: true, is_verified: true, password_hash: true } })
      : null;
    check('chef row exists in Postgres with role chef', chefRow?.role === 'chef', JSON.stringify(chefRow?.role));
    check('chef password was hashed, not stored literally',
      typeof chefRow?.password_hash === 'string'
        && chefRow.password_hash.startsWith('$2')
        && chefRow.password_hash !== chefPassword,
      String(chefRow?.password_hash).slice(0, 7));

    const chefLogin = await req('POST', '/api/auth/login', { body: { email: chefEmail, password: chefPassword } });
    check('new chef can sign in', chefLogin.status === 200, `status=${chefLogin.status} ${chefLogin.json?.message || ''}`);
    check('chef session carries role chef', chefLogin.json?.user?.role === 'chef', JSON.stringify(chefLogin.json?.user?.role));

    const chefRemoved = await req('DELETE', `/api/chefs/${createdChefId}`, { token });
    check('DELETE /api/chefs/:id -> 200', chefRemoved.status === 200, `status=${chefRemoved.status}`);
    const chefAfterDelete = await prisma.user.findUnique({ where: { id: createdChefId }, select: { is_active: true, role: true } });
    check('removed chef is deactivated in Postgres',
      chefAfterDelete?.is_active === false && chefAfterDelete?.role === 'customer',
      JSON.stringify(chefAfterDelete));

    // Reverting the role keeps the account at the shape the other assertions saw.
    await prisma.user.update({ where: { id: createdId }, data: { role: 'customer' } });
  } catch (err) {
    failed++;
    console.error('\nSMOKE CRASHED:', err.message);
  } finally {
    // Remove the account this run created so re-runs stay clean.
    // Order fan-outs notify staff accounts, which are not ours to keep: delete
    // every notification that appeared after the watermark.
    try {
      await prisma.notification.deleteMany({ where: { created_at: { gt: notifWatermark } } });
    } catch { /* best effort */ }
    // Phase 6.3 Batch A leftovers (a failed assertion can skip the route deletes).
    if (aTableId) {
      try { await prisma.restaurantTable.delete({ where: { id: aTableId } }); } catch { /* best effort */ }
    }
    if (aReservationId) {
      try { await prisma.reservation.delete({ where: { id: aReservationId } }); } catch { /* best effort */ }
    }
    if (aCateringId) {
      try { await prisma.cateringOrder.delete({ where: { id: aCateringId } }); } catch { /* best effort */ }
    }
    // Phase 6.3 Batch B leftovers.
    if (bAssignmentId) {
      try { await prisma.chefOrderAssignment.deleteMany({ where: { id: bAssignmentId } }); } catch { /* best effort */ }
    }
    if (bShiftId) {
      try { await prisma.shiftLog.deleteMany({ where: { id: bShiftId } }); } catch { /* best effort */ }
    }
    if (bChefId) {
      try { await prisma.chefOrderAssignment.deleteMany({ where: { chef_id: bChefId } }); } catch { /* best effort */ }
      try { await prisma.chefShift.deleteMany({ where: { chef_id: bChefId } }); } catch { /* best effort */ }
      try { await prisma.chefProfile.deleteMany({ where: { user_id: bChefId } }); } catch { /* best effort */ }
      try { await prisma.user.delete({ where: { id: bChefId } }); } catch { /* best effort */ }
    }
    if (bStationId) {
      try { await prisma.kitchenStation.delete({ where: { id: bStationId } }); } catch { /* best effort */ }
    }
    if (bGiftCardId) {
      try { await prisma.giftCardTransaction.deleteMany({ where: { gift_card_id: bGiftCardId } }); } catch { /* best effort */ }
      try { await prisma.giftCard.delete({ where: { id: bGiftCardId } }); } catch { /* best effort */ }
    }
    // Phase 6.3 Batch C leftovers (routes delete on success; this covers failures).
    if (cLeaveId) {
      try { await prisma.leave.deleteMany({ where: { id: cLeaveId } }); } catch { /* best effort */ }
    }
    if (cAnnouncementId) {
      try { await prisma.announcement.deleteMany({ where: { id: cAnnouncementId } }); } catch { /* best effort */ }
    }
    if (cContactId) {
      try { await prisma.contactMessage.deleteMany({ where: { id: cContactId } }); } catch { /* best effort */ }
    }
    if (cBudgetId) {
      try { await prisma.budgetEntry.deleteMany({ where: { id: cBudgetId } }); } catch { /* best effort */ }
    }
    try { await prisma.budgetEntry.deleteMany({ where: { title: { startsWith: 'smoke-bulk-' } } }); } catch { /* best effort */ }
    for (const id of cWasteIds) {
      try { await prisma.wasteLog.deleteMany({ where: { id } }); } catch { /* best effort */ }
    }
    // The pricing engine is shared state: put the mutated fields back.
    if (cPriceId && cPriceOrig) {
      try { await prisma.deliveryPricing.update({ where: { id: cPriceId }, data: cPriceOrig }); } catch { /* best effort */ }
    }
    if (createdChefId) {
      try { await prisma.user.delete({ where: { id: createdChefId } }); } catch { /* best effort */ }
    }
    if (createdIngredientId) {
      try { await prisma.ingredient.delete({ where: { id: createdIngredientId } }); } catch { /* best effort */ }
    }
    for (const id of createdFeedbackIds) {
      try { await prisma.feedback.deleteMany({ where: { id } }); } catch { /* best effort */ }
    }
    for (const id of createdReviewIds) {
      try { await prisma.review.deleteMany({ where: { id } }); } catch { /* best effort */ }
    }
    for (const orderId of createdOrders) {
      try { await prisma.orderItem.deleteMany({ where: { order_id: orderId } }); } catch { /* best effort */ }
      try { await prisma.order.delete({ where: { id: orderId } }); } catch { /* best effort */ }
    }
    if (createdId) {
      try { await prisma.user.delete({ where: { id: createdId } }); } catch { /* best effort */ }
    }
    await prisma.$disconnect();
    console.log(`\n${passed} passed, ${failed} failed`);
    process.exit(failed === 0 ? 0 : 1);
  }
})();
