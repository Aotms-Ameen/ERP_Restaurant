// Minimal in-memory stand-in for the Prisma client — only the query shapes the
// review automation service and review-management routes actually use.
//
// Tests inject this into require.cache before requiring any route or service,
// so the real code runs (validation, filters, idempotency, notifications) with
// no database and no network.

'use strict';

const clone = (value) => {
  if (value == null) return value;
  if (value instanceof Date) return new Date(value.getTime());
  if (Array.isArray(value)) return value.map(clone);
  if (typeof value === 'object') {
    const out = {};
    for (const [key, val] of Object.entries(value)) out[key] = clone(val);
    return out;
  }
  return value;
};

function matchesScalar(value, cond) {
  if (cond === null) return value == null;
  if (cond === undefined) return true;
  if (cond instanceof Date) return value != null && new Date(value).getTime() === cond.getTime();
  if (Array.isArray(cond)) {
    return Array.isArray(value) ? value.some((item) => cond.includes(item)) : cond.includes(value);
  }
  if (typeof cond === 'object') {
    if ('contains' in cond) {
      if (value == null) return false;
      const hay = String(value);
      const needle = String(cond.contains);
      return cond.mode === 'insensitive'
        ? hay.toLowerCase().includes(needle.toLowerCase())
        : hay.includes(needle);
    }
    if ('in' in cond) return Array.isArray(cond.in) && cond.in.some((item) => matchesScalar(value, item));
    if ('not' in cond) return !matchesScalar(value, cond.not);
    if ('equals' in cond) return value === cond.equals;
    if ('gte' in cond || 'lte' in cond || 'gt' in cond || 'lt' in cond) {
      if (value == null) return false;
      const t = new Date(value).getTime();
      if (cond.gte !== undefined && !(t >= new Date(cond.gte).getTime())) return false;
      if (cond.lte !== undefined && !(t <= new Date(cond.lte).getTime())) return false;
      if (cond.gt !== undefined && !(t > new Date(cond.gt).getTime())) return false;
      if (cond.lt !== undefined && !(t < new Date(cond.lt).getTime())) return false;
      return true;
    }
    if (value == null || typeof value !== 'object') return false;
    return matchesWhere(value, cond);
  }
  return value === cond;
}

function matchesWhere(row, where = {}) {
  for (const [key, cond] of Object.entries(where || {})) {
    if (cond === undefined) continue;
    if (key === 'OR') {
      if (!(cond || []).some((clause) => matchesWhere(row, clause))) return false;
      continue;
    }
    if (key === 'AND') {
      const clauses = Array.isArray(cond) ? cond : [cond];
      if (!clauses.every((clause) => matchesWhere(row, clause))) return false;
      continue;
    }
    if (key === 'NOT') {
      if (matchesWhere(row, cond)) return false;
      continue;
    }
    const value = row[key];
    if (cond && typeof cond === 'object' && !Array.isArray(cond) && 'is' in cond) {
      if (cond.is === null) {
        if (value != null) return false;
        continue;
      }
      if (value == null || !matchesWhere(value, cond.is)) return false;
      continue;
    }
    if (!matchesScalar(value, cond)) return false;
  }
  return true;
}

function sortRows(rows, orderBy) {
  if (!orderBy) return rows;
  const specs = Array.isArray(orderBy) ? orderBy : [orderBy];
  return [...rows].sort((a, b) => {
    for (const spec of specs) {
      for (const [key, dir] of Object.entries(spec)) {
        const av = a[key];
        const bv = b[key];
        if (av == null && bv == null) continue;
        if (av == null) return dir === 'desc' ? 1 : -1;
        if (bv == null) return dir === 'desc' ? -1 : 1;
        const an = av instanceof Date ? av.getTime() : av;
        const bn = bv instanceof Date ? bv.getTime() : bv;
        if (an < bn) return dir === 'desc' ? 1 : -1;
        if (an > bn) return dir === 'desc' ? -1 : 1;
      }
    }
    return 0;
  });
}

function createFakePrisma() {
  const db = {
    users: [],
    orders: [],
    reviewRequests: [],
    customerReviews: [],
    whatsAppContacts: [],
    whatsAppConversations: [],
    whatsAppMessages: [],
    notifications: [],
    deviceTokens: [],
  };
  let seq = 0;
  const nextId = (prefix) => `${prefix}_${String(++seq).padStart(4, '0')}`;

  const byId = (rows, id) => (id == null ? null : rows.find((row) => row.id === id) || null);

  const hydrate = (model, row) => {
    if (!row) return null;
    const out = clone(row);
    if (model === 'customerReviews') {
      out.order = clone(byId(db.orders, row.order_id));
      out.request = row.request_id
        ? clone(byId(db.reviewRequests, row.request_id))
        : (row.feedback_token
          ? clone(db.reviewRequests.find((r) => r.feedback_token === row.feedback_token) || null)
          : null);
      out.assignedStaff = clone(byId(db.users, row.assigned_staff_id));
      out.approvedByUser = clone(byId(db.users, row.approved_by));
    } else if (model === 'reviewRequests') {
      out.order = clone(byId(db.orders, row.order_id));
      out.review = clone(db.customerReviews.find((r) => r.request_id === row.id) || null);
    } else if (model === 'whatsAppMessages') {
      out.conversation = clone(byId(db.whatsAppConversations, row.conversation_id));
    }
    return out;
  };

  const uniqueRules = {
    reviewRequests: ['id', 'order_id', 'feedback_token'],
    customerReviews: ['id', 'order_id', 'request_id', 'feedback_token'],
    whatsAppContacts: ['id', 'phone'],
    users: ['id'],
    orders: ['id'],
    notifications: ['id'],
  };

  const defaultsFor = (model) => {
    const now = new Date();
    if (model === 'reviewRequests') {
      return {
        sending_status: 'pending',
        delivery_status: null,
        attempt_count: 0,
        max_attempts: 3,
        next_retry_at: null,
        error_details: null,
        meta_message_id: null,
        sent_at: null,
        delivered_at: null,
        feedback_received_at: null,
        last_attempt_at: null,
        created_at: now,
        updated_at: now,
      };
    }
    if (model === 'customerReviews') {
      return {
        submitted_at: now,
        feedback_status: 'new',
        public_display: false,
        approved_at: null,
        approved_by: null,
        assigned_staff_id: null,
        resolution_status: 'none',
        resolution_notes: null,
        internal_notes: null,
        resolved_at: null,
        follow_up_required: false,
        sentiment: null,
        created_at: now,
        updated_at: now,
      };
    }
    if (model === 'whatsAppConversations') {
      return { status: 'open', last_message_at: now, created_at: now };
    }
    if (model === 'notifications') return { is_read: false, created_at: now };
    if (model === 'users') return { is_active: true, token_version: 0, created_at: now };
    if (model === 'orders') return { created_at: now, updated_at: now };
    return { created_at: now };
  };

  // Prisma exposes models in singular camelCase; the in-memory tables are keyed
  // by their plural collection names.
  const MODELS = {
    user: 'users',
    order: 'orders',
    reviewRequest: 'reviewRequests',
    customerReview: 'customerReviews',
    whatsAppContact: 'whatsAppContacts',
    whatsAppConversation: 'whatsAppConversations',
    whatsAppMessage: 'whatsAppMessages',
    notification: 'notifications',
    deviceToken: 'deviceTokens',
  };

  const api = {};

  for (const [modelName, model] of Object.entries(MODELS)) {
    const table = db[model];

    api[modelName] = {
      async findUnique({ where } = {}) {
        const rows = table.map((row) => hydrate(model, row));
        return rows.find((row) => matchesWhere(row, where || {})) || null;
      },

      async findFirst({ where, orderBy } = {}) {
        const rows = table.map((row) => hydrate(model, row)).filter((row) => matchesWhere(row, where || {}));
        return sortRows(rows, orderBy)[0] || null;
      },

      async findMany({ where, orderBy, take } = {}) {
        let rows = table.map((row) => hydrate(model, row)).filter((row) => matchesWhere(row, where || {}));
        rows = sortRows(rows, orderBy);
        if (take != null) rows = rows.slice(0, take);
        return rows;
      },

      async count({ where } = {}) {
        return table.map((row) => hydrate(model, row)).filter((row) => matchesWhere(row, where || {})).length;
      },

      async aggregate({ where, _avg } = {}) {
        const rows = table.map((row) => hydrate(model, row)).filter((row) => matchesWhere(row, where || {}));
        const result = { _avg: {} };
        for (const [field, enabled] of Object.entries(_avg || {})) {
          if (!enabled) continue;
          const values = rows.map((row) => row[field]).filter((value) => typeof value === 'number');
          result._avg[field] = values.length
            ? values.reduce((sum, value) => sum + value, 0) / values.length
            : null;
        }
        return result;
      },

      async create({ data = {} } = {}) {
        const row = { ...defaultsFor(model), ...clone(data) };
        if (!row.id) row.id = nextId(modelName.slice(0, 3));

        for (const field of uniqueRules[model] || []) {
          if (row[field] == null) continue;
          if (table.some((existing) => existing[field] === row[field])) {
            const err = new Error(`Unique constraint failed on ${model}.${field}`);
            err.code = 'P2002';
            throw err;
          }
        }

        table.push(row);
        return hydrate(model, row);
      },

      async createMany({ data = [] } = {}) {
        let count = 0;
        for (const item of data) {
          await api[modelName].create({ data: item });
          count += 1;
        }
        return { count };
      },

      async update({ where, data = {} } = {}) {
        const row = table.find((candidate) => matchesWhere(hydrate(model, candidate), where || {}));
        if (!row) {
          const err = new Error(`Record to update not found (${model})`);
          err.code = 'P2025';
          throw err;
        }
        Object.assign(row, clone(data));
        row.updated_at = new Date();
        return hydrate(model, row);
      },

      async updateMany({ where, data = {} } = {}) {
        let count = 0;
        for (const row of table) {
          if (!matchesWhere(hydrate(model, row), where || {})) continue;
          Object.assign(row, clone(data));
          row.updated_at = new Date();
          count += 1;
        }
        return { count };
      },
    };
  }

  const reset = () => {
    for (const rows of Object.values(db)) rows.length = 0;
    seq = 0;
  };

  return { ...api, _db: db, reset };
}

module.exports = { createFakePrisma, clone };
