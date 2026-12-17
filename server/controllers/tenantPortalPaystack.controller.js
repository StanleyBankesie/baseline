import { query } from "../db/pool.js";
import { httpError } from "../utils/httpError.js";

const PAYSTACK_SECRET_KEY =
  process.env.PAYSTACK_SECRET_KEY || "sk_test_placeholder_key_for_testing";

export async function initializeTenantPortalPaystackPayment(req, res, next) {
  try {
    const { customerId, companyId } = req.tenantUser;
    const { amount, billId, email, name, mobile } = req.body || {};

    const payAmt = Number(amount || 0);
    if (payAmt <= 0) {
      throw httpError(400, "VALIDATION_ERROR", "A positive payment amount is required.");
    }

    // Resolve fm_tenant_records.id from sal_customers.customer_id (fm_tenant_records.client_id)
    const [[tenant]] = await query(
      `SELECT id FROM fm_tenant_records WHERE company_id = ? AND client_id = ? LIMIT 1`,
      [companyId, customerId]
    );
    const tenantRecordId = tenant ? tenant.id : null;

    // Verify the bill exists and belongs to this tenant
    if (billId) {
      const [bill] = await query(
        `SELECT id, bill_no, total_amount, balance_due, payment_status FROM fm_service_bills
           WHERE id = ? AND company_id = ? AND tenant_id = ? LIMIT 1`,
        [billId, companyId, tenantRecordId]
      );
      if (!bill) {
        throw httpError(404, "NOT_FOUND", "Rent bill not found or does not belong to this tenant.");
      }
      if (payAmt > Number(bill.balance_due || 0)) {
        throw httpError(400, "VALIDATION_ERROR", "Payment amount exceeds outstanding balance.");
      }
    }

    const finalEmail = email || req.tenantUser.customerEmail || "tenant@example.com";
    const finalName = name || req.tenantUser.customerName || "Tenant";
    const finalMobile = mobile || req.tenantUser.customerPhone || "0000000000";
    const amountInSubunits = Math.round(payAmt * 100); // GHS to pesewas/kobo

    const customReference = `RENT-${Date.now()}-${Math.floor(100000 + Math.random() * 900000)}`;

    const response = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: finalEmail,
        amount: amountInSubunits,
        currency: "GHS",
        reference: customReference,
        metadata: {
          companyId,
          tenantId: tenantRecordId,
          billId: billId || null,
          type: "rent_payment",
          name: finalName,
          mobile: finalMobile,
        },
      }),
    });

    const data = await response.json();
    if (!response.ok || !data.status) {
      console.error("[Paystack Tenant] Initialization failed:", data);
      throw httpError(400, "PAYSTACK_ERROR", data.message || "Failed to initialize payment with Paystack.");
    }

    const reference = data.data.reference;

    // Store pending payment record
    await query(
      `CREATE TABLE IF NOT EXISTS fm_tenant_portal_payments (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        company_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
        tenant_id BIGINT UNSIGNED NOT NULL,
        bill_id BIGINT UNSIGNED NULL,
        amount DECIMAL(14,2) NOT NULL,
        currency VARCHAR(10) DEFAULT 'GHS',
        reference VARCHAR(100) NOT NULL UNIQUE,
        access_code VARCHAR(100) NULL,
        status ENUM('PENDING','SUCCESS','FAILED') DEFAULT 'PENDING',
        payment_method VARCHAR(50) DEFAULT 'Online Payment',
        paystack_channel VARCHAR(50) NULL,
        paystack_reference VARCHAR(100) NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_tenant_payment (tenant_id),
        KEY idx_payment_ref (reference),
        KEY idx_payment_status (status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    ).catch(() => {});

    await query(
      `      INSERT INTO fm_tenant_portal_payments
         (company_id, tenant_id, bill_id, amount, currency, reference, access_code, status, payment_method)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING', 'Online Payment')`,
      [companyId, tenantRecordId, billId || null, payAmt, "GHS", customReference, data.data.access_code]
    );

    return res.json({
      success: true,
      access_code: data.data.access_code,
      reference: customReference,
      amount: payAmt,
    });
  } catch (err) {
    next(err);
  }
}

export async function verifyTenantPortalPaystackPayment(req, res, next) {
  try {
    const { reference } = req.query;
    if (!reference) {
      throw httpError(400, "VALIDATION_ERROR", "Transaction reference is required.");
    }

    const response = await fetch(
      `https://api.paystack.co/transaction/verify/${reference}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
        },
      }
    );

    const data = await response.json();
    if (!response.ok || !data.status) {
      throw httpError(400, "PAYSTACK_ERROR", "Failed to verify transaction.");
    }

    if (data.data.status !== "success") {
      throw httpError(400, "PAYSTACK_ERROR", `Transaction status is: ${data.data.status}`);
    }

    const { customerId, companyId } = req.tenantUser;
    const meta = data.data.metadata || {};
    const auth = data.data.authorization || {};

    // Resolve fm_tenant_records.id from sal_customers.customer_id
    const [[tenant]] = await query(
      `SELECT id FROM fm_tenant_records WHERE company_id = ? AND client_id = ? LIMIT 1`,
      [companyId, customerId]
    );
    const tenantRecordId = tenant ? tenant.id : null;

    // Find the pending payment record (stored by resolved tenant record id)
    const [payment] = await query(
      `SELECT * FROM fm_tenant_portal_payments WHERE reference = ? AND tenant_id = ? AND status = 'PENDING' LIMIT 1`,
      [reference, tenantRecordId]
    );

    if (!payment) {
      throw httpError(404, "NOT_FOUND", "Payment record not found or already processed.");
    }

    const paystackChannelName =
      auth.channel === "card" ? "Card" : auth.channel === "mobile_money" ? "Mobile Money" : auth.channel || "Online Payment";

    const paystackMobile =
      auth.mobile_money_number ||
      auth.sender_phone ||
      auth.sender ||
      (data.data.customer || {}).phone ||
      meta.mobile ||
      null;

    // Mark payment as success
    await query(
      `UPDATE fm_tenant_portal_payments
         SET status = 'SUCCESS', payment_method = ?, paystack_channel = ?, paystack_reference = ?, updated_at = NOW()
       WHERE id = ?`,
      [paystackChannelName, paystackChannelName, data.data.reference, payment.id]
    );

    // If linked to a bill, record the payment against the bill
    if (payment.bill_id) {
      const conn = await (await import("../db/pool.js")).pool.getConnection();
      try {
        await conn.beginTransaction();
        const [[bill]] = await conn.query(
          `SELECT * FROM fm_service_bills WHERE id = ? AND company_id = ? AND tenant_id = ? LIMIT 1`,
          [payment.bill_id, companyId, tenantRecordId]
        );
        if (bill) {
          const total = Number(bill.total_amount);
          const newPaid = Number(bill.paid_amount) + payment.amount;
          const newBalance = Math.max(0, total - newPaid);
          const paymentStatus = newBalance <= 0.01 ? "PAID" : "PARTIALLY_PAID";
          const billStatus = newBalance <= 0.01 ? "PAID" : bill.status === "DRAFT" ? "POSTED" : bill.status;

          const noteLine = `[Online Payment ${new Date().toISOString().slice(0, 10)}: ${payment.amount} via ${paystackChannelName} Ref:${data.data.reference}]`;
          const updatedNotes = bill.notes ? `${bill.notes}\n${noteLine}` : noteLine;

          await conn.query(
            `UPDATE fm_service_bills
               SET paid_amount = ?, balance_due = ?, payment_status = ?, status = ?, payment_method = ?, notes = ?
             WHERE id = ? AND company_id = ?`,
            [newPaid, newBalance, paymentStatus, billStatus, paystackChannelName, updatedNotes, payment.bill_id, companyId]
          );
        }
        await conn.commit();
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    }

    res.json({
      success: true,
      message: "Payment verified and allocated successfully.",
      reference: data.data.reference,
      amount: payment.amount,
      status: "SUCCESS",
      channel: paystackChannelName,
    });
  } catch (err) {
    next(err);
  }
}
