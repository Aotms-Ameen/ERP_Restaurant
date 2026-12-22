// Append-only delivery status history (STEP1_ANALYSIS.md §6).
//
// Every delivery transition and counter dispatch records a row here. The change
// itself is already committed when this runs, so failures are logged and
// swallowed — the same rule as utils/notify.js.
const prisma = require('../config/prisma');

const toCoord = (value) => {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
};

async function recordStatusChange({
  deliveryId,
  previousStatus = null,
  newStatus,
  riderId = null,
  lat = null,
  lng = null,
  remarks = null,
} = {}) {
  if (!deliveryId || !newStatus) return null;
  try {
    return await prisma.deliveryStatusHistory.create({
      data: {
        delivery_id: String(deliveryId),
        previous_status: previousStatus === undefined ? null : previousStatus,
        new_status: String(newStatus),
        rider_id: riderId ? String(riderId) : null,
        lat: toCoord(lat),
        lng: toCoord(lng),
        remarks: remarks ? String(remarks).slice(0, 300) : null,
      },
    });
  } catch (err) {
    console.error('[deliveryHistory] record failed:', err.message);
    return null;
  }
}

module.exports = { recordStatusChange };
