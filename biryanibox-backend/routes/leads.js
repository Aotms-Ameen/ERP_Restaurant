// The public booking endpoint the storefront used to post to.
//
// The work lives in services/orderBooking.js because the order route itself
// records the booking the moment the order row exists — a QR guest lands in
// Leads and gets their WhatsApp copy whether or not this route is ever called.
// This route stays as a thin wrapper for callers (and older page builds) that
// still post here, and answers with ids only — no workspace data is read back
// through it.
const express = require('express');

const { BookingError, recordOrderBooking } = require('../services/orderBooking');

const router = express.Router();

// POST /api/leads/order-booking
//
// Answers `{ success, data: { lead_id, conversation_id, note_id, delivery } }`,
// where `delivery` says whether the customer got their own copy and, when not,
// why.
router.post('/order-booking', async (req, res, next) => {
  try {
    const { lead_id, conversation_id, note_id, delivery } = await recordOrderBooking(req.body);

    return res.status(201).json({
      success: true,
      data: { lead_id, conversation_id, note_id, delivery },
      message: delivery.sent
        ? 'The order is on the lead and the customer has it'
        : 'The order is on the lead',
    });
  } catch (err) {
    if (err instanceof BookingError) {
      return res.status(err.status).json({ success: false, message: err.message });
    }

    return next(err);
  }
});

module.exports = router;
