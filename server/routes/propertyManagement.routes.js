import express from "express";
import {
  requireAuth,
  requireCompanyScope,
  requireBranchScope,
} from "../middleware/auth.js";
import * as fc from "../controllers/facilities.controller.js";
import * as adv from "../controllers/facilities.advanced.controller.js";
import * as fmb from "../controllers/facilities.servicebilling.controller.js";
import * as exp from "../controllers/facilities.expansion.controller.js";
import * as pm from "../controllers/propertyManagement.controller.js";
import * as pmExt from "../controllers/propertyManagement.extensions.controller.js";

const router = express.Router();
const auth = [requireAuth, requireCompanyScope, requireBranchScope];

// ===== PROPERTIES & MULTI-TIER HIERARCHY =====
router.get("/properties", ...auth, fc.listProperties);
router.get("/properties/:id", ...auth, fc.getPropertyById);
router.get("/properties/:id/hierarchy", ...auth, fc.getPropertyHierarchy);
router.post("/properties", ...auth, fc.createProperty);
router.put("/properties/:id", ...auth, fc.updateProperty);

// Buildings
router.post("/buildings", ...auth, fc.createBuilding);
router.put("/buildings/:id", ...auth, fc.updateBuilding);
router.delete("/buildings/:id", ...auth, fc.deleteBuilding);

// Zones
router.post("/zones", ...auth, fc.createZone);
router.put("/zones/:id", ...auth, fc.updateZone);
router.delete("/zones/:id", ...auth, fc.deleteZone);

// Spaces
router.get("/spaces", ...auth, fc.listSpaces);
router.post("/spaces", ...auth, fc.createSpace);
router.put("/spaces/:id", ...auth, fc.updateSpace);
router.delete("/spaces/:id", ...auth, fc.deleteSpace);

// ===== PROPERTY ONBOARDING & HANDOVER =====
router.get("/onboarding", ...auth, exp.listPropertyOnboarding);
router.get("/onboarding/:id", ...auth, exp.getPropertyOnboardingById);
router.post("/onboarding", ...auth, exp.createPropertyOnboarding);
router.put("/onboarding/:id", ...auth, exp.updatePropertyOnboarding);
router.put("/onboarding/checklist/:id", ...auth, exp.updateOnboardingChecklistItem);
router.post("/onboarding/:id/checklist", ...auth, exp.addOnboardingChecklistItem);

// Onboarding Checklist Templates (created in Property Setup, selected during onboarding)
router.get("/onboarding-checklists", ...auth, exp.listOnboardingChecklists);
router.post("/onboarding-checklists", ...auth, exp.saveOnboardingChecklist);
router.delete("/onboarding-checklists/:id", ...auth, exp.deleteOnboardingChecklist);

// ===== SPACE & OCCUPANCY MANAGEMENT =====
router.get("/space/room-bookings", ...auth, adv.listRoomBookings);
router.post("/space/room-bookings", ...auth, adv.createRoomBooking);
router.put("/space/room-bookings/:id/cancel", ...auth, async (req, res, next) => {
  try {
    req.body = { ...(req.body || {}), status: "CANCELLED" };
    if (typeof adv.cancelRoomBooking === "function") {
      return adv.cancelRoomBooking(req, res, next);
    }
    res.status(404).json({ success: false, message: "Cancel endpoint not implemented" });
  } catch (err) {
    next(err);
  }
});
router.get("/space/tenants", ...auth, adv.listTenants);
router.post("/space/tenants", ...auth, adv.createTenant);
router.put("/space/tenants/:id", ...auth, adv.updateTenant);
router.delete("/space/tenants/:id", ...auth, adv.deleteTenant);

// ===== CLIENT SERVICE CONTRACTS & SLA POLICIES =====
router.get("/contracts", ...auth, fc.listContracts);
router.get("/contracts/:id", ...auth, fc.getContractById);
router.post("/contracts", ...auth, fc.createContract);
router.put("/contracts/:id", ...auth, fc.updateContract);
router.get("/contracts/coverage/check", ...auth, fc.checkContractCoverage);
router.post("/contracts/:id/generate-invoice", ...auth, fc.generateContractInvoice);

router.get("/sla-policies", ...auth, exp.listSLAPolicies);
router.post("/sla-policies", ...auth, exp.createSLAPolicy);
router.put("/sla-policies/:id", ...auth, exp.updateSLAPolicy);
router.delete("/sla-policies/:id", ...auth, exp.deleteSLAPolicy);

// ===== PROPERTY SERVICE BILLS =====
router.get("/service-bills", ...auth, fmb.listFMServiceBills);
router.get("/service-bills/next-no", ...auth, fmb.getNextFMBillNo);
router.get("/service-bills/:id", ...auth, fmb.getFMServiceBillById);
router.post("/service-bills", ...auth, fmb.createFMServiceBill);
router.put("/service-bills/:id", ...auth, fmb.updateFMServiceBill);
router.delete("/service-bills/:id", ...auth, fmb.deleteFMServiceBill);

// ===== SETUP CATEGORIES (NEEDED BY CONTRACTS) =====
router.get("/setup/categories", ...auth, adv.listServiceCategories);

// ===== DASHBOARD & REPORTS =====
router.get("/dashboard/kpis", ...auth, fc.getFacilitiesDashboardKPIs);
router.get("/reports/sla-compliance", ...auth, fc.getFMSLAComplianceReport);
router.get("/reports/contract-profitability", ...auth, fc.getFMContractProfitabilityReport);

// ===== ENTERPRISE PROPERTY MANAGEMENT (PMS) ROUTES =====
router.post("/pm/tenant-service-bills", ...auth, fmb.createTenantServiceBill);

router.get("/pm/owners", ...auth, pm.listOwners);
router.post("/pm/owners", ...auth, pm.createOwner);
router.put("/pm/owners/:id", ...auth, pm.updateOwner);
router.delete("/pm/owners/:id", ...auth, pm.deleteOwner);
router.get("/pm/ownerships", ...auth, pm.listAllOwnerships);
router.get("/pm/owners/:ownerId/ledger", ...auth, pm.getOwnerFullLedger);
router.post("/pm/owners/:ownerId/link-bill", ...auth, pm.linkBillToOwner);
router.post("/pm/owner-distributions/:id/post-finance", ...auth, pm.postDistributionToFinance);
router.get("/pm/properties/:propertyId/ownerships", ...auth, pm.getPropertyOwnerships);
router.post("/pm/properties/:propertyId/ownerships", ...auth, pm.savePropertyOwnership);
router.delete("/pm/ownerships/:id", ...auth, pm.deletePropertyOwnership);

router.get("/pm/properties/:propertyId/valuations", ...auth, pm.listValuations);
router.post("/pm/properties/:propertyId/valuations", ...auth, pm.createValuation);
router.get("/pm/documents", ...auth, pm.listDocuments);
router.post("/pm/documents", ...auth, pm.createDocument);
router.delete("/pm/documents/:id", ...auth, pm.deleteDocument);

router.get("/pm/letting-applications", ...auth, pm.listLettingApplications);
router.post("/pm/letting-applications", ...auth, pm.createLettingApplication);
router.put("/pm/letting-applications/:id", ...auth, pm.updateLettingApplication);
router.post("/pm/letting-applications/:id/convert", ...auth, pm.convertApplicationToTenant);

router.get("/pm/security-deposits", ...auth, pm.listSecurityDeposits);
router.post("/pm/security-deposits", ...auth, pm.recordSecurityDeposit);

router.get("/pm/lease-amendments", ...auth, pm.listLeaseAmendments);
router.post("/pm/tenants/:tenantId/amend-lease", ...auth, pm.renewOrAmendLease);
router.post("/pm/rent-invoices/generate", ...auth, pm.generateRentInvoices);
router.post("/pm/tenants/:tenantId/close-lease", ...auth, pm.closeTenantLease);

router.get("/pm/communications", ...auth, pm.listTenantCommunications);
router.post("/pm/communications", ...auth, pm.createTenantCommunication);
router.put("/pm/communications/:id", ...auth, pm.updateTenantCommunication);
router.delete("/pm/communications/:id", ...auth, pm.deleteTenantCommunication);

router.get("/pm/owner-distributions", ...auth, pm.listOwnerDistributions);
router.post("/pm/owner-distributions/calculate", ...auth, pm.calculateOwnerDistribution);
router.put("/pm/owner-distributions/:id/pay", ...auth, pm.markDistributionPaid);

router.get("/pm/settings", ...auth, pm.getPmSettings);
router.post("/pm/settings", ...auth, pm.savePmSettings);
router.get("/pm/analytics", ...auth, pm.getPmPortfolioAnalytics);

router.post("/pm/bills/:billId/record-payment", ...auth, pm.recordBillPayment);
router.post("/pm/bills/:billId/apply-late-fee", ...auth, pm.applyLateFee);
router.get("/pm/tenants/:tenantId/statement", ...auth, pm.getTenantStatement);
router.get("/pm/owners/:ownerId/statement", ...auth, pm.getLandlordStatement);

router.get("/pm/maintenance-requests", ...auth, pm.listPmMaintenanceRequests);
router.post("/pm/maintenance-requests", ...auth, pm.createPmMaintenanceRequest);
router.put("/pm/maintenance-requests/:id", ...auth, pm.updatePmMaintenanceRequest);
router.delete("/pm/maintenance-requests/:id", ...auth, pm.deletePmMaintenanceRequest);

router.get("/pm/inspections", ...auth, pm.listInspections);
router.post("/pm/inspections", ...auth, pm.createInspection);
router.put("/pm/inspections/:id", ...auth, pm.updateInspection);
router.post("/pm/inspections/:id/complete", ...auth, pm.completeInspection);
router.delete("/pm/inspections/:id", ...auth, pm.deleteInspection);

router.get("/pm/expenses", ...auth, pm.listPropertyExpenses);
router.post("/pm/expenses", ...auth, pm.createPropertyExpense);
router.put("/pm/expenses/:id", ...auth, pm.updatePropertyExpense);
router.post("/pm/expenses/:id/recover", ...auth, pm.recoverExpenseToTenants);
router.delete("/pm/expenses/:id", ...auth, pm.deletePropertyExpense);

router.post("/pm/notifications/run-checks", ...auth, pm.runPmNotificationChecks);
router.get("/pm/reports/:reportType", ...auth, pm.getPmReportsData);

// ===== UTILITY METERING & SUB-METER BILLING =====
router.get("/pm/utilities/meters", ...auth, pmExt.listPmUtilityMeters);
router.post("/pm/utilities/meters", ...auth, pmExt.createPmUtilityMeter);
router.get("/pm/utilities/readings", ...auth, pmExt.listPmUtilityReadings);
router.post("/pm/utilities/readings", ...auth, pmExt.createPmUtilityReading);
router.get("/pm/utilities/electricity-purchases", ...auth, pmExt.listPmElectricityPurchases);
router.post("/pm/utilities/electricity-purchases", ...auth, pmExt.createPmElectricityPurchase);
router.post("/pm/utilities/bill-tenants", ...auth, pmExt.billUtilityReadingsToTenants);

// ===== KEYS, PARKING & ACCESS PASSES =====
router.get("/pm/keys-access", ...auth, pmExt.listKeysAccess);
router.post("/pm/keys-access", ...auth, pmExt.createKeyAccess);
router.put("/pm/keys-access/:id", ...auth, pmExt.updateKeyAccess);
router.delete("/pm/keys-access/:id", ...auth, pmExt.deleteKeyAccess);

// ===== PROPERTY OPEX / CAPEX BUDGETS (FINANCE-ALIGNED) =====
router.get("/pm/budgets", ...auth, pmExt.listPmPropertyBudgets);
router.post("/pm/budgets", ...auth, pmExt.createPmPropertyBudget);

// ===== TENANT CREDIT NOTES & CONCESSIONS =====
router.get("/pm/credit-notes", ...auth, pmExt.listCreditNotes);
router.post("/pm/credit-notes", ...auth, pmExt.createCreditNote);
router.put("/pm/credit-notes/:id/cancel", ...auth, pmExt.cancelCreditNote);

// ===== LEASE & NOTICE DOCUMENT TEMPLATES =====
router.get("/pm/templates", ...auth, pmExt.listDocumentTemplates);
router.post("/pm/templates", ...auth, pmExt.saveDocumentTemplate);
router.delete("/pm/templates/:id", ...auth, pmExt.deleteDocumentTemplate);

// ===== AUTOMATION SCHEDULER & LOGS =====
router.get("/pm/automation/logs", ...auth, pmExt.listAutomationLogs);
router.post("/pm/automation/run", ...auth, pmExt.runAutomationCycle);

// ===== PORTAL ACCESS MANAGEMENT =====
router.get("/pm/portal-access", ...auth, pmExt.listPortalAccess);
router.put("/pm/portal-access/tenants/:id", ...auth, pmExt.toggleTenantPortalAccess);
router.put("/pm/portal-access/owners/:id", ...auth, pmExt.toggleOwnerPortalAccess);

export default router;
