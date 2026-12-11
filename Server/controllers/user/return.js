const db = require("../../config/db");
const createError = require("http-errors");
const { sanitizeText, validateEmail, validatePhone } = require("../../utils/sanitize");

/**
 * Submit a verified return/exchange request
 * Supports both authenticated users and guest verified lookups (email or phone)
 */
exports.return_request = async (req, res, next) => {
  try {
    const userId = req.userId || req.user?.id || null;
    const userEmail = (req.userEmail || req.user?.email || "").trim().toLowerCase();

    const {
      order_id,
      orderId,
      order_number,
      orderNumber,
      order_item_id,
      orderItemId,
      product_id,
      productId,
      return_quantity,
      returnQuantity,
      quantity,
      return_type,
      exchange_size,
      return_reason,
      reason,
      return_description,
      comments,
      email,
      phone,
    } = req.body;

    const rawOrderRef = order_id || orderId || order_number || orderNumber;
    const rawItemId = order_item_id || orderItemId;
    const rawProductId = product_id || productId;
    const numQty = parseInt(return_quantity || returnQuantity || quantity || 1, 10);

    if (!rawOrderRef) {
      return next(createError.BadRequest("Order reference or Order ID is required"));
    }

    const requestType =
      String(return_type || "").toLowerCase() === "exchange" ? "Exchange" : "Return";
    const cleanReasonBase = sanitizeText(return_reason || reason, 100);
    if (!cleanReasonBase) {
      return next(createError.BadRequest("Return reason is required"));
    }

    const cleanReason =
      cleanReasonBase.toLowerCase().startsWith("return:") ||
      cleanReasonBase.toLowerCase().startsWith("exchange:")
        ? cleanReasonBase
        : `${requestType}: ${cleanReasonBase}`;

    const cleanExchangeSize = sanitizeText(exchange_size, 25);
    let cleanDescription = sanitizeText(
      return_description || comments || `Standard ${requestType.toLowerCase()} request`,
      900
    );
    if (requestType === "Exchange" && cleanExchangeSize) {
      cleanDescription = `[Requested Size: ${cleanExchangeSize}] ${cleanDescription}`.slice(0, 1000);
    }

    const cleanGuestEmail = validateEmail(email);
    const cleanGuestPhone = validatePhone(phone);

    // Must provide verified user token OR matching contact email/phone
    if (!userId && !userEmail && !cleanGuestEmail && !cleanGuestPhone) {
      return next(
        createError.Unauthorized(
          "Please sign in or enter the email/phone associated with this order."
        )
      );
    }

    // 1. Locate Order by ID or Order Number and verify ownership
    let orderSql = `
      SELECT id, order_number, user_id, customer_email, customer_phone, order_status, payment_status
      FROM orders
      WHERE (id = ? OR order_number = ?)
    `;
    const orderParams = [
      isNaN(Number(rawOrderRef)) ? 0 : Number(rawOrderRef),
      String(rawOrderRef).trim(),
    ];

    if (userId || userEmail) {
      orderSql += ` AND (user_id = ? OR LOWER(customer_email) = ?)`;
      orderParams.push(userId || 0, userEmail || "");
    } else if (cleanGuestEmail && cleanGuestPhone) {
      orderSql += ` AND (LOWER(customer_email) = ? OR customer_phone = ?)`;
      orderParams.push(cleanGuestEmail, cleanGuestPhone);
    } else if (cleanGuestEmail) {
      orderSql += ` AND LOWER(customer_email) = ?`;
      orderParams.push(cleanGuestEmail);
    } else if (cleanGuestPhone) {
      orderSql += ` AND customer_phone = ?`;
      orderParams.push(cleanGuestPhone);
    }

    orderSql += ` LIMIT 1`;

    const [orderRows] = await db.promise().query(orderSql, orderParams);

    if (!orderRows || orderRows.length === 0) {
      return next(createError.Forbidden("Order not found or contact details do not match this order"));
    }

    const order = orderRows[0];
    const resolvedOrderId = order.id;

    if (order.order_status === "cancelled" || order.payment_status === "failed") {
      return next(
        createError.BadRequest("Returns or exchanges are not available for cancelled or unpaid orders.")
      );
    }

    if (order.order_status !== "delivered") {
      return next(
        createError.BadRequest(
          `Order #${order.order_number} is currently "${order.order_status}". Returns and exchanges open once the order is delivered.`
        )
      );
    }

    // 2. Locate or Resolve Order Item
    let itemRows = [];
    if (rawItemId && !isNaN(Number(rawItemId))) {
      [itemRows] = await db.promise().query(
        `SELECT id, order_id, product_id, product_name, product_price, quantity, size, color
         FROM order_items
         WHERE id = ? AND order_id = ?
         LIMIT 1`,
        [Number(rawItemId), resolvedOrderId]
      );
    } else if (rawProductId && !isNaN(Number(rawProductId))) {
      [itemRows] = await db.promise().query(
        `SELECT id, order_id, product_id, product_name, product_price, quantity, size, color
         FROM order_items
         WHERE product_id = ? AND order_id = ?
         LIMIT 1`,
        [Number(rawProductId), resolvedOrderId]
      );
    } else {
      [itemRows] = await db.promise().query(
        `SELECT id, order_id, product_id, product_name, product_price, quantity, size, color
         FROM order_items
         WHERE order_id = ?
         LIMIT 1`,
        [resolvedOrderId]
      );
    }

    if (!itemRows || itemRows.length === 0) {
      return next(createError.BadRequest("No matching items found for this order"));
    }

    const item = itemRows[0];
    const validQty = Math.min(Math.max(1, numQty), item.quantity || 1);

    // 3. Prevent duplicate active return requests for the same order item
    const [existingReturns] = await db.promise().query(
      `SELECT id, return_status FROM return_requests
       WHERE order_id = ? AND order_item_id = ? AND return_status NOT IN ('rejected', 'cancelled')
       LIMIT 1`,
      [resolvedOrderId, item.id]
    );

    if (existingReturns && existingReturns.length > 0) {
      return next(
        createError.BadRequest(
          `An active ${requestType.toLowerCase()} request (#${existingReturns[0].id} — ${existingReturns[0].return_status}) already exists for this order item.`
        )
      );
    }

    // 4. Calculate Verified Refund Amount (0 if Exchange or unitPrice * qty if Return)
    const unitPrice = Number(item.product_price || 0);
    const verifiedRefundAmount = Math.round(unitPrice * validQty * 100) / 100;

    // 5. Insert verified return request
    const insertSql = `
      INSERT INTO return_requests
      (order_id, order_item_id, product_id, return_quantity, return_reason, return_description, refund_amount, return_status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'requested')
    `;

    const [result] = await db.promise().query(insertSql, [
      resolvedOrderId,
      item.id,
      item.product_id || null,
      validQty,
      cleanReason,
      cleanDescription,
      verifiedRefundAmount,
    ]);

    return res.status(201).json({
      success: true,
      message: `Your ${requestType.toLowerCase()} request (#${result.insertId}) has been submitted and is pending review.`,
      return_id: result.insertId,
      order_number: order.order_number,
      refund_amount: verifiedRefundAmount,
      return_status: "requested",
      item_name: item.product_name,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Fetch status of a return request by ID (or order_number + email/phone)
 */
exports.get_return_request_status = async (req, res, next) => {
  try {
    const { id } = req.params;
    const reqId = parseInt(id, 10);
    const userId = req.userId || req.user?.id || null;
    const userEmail = (req.userEmail || req.user?.email || "").trim().toLowerCase();
    const queryEmail = validateEmail(req.query?.email);
    const queryPhone = validatePhone(req.query?.phone);

    if (!reqId || isNaN(reqId)) {
      return next(createError.BadRequest("Invalid return request ID"));
    }

    let sql = `
      SELECT rr.*,
             o.order_number, o.order_status, o.customer_name, o.customer_email, o.customer_phone,
             COALESCE(p.name, oi.product_name) AS product_name,
             COALESCE(
               p.image_path,
               (SELECT pi.image_path FROM product_images pi WHERE pi.product_id = oi.product_id ORDER BY pi.is_primary DESC, pi.id ASC LIMIT 1)
             ) AS product_images,
             oi.size AS product_size,
             oi.color AS product_color
      FROM return_requests rr
      JOIN orders o ON o.id = rr.order_id
      LEFT JOIN order_items oi ON oi.id = rr.order_item_id
      LEFT JOIN products p ON p.id = COALESCE(rr.product_id, oi.product_id)
      WHERE rr.id = ?
    `;
    const params = [reqId];

    if (userId || userEmail) {
      sql += ` AND (o.user_id = ? OR LOWER(o.customer_email) = ?)`;
      params.push(userId || 0, userEmail || "");
    } else if (queryEmail) {
      sql += ` AND LOWER(o.customer_email) = ?`;
      params.push(queryEmail);
    } else if (queryPhone) {
      sql += ` AND o.customer_phone = ?`;
      params.push(queryPhone);
    } else {
      return next(createError.Unauthorized("Sign in or provide order email/phone to view return status."));
    }

    sql += ` LIMIT 1`;

    const [rows] = await db.promise().query(sql, params);

    if (!rows || rows.length === 0) {
      return next(createError.NotFound("Return request not found or unauthorized"));
    }

    return res.status(200).json({
      success: true,
      return_request: rows[0],
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Fetch all return/exchange requests for the logged-in user or matching email/phone/order_number
 */
exports.my_return_requests = async (req, res, next) => {
  try {
    const userId = req.userId || req.user?.id || null;
    const userEmail = (req.userEmail || req.user?.email || "").trim().toLowerCase();
    const providedEmail = validateEmail(req.body?.email || req.query?.email);
    const providedPhone = validatePhone(req.body?.phone || req.query?.phone);
    const orderNumber = sanitizeText(req.body?.order_number || req.query?.order_number, 60);

    if (!userId && !userEmail && !providedEmail && !providedPhone) {
      return next(createError.Unauthorized("Sign in or provide email/phone to view return requests."));
    }

    let sql = `
      SELECT rr.*,
             o.order_number, o.order_status, o.customer_name, o.customer_email, o.customer_phone,
             COALESCE(p.name, oi.product_name) AS product_name,
             COALESCE(
               p.image_path,
               (SELECT pi.image_path FROM product_images pi WHERE pi.product_id = oi.product_id ORDER BY pi.is_primary DESC, pi.id ASC LIMIT 1)
             ) AS product_images,
             oi.size AS product_size,
             oi.color AS product_color
      FROM return_requests rr
      JOIN orders o ON o.id = rr.order_id
      LEFT JOIN order_items oi ON oi.id = rr.order_item_id
      LEFT JOIN products p ON p.id = COALESCE(rr.product_id, oi.product_id)
      WHERE 1=1
    `;
    const params = [];

    if (userId || userEmail) {
      sql += ` AND (o.user_id = ? OR LOWER(o.customer_email) = ?)`;
      params.push(userId || 0, userEmail || "");
    } else if (providedEmail) {
      sql += ` AND LOWER(o.customer_email) = ?`;
      params.push(providedEmail);
    } else if (providedPhone) {
      sql += ` AND o.customer_phone = ?`;
      params.push(providedPhone);
    }

    if (orderNumber) {
      sql += ` AND o.order_number = ?`;
      params.push(orderNumber);
    }

    sql += ` ORDER BY rr.created_at DESC LIMIT 50`;

    const [rows] = await db.promise().query(sql, params);
    return res.status(200).json({
      success: true,
      returns: rows || [],
    });
  } catch (error) {
    next(error);
  }
};
