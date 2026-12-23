// Validates and prices incoming order lines in one place so the subtotal can
// never be built from a negative, zero, fractional, NaN or Infinity quantity
// (which would corrupt totals or turn an order into a free "paid" order).
const MAX_LINE_QUANTITY = 99;
const MAX_ORDER_LINES = 100;

/**
 * @param {Array} items               request body items: [{ menu_item_id, quantity }]
 * @param {Map}   menuById            Map<id, { id, name, price }>
 * @returns {{ subtotal: number, orderItems: Array } | { error: { status, code, message } }}
 */
const normalizeOrderItems = (items, menuById) => {
  if (!Array.isArray(items) || items.length === 0) {
    return { error: { status: 400, code: 'NO_ITEMS', message: 'No items in order' } };
  }
  if (items.length > MAX_ORDER_LINES) {
    return {
      error: {
        status: 400,
        code: 'TOO_MANY_ITEMS',
        message: `An order can have at most ${MAX_ORDER_LINES} lines`,
      },
    };
  }

  const orderItems = [];
  let subtotal = 0;

  for (const item of items) {
    const menuItem = menuById.get(String(item?.menu_item_id || ''));
    if (!menuItem) {
      return {
        error: {
          status: 404,
          code: 'MENU_ITEM_NOT_FOUND',
          message: 'An item in your cart is no longer on the menu',
        },
      };
    }

    const quantity = Number(item?.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_LINE_QUANTITY) {
      return {
        error: {
          status: 400,
          code: 'INVALID_QUANTITY',
          message: `Quantity for ${menuItem.name} must be a whole number between 1 and ${MAX_LINE_QUANTITY}`,
        },
      };
    }

    const price = Number(menuItem.price);
    if (!Number.isFinite(price) || price < 0) {
      return {
        error: {
          status: 400,
          code: 'INVALID_PRICE',
          message: `${menuItem.name} has no valid price — please refresh the menu and try again`,
        },
      };
    }

    subtotal += price * quantity;
    orderItems.push({
      menu_item_id: menuItem.id,
      name: menuItem.name,
      quantity,
      unit_price: price,
    });
  }

  return { subtotal: Number(subtotal.toFixed(2)), orderItems };
};

module.exports = { normalizeOrderItems, MAX_LINE_QUANTITY, MAX_ORDER_LINES };
