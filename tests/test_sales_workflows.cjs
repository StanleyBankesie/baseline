/**
 * Live End-to-End Verification for Configurable Sales Process Flows (Workflows 1, 2, 3) & SIN.
 * Spawns a temporary backend server on PORT=4009 against the live MySQL database and runs full assertions.
 */
const { spawn } = require("child_process");
const path = require("path");
const assert = require("assert");

const PORT = 4009;
const BASE = `http://localhost:${PORT}/api`;

async function waitForServer(timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${BASE}/health`);
      if (r.ok) return await r.json();
    } catch {}
    await new Promise((res) => setTimeout(res, 500));
  }
  throw new Error("Timed out waiting for temporary test server on port " + PORT);
}

async function apiReq(method, endpoint, token, body = null) {
  const res = await fetch(`${BASE}${endpoint}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== null ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: res.status, ok: res.ok, data };
}

async function run() {
  console.log("1. Starting temporary backend server on port", PORT, "...");
  const srv = spawn("node", ["index.js"], {
    cwd: path.join(__dirname, "..", "server"),
    env: { ...process.env, PORT: String(PORT) },
    stdio: ["ignore", "pipe", "pipe"],
  });

  let srvErr = "";
  srv.stderr.on("data", (d) => {
    srvErr += d.toString();
  });

  try {
    const health = await waitForServer();
    console.log("   Server health:", health);

    // 2. Login
    const login = await apiReq("POST", "/login", null, {
      username: "admin",
      password: "admin123",
    });
    assert(login.ok && (login.data?.accessToken || login.data?.token), `Login failed`);
    const token = login.data.accessToken || login.data.token;
    console.log("2. Logged in as admin.");

    // 3. Find test customer, warehouse, and item
    const custRes = await apiReq("GET", "/sales/customers", token);
    const whRes = await apiReq("GET", "/inventory/warehouses", token);
    const itemRes = await apiReq("GET", "/inventory/items", token);

    const customer = (custRes.data?.items || custRes.data?.data || [])[0];
    const warehousesList = whRes.data?.items || whRes.data?.data || [];
    const itemsList = itemRes.data?.items || itemRes.data?.data || [];
    let warehouse = warehousesList[0];
    let item = itemsList[0];
    for (const w of warehousesList) {
      const sbRes = await apiReq("GET", `/inventory/stock-balances?warehouseId=${w.id}`, token);
      const rich = (sbRes.data?.items || []).find((s) => Number(s.available_qty || 0) >= 25);
      if (rich) {
        const foundItem = itemsList.find((i) => Number(i.id) === Number(rich.item_id));
        if (foundItem) {
          warehouse = w;
          item = foundItem;
          break;
        }
      }
    }

    assert(customer && warehouse && item, "Need at least 1 customer, warehouse, and item in DB");
    console.log(`3. Using Customer=${customer.id} (${customer.customer_name}), Warehouse=${warehouse.id} (${warehouse.warehouse_name}), Item=${item.id} (${item.item_name})`);

    const getAvail = async () => {
      const r = await apiReq("GET", `/inventory/stock/available?warehouse_id=${warehouse.id}&item_id=${item.id}`, token);
      return Number(r.data?.qty || 0);
    };

    // Save initial flow to restore later
    const initFlowRes = await apiReq("GET", "/admin/settings/sales-process-flow", token);
    assert(initFlowRes.ok, `GET sales-process-flow failed: ${JSON.stringify(initFlowRes.data)}`);
    const originalFlow = initFlowRes.data?.data?.sales_process_flow || "INVOICE_BEFORE_DELIVERY";
    console.log("4. Initial Sales Process Flow:", originalFlow);

    // Ensure enough stock for test (if < 30, do a quick stock adjustment or skip negative check)
    let stockBefore = await getAvail();
    console.log("   Starting available stock:", stockBefore);

    // --- TEST A: General Settings Switching & Audit ---
    for (const flow of ["DELIVERY_BEFORE_INVOICE", "SIN_FIRST", "INVOICE_BEFORE_DELIVERY"]) {
      const upd = await apiReq("POST", "/admin/settings/sales-process-flow", token, {
        sales_process_flow: flow,
      });
      assert(upd.ok, `Failed to set flow ${flow}: ${JSON.stringify(upd.data)}`);
      const chk = await apiReq("GET", "/sales/process-flow", token);
      assert.strictEqual(chk.data?.sales_process_flow, flow);
    }
    const auditRes = await apiReq("GET", "/admin/settings/sales-process-flow", token);
    assert((auditRes.data?.audit_logs || []).length >= 3, "Audit logs should record flow changes");
    console.log("5. [PASS] General Settings flow switching & audit logging verified.");

    const today = new Date().toISOString().slice(0, 10);

    // --- TEST B: Workflow 1 (SO -> Invoice -> Delivery) ---
    await apiReq("POST", "/admin/settings/sales-process-flow", token, { sales_process_flow: "INVOICE_BEFORE_DELIVERY" });
    const so1No = `SO-T1-${Date.now().toString().slice(-5)}`;
    const so1 = await apiReq("POST", "/sales/orders", token, {
      order_no: so1No,
      order_date: today,
      customer_id: customer.id,
      warehouse_id: warehouse.id,
      status: "CONFIRMED",
      total_amount: 200,
      sub_total: 200,
      items: [{ item_id: item.id, quantity: 2, unit_price: 100, total_amount: 200, net_amount: 200 }],
    });
    assert(so1.ok, `WF1 SO creation failed: ${JSON.stringify(so1.data)}`);
    const so1Id = so1.data.id || so1.data.item?.id;

    const inv1 = await apiReq("POST", "/sales/invoices", token, {
      invoice_date: today,
      customer_id: customer.id,
      warehouse_id: warehouse.id,
      sales_order_id: so1Id,
      currency_id: 4,
      exchange_rate: 1,
      auto_delivery: false,
      items: [{ item_id: item.id, quantity: 2, unit_price: 100 }],
    });
    assert(inv1.ok, `WF1 Invoice creation failed: ${JSON.stringify(inv1.data)}`);

    const sBeforeDel1 = await getAvail();
    const del1 = await apiReq("POST", "/sales/deliveries", token, {
      delivery_date: today,
      customer_id: customer.id,
      sales_order_id: so1Id,
      invoice_id: inv1.data.id,
      warehouse_id: warehouse.id,
      status: "DELIVERED",
      items: [{ item_id: item.id, quantity: 2, unit_price: 100 }],
    });
    assert(del1.ok, `WF1 Delivery failed: ${JSON.stringify(del1.data)}`);
    const sAfterDel1 = await getAvail();
    assert.strictEqual(Math.round((sBeforeDel1 - sAfterDel1) * 100) / 100, 2, "WF1 should deduct stock by 2 once");
    console.log("6. [PASS] Workflow 1 (SO -> Invoice -> Delivery) verified (single stock deduction of 2).");

    // --- TEST C: Workflow 2 (SO -> Delivery -> Invoice, partial + over-delivery guard) ---
    await apiReq("POST", "/admin/settings/sales-process-flow", token, { sales_process_flow: "DELIVERY_BEFORE_INVOICE" });
    const so2No = `SO-T2-${Date.now().toString().slice(-5)}`;
    const so2 = await apiReq("POST", "/sales/orders", token, {
      order_no: so2No,
      order_date: today,
      customer_id: customer.id,
      warehouse_id: warehouse.id,
      status: "CONFIRMED",
      total_amount: 500,
      sub_total: 500,
      items: [{ item_id: item.id, quantity: 5, unit_price: 100, total_amount: 500, net_amount: 500 }],
    });
    assert(so2.ok, `WF2 SO creation failed: ${JSON.stringify(so2.data)}`);
    const so2Id = so2.data.id || so2.data.item?.id;

    const sBeforeWf2 = await getAvail();
    const del2a = await apiReq("POST", "/sales/deliveries", token, {
      delivery_date: today,
      customer_id: customer.id,
      sales_order_id: so2Id,
      warehouse_id: warehouse.id,
      status: "DELIVERED",
      items: [{ item_id: item.id, quantity: 3, unit_price: 100 }],
    });
    assert(del2a.ok, `WF2 Partial Delivery 1 failed: ${JSON.stringify(del2a.data)}`);
    const sAfterWf2a = await getAvail();
    assert.strictEqual(Math.round((sBeforeWf2 - sAfterWf2a) * 100) / 100, 3, "WF2 Delivery 1 should deduct 3");

    // Over-delivery guard
    const overDel = await apiReq("POST", "/sales/deliveries", token, {
      delivery_date: today,
      customer_id: customer.id,
      sales_order_id: so2Id,
      warehouse_id: warehouse.id,
      status: "DELIVERED",
      items: [{ item_id: item.id, quantity: 4, unit_price: 100 }],
    });
    assert.strictEqual(overDel.status, 400, "Over-delivery should be rejected with 400");

    // Partial delivery 2 (remaining 2)
    const del2b = await apiReq("POST", "/sales/deliveries", token, {
      delivery_date: today,
      customer_id: customer.id,
      sales_order_id: so2Id,
      warehouse_id: warehouse.id,
      status: "DELIVERED",
      items: [{ item_id: item.id, quantity: 2, unit_price: 100 }],
    });
    assert(del2b.ok, `WF2 Partial Delivery 2 failed: ${JSON.stringify(del2b.data)}`);
    const sAfterWf2b = await getAvail();
    assert.strictEqual(Math.round((sAfterWf2a - sAfterWf2b) * 100) / 100, 2, "WF2 Delivery 2 should deduct 2");

    // Invoice from deliveries (must NOT deduct stock again!)
    const inv2 = await apiReq("POST", "/sales/invoices", token, {
      invoice_date: today,
      customer_id: customer.id,
      warehouse_id: warehouse.id,
      sales_order_id: so2Id,
      currency_id: 4,
      exchange_rate: 1,
      delivery_ids: [del2a.data.item?.id || del2a.data.id, del2b.data.item?.id || del2b.data.id],
      auto_delivery: true, // even if true, linked deliveries must block duplicate deduction
      items: [{ item_id: item.id, quantity: 5, unit_price: 100 }],
    });
    assert(inv2.ok, `WF2 Invoice from Delivery failed: ${JSON.stringify(inv2.data)}`);
    const sAfterInv2 = await getAvail();
    assert.strictEqual(sAfterInv2, sAfterWf2b, "WF2 Invoice must NOT deduct stock a second time");
    console.log("7. [PASS] Workflow 2 (SO -> Partial Deliveries -> Invoice) & over-delivery guard verified.");

    // --- TEST D: Workflow 3 (SIN -> SO -> Invoice + Direct Invoice + Reversal) ---
    await apiReq("POST", "/admin/settings/sales-process-flow", token, { sales_process_flow: "SIN_FIRST" });
    const sinCreate = await apiReq("POST", "/sales/issue-notes", token, {
      issue_date: today,
      customer_id: customer.id,
      warehouse_id: warehouse.id,
      reason: "Live E2E verification",
      lines: [{ item_id: item.id, uom: "PCS", qty_requested: 5, qty_approved: 5, qty_issued: 5, unit_price: 100 }],
    });
    assert(sinCreate.ok, `WF3 SIN creation failed: ${JSON.stringify(sinCreate.data)}`);
    assert(/^SIN-\d{6}$/.test(sinCreate.data.sin_no), `SIN number format invalid: ${sinCreate.data.sin_no}`);
    const sinId = sinCreate.data.id;

    // Draft/Submit must NOT deduct stock
    const sBeforeSinPost = await getAvail();
    await apiReq("POST", `/sales/issue-notes/${sinId}/submit`, token, {});
    await apiReq("POST", `/sales/issue-notes/${sinId}/approve`, token, {});
    assert.strictEqual(await getAvail(), sBeforeSinPost, "Draft/Submit/Approve must NOT deduct stock");

    // Post SIN -> deducts 5
    const sinPost = await apiReq("POST", `/sales/issue-notes/${sinId}/post`, token, {});
    assert(sinPost.ok, `WF3 SIN post failed: ${JSON.stringify(sinPost.data)}`);
    const sAfterSinPost = await getAvail();
    assert.strictEqual(Math.round((sBeforeSinPost - sAfterSinPost) * 100) / 100, 5, "SIN post should deduct 5");

    // Partial Convert to SO (3 of 5)
    const sinDetail1 = await apiReq("GET", `/sales/issue-notes/${sinId}`, token);
    const sinLineId = sinDetail1.data.lines[0].id;
    const convSo = await apiReq("POST", `/sales/issue-notes/${sinId}/convert-to-order`, token, {
      lines: [{ sin_line_id: sinLineId, qty: 3, unit_price: 100 }],
    });
    assert(convSo.ok, `WF3 Convert to SO failed: ${JSON.stringify(convSo.data)}`);
    assert.strictEqual(await getAvail(), sAfterSinPost, "Convert to SO must NOT deduct stock again");

    // Invoice the converted SO (3) -> must NOT deduct stock again
    const invFromSinSo = await apiReq("POST", "/sales/invoices", token, {
      invoice_date: today,
      customer_id: customer.id,
      warehouse_id: warehouse.id,
      sales_order_id: convSo.data.sales_order_id,
      currency_id: 4,
      exchange_rate: 1,
      auto_delivery: true,
      items: [{ item_id: item.id, quantity: 3, unit_price: 100 }],
    });
    assert(invFromSinSo.ok, `WF3 Invoice from SO failed: ${JSON.stringify(invFromSinSo.data)}`);
    assert.strictEqual(await getAvail(), sAfterSinPost, "Invoice from SIN-backed SO must NOT deduct stock again");

    // Direct convert remaining 2 to Invoice
    const convInv = await apiReq("POST", `/sales/issue-notes/${sinId}/convert-to-invoice`, token, {
      lines: [{ sin_line_id: sinLineId, qty: 2, unit_price: 100 }],
    });
    assert(convInv.ok, `WF3 Direct Convert to Invoice failed: ${JSON.stringify(convInv.data)}`);
    assert.strictEqual(await getAvail(), sAfterSinPost, "Direct Convert to Invoice must NOT deduct stock again");

    const sinDetailFinal = await apiReq("GET", `/sales/issue-notes/${sinId}`, token);
    assert.strictEqual(sinDetailFinal.data.derived_status, "FULLY_INVOICED");

    // Reversal blocked when linked docs exist
    const blockedRev = await apiReq("POST", `/sales/issue-notes/${sinId}/reverse`, token, { reason: "Test" });
    assert.strictEqual(blockedRev.status, 400, "Reversing converted SIN must be blocked");

    // Reversal of unconverted SIN restores stock
    const sin2 = await apiReq("POST", "/sales/issue-notes", token, {
      issue_date: today,
      customer_id: customer.id,
      warehouse_id: warehouse.id,
      lines: [{ item_id: item.id, uom: "PCS", qty_requested: 2, qty_approved: 2, qty_issued: 2, unit_price: 100 }],
    });
    await apiReq("POST", `/sales/issue-notes/${sin2.data.id}/submit`, token, {});
    await apiReq("POST", `/sales/issue-notes/${sin2.data.id}/approve`, token, {});
    await apiReq("POST", `/sales/issue-notes/${sin2.data.id}/post`, token, {});
    const sAfterSin2 = await getAvail();
    assert.strictEqual(Math.round((sAfterSinPost - sAfterSin2) * 100) / 100, 2);

    const rev2 = await apiReq("POST", `/sales/issue-notes/${sin2.data.id}/reverse`, token, { reason: "Reversal E2E test" });
    assert(rev2.ok, `SIN reversal failed: ${JSON.stringify(rev2.data)}`);
    assert.strictEqual(await getAvail(), sAfterSinPost, "SIN reversal must restore stock");
    console.log("8. [PASS] Workflow 3 (SIN -> Partial SO -> Invoice + Direct Invoice + Reversal) verified.");

    // Restore original flow
    await apiReq("POST", "/admin/settings/sales-process-flow", token, { sales_process_flow: originalFlow });
    console.log("9. Restored original Sales Process Flow:", originalFlow);
    console.log("\nALL LIVE VERIFICATION TESTS PASSED!");
  } finally {
    srv.kill();
  }
}

run().catch((err) => {
  console.error("\nLIVE VERIFICATION FAILED:", err);
  process.exit(1);
});
