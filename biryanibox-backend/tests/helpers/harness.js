// Shared test harness: stubs Prisma, the WhatsApp transports and the booking
// helpers, then loads the real review automation service and route module
// against those stubs.

'use strict';

const path = require('path');
const Module = require('module');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = process.env.NODE_ENV || 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'review-management-test-secret';

const backendRoot = path.resolve(__dirname, '..', '..');
const { createFakePrisma } = require('./fakePrisma');

const prisma = createFakePrisma();

function injectMock(relativePath, exports) {
  const resolved = require.resolve(path.join(backendRoot, relativePath));
  const mock = new Module(resolved, null);
  mock.filename = resolved;
  mock.loaded = true;
  mock.exports = exports;
  require.cache[resolved] = mock;
  return exports;
}

// ── Fake WhatsApp account + free-form sender ─────────────────────────────────
const waStub = {
  account: { id: 'wa_test_account', connected: true },
  async getAccount() {
    return waStub.account;
  },
  canSend(account) {
    return Boolean(account && account.connected);
  },
  async sendTemplate() {
    throw new Error('whatsappService.sendTemplate is not expected to be called directly');
  },
};

const botFlowStub = {
  calls: [],
  handler: async () => ({ status: 'sent', metaId: 'wamid.free-form' }),
  async sendLine(args) {
    botFlowStub.calls.push(args);
    return botFlowStub.handler(args);
  },
  reset() {
    botFlowStub.calls = [];
    botFlowStub.handler = async () => ({ status: 'sent', metaId: 'wamid.free-form' });
    waStub.account = { id: 'wa_test_account', connected: true };
  },
};

// ── Fake orderBooking helpers (the real module talks to Meta + many tables) ──
const orderBookingStub = {
  WINDOW_MS: 24 * 60 * 60 * 1000,
  withCountry: (digits) => (digits && /^\d{10}$/.test(digits) ? `91${digits}` : digits),
  async resolveOrderContact(order) {
    return {
      phone: String(order?.customer_phone || '').trim(),
      name: String(order?.customer_name || '').trim(),
      email: order?.customer_email || null,
    };
  },
  async upsertContact({ phone, name, email }) {
    const existing = await prisma.whatsAppContact.findUnique({ where: { phone } });
    if (existing) return existing;
    return prisma.whatsAppContact.create({ data: { phone, name: name || null, email: email || null } });
  },
  templateCalls: [],
  templateResult: null,
  async sendByApprovedTemplate(args) {
    orderBookingStub.templateCalls.push(args);
    if (typeof orderBookingStub.templateResult === 'function') {
      return orderBookingStub.templateResult(args);
    }
    return orderBookingStub.templateResult;
  },
  reset() {
    orderBookingStub.templateCalls = [];
    orderBookingStub.templateResult = null;
  },
};

injectMock('config/prisma.js', prisma);
injectMock('services/whatsappService.js', waStub);
injectMock('services/whatsappBotFlow.js', botFlowStub);
injectMock('services/orderBooking.js', orderBookingStub);
injectMock('utils/inboxBus.js', { publish: () => {} });
injectMock('services/push.js', {
  pushAsync: (promise) => (promise && typeof promise.catch === 'function' ? promise.catch(() => {}) : promise),
  async sendToTokens() {},
});

const reviewAutomation = require(path.join(backendRoot, 'services', 'reviewAutomation'));
const reviewManagementRouter = require(path.join(backendRoot, 'routes', 'reviewManagement'));

const reset = () => {
  prisma.reset();
  botFlowStub.reset();
  orderBookingStub.reset();
};

const signToken = (user) => jwt.sign(
  { id: user.id, role: user.role, tv: user.token_version || 0 },
  process.env.JWT_SECRET,
  { expiresIn: '1h' },
);

const seedUser = async (overrides = {}) => prisma.user.create({
  data: {
    name: 'Owner',
    role: 'owner',
    is_active: true,
    token_version: 0,
    ...overrides,
  },
});

module.exports = {
  backendRoot,
  prisma,
  waStub,
  botFlowStub,
  orderBookingStub,
  reviewAutomation,
  reviewManagementRouter,
  reset,
  signToken,
  seedUser,
};
