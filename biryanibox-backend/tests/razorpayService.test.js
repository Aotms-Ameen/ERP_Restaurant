const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');

// Dummy test-mode credentials only — never loaded from .env and never used to
// make network calls. The service reads process.env on every call.
process.env.RAZORPAY_KEY_ID = 'rzp_test_qadummykey';
process.env.RAZORPAY_KEY_SECRET = 'qa-dummy-key-secret';
process.env.RAZORPAY_WEBHOOK_SECRET = 'qa-dummy-webhook-secret';

const razorpay = require('../services/razorpayService');

const hmac = (secret, payload) =>
  crypto.createHmac('sha256', secret).update(payload).digest('hex');

test('reports test mode from the key prefix and is configured', () => {
  assert.equal(razorpay.mode(), 'test');
  assert.equal(razorpay.keyId(), 'rzp_test_qadummykey');
  assert.equal(razorpay.isConfigured(), true);
  assert.equal(razorpay.isWebhookConfigured(), true);
});

test('checkout signature verification accepts only the matching HMAC', () => {
  const payload = {
    razorpay_order_id: 'order_test_123',
    razorpay_payment_id: 'pay_test_456',
  };
  const signature = hmac('qa-dummy-key-secret', `${payload.razorpay_order_id}|${payload.razorpay_payment_id}`);

  const tampered = signature.slice(0, -1) + (signature.endsWith('a') ? 'b' : 'a');
  assert.equal(razorpay.verifyCheckoutSignature({ ...payload, razorpay_signature: signature }), true);
  assert.equal(razorpay.verifyCheckoutSignature({ ...payload, razorpay_signature: tampered }), false);
  assert.equal(razorpay.verifyCheckoutSignature({ ...payload, razorpay_signature: '' }), false);
  assert.equal(razorpay.verifyCheckoutSignature({ razorpay_signature: signature }), false);
  assert.equal(
    razorpay.verifyCheckoutSignature({ ...payload, razorpay_payment_id: 'pay_other', razorpay_signature: signature }),
    false,
  );
});

test('webhook signature verification binds the raw body', () => {
  const rawBody = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_1' } } } });
  const signature = hmac('qa-dummy-webhook-secret', rawBody);

  assert.equal(razorpay.verifyWebhookSignature(rawBody, signature), true);
  assert.equal(razorpay.verifyWebhookSignature(Buffer.from(rawBody), signature), true);
  assert.equal(razorpay.verifyWebhookSignature(rawBody.replace('pay_1', 'pay_2'), signature), false);
  assert.equal(razorpay.verifyWebhookSignature(rawBody, 'deadbeef'), false);
  assert.equal(razorpay.verifyWebhookSignature(rawBody, ''), false);
  assert.equal(razorpay.verifyWebhookSignature('', signature), false);
});

test('a signature made with a different secret is rejected', () => {
  const rawBody = '{"event":"order.paid"}';
  const forged = hmac('some-other-secret', rawBody);
  assert.equal(razorpay.verifyWebhookSignature(rawBody, forged), false);
});

test('unconfigured keys fail closed without throwing', () => {
  const savedId = process.env.RAZORPAY_KEY_ID;
  const savedSecret = process.env.RAZORPAY_KEY_SECRET;
  const savedHook = process.env.RAZORPAY_WEBHOOK_SECRET;
  try {
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
    delete process.env.RAZORPAY_WEBHOOK_SECRET;

    assert.equal(razorpay.isConfigured(), false);
    assert.equal(razorpay.isWebhookConfigured(), false);
    assert.equal(razorpay.mode(), 'unconfigured');
    assert.equal(
      razorpay.verifyCheckoutSignature({ razorpay_order_id: 'o', razorpay_payment_id: 'p', razorpay_signature: 's' }),
      false,
    );
    assert.equal(razorpay.verifyWebhookSignature('{}', 'sig'), false);
  } finally {
    process.env.RAZORPAY_KEY_ID = savedId;
    process.env.RAZORPAY_KEY_SECRET = savedSecret;
    process.env.RAZORPAY_WEBHOOK_SECRET = savedHook;
  }
});
