const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'qa-test-jwt-secret-do-not-use-in-production';
const SECRET = process.env.JWT_SECRET;

// Stub Prisma before any route module is loaded so no real database client is
// created and every query is answered locally.
const userRow = {
  id: 'user-1',
  name: 'Test Customer',
  email: 'test@example.com',
  role: 'customer',
  is_active: true,
  is_approved: true,
  token_version: 1,
};

const state = {
  reservationFindManyCalls: [],
  reservationRows: [],
  reservationById: null,
  feedbackCreateData: null,
};

const fakePrisma = {
  user: {
    findUnique: async ({ where }) => (where && where.id === userRow.id ? userRow : null),
  },
  reservation: {
    findMany: async (args) => {
      state.reservationFindManyCalls.push(args);
      return state.reservationRows;
    },
    findUnique: async ({ where }) => (state.reservationById && where.id === state.reservationById.id ? state.reservationById : null),
    update: async () => { throw new Error('update should not be called in these tests'); },
  },
  feedback: {
    create: async ({ data }) => {
      state.feedbackCreateData = data;
      return { id: 'fb-1', ...data };
    },
  },
};

const prismaPath = require.resolve('../config/prisma');
require.cache[prismaPath] = {
  id: prismaPath,
  filename: prismaPath,
  loaded: true,
  exports: fakePrisma,
};

const reservationsRouter = require('../routes/reservations');
const feedbackRouter = require('../routes/Feedback');

const app = express();
app.use(express.json());
app.use('/api/reservations', reservationsRouter);
app.use('/api/feedback', feedbackRouter);
app.use((err, _req, res, _next) => {
  res.status(500).json({ success: false, message: err.message });
});

const server = app.listen(0);
const baseUrl = () => `http://127.0.0.1:${server.address().port}`;

test.after(() => new Promise((resolve) => server.close(resolve)));

const customerToken = () => jwt.sign({ id: userRow.id, purpose: 'access', tv: 1 }, SECRET, { expiresIn: '1h' });

test('public reservation search requires a phone or email', async () => {
  state.reservationFindManyCalls = [];
  const res = await fetch(`${baseUrl()}/api/reservations/public/search?name=Test`);
  const body = await res.json();
  assert.equal(res.status, 400);
  assert.equal(body.success, false);
  assert.equal(state.reservationFindManyCalls.length, 0);
});

test('public reservation search matches exactly and hides private fields', async () => {
  state.reservationFindManyCalls = [];
  state.reservationRows = [{
    id: 'res-1',
    customer_name: 'Test Customer',
    date: '2026-12-24T00:00:00.000Z',
    time: '7:30 PM',
    guests: 4,
    status: 'confirmed',
    table_assigned: 'T1',
    email: 'secret@example.com',
    phone: '9876543210',
    notes: 'private note',
  }];

  const res = await fetch(`${baseUrl()}/api/reservations/public/search?phone=9876543210`);
  const body = await res.json();

  assert.equal(res.status, 200);
  assert.equal(body.count, 1);
  assert.equal(state.reservationFindManyCalls.length, 1);
  const where = state.reservationFindManyCalls[0].where;
  assert.deepEqual(where.OR, [{ phone: { equals: '9876543210', mode: 'insensitive' } }]);

  const row = body.data[0];
  assert.equal(row._id, 'res-1');
  assert.equal(row.status, 'confirmed');
  assert.equal(row.email, undefined);
  assert.equal(row.phone, undefined);
  assert.equal(row.notes, undefined);
});

test('a customer cannot read another customer reservation by id', async () => {
  state.reservationById = {
    id: 'res-2',
    customer_name: 'Someone Else',
    email: 'other@example.com',
    date: new Date('2026-12-24T00:00:00.000Z'),
    time: '8:00 PM',
    guests: 2,
    status: 'pending',
  };

  const res = await fetch(`${baseUrl()}/api/reservations/res-2`, {
    headers: { authorization: `Bearer ${customerToken()}` },
  });
  const body = await res.json();
  assert.equal(res.status, 403);
  assert.equal(body.message, 'Access denied');
});

test('a customer can read their own reservation', async () => {
  state.reservationById = {
    id: 'res-3',
    customer_name: 'Test Customer',
    email: 'test@example.com',
    date: new Date('2026-12-24T00:00:00.000Z'),
    time: '8:00 PM',
    guests: 2,
    status: 'pending',
  };

  const res = await fetch(`${baseUrl()}/api/reservations/res-3`, {
    headers: { authorization: `Bearer ${customerToken()}` },
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.data.customer_name, 'Test Customer');
});

test('customers cannot modify reservations through PUT', async () => {
  const res = await fetch(`${baseUrl()}/api/reservations/res-3`, {
    method: 'PUT',
    headers: { authorization: `Bearer ${customerToken()}`, 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'confirmed' }),
  });
  const body = await res.json();
  assert.equal(res.status, 403);
  assert.equal(body.success, false);
});

test('anonymous feedback cannot be attached to a customer account', async () => {
  state.feedbackCreateData = null;
  const res = await fetch(`${baseUrl()}/api/feedback`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      rating: 5,
      customer_email: 'guest@example.com',
      customer_name: 'Guest',
      message: 'Great food',
      customer_id: 'victim-account-id',
    }),
  });
  const body = await res.json();
  assert.equal(res.status, 201);
  assert.equal(body.success, true);
  assert.equal(state.feedbackCreateData.customer_id, null);
});
