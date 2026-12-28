/**
 * @fileoverview FinanceRoutes component.
 * Provides functionality for FinanceRoutes.
 */

import React from "react";
import { Navigate, Route, Routes } from "react-router-dom";

import FinanceHome, { financeSections } from "./FinanceHome.jsx";
import ModuleLayout from "../../../components/ModuleLayout.jsx";
const JournalVoucherList = React.lazy(() => import("./vouchers/JournalVoucherList.jsx"));
const JournalVoucherForm = React.lazy(() => import("./vouchers/JournalVoucherForm.jsx"));
const ReceiptVoucherList = React.lazy(() => import("./vouchers/ReceiptVoucherList.jsx"));
const ReceiptVoucherForm = React.lazy(() => import("./vouchers/ReceiptVoucherForm.jsx"));
const PaymentVoucherList = React.lazy(() => import("./vouchers/PaymentVoucherList.jsx"));
const PaymentVoucherForm = React.lazy(() => import("./vouchers/PaymentVoucherForm.jsx"));
const ContraVoucherList = React.lazy(() => import("./vouchers/ContraVoucherList.jsx"));
const ContraVoucherForm = React.lazy(() => import("./vouchers/ContraVoucherForm.jsx"));
const PettyCashPage = React.lazy(() => import("./petty-cash/PettyCashPage.jsx"));
const SalesVoucherList = React.lazy(() => import("./vouchers/SalesVoucherList.jsx"));
const SalesVoucherForm = React.lazy(() => import("./vouchers/SalesVoucherForm.jsx"));
const PurchaseVoucherList = React.lazy(() => import("./vouchers/PurchaseVoucherList.jsx"));
const PurchaseVoucherForm = React.lazy(() => import("./vouchers/PurchaseVoucherForm.jsx"));
const DebitNoteList = React.lazy(() => import("./vouchers/DebitNoteList.jsx"));
const DebitNoteForm = React.lazy(() => import("./vouchers/DebitNoteForm.jsx"));
const CreditNoteList = React.lazy(() => import("./vouchers/CreditNoteList.jsx"));
const CreditNoteForm = React.lazy(() => import("./vouchers/CreditNoteForm.jsx"));
const VoucherImportPage = React.lazy(() => import("./vouchers/VoucherImportPage.jsx"));
const VoucherRegisterReportPage = React.lazy(() => import("./reports/VoucherRegisterReportPage.jsx"));
const TrialBalanceReportPage = React.lazy(() => import("./reports/TrialBalanceReportPage.jsx"));
const JournalReportPage = React.lazy(() => import("./reports/JournalReportPage.jsx"));
const GeneralLedgerReportPage = React.lazy(() => import("./reports/GeneralLedgerReportPage.jsx"));
const CreditorsLedgerReportPage = React.lazy(() => import("./reports/CreditorsLedgerReportPage.jsx"));
const SupplierOutstandingReportPage = React.lazy(() => import("./reports/SupplierOutstandingReportPage.jsx"));
const ProfitAndLossReportPage = React.lazy(() => import("./reports/ProfitAndLossReportPage.jsx"));
const StatementOfProfitLossOCIReportPage = React.lazy(() => import("./reports/StatementOfProfitLossOCIReportPage.jsx"));
const BalanceSheetReportPage = React.lazy(() => import("./reports/BalanceSheetReportPage.jsx"));
const ChartOfAccountsReportPage = React.lazy(() => import("./reports/ChartOfAccountsReportPage.jsx"));
const CashFlowReportPage = React.lazy(() => import("./reports/CashFlowReportPage.jsx"));
const PaymentDueReportPage = React.lazy(() => import("./reports/PaymentDueReportPage.jsx"));
const OutstandingReceivableReportPage = React.lazy(() => import("./reports/OutstandingReceivableReportPage.jsx"));
const CustomerOutstandingReportPage = React.lazy(() => import("./reports/CustomerOutstandingReportPage.jsx"));
const AuditTrailReportPage = React.lazy(() => import("./reports/AuditTrailReportPage.jsx"));
const DebtorsLedgerReportPage = React.lazy(() => import("./reports/DebtorsLedgerReportPage.jsx"));
const RatioAnalysisReportPage = React.lazy(() => import("./reports/RatioAnalysisReportPage.jsx"));
const GraphicalChartOfAccountsPage = React.lazy(() => import("./reports/GraphicalChartOfAccountsPage.jsx"));
const AccountGroupsPage = React.lazy(() => import("./setup/AccountGroupsPage.jsx"));
const FinanceSetupPage = React.lazy(() => import("./setup/FinanceSetupPage.jsx"));
const AccountsPage = React.lazy(() => import("./setup/AccountsPage.jsx"));
const TaxCodesPage = React.lazy(() => import("./setup/TaxCodesPage.jsx"));
const CurrenciesPage = React.lazy(() => import("./setup/CurrenciesPage.jsx"));
const FiscalYearsPage = React.lazy(() => import("./setup/FiscalYearsPage.jsx"));
const CostCentersPage = React.lazy(() => import("./setup/CostCentersPage.jsx"));
const OpeningBalancesPage = React.lazy(() => import("./setup/OpeningBalancesPage.jsx"));
const BudgetPage = React.lazy(() => import("./setup/BudgetPage.jsx"));
const BudgetDashboardPage = React.lazy(() => import("./budget/BudgetDashboardPage.jsx"));
const BudgetVsActualReportPage = React.lazy(() => import("./reports/BudgetVsActualReportPage.jsx"));
const PettyCashReportPage = React.lazy(() => import("./reports/PettyCashReportPage.jsx"));
const TaxAndDeductionsReportPage = React.lazy(() => import("./reports/TaxAndDeductionsReportPage.jsx"));
const BankReconciliationList = React.lazy(() => import("./banking/BankReconciliationList.jsx"));
const BankReconciliationForm = React.lazy(() => import("./banking/BankReconciliationForm.jsx"));
const PdcPostingsList = React.lazy(() => import("./banking/PdcPostingsList.jsx"));
const PdcPostingForm = React.lazy(() => import("./banking/PdcPostingForm.jsx"));
const FinanceDashboardPage = React.lazy(() => import("./FinanceDashboardPage.jsx"));
const BankReconciliationsReportPage = React.lazy(() => import("./banking/reports/BankReconciliationsReportPage.jsx"));
const BankReconciliationTransactionReportPage = React.lazy(() => import("./banking/reports/BankReconciliationTransactionReportPage.jsx"));

/**
 *  component
 * 
 * @returns {JSX.Element} The rendered component
 */
export default function FinanceRoutes() {
  return (
    <ModuleLayout sections={financeSections} moduleKey="finance">
      <React.Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading...</div>}>
      <Routes>
        <Route index element={<FinanceHome />} />
        <Route path="dashboard" element={<FinanceDashboardPage />} />

        <Route
          path="journal-voucher"
          element={<JournalVoucherList />}
        />
        <Route
          path="journal-voucher/create"
          element={
            <JournalVoucherForm />
          }
        />
        <Route
          path="journal-voucher/:id"
          element={<JournalVoucherForm />}
        />

        <Route
          path="payment-voucher"
          element={<PaymentVoucherList />}
        />
        <Route
          path="payment-voucher/create"
          element={
            <PaymentVoucherForm />
          }
        />
        <Route
          path="payment-voucher/:id"
          element={<PaymentVoucherForm />}
        />

        <Route
          path="receipt-voucher"
          element={<ReceiptVoucherList />}
        />
        <Route
          path="receipt-voucher/create"
          element={
            <ReceiptVoucherForm />
          }
        />
        <Route
          path="receipt-voucher/:id"
          element={<ReceiptVoucherForm />}
        />

        <Route path="contra-voucher" element={<ContraVoucherList />} />
        <Route
          path="contra-voucher/create"
          element={<ContraVoucherForm />}
        />
        <Route
          path="contra-voucher/:id"
          element={<ContraVoucherForm />}
        />

        {/* Petty Cash Book */}
        <Route path="petty-cash" element={<PettyCashPage />} />
        <Route path="petty-cash/disburse" element={<PettyCashPage />} />

        <Route path="sales-voucher" element={<SalesVoucherList />} />
        <Route
          path="sales-voucher/create"
          element={<SalesVoucherForm />}
        />
        <Route
          path="sales-voucher/:id"
          element={<SalesVoucherForm />}
        />

        <Route path="purchase-voucher" element={<PurchaseVoucherList />} />
        <Route
          path="purchase-voucher/create"
          element={<PurchaseVoucherForm />}
        />
        <Route
          path="purchase-voucher/:id"
          element={<PurchaseVoucherForm />}
        />

        <Route path="debit-note" element={<DebitNoteList />} />
        <Route path="debit-note/create" element={<DebitNoteForm />} />
        <Route path="debit-note/:id" element={<DebitNoteForm />} />

        <Route path="credit-note" element={<CreditNoteList />} />
        <Route path="credit-note/create" element={<CreditNoteForm />} />
        <Route path="credit-note/:id" element={<CreditNoteForm />} />

        <Route path="vouchers/import" element={<VoucherImportPage />} />
        <Route path="import" element={<VoucherImportPage />} />
        <Route path="import/create" element={<VoucherImportPage />} />
        <Route path="import-vouchers" element={<VoucherImportPage />} />

        {/* Setup & Master Data */}
        <Route path="setup" element={<Navigate to="/finance/setup/finance" replace />} />
        <Route path="finance-setup" element={<Navigate to="/finance/setup/finance" replace />} />
        <Route path="setup/finance" element={<FinanceSetupPage />} />
        <Route path="setup/petty-cash" element={<Navigate to="/finance/setup/finance?tab=petty-cash" replace />} />
        {/* Redirects from old separate routes to the combined page */}
        <Route path="setup/account-groups" element={<Navigate to="/finance/setup/finance?tab=groups" replace />} />
        <Route path="setup/account-groups/*" element={<Navigate to="/finance/setup/finance?tab=groups" replace />} />
        <Route path="setup/accounts" element={<Navigate to="/finance/setup/finance?tab=accounts" replace />} />
        <Route path="setup/accounts/*" element={<Navigate to="/finance/setup/finance?tab=accounts" replace />} />
        <Route path="setup/tax-codes" element={<TaxCodesPage />} />
        <Route path="setup/currencies" element={<CurrenciesPage />} />
        <Route path="setup/fiscal-years" element={<FiscalYearsPage />} />
        <Route path="setup/cost-centers" element={<CostCentersPage />} />
        <Route
          path="setup/opening-balances"
          element={<OpeningBalancesPage />}
        />
        <Route
          path="opening-balances"
          element={<OpeningBalancesPage />}
        />
        <Route path="accounts" element={<Navigate to="/finance/setup/finance?tab=accounts" replace />} />

        {/* Banking */}
        <Route path="bank-reconciliation" element={<BankReconciliationList />} />
        <Route path="bank-reconciliation/new" element={<BankReconciliationForm />} />
        <Route path="bank-reconciliation/create" element={<BankReconciliationForm />} />
        <Route path="bank-reconciliation/:id" element={<BankReconciliationForm />} />
        <Route path="pdc-postings" element={<PdcPostingsList />} />
        <Route path="pdc-postings/new" element={<PdcPostingForm />} />
        <Route path="pdc-postings/create" element={<PdcPostingForm />} />
        <Route path="pdc-postings/:id" element={<PdcPostingForm />} />
        <Route path="reports/bank-reconciliations" element={<BankReconciliationsReportPage />} />
        <Route path="reports/bank-reconciliation-transactions" element={<BankReconciliationTransactionReportPage />} />

        {/* Reports */}
        <Route
          path="reports/voucher-register"
          element={<VoucherRegisterReportPage />}
        />
        <Route
          path="reports/voucher-register-report"
          element={<VoucherRegisterReportPage />}
        />
        <Route
          path="voucher-register"
          element={<VoucherRegisterReportPage />}
        />
        <Route
          path="reports"
          element={<VoucherRegisterReportPage />}
        />
        <Route
          path="reports/trial-balance"
          element={<TrialBalanceReportPage />}
        />
        <Route path="reports/journal" element={<JournalReportPage />} />
        <Route path="reports/journals" element={<JournalReportPage />} />
        <Route
          path="reports/general-ledger"
          element={<GeneralLedgerReportPage />}
        />
        <Route
          path="reports/creditors-ledger"
          element={<CreditorsLedgerReportPage />}
        />
        <Route
          path="reports/debtors-ledger"
          element={<DebtorsLedgerReportPage />}
        />
        <Route
          path="reports/supplier-outstanding"
          element={<SupplierOutstandingReportPage />}
        />
        <Route
          path="reports/customer-outstanding"
          element={<CustomerOutstandingReportPage />}
        />
        <Route
          path="reports/outstanding-receivables"
          element={<OutstandingReceivableReportPage />}
        />
        <Route
          path="reports/outstanding-receivable"
          element={<OutstandingReceivableReportPage />}
        />
        <Route
          path="reports/payment-due"
          element={<PaymentDueReportPage />}
        />
        <Route path="reports/audit-trail" element={<AuditTrailReportPage />} />
        <Route
          path="reports/ratio-analysis"
          element={<RatioAnalysisReportPage />}
        />
        <Route
          path="reports/profit-and-loss"
          element={<ProfitAndLossReportPage />}
        />
        <Route
          path="reports/profit-loss-oci"
          element={<StatementOfProfitLossOCIReportPage />}
        />
        <Route
          path="reports/balance-sheet"
          element={<BalanceSheetReportPage />}
        />
        <Route path="reports/cash-flow" element={<CashFlowReportPage />} />
        <Route path="reports/petty-cash" element={<PettyCashReportPage />} />
        <Route path="reports/tax-and-deductions" element={<TaxAndDeductionsReportPage />} />
        <Route
          path="reports/chart-of-accounts"
          element={<ChartOfAccountsReportPage />}
        />
        <Route
          path="reports/chart-of-accounts-graphical"
          element={<GraphicalChartOfAccountsPage />}
        />
        <Route
          path="budget-dashboard"
          element={<BudgetDashboardPage />}
        />
        <Route
          path="budgets/dashboard"
          element={<BudgetDashboardPage />}
        />
        <Route
          path="reports/budget-vs-actual"
          element={<BudgetVsActualReportPage />}
        />
        <Route
          path="budget-vs-actual"
          element={<BudgetVsActualReportPage />}
        />
        <Route
          path="setup/budget"
          element={<BudgetPage />}
        />
        <Route
          path="budget"
          element={<BudgetPage />}
        />
        <Route
          path="budgets"
          element={<BudgetPage />}
        />

        <Route path="*" element={<Navigate to="/finance?section=Voucher%20Management" replace />} />
      </Routes>
      </React.Suspense>
    </ModuleLayout>
  );
}
