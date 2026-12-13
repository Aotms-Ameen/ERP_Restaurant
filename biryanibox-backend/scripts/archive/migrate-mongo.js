// ARCHIVED (Phase 6.5): kept for reference only. Mongoose and the
// MONGO_URI env var were removed once every collection had been copied,
// so this script can no longer run — it must stay out of package.json scripts.
//
// One-off data migration: MongoDB -> Supabase Postgres (Prisma).
//
// Phase 1 scope: users + menu_items.
// Phase 4 scope: orders, order_items, cart_items, addresses.
// Phase 5a scope: ingredients, menu_recipes, deliveries.
// Phase 6 scope: reservations, restaurant_tables, catering_orders, loyalty_tiers,
//                loyalty_transactions, gift_cards, gift_card_transactions,
//                chef_profiles, chef_order_assignments, chef_shifts,
//                kitchen_stations, shift_logs, leaves, announcements,
//                contact_messages, budget_entries, waste_logs, delivery_pricings.
//
// Crucially, the original ObjectId hex is kept as the Postgres `id`. That keeps
// every existing foreign key valid and lets already-issued JWTs
// ({ id: <objectId> }) keep resolving, so nobody is forced to log in again.
//
// Collections are imported in dependency order because Phase 4 introduced real
// foreign keys (Mongo enforced none).
//
// Idempotent: rows are upserted by id, so the script can be re-run safely.
//
// Usage (before teardown): node prisma/migrate-mongo.js

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const mongoose = require('mongoose');
const prisma = require('../config/prisma');

const asDate = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const asNumber = (value, fallback = null) => {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(value);
  return Number.isNaN(num) ? fallback : num;
};

const asString = (value, fallback = null) => {
  if (value === null || value === undefined || value === '') return fallback;
  return String(value);
};

// ── users ────────────────────────────────────────────────────────────────────
function mapUser(doc) {
  const id = doc._id.toString();
  return {
    id,
    name:          asString(doc.name) || asString(doc.email) || 'Unnamed user',
    first_name:    asString(doc.first_name),
    last_name:     asString(doc.last_name),
    email:         asString(doc.email),
    phone:         asString(doc.phone),
    password_hash: asString(doc.password_hash),
    role:          asString(doc.role) || 'customer',
    avatar_url:    asString(doc.avatar_url),

    otp_code:    asString(doc.otp_code),
    otp_expires: asDate(doc.otp_expires),
    is_verified: doc.is_verified === true,

    dob:                     asDate(doc.dob),
    gender:                  asString(doc.gender),
    address:                 asString(doc.address),
    city:                    asString(doc.city),
    state:                   asString(doc.state),
    pincode:                 asString(doc.pincode),
    emergency_contact_name:  asString(doc.emergency_contact_name),
    emergency_contact_phone: asString(doc.emergency_contact_phone),
    joining_date:            asDate(doc.joining_date),
    id_proof_type:           asString(doc.id_proof_type),
    id_proof_number:         asString(doc.id_proof_number),
    bank_account:            asString(doc.bank_account),
    ifsc_code:               asString(doc.ifsc_code),
    salary:                  asNumber(doc.salary, 0),

    is_active:        doc.is_active !== false,
    is_approved:      doc.is_approved !== false,
    is_checked_in:    doc.is_checked_in === true,
    last_checkin_at:  asDate(doc.last_checkin_at),
    last_checkout_at: asDate(doc.last_checkout_at),
    disabled_reason:  asString(doc.disabled_reason),
    disabled_at:      asDate(doc.disabled_at),

    loyalty_points: asNumber(doc.loyalty_points, 0),
    order_count:    asNumber(doc.order_count, 0),
    total_spent:    asNumber(doc.total_spent, 0),
    reward_coupons: Array.isArray(doc.reward_coupons) ? doc.reward_coupons : null,

    vehicle_type:   asString(doc.vehicle_type),
    driver_rating:  asNumber(doc.driver_rating),
    delivery_count: asNumber(doc.delivery_count, 0),

    reset_token:  asString(doc.reset_token),
    reset_expire: asDate(doc.reset_expire),

    created_at: asDate(doc.created_at) || new Date(),
  };
}

// ── menuitems ────────────────────────────────────────────────────────────────
function mapMenuItem(doc) {
  const id = doc._id.toString();
  return {
    id,
    name:         asString(doc.name) || 'Unnamed item',
    description:  asString(doc.description),
    price:        asNumber(doc.price, 0),
    category:     asString(doc.category) || 'Biryani',
    image_url:    asString(doc.image_url),
    prep_time:    asNumber(doc.prep_time),
    rating:       asNumber(doc.rating, 0),
    spice_level:  asNumber(doc.spice_level, 1),
    is_veg:       doc.is_veg === true,
    is_halal:     doc.is_halal !== false,
    stock:        asNumber(doc.stock, 100),
    min_stock:    asNumber(doc.min_stock, 10),
    is_available: doc.is_available !== false,
    created_at:   asDate(doc.created_at) || new Date(),
  };
}

// ── orders ───────────────────────────────────────────────────────────────────
function mapOrder(doc) {
  const id = doc._id.toString();
  return {
    id,
    order_number: asString(doc.order_number),

    customer_id:  asString(doc.customer_id),
    waiter_id:    asString(doc.waiter_id),
    chef_id:      asString(doc.chef_id),
    served_by:    asString(doc.served_by),
    station_id:   asString(doc.station_id),
    table_number: asString(doc.table_number),

    subtotal:           asNumber(doc.subtotal, 0),
    coupon_discount:    asNumber(doc.coupon_discount, 0),
    gift_card_discount: asNumber(doc.gift_card_discount, 0),
    tier_discount:      asNumber(doc.tier_discount, 0),
    delivery_fee:       asNumber(doc.delivery_fee, 0),
    total:              asNumber(doc.total, 0),

    coupon_code:    asString(doc.coupon_code),
    gift_card_code: asString(doc.gift_card_code),

    status:                  asString(doc.status) || 'pending',
    confirmation_expires_at: asDate(doc.confirmation_expires_at),
    order_type:              asString(doc.order_type) || 'dine-in',
    payment_method:          asString(doc.payment_method),
    spiceness:               asString(doc.spiceness) || 'medium',
    rating:                  asNumber(doc.rating),
    feedback:                asString(doc.feedback),

    delivery_address:   asString(doc.delivery_address),
    delivery_notes:     asString(doc.delivery_notes),
    knock_bell:         doc.knock_bell !== false,
    pickup_extra_items: asString(doc.pickup_extra_items),
    distance_km:        asNumber(doc.distance_km),

    delivery_customer_name:  asString(doc.delivery_customer_name),
    delivery_customer_email: asString(doc.delivery_customer_email),
    delivery_customer_phone: asString(doc.delivery_customer_phone),

    customer_name:  asString(doc.customer_name),
    customer_phone: asString(doc.customer_phone),
    customer_email: asString(doc.customer_email),

    cooking_started_at:        asDate(doc.cooking_started_at),
    cooking_completed_at:      asDate(doc.cooking_completed_at),
    estimated_cooking_minutes: asNumber(doc.estimated_cooking_minutes, 20),
    cooking_duration_minutes:  asNumber(doc.cooking_duration_minutes),
    served_at:                 asDate(doc.served_at),
    paid_at:                   asDate(doc.paid_at),

    created_at: asDate(doc.created_at) || new Date(),
  };
}

// ── orderitems ───────────────────────────────────────────────────────────────
function mapOrderItem(doc) {
  const id = doc._id.toString();
  return {
    id,
    order_id:     asString(doc.order_id),
    menu_item_id: asString(doc.menu_item_id),
    name:         asString(doc.name),
    quantity:     asNumber(doc.quantity, 1),
    unit_price:   asNumber(doc.unit_price, 0),
  };
}

// ── cartitems ────────────────────────────────────────────────────────────────
function mapCartItem(doc) {
  const id = doc._id.toString();
  return {
    id,
    user_id:      asString(doc.user_id),
    menu_item_id: asString(doc.menu_item_id),
    quantity:     asNumber(doc.quantity, 1),
    added_at:     asDate(doc.added_at) || new Date(),
  };
}

// ── addresses ────────────────────────────────────────────────────────────────
function mapAddress(doc) {
  const id = doc._id.toString();
  return {
    id,
    user_id: asString(doc.user_id),
    label:   asString(doc.label),

    street:  asString(doc.street),
    city:    asString(doc.city),
    state:   asString(doc.state),
    pincode: asString(doc.pincode),
    address_line: asString(doc.address_line),

    type:       asString(doc.type) || 'home',
    is_default: doc.is_default === true,

    created_at: asDate(doc.created_at) || new Date(),
  };
}

// ── ingredients ──────────────────────────────────────────────────────────────
function mapIngredient(doc) {
  const id = doc._id.toString();
  return {
    id,
    name:      asString(doc.name) || 'Unnamed ingredient',
    unit:      asString(doc.unit) || 'units',
    stock:     asNumber(doc.stock, 0),
    min_stock: asNumber(doc.min_stock, 0),
    unit_cost: asNumber(doc.unit_cost, 0),
    category:  asString(doc.category) || 'other',

    date_added:  asDate(doc.date_added) || new Date(),
    expiry_date: asDate(doc.expiry_date),
    supplier:    asString(doc.supplier),
    notes:       asString(doc.notes),

    created_at: asDate(doc.created_at) || new Date(),
  };
}

// ── menurecipes ──────────────────────────────────────────────────────────────
function mapMenuRecipe(doc) {
  const id = doc._id.toString();
  return {
    id,
    menu_item_id:    asString(doc.menu_item_id),
    ingredient_id:   asString(doc.ingredient_id),
    qty_per_serving: asNumber(doc.qty_per_serving, 0),
  };
}

// ── deliveries ───────────────────────────────────────────────────────────────
function mapDelivery(doc) {
  const id = doc._id.toString();
  return {
    id,
    order_id:    asString(doc.order_id),
    driver_id:   asString(doc.driver_id),
    customer_id: asString(doc.customer_id),

    customer_name:  asString(doc.customer_name),
    customer_email: asString(doc.customer_email),
    phone:          asString(doc.phone),
    // NOT NULL in Postgres; Mongoose only enforced `required` on new saves, so a
    // legacy row can be missing it. Empty string keeps the import lossless.
    delivery_address: asString(doc.delivery_address) || '',
    delivery_notes:   asString(doc.delivery_notes),
    knock_bell:       doc.knock_bell !== false,

    status:      asString(doc.status) || 'pending',
    rejected_by: Array.isArray(doc.rejected_by) ? doc.rejected_by.map(String) : [],

    distance_km:      asNumber(doc.distance_km),
    // Int in Prisma vs double in Mongo
    estimated_mins:   doc.estimated_mins == null ? null : Math.round(asNumber(doc.estimated_mins, 0)),
    current_location: asString(doc.current_location),
    rider_lat:        asNumber(doc.rider_lat),
    rider_lng:        asNumber(doc.rider_lng),
    last_location_at: asDate(doc.last_location_at),
    delivery_fee:     asNumber(doc.delivery_fee, 40),

    waiter_dispatched: doc.waiter_dispatched === true,
    dispatched_at:     asDate(doc.dispatched_at),
    dispatched_by:     asString(doc.dispatched_by),

    order_placed_at: asDate(doc.order_placed_at) || new Date(),
    accepted_at:     asDate(doc.accepted_at),
    assigned_at:     asDate(doc.assigned_at),
    picked_up_at:    asDate(doc.picked_up_at),
    in_transit_at:   asDate(doc.in_transit_at),
    delivered_at:    asDate(doc.delivered_at),
    paid_at:         asDate(doc.paid_at),

    createdAt: asDate(doc.createdAt) || new Date(),
  };
}

// ── Phase 6, batch A: front-of-house ─────────────────────────────────────────
function mapKitchenStation(doc) {
  return {
    id: doc._id.toString(),
    name: asString(doc.name) || 'Unnamed station',
    handles_categories: Array.isArray(doc.handles_categories) ? doc.handles_categories.map(String) : [],
    capacity: Math.round(asNumber(doc.capacity, 5)),
    is_active: doc.is_active !== false,
  };
}

function mapRestaurantTable(doc) {
  const tableNumber = Math.round(asNumber(doc.table_number, 0));
  return {
    id: doc._id.toString(),
    table_number: tableNumber,
    label: asString(doc.label) || `Table ${tableNumber}`,
    capacity: Math.round(asNumber(doc.capacity, 4)),
    type: asString(doc.type) || 'regular',
    status: asString(doc.status) || 'available',
    waiter_id: asString(doc.waiter_id),
    is_active: doc.is_active !== false,
  };
}

function mapReservation(doc) {
  return {
    id: doc._id.toString(),
    customer_name: asString(doc.customer_name) || 'Guest',
    email: asString(doc.email),
    phone: asString(doc.phone),
    date: asDate(doc.date) || new Date(),
    time: asString(doc.time) || '',
    guests: Math.round(asNumber(doc.guests, 1)),
    notes: asString(doc.notes),
    status: asString(doc.status) || 'pending',
    table_assigned: asString(doc.table_assigned),
    table_reserved: doc.table_reserved === true,
    quotation_message: asString(doc.quotation_message),
    created_at: asDate(doc.created_at) || new Date(),
  };
}

function mapCateringOrder(doc) {
  return {
    id: doc._id.toString(),
    customer_name: asString(doc.customer_name) || 'Guest',
    email: asString(doc.email),
    phone: asString(doc.phone),
    event_type: asString(doc.event_type),
    event_date: asDate(doc.event_date) || new Date(),
    delivery_time: asString(doc.delivery_time),
    guest_count: Math.round(asNumber(doc.guest_count, 1)),
    venue: asString(doc.venue),
    menu_items: Array.isArray(doc.menu_items) ? doc.menu_items.map(String) : [],
    menu_selection: asString(doc.menu_selection),
    package_id: asString(doc.package_id),
    quote_value: asNumber(doc.quote_value),
    budget: asNumber(doc.budget),
    total_price: asNumber(doc.total_price),
    status: asString(doc.status) || 'pending',
    notes: asString(doc.notes),
    reminder_24h_sent: doc.reminder_24h_sent === true,
    created_at: asDate(doc.created_at) || new Date(),
  };
}

// ── Phase 6, batch B: staff, loyalty and money ───────────────────────────────
function mapLoyaltyTier(doc) {
  return {
    id: doc._id.toString(),
    name: asString(doc.name) || 'Unknown',
    min_points: Math.round(asNumber(doc.min_points, 0)),
    max_points: doc.max_points == null ? null : Math.round(asNumber(doc.max_points, 0)),
    discount_percent: asNumber(doc.discount_percent, 0),
    perks: Array.isArray(doc.perks) ? doc.perks.map(String) : [],
  };
}

function mapLoyaltyTransaction(doc) {
  return {
    id: doc._id.toString(),
    user_id: asString(doc.user_id),
    order_id: asString(doc.order_id),
    type: asString(doc.type) || 'adjust',
    points: Math.round(asNumber(doc.points, 0)),
    description: asString(doc.description),
    created_at: asDate(doc.created_at) || new Date(),
  };
}

function mapGiftCard(doc) {
  return {
    id: doc._id.toString(),
    code: asString(doc.code) || 'UNKNOWN',
    denomination: asNumber(doc.denomination, 0),
    balance: asNumber(doc.balance, 0),
    sender_name: asString(doc.sender_name),
    sender_email: asString(doc.sender_email),
    sent_by_user_id: asString(doc.sent_by_user_id),
    receiver_name: asString(doc.receiver_name),
    receiver_email: asString(doc.receiver_email),
    purchased_by: asString(doc.purchased_by),
    recipient_name: asString(doc.recipient_name),
    recipient_contact: asString(doc.recipient_contact),
    delivery_method: asString(doc.delivery_method) || 'email',
    status: asString(doc.status) || 'active',
    expiry_date: asDate(doc.expiry_date),
    email_sent: doc.email_sent === true,
    redeemed_by_order_id: asString(doc.redeemed_by_order_id),
    redeemed_at: asDate(doc.redeemed_at),
    created_at: asDate(doc.created_at) || new Date(),
  };
}

function mapGiftCardTransaction(doc) {
  return {
    id: doc._id.toString(),
    gift_card_id: asString(doc.gift_card_id),
    order_id: asString(doc.order_id),
    amount_used: asNumber(doc.amount_used, 0),
    used_at: asDate(doc.used_at) || new Date(),
  };
}

function mapChefProfile(doc) {
  return {
    id: doc._id.toString(),
    user_id: asString(doc.user_id),
    specialization: asString(doc.specialization),
    station_id: asString(doc.station_id),
    experience_years: Math.round(asNumber(doc.experience_years, 0)),
    status: asString(doc.status) || 'active',
    orders_completed: Math.round(asNumber(doc.orders_completed, 0)),
    avg_prep_time_mins: asNumber(doc.avg_prep_time_mins, 0),
    rating: asNumber(doc.rating, 0),
    created_at: asDate(doc.created_at) || new Date(),
  };
}

function mapChefOrderAssignment(doc) {
  return {
    id: doc._id.toString(),
    order_id: asString(doc.order_id),
    chef_id: asString(doc.chef_id),
    station_id: asString(doc.station_id),
    status: asString(doc.status) || 'queued',
    assigned_at: asDate(doc.assigned_at) || new Date(),
    started_at: asDate(doc.started_at),
    completed_at: asDate(doc.completed_at),
  };
}

function mapChefShift(doc) {
  return {
    id: doc._id.toString(),
    chef_id: asString(doc.chef_id),
    date: asDate(doc.date) || new Date(),
    start_time: asString(doc.start_time) || '',
    end_time: asString(doc.end_time) || '',
    station_id: asString(doc.station_id),
    notes: asString(doc.notes),
  };
}

function mapShiftLog(doc) {
  return {
    id: doc._id.toString(),
    user_id: asString(doc.user_id),
    role: asString(doc.role),
    check_in: asDate(doc.check_in),
    check_out: asDate(doc.check_out),
    date: asString(doc.date),
    duration_minutes: doc.duration_minutes == null ? null : Math.round(asNumber(doc.duration_minutes, 0)),
    notes: asString(doc.notes),
    status: asString(doc.status) || 'active',
    created_at: asDate(doc.created_at) || new Date(),
  };
}

// ── Phase 6, batch C: back-office ────────────────────────────────────────────
function mapLeave(doc) {
  return {
    id: doc._id.toString(),
    user_id: asString(doc.user_id),
    role: asString(doc.role) || 'waiter',
    leave_type: asString(doc.leave_type) || 'casual',
    from_date: asDate(doc.from_date) || new Date(),
    to_date: asDate(doc.to_date) || new Date(),
    days: Math.round(asNumber(doc.days, 1)),
    reason: asString(doc.reason) || '',
    status: asString(doc.status) || 'pending',
    approved_by: asString(doc.approved_by),
    approved_at: asDate(doc.approved_at),
    remarks: asString(doc.remarks),
    created_at: asDate(doc.created_at) || new Date(),
  };
}

function mapAnnouncement(doc) {
  return {
    id: doc._id.toString(),
    title: asString(doc.title) || 'Untitled',
    message: asString(doc.message) || '',
    priority: asString(doc.priority) || 'normal',
    target_roles: Array.isArray(doc.target_roles) ? doc.target_roles.map(String) : [],
    is_active: doc.is_active !== false,
    created_by: asString(doc.created_by),
    scheduled_date: asDate(doc.scheduled_date),
    is_scheduled: doc.is_scheduled === true,
    is_festival: doc.is_festival === true,
    festival_name: asString(doc.festival_name) || '',
    has_offer: doc.has_offer === true,
    offer_discount: asNumber(doc.offer_discount, 0),
    offer_scope: asString(doc.offer_scope) || 'all',
    offer_items: Array.isArray(doc.offer_items) ? doc.offer_items.map(String) : [],
    created_at: asDate(doc.created_at) || new Date(),
  };
}

function mapContactMessage(doc) {
  return {
    id: doc._id.toString(),
    name: asString(doc.name) || 'Unknown',
    email: asString(doc.email) || '',
    date_requested: asDate(doc.date_requested),
    guest_count: doc.guest_count == null ? null : Math.round(asNumber(doc.guest_count, 1)),
    message: asString(doc.message),
    status: asString(doc.status) || 'new',
    created_at: asDate(doc.created_at) || new Date(),
  };
}

function mapBudgetEntry(doc) {
  return {
    id: doc._id.toString(),
    title: asString(doc.title) || 'Untitled',
    amount: asNumber(doc.amount, 0),
    category: asString(doc.category) || 'other',
    // NOT NULL in Postgres; Mongoose only enforced `required` on new saves.
    entry_type: asString(doc.entry_type) || 'expense',
    period: asString(doc.period) || 'one-time',
    date: asDate(doc.date) || new Date(),
    created_by: asString(doc.created_by),
    notes: asString(doc.notes),
    created_at: asDate(doc.created_at) || new Date(),
  };
}

function mapWasteLog(doc) {
  return {
    id: doc._id.toString(),
    ingredient_id: asString(doc.ingredient_id),
    menu_item_id: asString(doc.menu_item_id),
    item_type: asString(doc.item_type) || 'ingredient',
    item_name: asString(doc.item_name) || 'Unknown item',
    quantity_wasted: asNumber(doc.quantity_wasted, 0),
    unit: asString(doc.unit),
    unit_cost_at_time: asNumber(doc.unit_cost_at_time, 0),
    total_loss: asNumber(doc.total_loss, 0),
    reason: asString(doc.reason) || 'spoilage',
    notes: asString(doc.notes),
    logged_by: asString(doc.logged_by),
    created_at: asDate(doc.created_at) || new Date(),
  };
}

function mapDeliveryPricing(doc) {
  const peakHours = Array.isArray(doc.peak_hours)
    ? doc.peak_hours.map(w => ({
        start: Math.round(asNumber(w && w.start, 0)),
        end: Math.round(asNumber(w && w.end, 0)),
      }))
    : [];
  return {
    id: doc._id.toString(),
    name: asString(doc.name) || 'default',
    is_active: doc.is_active !== false,
    base_price: asNumber(doc.base_price, 30),
    base_km: asNumber(doc.base_km, 3),
    per_km_rate: asNumber(doc.per_km_rate, 10),
    max_delivery_km: asNumber(doc.max_delivery_km, 15),
    peak_hour_charge: asNumber(doc.peak_hour_charge, 20),
    peak_hours: peakHours,
    late_night_charge: asNumber(doc.late_night_charge, 15),
    late_night_start: Math.round(asNumber(doc.late_night_start, 22)),
    late_night_end: Math.round(asNumber(doc.late_night_end, 6)),
    small_order_fee: asNumber(doc.small_order_fee, 20),
    small_order_threshold: asNumber(doc.small_order_threshold, 199),
    free_delivery_threshold: asNumber(doc.free_delivery_threshold, 599),
    surge_multiplier: asNumber(doc.surge_multiplier, 1.0),
    surge_active: doc.surge_active === true,
    createdAt: asDate(doc.createdAt) || new Date(),
  };
}

// `updatedAt` is Prisma-managed (@updatedAt), so it cannot be written through a
// normal create. A parameterized raw UPDATE pins it to the Mongo value.
// Mongoose stored the field under whatever name the schema's `timestamps` option
// gave it — `updatedAt` for most models, `updated_at` for Order.
async function pinUpdatedAt(table, column, id, value) {
  const date = asDate(value);
  if (!date) return;
  await prisma.$executeRawUnsafe(
    `UPDATE "${table}" SET "${column}" = $1 WHERE id = $2`,
    date,
    id,
  );
}

// Prisma error messages start with a newline, so `err.message.split('\n')[0]`
// was empty and every failure printed as "failed <id>:". Take the first
// non-empty line instead.
const errorReason = (err) => {
  const text = String((err && err.message) || err || '');
  const first = text.split('\n').map(s => s.trim()).filter(Boolean)[0];
  return first || (err && err.code) || 'unknown error';
};

async function migrateCollection({ collection, model, mapper, table, updatedAtColumn, fkChecks = [] }) {
  const docs = await mongoose.connection.db.collection(collection).find({}).toArray();
  let written = 0;
  let failed = 0;
  let skipped = 0;

  for (const doc of docs) {
    const data = mapper(doc);

    // Mongo enforced no referential integrity, so a row can point at a user or
    // order that was deleted long ago. Phase 4+ tables have real foreign keys
    // and reject exactly those rows. Resolve each reference before the insert:
    // optional columns are nulled (what populate() already returned), required
    // ones mean the row is a ghost — skip it and print why.
    let drop = false;
    for (const check of fkChecks) {
      const value = data[check.field];
      if (value === null || value === undefined) {
        if (check.nullable) continue;
        console.log(`  [${collection}] skip ${data.id}: ${check.field} is empty`);
        skipped++;
        drop = true;
        break;
      }
      const parent = await prisma[check.delegate].findUnique({ where: { id: value }, select: { id: true } });
      if (parent) continue;
      if (check.nullable) {
        data[check.field] = null;
        continue;
      }
      console.log(`  [${collection}] skip ${data.id}: ${check.field}=${value} has no row in ${check.delegate}`);
      skipped++;
      drop = true;
      break;
    }
    if (drop) continue;

    try {
      await prisma[model].upsert({
        where: { id: data.id },
        update: data,
        create: data,
      });
      if (updatedAtColumn) {
        await pinUpdatedAt(table, updatedAtColumn, data.id, doc.updated_at ?? doc.updatedAt);
      }
      written++;
    } catch (err) {
      failed++;
      console.error(`  [${collection}] failed ${data.id}: ${errorReason(err)}`);
    }
  }

  console.log(`${collection.padEnd(14)} mongo=${String(docs.length).padStart(4)}  written=${String(written).padStart(4)}  skipped=${String(skipped).padStart(3)}  failed=${failed}`);
  return { total: docs.length, written, skipped, failed };
}

(async () => {
  console.log('Connecting to MongoDB...');
  await mongoose.connect(process.env.MONGO_URI);
  console.log(`Connected: ${mongoose.connection.host}\n`);

  const results = [];
  results.push(await migrateCollection({
    collection: 'users',
    model: 'user',
    mapper: mapUser,
    table: 'users',
    updatedAtColumn: 'updatedAt',
  }));
  results.push(await migrateCollection({
    collection: 'menuitems',
    model: 'menuItem',
    mapper: mapMenuItem,
    table: 'menu_items',
    updatedAtColumn: 'updatedAt',
  }));

  // ── Phase 4: commerce, in FK dependency order ──
  results.push(await migrateCollection({
    collection: 'orders',
    model: 'order',
    mapper: mapOrder,
    table: 'orders',
    updatedAtColumn: 'updated_at',
  }));
  results.push(await migrateCollection({
    collection: 'orderitems',
    model: 'orderItem',
    mapper: mapOrderItem,
    table: 'order_items',
  }));
  results.push(await migrateCollection({
    collection: 'cartitems',
    model: 'cartItem',
    mapper: mapCartItem,
    table: 'cart_items',
  }));
  results.push(await migrateCollection({
    collection: 'addresses',
    model: 'address',
    mapper: mapAddress,
    table: 'addresses',
  }));

  // ── Phase 5a: inventory + delivery ──
  // ingredients before menu_recipes (FK), deliveries after orders and users (FK).
  results.push(await migrateCollection({
    collection: 'ingredients',
    model: 'ingredient',
    mapper: mapIngredient,
    table: 'ingredients',
    updatedAtColumn: 'updatedAt',
  }));
  results.push(await migrateCollection({
    collection: 'menurecipes',
    model: 'menuRecipe',
    mapper: mapMenuRecipe,
    table: 'menu_recipes',
  }));
  results.push(await migrateCollection({
    collection: 'deliveries',
    model: 'delivery',
    mapper: mapDelivery,
    table: 'deliveries',
    updatedAtColumn: 'updatedAt',
  }));

  // ── Phase 6: FK order is kitchen stations -> staff -> money -> back-office ──
  results.push(await migrateCollection({
    collection: 'kitchenstations',
    model: 'kitchenStation',
    mapper: mapKitchenStation,
    table: 'kitchen_stations',
  }));
  results.push(await migrateCollection({
    collection: 'restauranttables',
    model: 'restaurantTable',
    mapper: mapRestaurantTable,
    table: 'restaurant_tables',
    fkChecks: [{ field: 'waiter_id', delegate: 'user', nullable: true }],
  }));
  results.push(await migrateCollection({
    collection: 'loyaltytiers',
    model: 'loyaltyTier',
    mapper: mapLoyaltyTier,
    table: 'loyalty_tiers',
  }));
  results.push(await migrateCollection({
    collection: 'loyaltytransactions',
    model: 'loyaltyTransaction',
    mapper: mapLoyaltyTransaction,
    table: 'loyalty_transactions',
    updatedAtColumn: 'updatedAt',
    fkChecks: [
      { field: 'user_id', delegate: 'user', nullable: false },
      { field: 'order_id', delegate: 'order', nullable: true },
    ],
  }));
  results.push(await migrateCollection({
    collection: 'chefprofiles',
    model: 'chefProfile',
    mapper: mapChefProfile,
    table: 'chef_profiles',
    updatedAtColumn: 'updatedAt',
    fkChecks: [
      { field: 'user_id', delegate: 'user', nullable: false },
      { field: 'station_id', delegate: 'kitchenStation', nullable: true },
    ],
  }));
  results.push(await migrateCollection({
    collection: 'cheforderassignments',
    model: 'chefOrderAssignment',
    mapper: mapChefOrderAssignment,
    table: 'chef_order_assignments',
    fkChecks: [
      { field: 'order_id', delegate: 'order', nullable: false },
      { field: 'chef_id', delegate: 'user', nullable: false },
      { field: 'station_id', delegate: 'kitchenStation', nullable: true },
    ],
  }));
  results.push(await migrateCollection({
    collection: 'chefshifts',
    model: 'chefShift',
    mapper: mapChefShift,
    table: 'chef_shifts',
    fkChecks: [
      { field: 'chef_id', delegate: 'user', nullable: false },
      { field: 'station_id', delegate: 'kitchenStation', nullable: true },
    ],
  }));
  results.push(await migrateCollection({
    collection: 'giftcards',
    model: 'giftCard',
    mapper: mapGiftCard,
    table: 'gift_cards',
    updatedAtColumn: 'updatedAt',
    fkChecks: [
      { field: 'sent_by_user_id', delegate: 'user', nullable: true },
      { field: 'redeemed_by_order_id', delegate: 'order', nullable: true },
    ],
  }));
  results.push(await migrateCollection({
    collection: 'giftcardtransactions',
    model: 'giftCardTransaction',
    mapper: mapGiftCardTransaction,
    table: 'gift_card_transactions',
    fkChecks: [
      { field: 'gift_card_id', delegate: 'giftCard', nullable: false },
      { field: 'order_id', delegate: 'order', nullable: true },
    ],
  }));
  results.push(await migrateCollection({
    collection: 'shiftlogs',
    model: 'shiftLog',
    mapper: mapShiftLog,
    table: 'shift_logs',
    updatedAtColumn: 'updated_at',
    fkChecks: [{ field: 'user_id', delegate: 'user', nullable: false }],
  }));
  results.push(await migrateCollection({
    collection: 'leaves',
    model: 'leave',
    mapper: mapLeave,
    table: 'leaves',
    updatedAtColumn: 'updated_at',
    fkChecks: [
      { field: 'user_id', delegate: 'user', nullable: false },
      { field: 'approved_by', delegate: 'user', nullable: true },
    ],
  }));
  results.push(await migrateCollection({
    collection: 'reservations',
    model: 'reservation',
    mapper: mapReservation,
    table: 'reservations',
    updatedAtColumn: 'updatedAt',
  }));
  results.push(await migrateCollection({
    collection: 'cateringorders',
    model: 'cateringOrder',
    mapper: mapCateringOrder,
    table: 'catering_orders',
    updatedAtColumn: 'updatedAt',
  }));
  results.push(await migrateCollection({
    collection: 'announcements',
    model: 'announcement',
    mapper: mapAnnouncement,
    table: 'announcements',
    updatedAtColumn: 'updated_at',
    fkChecks: [{ field: 'created_by', delegate: 'user', nullable: true }],
  }));
  results.push(await migrateCollection({
    collection: 'contactmessages',
    model: 'contactMessage',
    mapper: mapContactMessage,
    table: 'contact_messages',
    updatedAtColumn: 'updatedAt',
  }));
  results.push(await migrateCollection({
    collection: 'budgetentries',
    model: 'budgetEntry',
    mapper: mapBudgetEntry,
    table: 'budget_entries',
    updatedAtColumn: 'updated_at',
    fkChecks: [{ field: 'created_by', delegate: 'user', nullable: true }],
  }));
  results.push(await migrateCollection({
    collection: 'wastelogs',
    model: 'wasteLog',
    mapper: mapWasteLog,
    table: 'waste_logs',
    updatedAtColumn: 'updated_at',
    fkChecks: [
      { field: 'ingredient_id', delegate: 'ingredient', nullable: true },
      { field: 'menu_item_id', delegate: 'menuItem', nullable: true },
      { field: 'logged_by', delegate: 'user', nullable: true },
    ],
  }));
  results.push(await migrateCollection({
    collection: 'deliverypricings',
    model: 'deliveryPricing',
    mapper: mapDeliveryPricing,
    table: 'delivery_pricings',
    updatedAtColumn: 'updatedAt',
  }));

  console.log('\nVerifying Postgres row counts...');
  const counts = {
    users:        await prisma.user.count(),
    menu_items:   await prisma.menuItem.count(),
    orders:       await prisma.order.count(),
    order_items:  await prisma.orderItem.count(),
    cart_items:   await prisma.cartItem.count(),
    addresses:    await prisma.address.count(),
    ingredients:  await prisma.ingredient.count(),
    menu_recipes: await prisma.menuRecipe.count(),
    deliveries:   await prisma.delivery.count(),

    restaurant_tables:     await prisma.restaurantTable.count(),
    reservations:          await prisma.reservation.count(),
    catering_orders:       await prisma.cateringOrder.count(),
    loyalty_tiers:         await prisma.loyaltyTier.count(),
    loyalty_transactions:  await prisma.loyaltyTransaction.count(),
    gift_cards:            await prisma.giftCard.count(),
    gift_card_transactions: await prisma.giftCardTransaction.count(),
    chef_profiles:         await prisma.chefProfile.count(),
    chef_order_assignments: await prisma.chefOrderAssignment.count(),
    chef_shifts:           await prisma.chefShift.count(),
    kitchen_stations:      await prisma.kitchenStation.count(),
    shift_logs:            await prisma.shiftLog.count(),
    leaves:                await prisma.leave.count(),
    announcements:         await prisma.announcement.count(),
    contact_messages:      await prisma.contactMessage.count(),
    budget_entries:        await prisma.budgetEntry.count(),
    waste_logs:            await prisma.wasteLog.count(),
    delivery_pricings:     await prisma.deliveryPricing.count(),
  };
  for (const [table, count] of Object.entries(counts)) {
    console.log(`${table.padEnd(12)} postgres=${count}`);
  }

  const failed = results.reduce((sum, r) => sum + r.failed, 0);
  const skipped = results.reduce((sum, r) => sum + (r.skipped || 0), 0);
  console.log(
    failed === 0
      ? `\nMigration completed with no errors.${skipped ? ` ${skipped} orphan row(s) skipped — see the skip lines above.` : ''}`
      : `\nCompleted with ${failed} row error(s) and ${skipped} skipped row(s).`,
  );

  await mongoose.disconnect();
  await prisma.$disconnect();
  process.exit(failed === 0 ? 0 : 1);
})().catch(async (err) => {
  console.error('MIGRATION FAILED:', err);
  try { await mongoose.disconnect(); } catch {}
  try { await prisma.$disconnect(); } catch {}
  process.exit(1);
});
