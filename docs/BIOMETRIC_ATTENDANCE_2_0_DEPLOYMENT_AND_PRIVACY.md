# OmniSuite Biometric Attendance 2.0 — Deployment, Security & Privacy Guide

## 1. Architecture Overview

OmniSuite Biometric Attendance 2.0 separates application authority from biometric AI inference:

- **Existing ERP Server (React + Node.js/Express + MySQL)**
  - Serves the React frontend over HTTPS.
  - Acts as the sole authoritative gateway (`/api/hr/biometrics/*` and `/api/biometrics/*`).
  - Stores AES-256-GCM encrypted 128-D embeddings in `hr_bio_templates` (AAD-bound to `company_id` and `employee_id`).
  - Performs 1:N cosine matching in Node.js memory (enrolled templates never leave the Node.js server).
  - Enforces OmniSuite RBAC, shift/grace rules, duplicate prevention, and commits attendance atomically to `hr_attendance`.
- **Dedicated Biometric AI Server (Linux VPS — Python 3.11+ FastAPI + ONNX Runtime)**
  - Hosts commercially licensed ONNX models:
    - Face Detection: OpenCV Zoo **YuNet** (`face_detection_yunet_2023mar.onnx`, MIT License)
    - Face Recognition: OpenCV Zoo **SFace** (`face_recognition_sface_2021dec.onnx`, Apache 2.0 License)
    - Passive Anti-Spoofing: **MiniFASNetV2** (`MiniFASNetV2.onnx`, Apache 2.0 License)
  - Processes all frames strictly in RAM; never writes images to disk and never connects to MySQL.
  - Protected by `X-Service-Key` + optional HMAC-SHA256 `X-Request-Signature` / `X-Request-Timestamp` replay protection.

---

## 2. Required Environment Variables

### Node.js Backend (`server/.env`)
```env
# Dedicated Python Biometric AI Service URL (private VPN/loopback/mTLS HTTPS)
BIOMETRIC_SERVICE_URL=http://127.0.0.1:5050

# REQUIRED: 32+ character secret for AES-256-GCM template encryption (keep outside DB!)
BIOMETRIC_ENCRYPTION_KEY=<generate-64-char-random-hex>
BIOMETRIC_KEY_VERSION=v1

# REQUIRED in production: shared secret matching Python service
BIOMETRIC_SERVICE_API_KEY=<generate-64-char-random-hex>

# RECOMMENDED: HMAC-SHA256 request signing secret matching Python service
BIOMETRIC_HMAC_SECRET=<generate-64-char-random-hex>
```

### Python Biometric AI Service (`biometric-service/.env`)
Copy `biometric-service/.env.example` to `biometric-service/.env` and set matching `BIOMETRIC_SERVICE_API_KEY` and `BIOMETRIC_HMAC_SECRET`.

---

## 3. Deployment Instructions (Linux VPS with Docker Compose)

```bash
cd biometric-service
cp .env.example .env
# Edit .env with strong generated secrets matching server/.env
docker compose up -d --build
```

### Verify Service Health
```bash
curl -fsS http://127.0.0.1:5050/health
curl -fsS http://127.0.0.1:5050/ready
```

### Networking & Firewall Hardening
- **NEVER** expose port `5050` directly to the public internet.
- Bind `biometric-service` to `127.0.0.1:5050` (same host) or a private WireGuard/Tailscale/VPC interface with TLS termination (Nginx/Caddy reverse proxy with client IP allowlist).

---

## 4. Database Migration & Rollback

### Pre-Migration Backup (Mandatory)
```bash
mysqldump -u <user> -p omnisuite > backup_before_bio_v2_$(date +%Y%m%d_%H%M%S).sql
```

### Apply Forward Migration
```bash
mysql -u <user> -p omnisuite < server/db/migrations/2026_12_30_biometric_v2_up.sql
```
This preserves 100% of `hr_attendance`, `hr_employees`, `hr_timesheets`, `hr_shifts`, `hr_payroll*`, and `hr_leave*` records while purging obsolete plaintext `face_descriptor` / `face_photo` columns and creating the 9 Biometric 2.0 tables.

### Rollback Procedure
```bash
mysql -u <user> -p omnisuite < server/db/migrations/2026_12_30_biometric_v2_down.sql
```

---

## 5. Privacy & Ghana Data Protection Act, 2012 (Act 843) Compliance

1. **Lawful Basis & Consent**: Enrollment requires explicit employee notification and consent (`consent_given`, `consent_timestamp` recorded in `hr_bio_enrollments`).
2. **Data Minimisation**: Only encrypted 128-D mathematical vectors are stored. Raw facial photographs and video streams are processed transiently in memory and never saved.
3. **Purpose Limitation**: Templates are used solely for OmniSuite workplace attendance verification.
4. **Access Control & Security**: Templates are encrypted at rest with AES-256-GCM + AAD binding (`company_id` + `employee_id`), never returned by employee APIs, and never stored in browser Redux/localStorage.
5. **Retention & Right to Erasure**: Configurable `template_retention_days` and `log_retention_days`; HR administrators can deactivate or permanently erase an employee's template (`DELETE /api/hr/biometrics/enrollments/:employeeId`) with an immutable audit entry.
6. **Alternative Attendance Procedure**: Employees who cannot or opt not to use biometric verification continue to be supported via OmniSuite's existing manual/supervisor attendance and timesheet workflows.
7. **DPIA Recommendation**: Complete and file a formal Data Protection Impact Assessment (DPIA) with the Data Protection Commission (Ghana) prior to organization-wide production rollout.
