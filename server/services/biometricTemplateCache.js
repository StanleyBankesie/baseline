import { query } from "../db/pool.js";
import { decryptEmbedding } from "./biometricEncryption.js";

const CACHE_TTL_MS = 60_000; // 60 seconds
const companyCache = new Map();

/**
 * Computes cosine similarity between two unit-normalized vectors.
 */
export function cosineSimilarity(vecA, vecB) {
  if (!vecA || !vecB || vecA.length !== vecB.length || vecA.length === 0) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    const a = vecA[i];
    const b = vecB[i];
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom <= 1e-8) return 0;
  return Math.max(-1, Math.min(1, dot / denom));
}

/**
 * Loads and caches decrypted active biometric templates for a company.
 * Templates NEVER leave the Node.js server.
 */
export async function getActiveTemplatesForCompany(companyId) {
  const key = Number(companyId) || 1;
  const cached = companyCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.items;
  }

  const rows = await query(
    `SELECT t.id AS template_id,
            t.enrollment_id,
            t.employee_id,
            t.encrypted_embedding,
            t.iv,
            t.auth_tag,
            t.vector_dim,
            t.model_version,
            e.emp_code,
            e.first_name,
            e.last_name,
            e.branch_id,
            e.location_id,
            e.status AS employee_status,
            e.picture_url,
            COALESCE(d.dept_name, '') AS department_name,
            COALESCE(b.name, '') AS branch_name
     FROM hr_bio_templates t
     JOIN hr_bio_enrollments enr ON enr.id = t.enrollment_id AND enr.status = 'ACTIVE'
     JOIN hr_employees e ON e.id = t.employee_id AND e.deleted_at IS NULL
     LEFT JOIN hr_departments d ON d.id = e.dept_id
     LEFT JOIN adm_branches b ON b.id = e.branch_id
     WHERE t.company_id = :companyId AND t.is_active = 1`,
    { companyId: key }
  );

  const items = [];
  for (const row of rows) {
    try {
      const embedding = decryptEmbedding(
        row.encrypted_embedding,
        row.iv,
        row.auth_tag,
        { companyId: key, employeeId: row.employee_id }
      );
      items.push({
        template_id: row.template_id,
        enrollment_id: row.enrollment_id,
        employee_id: row.employee_id,
        emp_code: row.emp_code,
        name: `${row.first_name || ""} ${row.last_name || ""}`.trim(),
        branch_id: row.branch_id,
        branch_name: row.branch_name,
        location_id: row.location_id,
        department_name: row.department_name,
        employee_status: row.employee_status,
        picture_url: row.picture_url,
        model_version: row.model_version,
        embedding,
      });
    } catch (err) {
      console.warn(`[biometricTemplateCache] Failed to decrypt template ${row.template_id}: ${err.message}`);
    }
  }

  companyCache.set(key, {
    items,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });

  return items;
}

/**
 * Performs fast 1:N cosine matching in Node.js memory without transmitting enrolled templates over HTTP.
 */
export function matchProbeAgainstTemplates(probeEmbedding, templates, threshold = 0.4) {
  let best = null;
  let bestScore = -1;
  let secondScore = -1;

  for (const tpl of templates) {
    if (!tpl.embedding || tpl.embedding.length !== probeEmbedding.length) continue;
    const score = cosineSimilarity(probeEmbedding, tpl.embedding);
    if (score > bestScore) {
      secondScore = bestScore;
      bestScore = score;
      best = tpl;
    } else if (score > secondScore) {
      secondScore = score;
    }
  }

  const matched = Boolean(best && bestScore >= threshold);
  return {
    matched,
    bestMatch: matched ? best : null,
    topScore: bestScore > -1 ? Number(bestScore.toFixed(4)) : 0,
    secondScore: secondScore > -1 ? Number(secondScore.toFixed(4)) : 0,
    threshold: Number(Number(threshold).toFixed(4)),
  };
}

/**
 * Invalidates cached templates for a company immediately after enrollment changes.
 */
export function invalidateCompanyTemplateCache(companyId) {
  if (companyId == null) {
    companyCache.clear();
  } else {
    companyCache.delete(Number(companyId) || 1);
  }
}
