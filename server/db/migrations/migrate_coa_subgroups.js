/**
 * @file migrate_coa_subgroups.js
 * @description Schema & data migration to overhaul Chart of Accounts with proper
 * 3-level hierarchy (Class -> Group -> Sub-Group) in fin_account_groups and
 * explicit sub_group_id in fin_accounts, while deduplicating groups and preserving
 * all accounts and accounting transactions.
 */
import { pool } from "../pool.js";

async function columnExists(conn, table, col) {
  const [rows] = await conn.query(
    `SELECT 1 FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1`,
    [table, col],
  );
  return rows.length > 0;
}

async function indexExists(conn, table, indexName) {
  const [rows] = await conn.query(
    `SELECT 1 FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1`,
    [table, indexName],
  );
  return rows.length > 0;
}

async function fkExists(conn, table, constraintName) {
  const [rows] = await conn.query(
    `SELECT 1 FROM information_schema.TABLE_CONSTRAINTS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND CONSTRAINT_NAME = ? AND CONSTRAINT_TYPE = 'FOREIGN KEY' LIMIT 1`,
    [table, constraintName],
  );
  return rows.length > 0;
}

async function ensureGroup(conn, { companyId, code, name, nature, parentId, groupType, level }) {
  const [byCode] = await conn.query(
    "SELECT id FROM fin_account_groups WHERE company_id = ? AND code = ? LIMIT 1",
    [companyId, code],
  );
  if (byCode.length) {
    const id = Number(byCode[0].id);
    await conn.query(
      "UPDATE fin_account_groups SET name = ?, nature = ?, parent_id = ?, group_type = ?, level = ?, is_active = 1 WHERE id = ?",
      [name, nature, parentId || null, groupType, level, id],
    );
    return id;
  }
  const [byName] = await conn.query(
    "SELECT id FROM fin_account_groups WHERE company_id = ? AND name = ? AND nature = ? LIMIT 1",
    [companyId, name, nature],
  );
  if (byName.length) {
    const id = Number(byName[0].id);
    await conn.query(
      "UPDATE fin_account_groups SET parent_id = ?, group_type = ?, level = ?, is_active = 1 WHERE id = ?",
      [parentId || null, groupType, level, id],
    );
    return id;
  }
  const [ins] = await conn.query(
    `INSERT INTO fin_account_groups (company_id, code, name, nature, parent_id, group_type, level, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
    [companyId, code, name, nature, parentId || null, groupType, level],
  );
  return Number(ins.insertId);
}

export async function runCoaSubGroupsMigration() {
  const conn = await pool.getConnection();
  try {
    console.log("[COA Migration] Starting schema & hierarchy overhaul...");

    // 1. Add group_type and level to fin_account_groups
    if (!(await columnExists(conn, "fin_account_groups", "group_type"))) {
      await conn.query(
        `ALTER TABLE fin_account_groups
         ADD COLUMN group_type ENUM('CLASS','GROUP','SUB_GROUP') NOT NULL DEFAULT 'GROUP' AFTER parent_id`,
      );
      console.log("[COA Migration] Added fin_account_groups.group_type");
    }
    if (!(await columnExists(conn, "fin_account_groups", "level"))) {
      await conn.query(
        `ALTER TABLE fin_account_groups
         ADD COLUMN level TINYINT UNSIGNED NOT NULL DEFAULT 1 AFTER group_type`,
      );
      console.log("[COA Migration] Added fin_account_groups.level");
    }
    if (!(await indexExists(conn, "fin_account_groups", "idx_ag_group_type"))) {
      await conn.query(
        `ALTER TABLE fin_account_groups ADD INDEX idx_ag_group_type (group_type)`,
      );
    }

    // 2. Add sub_group_id to fin_accounts
    if (!(await columnExists(conn, "fin_accounts", "sub_group_id"))) {
      await conn.query(
        `ALTER TABLE fin_accounts
         ADD COLUMN sub_group_id BIGINT(20) UNSIGNED NULL AFTER group_id`,
      );
      console.log("[COA Migration] Added fin_accounts.sub_group_id");
    }
    if (!(await indexExists(conn, "fin_accounts", "idx_acc_sub_group"))) {
      await conn.query(
        `ALTER TABLE fin_accounts ADD INDEX idx_acc_sub_group (sub_group_id)`,
      );
    }
    if (!(await fkExists(conn, "fin_accounts", "fk_acc_sub_group"))) {
      await conn.query(
        `ALTER TABLE fin_accounts
         ADD CONSTRAINT fk_acc_sub_group FOREIGN KEY (sub_group_id) REFERENCES fin_account_groups (id) ON DELETE SET NULL`,
      );
      console.log("[COA Migration] Added fk_acc_sub_group");
    }

    // 3. Restructure data per company in a transaction
    const [companies] = await conn.query(
      "SELECT DISTINCT company_id FROM fin_account_groups ORDER BY company_id ASC",
    );

    for (const { company_id: companyId } of companies) {
      await conn.beginTransaction();
      try {
        console.log(`[COA Migration] Processing company_id=${companyId}...`);

        // --- LEVEL 0: CLASSES ---
        const clsAsset = await ensureGroup(conn, { companyId, code: "1000", name: "Assets", nature: "ASSET", parentId: null, groupType: "CLASS", level: 0 });
        const clsLiab = await ensureGroup(conn, { companyId, code: "2000", name: "Liabilities", nature: "LIABILITY", parentId: null, groupType: "CLASS", level: 0 });
        const clsEquity = await ensureGroup(conn, { companyId, code: "3000", name: "Equity", nature: "EQUITY", parentId: null, groupType: "CLASS", level: 0 });
        const clsIncome = await ensureGroup(conn, { companyId, code: "4000", name: "Income", nature: "INCOME", parentId: null, groupType: "CLASS", level: 0 });
        const clsExpense = await ensureGroup(conn, { companyId, code: "5000", name: "Expenses", nature: "EXPENSE", parentId: null, groupType: "CLASS", level: 0 });

        // --- LEVEL 1: MAIN GROUPS ---
        const grpCurrAssets = await ensureGroup(conn, { companyId, code: "1001", name: "Current Assets", nature: "ASSET", parentId: clsAsset, groupType: "GROUP", level: 1 });
        const grpNonCurrAssets = await ensureGroup(conn, { companyId, code: "1002", name: "Non-Current Assets", nature: "ASSET", parentId: clsAsset, groupType: "GROUP", level: 1 });

        const grpCurrLiab = await ensureGroup(conn, { companyId, code: "2002", name: "Current Liabilities", nature: "LIABILITY", parentId: clsLiab, groupType: "GROUP", level: 1 });
        const grpNonCurrLiab = await ensureGroup(conn, { companyId, code: "2003", name: "Non-Current Liabilities", nature: "LIABILITY", parentId: clsLiab, groupType: "GROUP", level: 1 });

        const grpCapReserves = await ensureGroup(conn, { companyId, code: "3010", name: "Capital & Reserves", nature: "EQUITY", parentId: clsEquity, groupType: "GROUP", level: 1 });

        const grpOpRevenue = await ensureGroup(conn, { companyId, code: "4010", name: "Operating Revenue", nature: "INCOME", parentId: clsIncome, groupType: "GROUP", level: 1 });
        const grpOtherIncome = await ensureGroup(conn, { companyId, code: "4020", name: "Non-Operating & Other Income", nature: "INCOME", parentId: clsIncome, groupType: "GROUP", level: 1 });

        const grpCogs = await ensureGroup(conn, { companyId, code: "5001", name: "Cost of Goods Sold", nature: "EXPENSE", parentId: clsExpense, groupType: "GROUP", level: 1 });
        const grpOpExp = await ensureGroup(conn, { companyId, code: "5002", name: "Operating Expenses", nature: "EXPENSE", parentId: clsExpense, groupType: "GROUP", level: 1 });
        const grpFinCosts = await ensureGroup(conn, { companyId, code: "5009", name: "Finance Costs", nature: "EXPENSE", parentId: clsExpense, groupType: "GROUP", level: 1 });
        const grpTaxExp = await ensureGroup(conn, { companyId, code: "5020", name: "Taxation", nature: "EXPENSE", parentId: clsExpense, groupType: "GROUP", level: 1 });

        // --- LEVEL 2: SUB-GROUPS ---
        // Current Assets sub-groups
        const sgCash = await ensureGroup(conn, { companyId, code: "1005", name: "Cash and Cash Equivalents", nature: "ASSET", parentId: grpCurrAssets, groupType: "SUB_GROUP", level: 2 });
        const sgBank = await ensureGroup(conn, { companyId, code: "1006", name: "Bank Accounts", nature: "ASSET", parentId: grpCurrAssets, groupType: "SUB_GROUP", level: 2 });
        const sgTradeRec = await ensureGroup(conn, { companyId, code: "1007", name: "Trade Receivables", nature: "ASSET", parentId: grpCurrAssets, groupType: "SUB_GROUP", level: 2 });
        const sgInventory = await ensureGroup(conn, { companyId, code: "1008", name: "Inventory", nature: "ASSET", parentId: grpCurrAssets, groupType: "SUB_GROUP", level: 2 });
        const sgTaxRecov = await ensureGroup(conn, { companyId, code: "1009", name: "Tax Recoverable", nature: "ASSET", parentId: grpCurrAssets, groupType: "SUB_GROUP", level: 2 });
        const sgDebtors = await ensureGroup(conn, { companyId, code: "1010", name: "Debtors", nature: "ASSET", parentId: grpCurrAssets, groupType: "SUB_GROUP", level: 2 });
        const sgStaffLoans = await ensureGroup(conn, { companyId, code: "1012", name: "Staff Loans", nature: "ASSET", parentId: grpCurrAssets, groupType: "SUB_GROUP", level: 2 });
        const sgPrepayments = await ensureGroup(conn, { companyId, code: "1013", name: "Prepayments & Advances", nature: "ASSET", parentId: grpCurrAssets, groupType: "SUB_GROUP", level: 2 });
        const sgTaxRec = await ensureGroup(conn, { companyId, code: "TAXREC", name: "Tax Receivables", nature: "ASSET", parentId: grpCurrAssets, groupType: "SUB_GROUP", level: 2 });

        // Non-Current Assets sub-groups
        const sgPpe = await ensureGroup(conn, { companyId, code: "1011", name: "Property, Plant and Equipment", nature: "ASSET", parentId: grpNonCurrAssets, groupType: "SUB_GROUP", level: 2 });
        await ensureGroup(conn, { companyId, code: "1014", name: "Intangible Assets", nature: "ASSET", parentId: grpNonCurrAssets, groupType: "SUB_GROUP", level: 2 });
        await ensureGroup(conn, { companyId, code: "1015", name: "Long-Term Investments", nature: "ASSET", parentId: grpNonCurrAssets, groupType: "SUB_GROUP", level: 2 });

        // Current Liabilities sub-groups
        const sgCreditors = await ensureGroup(conn, { companyId, code: "2004", name: "Creditors", nature: "LIABILITY", parentId: grpCurrLiab, groupType: "SUB_GROUP", level: 2 });
        const sgPayrollLiab = await ensureGroup(conn, { companyId, code: "2005", name: "Payroll Liabilities", nature: "LIABILITY", parentId: grpCurrLiab, groupType: "SUB_GROUP", level: 2 });
        const sgTradePay = await ensureGroup(conn, { companyId, code: "2008", name: "Trade Payables", nature: "LIABILITY", parentId: grpCurrLiab, groupType: "SUB_GROUP", level: 2 });
        const sgShortLoans = await ensureGroup(conn, { companyId, code: "2009", name: "Short-Term Loans", nature: "LIABILITY", parentId: grpCurrLiab, groupType: "SUB_GROUP", level: 2 });
        const sgTaxPay = await ensureGroup(conn, { companyId, code: "2010", name: "Tax Payables", nature: "LIABILITY", parentId: grpCurrLiab, groupType: "SUB_GROUP", level: 2 });
        const sgDepositsClearing = await ensureGroup(conn, { companyId, code: "2012", name: "Customer Deposits & Clearing", nature: "LIABILITY", parentId: grpCurrLiab, groupType: "SUB_GROUP", level: 2 });
        await ensureGroup(conn, { companyId, code: "2013", name: "Accrued Expenses", nature: "LIABILITY", parentId: grpCurrLiab, groupType: "SUB_GROUP", level: 2 });

        // Non-Current Liabilities sub-groups
        const sgLongLoans = await ensureGroup(conn, { companyId, code: "2011", name: "Long-Term Loans", nature: "LIABILITY", parentId: grpNonCurrLiab, groupType: "SUB_GROUP", level: 2 });
        await ensureGroup(conn, { companyId, code: "2014", name: "Lease Liabilities", nature: "LIABILITY", parentId: grpNonCurrLiab, groupType: "SUB_GROUP", level: 2 });
        await ensureGroup(conn, { companyId, code: "2015", name: "Deferred Tax Liabilities", nature: "LIABILITY", parentId: grpNonCurrLiab, groupType: "SUB_GROUP", level: 2 });

        // Equity sub-groups
        const sgShareCap = await ensureGroup(conn, { companyId, code: "3002", name: "Share Capital", nature: "EQUITY", parentId: grpCapReserves, groupType: "SUB_GROUP", level: 2 });
        const sgRetained = await ensureGroup(conn, { companyId, code: "3003", name: "Retained Earnings", nature: "EQUITY", parentId: grpCapReserves, groupType: "SUB_GROUP", level: 2 });
        await ensureGroup(conn, { companyId, code: "3006", name: "Share Premium & Reserves", nature: "EQUITY", parentId: grpCapReserves, groupType: "SUB_GROUP", level: 2 });
        await ensureGroup(conn, { companyId, code: "3007", name: "Drawings & Dividends", nature: "EQUITY", parentId: grpCapReserves, groupType: "SUB_GROUP", level: 2 });

        // Income sub-groups
        const sgSalesRev = await ensureGroup(conn, { companyId, code: "4001", name: "Sales Revenue", nature: "INCOME", parentId: grpOpRevenue, groupType: "SUB_GROUP", level: 2 });
        const sgSalesAcct = await ensureGroup(conn, { companyId, code: "4000.SALESACCOUNT", name: "Sales Account", nature: "INCOME", parentId: grpOpRevenue, groupType: "SUB_GROUP", level: 2 });
        await ensureGroup(conn, { companyId, code: "4005", name: "Service Revenue", nature: "INCOME", parentId: grpOpRevenue, groupType: "SUB_GROUP", level: 2 });
        const sgOtherInc = await ensureGroup(conn, { companyId, code: "4002", name: "Other Income", nature: "INCOME", parentId: grpOtherIncome, groupType: "SUB_GROUP", level: 2 });
        await ensureGroup(conn, { companyId, code: "4006", name: "Interest & Investment Income", nature: "INCOME", parentId: grpOtherIncome, groupType: "SUB_GROUP", level: 2 });

        // Expense sub-groups
        const sgDirectCosts = await ensureGroup(conn, { companyId, code: "5011", name: "Direct Costs & Purchases", nature: "EXPENSE", parentId: grpCogs, groupType: "SUB_GROUP", level: 2 });
        const sgAdminExp = await ensureGroup(conn, { companyId, code: "5007", name: "Administrative Expenses", nature: "EXPENSE", parentId: grpOpExp, groupType: "SUB_GROUP", level: 2 });
        const sgOtherAdminExp = await ensureGroup(conn, { companyId, code: "5000.OTHERADMINEXPENSES", name: "Other Admin Expenses", nature: "EXPENSE", parentId: grpOpExp, groupType: "SUB_GROUP", level: 2 });
        const sgSellingDist = await ensureGroup(conn, { companyId, code: "5008", name: "Selling and Distribution", nature: "EXPENSE", parentId: grpOpExp, groupType: "SUB_GROUP", level: 2 });
        const sgTransport = await ensureGroup(conn, { companyId, code: "5000.TRANSPORTATION", name: "Transportation", nature: "EXPENSE", parentId: grpOpExp, groupType: "SUB_GROUP", level: 2 });
        const sgStaffCost = await ensureGroup(conn, { companyId, code: "5010", name: "Staff Cost", nature: "EXPENSE", parentId: grpOpExp, groupType: "SUB_GROUP", level: 2 });
        await ensureGroup(conn, { companyId, code: "5013", name: "Depreciation & Amortization", nature: "EXPENSE", parentId: grpOpExp, groupType: "SUB_GROUP", level: 2 });
        const sgInterestCost = await ensureGroup(conn, { companyId, code: "5012", name: "Interest & Borrowing Costs", nature: "EXPENSE", parentId: grpFinCosts, groupType: "SUB_GROUP", level: 2 });
        await ensureGroup(conn, { companyId, code: "5021", name: "Income Tax Expense", nature: "EXPENSE", parentId: grpTaxExp, groupType: "SUB_GROUP", level: 2 });

        // --- MAP ACCOUNTS TO (group_id = Main Group, sub_group_id = Sub-Group) ---
        // Helper to remap all accounts currently in any of sourceCodes to (mainGroupId, subGroupId)
        const remapByGroupCodes = async (sourceCodes, mainGroupId, subGroupId) => {
          const [srcRows] = await conn.query(
            `SELECT id FROM fin_account_groups WHERE company_id = ? AND code IN (?)`,
            [companyId, sourceCodes],
          );
          if (!srcRows.length) return;
          const srcIds = srcRows.map((r) => r.id);
          await conn.query(
            `UPDATE fin_accounts SET group_id = ?, sub_group_id = ?
             WHERE company_id = ? AND (group_id IN (?) OR sub_group_id IN (?))`,
            [mainGroupId, subGroupId, companyId, srcIds, srcIds],
          );
        };

        // Specific accounts that were directly attached to Class/Main Group
        const remapByAccountCodes = async (accountCodes, mainGroupId, subGroupId) => {
          await conn.query(
            `UPDATE fin_accounts SET group_id = ?, sub_group_id = ?
             WHERE company_id = ? AND code IN (?)`,
            [mainGroupId, subGroupId, companyId, accountCodes],
          );
        };

        // 1. Remap accounts currently under sub-groups & duplicate sub-groups
        await remapByGroupCodes(["1005"], grpCurrAssets, sgCash);
        await remapByGroupCodes(["1006"], grpCurrAssets, sgBank);
        await remapByGroupCodes(["1007"], grpCurrAssets, sgTradeRec);
        await remapByGroupCodes(["1008"], grpCurrAssets, sgInventory);
        await remapByGroupCodes(["1009"], grpCurrAssets, sgTaxRecov);
        await remapByGroupCodes(["1010", "DEBTORS"], grpCurrAssets, sgDebtors);
        await remapByGroupCodes(["1012"], grpCurrAssets, sgStaffLoans);
        await remapByGroupCodes(["TAXREC"], grpCurrAssets, sgTaxRec);
        await remapByGroupCodes(["1011"], grpNonCurrAssets, sgPpe);

        await remapByGroupCodes(["2004", "CREDITORS"], grpCurrLiab, sgCreditors);
        await remapByGroupCodes(["2005"], grpCurrLiab, sgPayrollLiab);
        await remapByGroupCodes(["2008"], grpCurrLiab, sgTradePay);
        await remapByGroupCodes(["2009"], grpCurrLiab, sgShortLoans);
        await remapByGroupCodes(["2010"], grpCurrLiab, sgTaxPay);
        await remapByGroupCodes(["2011"], grpNonCurrLiab, sgLongLoans);

        await remapByGroupCodes(["3002", "3004"], grpCapReserves, sgShareCap);
        await remapByGroupCodes(["3003", "3005"], grpCapReserves, sgRetained);

        await remapByGroupCodes(["4001", "4003"], grpOpRevenue, sgSalesRev);
        await remapByGroupCodes(["4000.SALESACCOUNT"], grpOpRevenue, sgSalesAcct);
        await remapByGroupCodes(["4002", "4004"], grpOtherIncome, sgOtherInc);

        await remapByGroupCodes(["5001", "5003"], grpCogs, sgDirectCosts);
        await remapByGroupCodes(["5004", "5007"], grpOpExp, sgAdminExp);
        await remapByGroupCodes(["5000.OTHERADMINEXPENSES"], grpOpExp, sgOtherAdminExp);
        await remapByGroupCodes(["5005", "5008"], grpOpExp, sgSellingDist);
        await remapByGroupCodes(["5000.TRANSPORTATION"], grpOpExp, sgTransport);
        await remapByGroupCodes(["5010"], grpOpExp, sgStaffCost);
        await remapByGroupCodes(["5006", "5009"], grpFinCosts, sgInterestCost);

        // 2. Remap accounts that were directly under top-level groups
        await remapByAccountCodes(["1014"], grpCurrAssets, sgPrepayments);
        await remapByAccountCodes(["2013", "2015", "2016"], grpCurrLiab, sgPayrollLiab);
        await remapByAccountCodes(["2014"], grpCurrLiab, sgTaxPay);
        await remapByAccountCodes(["2017", "2100"], grpCurrLiab, sgDepositsClearing);
        await remapByAccountCodes(["2018"], grpNonCurrLiab, sgLongLoans);

        // 3. Clean up any duplicate / junk groups that have 0 accounts and 0 child groups
        const duplicateCodes = [
          "1001.TEST",
          "1003",
          "1004",
          "2001",
          "2006",
          "2007",
          "CREDITORS",
          "3001",
          "3004",
          "3005",
          "4003",
          "4004",
          "5003",
          "5004",
          "5005",
          "5006",
        ];

        // Delete leaf duplicates first, then parent duplicates (2 passes)
        for (let pass = 0; pass < 3; pass++) {
          const [cands] = await conn.query(
            `SELECT g.id, g.code, g.name
             FROM fin_account_groups g
             WHERE g.company_id = ? AND g.code IN (?)`,
            [companyId, duplicateCodes],
          );
          for (const c of cands) {
            const [[accRef]] = await conn.query(
              "SELECT COUNT(*) AS cnt FROM fin_accounts WHERE group_id = ? OR sub_group_id = ?",
              [c.id, c.id],
            );
            const [[childRef]] = await conn.query(
              "SELECT COUNT(*) AS cnt FROM fin_account_groups WHERE parent_id = ?",
              [c.id],
            );
            if (Number(accRef.cnt) === 0 && Number(childRef.cnt) === 0) {
              await conn.query("DELETE FROM fin_account_groups WHERE id = ?", [c.id]);
              console.log(`[COA Migration] Removed duplicate/unused group: ${c.code} (${c.name})`);
            }
          }
        }

        // 4. Verify any remaining custom groups have accurate group_type & level
        const [allGrps] = await conn.query(
          "SELECT id, parent_id FROM fin_account_groups WHERE company_id = ?",
          [companyId],
        );
        const byId = new Map(allGrps.map((g) => [g.id, g]));
        for (const g of allGrps) {
          let lvl = 0;
          let cur = g;
          const seen = new Set();
          while (cur && cur.parent_id && byId.has(cur.parent_id) && !seen.has(cur.id)) {
            seen.add(cur.id);
            lvl++;
            cur = byId.get(cur.parent_id);
          }
          const gType = lvl === 0 ? "CLASS" : lvl === 1 ? "GROUP" : "SUB_GROUP";
          await conn.query(
            "UPDATE fin_account_groups SET level = ?, group_type = ? WHERE id = ?",
            [lvl, gType, g.id],
          );
        }

        await conn.commit();
        console.log(`[COA Migration] Company ${companyId} migrated successfully.`);
      } catch (err) {
        await conn.rollback();
        throw err;
      }
    }

    console.log("[COA Migration] Completed successfully!");
  } finally {
    conn.release();
  }
}

// Allow running directly via CLI
if (process.argv[1] && process.argv[1].endsWith("migrate_coa_subgroups.js")) {
  runCoaSubGroupsMigration()
    .then(async () => {
      await pool.end();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error("[COA Migration] FAILED:", err);
      await pool.end();
      process.exit(1);
    });
}
