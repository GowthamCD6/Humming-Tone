const db = require("../../config/db.js");
const createError = require("http-errors");
const crypto = require("crypto");
const razorpayInstance = require("../../utils/rajorpay.js");
const { sendOrderConfirmationWhatsApp } = require("../../utils/whatsapp.js");
const { sendOrderNotification } = require("./notification.js");
const { sanitizeText, validateEmail, validatePhone, sanitizeIdentifier } = require("../../utils/sanitize");

exports.create_order = (req, res, next) => {
  db.getConnection((err, connection) => {
    if (err) return next(err);

    connection.beginTransaction(async (err) => {
      if (err) {
        connection.release();
        return next(err);
      }

      try {
        const order_number = `ORD-${Date.now()}`;

        const {
          customer_name,
          customer_email,
          customer_phone,
          customer_address,
          city,
          state,
          pincode,
          order_instructions,
          promo_code,
          discount_amount = 0,
          shipping = 0,
          user_id = null,
          items
        } = req.body;

        // Security: Use verified identity from optionalUserAuth token if present.
        // Reject spoofed user_id from unauthenticated callers.
        const verifiedUserId = (req.userId && !isNaN(req.userId)) 
          ? Number(req.userId) 
          : (user_id && !isNaN(user_id) && req.user ? Number(req.user.id) : null);

        const cleanEmail = validateEmail(customer_email);
        if (!cleanEmail || cleanEmail.includes('guest@')) {
          throw createError.BadRequest("A valid customer email address is required to place an order");
        }

        const cleanPhone = validatePhone(customer_phone);
        if (!cleanPhone) {
          throw createError.BadRequest("A valid customer contact phone number (7-15 digits) is required");
        }

        const cleanName = sanitizeText(customer_name, 80);
        if (!cleanName || cleanName.length < 2) {
          throw createError.BadRequest("Customer name is required");
        }

        const cleanAddress = sanitizeText(customer_address, 400);
        if (!cleanAddress || cleanAddress.length < 5) {
          throw createError.BadRequest("Customer delivery address is required");
        }

        const cleanCity = sanitizeText(city, 60);
        const cleanState = sanitizeText(state, 60);
        const cleanPincode = sanitizeIdentifier(pincode, 10);
        const cleanInstructions = sanitizeText(order_instructions, 400);
        const cleanPromo = sanitizeIdentifier(promo_code, 30);

        if (!Array.isArray(items) || items.length === 0) {
          throw createError.BadRequest("Order items are required");
        }

        const allowedSizes = [
          'XS','S','M','L','XL','XXL','XXXL','4XL','5XL',
          'Standard','Free Size','ONESIZE','OS','One Size','Custom',
          '28','30','32','34','36','38','40','42','44',
          '6','7','8','9','10','11','12'
        ];
        let subtotal = 0;

        for (const item of items) {
          const { product_id, quantity, size = 'M' } = item;
          const numQty = parseInt(quantity, 10);

          if (isNaN(numQty) || numQty <= 0 || numQty > 50) {
            throw createError.BadRequest("Item quantity must be between 1 and 50");
          }
          item.quantity = numQty;

          const isCustomItem = Boolean(
            item.is_custom || 
            item.customDetails || 
            (typeof product_id === 'string' && (product_id.includes('custom') || isNaN(Number(product_id)))) ||
            (product_id === null || product_id === undefined)
          );

          if (isCustomItem) {
            const customPrice = Number(item.price || item.unit_price || item.product_price || 499);
            subtotal += customPrice * quantity;
            item._verified_price = customPrice;
            item._variant_id = null;
            item._product_name = item.name || item.product_name || "Customized T-Shirt";
            item._is_custom = true;
            continue;
          }

          if (!product_id) {
            throw createError.BadRequest("Invalid cart item product ID");
          }

          const cleanSize = (size || 'M').trim();

          let [rows] = await connection.promise().query(
            `
            SELECT 
              v.id   AS variant_id,
              v.price,
              p.name AS product_name
            FROM product_variants v
            JOIN products p ON p.id = v.product_id
            WHERE v.product_id = ? AND v.size = ?
            LIMIT 1
            `,
            [product_id, cleanSize]
          );

          // Fallback: If exact size variant not found, check any variant for this product
          if (rows.length === 0) {
            [rows] = await connection.promise().query(
              `
              SELECT 
                v.id   AS variant_id,
                v.price,
                p.name AS product_name
              FROM product_variants v
              JOIN products p ON p.id = v.product_id
              WHERE v.product_id = ?
              LIMIT 1
              `,
              [product_id]
            );
          }

          // Fallback 2: Check products table directly
          if (rows.length === 0) {
            const [prodRows] = await connection.promise().query(
              `SELECT id AS product_id, price, name AS product_name FROM products WHERE id = ? LIMIT 1`,
              [product_id]
            );
            if (prodRows.length > 0) {
              rows = [{
                variant_id: null,
                price: Number(prodRows[0].price || 0),
                product_name: prodRows[0].product_name
              }];
            }
          }

          if (rows.length === 0) {
            throw createError.BadRequest(`Product #${product_id} not found in catalog`);
          }

          const { price, variant_id, product_name } = rows[0];

          subtotal += Number(price || 0) * quantity;

          // attach verified data
          item._verified_price = Number(price || 0);
          item._variant_id = variant_id || null;
          item._product_name = product_name;
        }

        // Fetch dynamic site settings (gst_rate and shipping_fee)
        const [settingsRows] = await connection.promise().query(
          "SELECT shipping_fee, gst_rate FROM site_settings WHERE id = 1"
        );
        const settings = settingsRows[0] || {};
        const configuredGstRate = Number(settings.gst_rate != null ? settings.gst_rate : 5);
        const configuredShipping = Number(settings.shipping_fee != null ? settings.shipping_fee : 0);

        const safeDiscount = Math.min(discount_amount || 0, subtotal);
        const netAmount = Math.max(subtotal - safeDiscount, 0);
        
        // Price is inclusive of GST: Included GST = netAmount - (netAmount / (1 + rate/100))
        const gst_amount = Math.round((netAmount - (netAmount / (1 + configuredGstRate / 100))) * 100) / 100;
        const finalShipping = Number(shipping != null ? shipping : configuredShipping);
        const total_amount = Math.round((netAmount + finalShipping) * 100) / 100;

        if (total_amount <= 0) {
          throw createError.BadRequest("Invalid total amount");
        }

        const razorpayOrder = await razorpayInstance.orders.create({
          amount: Math.round(total_amount * 100), // paise
          currency: "INR",
          receipt: order_number,
          payment_capture: 1,
          notes: {
            customer_name,
            customer_email,
            customer_phone
          }
        });

        if (!razorpayOrder || !razorpayOrder.id) {
          throw createError.ServiceUnavailable("Payment gateway error");
        }

        connection.query(
          `
          INSERT INTO orders (
            order_number,
            user_id,
            customer_name,
            customer_email,
            customer_phone,
            customer_address,
            city,
            state,
            pincode,
            order_instructions,
            promo_code,
            discount_amount,
            subtotal,
            shipping,
            gst_amount,
            total_amount,
            razorpay_order_id,
            order_status
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
          `,
          [
            order_number,
            verifiedUserId,
            cleanName,
            cleanEmail,
            cleanPhone,
            cleanAddress,
            cleanCity,
            cleanState,
            cleanPincode,
            cleanInstructions || null,
            cleanPromo || null,
            safeDiscount,
            subtotal,
            shipping,
            gst_amount,
            total_amount,
            razorpayOrder.id
          ],
          (err, orderResult) => {
            if (err) {
              return connection.rollback(() => {
                connection.release();
                next(err);
              });
            }

            const orderId = orderResult.insertId;

            const itemPromises = items.map(async (item) => {
              const isCustom = Boolean(item._is_custom || item.is_custom || item.customDetails);
              const customDetailsStr = isCustom ? JSON.stringify(item.customDetails || {}) : null;
              const previewImage = item.custom_preview_image || item.customDetails?.frontPreviewUrl || item.image || null;
              const rawPid = Number(item.product_id);
              const validProductId = (!isNaN(rawPid) && rawPid > 0) ? rawPid : null;

              const [resItem] = await connection.promise().query(
                `
                INSERT INTO order_items (
                  order_id,
                  product_id,
                  variant_id,
                  product_name,
                  product_price,
                  quantity,
                  size,
                  color,
                  is_custom,
                  custom_preview_image,
                  custom_details
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                `,
                [
                  orderId,
                  validProductId,
                  item._variant_id,
                  item._product_name,
                  item._verified_price,
                  item.quantity,
                  item.size || 'M',
                  item.color || null,
                  isCustom ? 1 : 0,
                  previewImage,
                  customDetailsStr
                ]
              );

              if (isCustom) {
                const cd = item.customDetails || {};
                const front = cd.front || cd.frontDesign || {};
                const back = cd.back || cd.backDesign || {};
                await connection.promise().query(
                  `
                  INSERT INTO customized_orders (
                    order_id,
                    order_number,
                    user_id,
                    customer_name,
                    customer_email,
                    customer_phone,
                    customer_address,
                    city,
                    state,
                    pincode,
                    garment_color_name,
                    garment_color_hex,
                    garment_front_image,
                    garment_back_image,
                    fabric_name,
                    fabric_weight,
                    size,
                    quantity,
                    unit_price,
                    total_price,
                    has_custom_front,
                    front_design_type,
                    front_design_name,
                    front_image_url,
                    front_text,
                    front_font,
                    front_text_color,
                    front_placement,
                    front_scale,
                    front_rotation,
                    front_flip_h,
                    front_pos_x,
                    front_pos_y,
                    front_text_pos_x,
                    front_text_pos_y,
                    front_preview_url,
                    front_fee,
                    has_custom_back,
                    back_design_type,
                    back_design_name,
                    back_image_url,
                    back_text,
                    back_font,
                    back_text_color,
                    back_placement,
                    back_scale,
                    back_rotation,
                    back_flip_h,
                    back_pos_x,
                    back_pos_y,
                    back_text_pos_x,
                    back_text_pos_y,
                    back_preview_url,
                    back_fee,
                    custom_details_json,
                    status
                  )
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
                  `,
                  [
                    orderId,
                    order_number,
                    user_id && !isNaN(Number(user_id)) ? Number(user_id) : null,
                    customer_name,
                    customer_email,
                    customer_phone,
                    customer_address || null,
                    city || null,
                    state || null,
                    pincode || null,
                    item.color || cd.color?.name || 'Custom',
                    cd.color?.hex || '#FFFFFF',
                    cd.color?.front_image || null,
                    cd.color?.back_image || null,
                    cd.material?.name || cd.fabric || '100% Bio-Washed Combed Cotton',
                    cd.fabricWeight || cd.material?.fabric_weight || '180 GSM',
                    item.size || cd.size || 'M',
                    item.quantity || 1,
                    Number(item._verified_price || 499),
                    Number(item._verified_price * item.quantity),
                    cd.hasCustomFront ? 1 : (front.imageUrl || front.text ? 1 : 0),
                    front.isUserUpload ? 'upload' : (front.motifId || front.imageUrl ? 'gallery' : 'none'),
                    front.designName || null,
                    front.imageUrl || front.motifUrl || front.userUploadUrl || null,
                    front.text || null,
                    front.font || null,
                    front.textColor || null,
                    front.placement || front.placementMode || 'chest',
                    front.transforms?.scale || front.scale || 1,
                    front.transforms?.rotation || front.rotation || 0,
                    (front.transforms?.flipH || front.flipH) ? 1 : 0,
                    front.transforms?.posX || front.posX || 0,
                    front.transforms?.posY || front.posY || 0,
                    front.transforms?.textPosX || front.textPosX || 0,
                    front.transforms?.textPosY || front.textPosY || 0,
                    cd.frontPreviewUrl || previewImage || null,
                    Number(cd.frontTotal || cd.frontFee || 0),
                    cd.hasCustomBack ? 1 : (back.imageUrl || back.text ? 1 : 0),
                    back.isUserUpload ? 'upload' : (back.motifId || back.imageUrl ? 'gallery' : 'none'),
                    back.designName || null,
                    back.imageUrl || back.motifUrl || back.userUploadUrl || null,
                    back.text || null,
                    back.font || null,
                    back.textColor || null,
                    back.placement || back.placementMode || 'full',
                    back.transforms?.scale || back.scale || 1,
                    back.transforms?.rotation || back.rotation || 0,
                    (back.transforms?.flipH || back.flipH) ? 1 : 0,
                    back.transforms?.posX || back.posX || 0,
                    back.transforms?.posY || back.posY || 0,
                    back.transforms?.textPosX || back.textPosX || 0,
                    back.transforms?.textPosY || back.textPosY || 0,
                    cd.backPreviewUrl || null,
                    Number(cd.backTotal || cd.backFee || 0),
                    JSON.stringify(cd)
                  ]
                );
              }
              return resItem;
            });

            Promise.all(itemPromises)
              .then(() => {
                connection.commit(err => {
                  if (err) {
                    return connection.rollback(() => {
                      connection.release();
                      next(err);
                    });
                  }

                  // Auto-update user's saved shipping address in users table for verified account
                  if (verifiedUserId) {
                    db.promise().query(
                      `UPDATE users 
                       SET name = COALESCE(NULLIF(?, ''), name),
                           phone = COALESCE(NULLIF(?, ''), phone), 
                           address = COALESCE(NULLIF(?, ''), address), 
                           city = COALESCE(NULLIF(?, ''), city), 
                           state = COALESCE(NULLIF(?, ''), state), 
                           pincode = COALESCE(NULLIF(?, ''), pincode) 
                       WHERE id = ?`,
                      [
                        cleanName || "",
                        cleanPhone || "",
                        cleanAddress || "",
                        cleanCity || "",
                        cleanState || "",
                        cleanPincode || "",
                        verifiedUserId
                      ]
                    ).catch(e => console.warn("Auto-save user address error:", e.message));
                  }

                  connection.release();
                    res.status(201).json({
                      success: true,
                      message: "Order created successfully",
                      data: {
                        order_id: orderId,
                        order_number,
                        razorpay_order_id: razorpayOrder.id,
                        amount: razorpayOrder.amount,
                        currency: razorpayOrder.currency,
                        key_id: (process.env.RAZORPAY_KEY_ID || process.env.RAZORPAY_TEST_API_KEY_ID || '').trim(),
                        customer_name: customer_name,
                        customer_email: customer_email
                      }
                    });
                });
              })
              .catch(err => {
                connection.rollback(() => {
                  connection.release();
                  next(err);
                });
              });
          }
        );

      } catch (error) {
        connection.rollback(() => {
          connection.release();
          next(error);
        });
      }
    });
  });
};

exports.web_hook = (req,res,next) => {
  try{
       
    const webhookSignature = req.headers["x-razorpay-signature"]

    const expectedSignature = crypto
    .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(req.rawBody)
    .digest("hex"); 

    const isWebhookValid = expectedSignature === webhookSignature

    if(!isWebhookValid){
     return res.status(400).json({msg:"webhook signature is invalid!"})
    }

    const paymentDetails = req.body.payload.payment.entity

    let fetchSql = "select * from orders where razorpay_order_id = ? limit 1"
    db.query(fetchSql,[paymentDetails.order_id],(error,result) => {
      if(error)return next(error);
      if (!result || result.length === 0) {
        return res.status(404).json({ msg: "Order not found" });
      }
      // Idempotency check
      if (result[0].payment_verified == 1) {
        return res.status(200).json({ msg: "Webhook already processed" });
      }
      const FINAL_STATUSES = ["captured", "failed"];
      if (FINAL_STATUSES.includes(result[0].payment_status)) {
        return res.status(200).json({ msg: "Final state already set" });
      }
      if(paymentDetails.status == "captured"){
        let updatesql = "update orders set payment_verified = ?, payment_status = ?, order_status = 'confirmed', payment_id = ?, razorpay_signature = ? where razorpay_order_id = ?";
        db.query(updatesql,[1, paymentDetails.status, paymentDetails.id, webhookSignature, paymentDetails.order_id],(error1,result1) => {
          if(error1)return next(error1);

          // Trigger automated WhatsApp confirmation
          try {
            sendOrderConfirmationWhatsApp(result[0]).catch(e => console.error("Webhook WA confirmation error:", e));
          } catch(e) {
            console.error("Webhook WA trigger error:", e);
          }

          res.status(200).json({msg:"Webhook received successfully!"});
        })
      }
      else if(paymentDetails.status == "failed"){
        let updatesql = "update orders set payment_status = ?, order_status = 'cancelled' where razorpay_order_id = ?";
        db.query(updatesql,[paymentDetails.status, paymentDetails.order_id],(error1,result1) => {
          if(error1)return next(error1);
          res.status(200).json({msg:"Webhook received successfully!"});
        })
      }
    })
    
  }
  catch(error){
    next(error);
  }
}

exports.verify_payment = async (req, res, next) => {
  try {
    const { 
      order_number, 
      razorpay_payment_id, 
      razorpay_order_id, 
      razorpay_signature 
    } = req.body;

    if (!order_number || order_number.trim() === "") {
      return next(createError.BadRequest('Invalid order_id!'));
    }

    // Fetch the order from DB
    const [orderRows] = await db.promise().query(
      `SELECT * FROM orders WHERE order_number = ? LIMIT 1`,
      [order_number]
    );

    if (!orderRows || orderRows.length === 0) {
      return res.status(404).json({ msg: "Order not found" });
    }

    const order = orderRows[0];

    // If already verified and captured
    if (order.payment_verified === 1 && order.payment_status === "captured") {
      try {
        sendOrderConfirmationWhatsApp(order).catch(e => console.error("Verify WA error:", e));
      } catch (e) {
        console.error("WA error:", e);
      }

      return res.status(200).json({
        msg: "payment verified",
        order: {
          order_number: order.order_number,
          order_status: order.order_status,
          shipping_date: order.shipping_date,
          delivery_date: order.delivery_date,
          created_at: order.created_at,
          customer_name: order.customer_name,
          customer_email: order.customer_email,
          customer_phone: order.customer_phone
        }
      });
    }

    // Attempt Client Signature Verification if signature was passed from frontend
    if (razorpay_payment_id && razorpay_order_id && razorpay_signature) {
      const keySecret = (process.env.RAZORPAY_KEY_SECRET || process.env.RAZORPAY_TEST_KEY_SECRET || "").trim();
      const generatedSignature = crypto
        .createHmac("sha256", keySecret)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest("hex");

      if (generatedSignature === razorpay_signature) {
        await db.promise().query(
          `UPDATE orders 
           SET payment_verified = 1, 
               payment_status = 'captured', 
               order_status = 'confirmed',
               payment_id = ?, 
               razorpay_signature = ? 
           WHERE order_number = ?`,
          [razorpay_payment_id, razorpay_signature, order_number]
        );

        order.payment_verified = 1;
        order.payment_status = 'captured';
        order.order_status = 'confirmed';
        order.payment_id = razorpay_payment_id;

        try {
          // Auto-save user's latest shipping details to users table on verified payment
          if (order.customer_email || order.user_id) {
            db.promise().query(
              `UPDATE users 
               SET name = COALESCE(NULLIF(?, ''), name),
                   phone = COALESCE(NULLIF(?, ''), phone),
                   address = COALESCE(NULLIF(?, ''), address),
                   city = COALESCE(NULLIF(?, ''), city),
                   state = COALESCE(NULLIF(?, ''), state),
                   pincode = COALESCE(NULLIF(?, ''), pincode)
               WHERE id = ? OR LOWER(email) = LOWER(?)`,
              [
                order.customer_name || "",
                order.customer_phone || "",
                order.customer_address || "",
                order.city || "",
                order.state || "",
                order.pincode || "",
                order.user_id && !isNaN(order.user_id) ? Number(order.user_id) : -1,
                order.customer_email || ""
              ]
            ).catch(e => console.warn("Save address on verify error:", e.message));
          }

          sendOrderConfirmationWhatsApp(order).catch(e => console.error("Verify WA error:", e));
          sendOrderNotification({
            orderNumber: order.order_number,
            status: 'confirmed',
            amount: order.total_amount,
            customerName: order.customer_name,
            userId: order.user_id,
            customerEmail: order.customer_email,
          }).catch(e => console.warn("Order notif error:", e.message));
        } catch (e) {
          console.error("WA error:", e);
        }

        return res.status(200).json({
          msg: "payment verified",
          order: {
            order_number: order.order_number,
            order_status: "confirmed",
            payment_status: "captured",
            shipping_date: order.shipping_date,
            delivery_date: order.delivery_date,
            created_at: order.created_at,
            customer_name: order.customer_name,
            customer_email: order.customer_email,
            customer_phone: order.customer_phone
          }
        });
      }
    }

    // Fallback: Inquire Razorpay API directly using razorpay_order_id if available
    if (order.razorpay_order_id && razorpayInstance) {
      try {
        const payments = await razorpayInstance.orders.fetchPayments(order.razorpay_order_id);
        if (payments && payments.items && payments.items.length > 0) {
          const successfulPayment = payments.items.find(p => p.status === 'captured' || p.status === 'authorized');
          if (successfulPayment) {
            await db.promise().query(
              `UPDATE orders 
               SET payment_verified = 1, 
                   payment_status = 'captured', 
                   order_status = 'confirmed',
                   payment_id = ? 
               WHERE order_number = ?`,
              [successfulPayment.id, order_number]
            );

            order.payment_verified = 1;
            order.payment_status = 'captured';
            order.order_status = 'confirmed';
            order.payment_id = successfulPayment.id;

            try {
              sendOrderConfirmationWhatsApp(order).catch(e => console.error("Verify WA error:", e));
            } catch (e) {
              console.error("WA error:", e);
            }

            return res.status(200).json({
              msg: "payment verified",
              order: {
                order_number: order.order_number,
                order_status: "confirmed",
                payment_status: "captured",
                shipping_date: order.shipping_date,
                delivery_date: order.delivery_date,
                created_at: order.created_at,
                customer_name: order.customer_name,
                customer_email: order.customer_email,
                customer_phone: order.customer_phone
              }
            });
          }
        }
      } catch (rpErr) {
        console.error("Direct Razorpay payment check failed:", rpErr.message);
      }
    }

    // If payment could not be verified
    return res.status(200).json({
      msg: "payment not verified"
    });
  } catch (error) {
    next(error);
  }
};

exports.cancel_order = async (req, res, next) => {
  try {
    const { order_number, customer_email, customer_phone, reason = "Payment was cancelled/closed by user" } = req.body;

    const cleanOrderNumber = sanitizeIdentifier(order_number, 50);
    if (!cleanOrderNumber) {
      return next(createError.BadRequest("Order number is required"));
    }

    const userId = req.userId || req.user?.id;
    const userEmail = (req.userEmail || req.user?.email || '').trim().toLowerCase();
    const providedEmail = validateEmail(customer_email);
    const providedPhone = validatePhone(customer_phone);

    // Fetch the order to verify ownership and eligibility
    const [orderRows] = await db.promise().query(
      `SELECT id, order_number, user_id, customer_email, customer_phone, order_status, payment_status 
       FROM orders 
       WHERE order_number = ? LIMIT 1`,
      [cleanOrderNumber]
    );

    if (!orderRows || orderRows.length === 0) {
      return next(createError.NotFound("Order not found"));
    }

    const order = orderRows[0];

    // Ownership Verification:
    // 1. Authenticated user matches order.user_id or order.customer_email
    // 2. OR caller provides customer_email or customer_phone matching the order
    const isOwner = (
      (userId && Number(order.user_id) === Number(userId)) ||
      (userEmail && String(order.customer_email).toLowerCase() === userEmail) ||
      (providedEmail && String(order.customer_email).toLowerCase() === providedEmail) ||
      (providedPhone && String(order.customer_phone).replace(/[\s-]/g, '') === providedPhone)
    );

    if (!isOwner) {
      return next(createError.Forbidden("You are not authorized to cancel this order"));
    }

    // Only allow cancelling if pending / uncaptured
    if (order.payment_status === 'captured' || order.order_status === 'delivered' || order.order_status === 'shipped') {
      return next(createError.BadRequest("This order cannot be cancelled directly because payment is already confirmed or dispatched"));
    }

    const cleanReason = sanitizeText(reason, 200) || "Cancelled by customer";

    const [result] = await db.promise().query(
      `UPDATE orders 
       SET payment_status = 'failed', order_status = 'cancelled', payment_verified = 0 
       WHERE order_number = ? AND payment_status != 'captured'`,
      [cleanOrderNumber]
    );

    return res.status(200).json({
      success: true,
      message: "Order marked as cancelled/failed",
      affectedRows: result.affectedRows
    });
  } catch (error) {
    next(error);
  }
};

exports.track_order = async (req, res, next) => {
  try {
    const { order_number, orderId, email, phone } = req.body;
    const rawOrderNum = order_number || orderId;

    const cleanOrderNumber = sanitizeIdentifier(rawOrderNum, 50);
    const cleanEmail = validateEmail(email);
    const cleanPhone = validatePhone(phone);

    if (!cleanOrderNumber && !cleanEmail && !cleanPhone) {
      return next(createError.BadRequest("Order number or contact details (email/phone) are required to track order"));
    }

    let sql = `SELECT id, order_number, customer_name, customer_email, customer_phone,
               order_status, shipping_date, delivery_date, packed_at, created_at,
               total_amount, payment_status, payment_verified, customer_address, city, state, pincode
               FROM orders WHERE 1=1`;
    const params = [];

    if (cleanOrderNumber) {
      sql += " AND (order_number = ? OR id = ?)";
      params.push(cleanOrderNumber, cleanOrderNumber);
    }

    if (cleanEmail) {
      sql += " AND LOWER(customer_email) = ?";
      params.push(cleanEmail);
    } else if (cleanPhone) {
      sql += " AND customer_phone = ?";
      params.push(cleanPhone);
    }

    sql += " ORDER BY id DESC LIMIT 1";

    const [orderRows] = await db.promise().query(sql, params);

    if (!orderRows || orderRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No order found. Please check your Order ID and contact details."
      });
    }

    const order = orderRows[0];

    // Fetch order items
    const [items] = await db.promise().query(
      `SELECT oi.id, oi.product_id, oi.product_name, oi.product_price, oi.quantity, oi.size, oi.color, oi.custom_details
       FROM order_items oi WHERE oi.order_id = ?`,
      [order.id]
    );

    // Fetch existing return requests for this order
    const [returnRequests] = await db.promise().query(
      `SELECT id, order_item_id, product_id, return_quantity, return_reason, return_description, return_status, refund_amount, created_at
       FROM return_requests WHERE order_id = ? ORDER BY created_at DESC`,
      [order.id]
    );

    const fullAddress = [order.customer_address, order.city, order.state, order.pincode].filter(Boolean).join(", ");

    res.status(200).json({
      success: true,
      order: {
        id: order.id,
        order_number: order.order_number,
        order_id: order.order_number,
        customer_name: order.customer_name,
        customer_phone: order.customer_phone,
        customer_email: order.customer_email,
        shipping_address: fullAddress,
        status: order.order_status,
        order_status: order.order_status,
        shipping_date: order.shipping_date,
        delivery_date: order.delivery_date,
        packed_at: order.packed_at,
        created_at: order.created_at,
        total_amount: order.total_amount,
        total: order.total_amount,
        payment_status: order.payment_status,
        payment_verified: order.payment_verified,
        return_requests: returnRequests || [],
        items: items.map(item => ({
          id: item.id,
          product_id: item.product_id,
          name: item.product_name,
          product_name: item.product_name,
          price: item.product_price,
          product_price: item.product_price,
          quantity: item.quantity,
          size: item.size,
          color: item.color,
          custom_details: item.custom_details,
        }))
      }
    });

  } catch (error) {
    console.error("Track order error:", error);
    next(error);
  }
};

/**
 * Fetch all orders for a logged-in customer by user_id or email
 * POST /user/my_orders (Protected by userAuth)
 */
exports.fetch_my_orders = async (req, res, next) => {
  try {
    const userId = req.userId || req.user?.id || req.body?.user_id;
    const userEmail = (req.userEmail || req.user?.email || req.body?.email || '').trim().toLowerCase();

    if (!userId && !userEmail) {
      return next(createError.Unauthorized("Authentication required to view order history"));
    }

    let sql = `
      SELECT o.id, o.order_number, o.customer_name, o.customer_email, o.customer_phone,
             o.order_status, o.shipping_date, o.delivery_date, o.packed_at, o.created_at,
             o.total_amount, o.payment_status, o.payment_verified,
             (
               SELECT JSON_ARRAYAGG(
                 JSON_OBJECT(
                   'product_name', oi.product_name,
                   'product_price', oi.product_price,
                   'quantity', oi.quantity,
                   'size', oi.size,
                   'color', oi.color
                 )
               )
               FROM order_items oi
               WHERE oi.order_id = o.id
             ) AS items
      FROM orders o
      WHERE NOT (o.order_status = 'pending' AND (o.payment_status = 'created' OR o.payment_status = 'pending' OR o.payment_status IS NULL))
        AND (o.user_id = ? OR o.customer_email = ?)
      ORDER BY o.created_at DESC LIMIT 50
    `;

    const [rows] = await db.promise().query(sql, [userId || 0, userEmail || ""]);

    return res.status(200).json({
      success: true,
      orders: rows || []
    });
  } catch (error) {
    console.error("Fetch my orders error:", error);
    next(error);
  }
};