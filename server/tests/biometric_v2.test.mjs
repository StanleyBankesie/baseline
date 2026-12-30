import assert from "node:assert/strict";

// Set test encryption key (32+ chars) before importing encryption module
process.env.BIOMETRIC_ENCRYPTION_KEY = "test-biometric-master-key-32-chars-minimum-0123456789";

const {
  encryptEmbedding,
  decryptEmbedding,
  hashDeviceToken,
  safeEqual,
} = await import("../services/biometricEncryption.js");

const {
  cosineSimilarity,
  matchProbeAgainstTemplates,
} = await import("../services/biometricTemplateCache.js");

console.log("=== OmniSuite Biometric Attendance 2.0 — Node.js Security & Matching Tests ===");

// 1. AES-256-GCM Encryption + AAD Binding Round-Trip
const sampleVec = Array.from({ length: 128 }, (_, i) => Number((Math.sin(i + 1) * 0.1).toFixed(6)));
const enc = encryptEmbedding(sampleVec, { companyId: 1, employeeId: 42 });
assert.ok(enc.encryptedEmbedding && enc.iv && enc.authTag && enc.checksum);

const dec = decryptEmbedding(enc.encryptedEmbedding, enc.iv, enc.authTag, { companyId: 1, employeeId: 42 });
assert.equal(dec.length, 128);
assert.ok(Math.abs(dec[0] - sampleVec[0]) < 1e-6);
console.log("[PASS] AES-256-GCM round-trip encryption & AAD binding");

// 2. Cross-Employee AAD Tampering Rejection
let aadTamperRejected = false;
try {
  decryptEmbedding(enc.encryptedEmbedding, enc.iv, enc.authTag, { companyId: 1, employeeId: 99 });
} catch {
  aadTamperRejected = true;
}
assert.equal(aadTamperRejected, true, "Cross-employee AAD tampering MUST fail decryption");
console.log("[PASS] Cross-employee template swap / AAD tampering rejected");

// 3. Invalid embedding rejection
let invalidRejected = false;
try {
  encryptEmbedding([1, 2, 3]);
} catch {
  invalidRejected = true;
}
assert.equal(invalidRejected, true);
console.log("[PASS] Invalid/short biometric vector rejected");

// 4. Server-issued device token hashing & constant-time comparison
const h1 = hashDeviceToken("biodev_secret_token_123");
const h2 = hashDeviceToken("biodev_secret_token_123");
const h3 = hashDeviceToken("biodev_secret_token_999");
assert.equal(h1.length, 64);
assert.equal(safeEqual(h1, h2), true);
assert.equal(safeEqual(h1, h3), false);
console.log("[PASS] Device token SHA-256 hashing & timing-safe comparison");

// 5. 1:N Cosine Matching & Threshold Enforcement (never accepts below-threshold highest score!)
const norm = Math.sqrt(sampleVec.reduce((s, v) => s + v * v, 0));
const unitVec = sampleVec.map((v) => v / norm);
const oppositeVec = unitVec.map((v) => -v);

const templates = [
  { employee_id: 10, emp_code: "EMP-010", name: "Ama Mensah", embedding: oppositeVec },
  { employee_id: 42, emp_code: "EMP-042", name: "Kwame Boateng", embedding: unitVec },
];

const hit = matchProbeAgainstTemplates(unitVec, templates, 0.4);
assert.equal(hit.matched, true);
assert.equal(hit.bestMatch.employee_id, 42);
assert.ok(hit.topScore >= 0.99);

const miss = matchProbeAgainstTemplates(oppositeVec, [templates[1]], 0.4);
assert.equal(miss.matched, false);
assert.equal(miss.bestMatch, null);
console.log("[PASS] 1:N recognition matching & strict threshold rejection");

// 6. Verify all Node.js Biometric 2.0 modules parse and import cleanly
await import("../services/faceService.js");
await import("../services/biometricDb.js");
await import("../controllers/biometric.controller.js");
await import("../routes/biometric.routes.js");
console.log("[PASS] All Node.js Biometric 2.0 ESM modules imported cleanly");

console.log("=== ALL NODE.JS BIOMETRIC 2.0 TESTS PASSED ===");
process.exit(0);
