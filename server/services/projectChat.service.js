/**
 * @file projectChat.service.js
 * @description Automatic Project Group Chat & Participant Lifecycle Service.
 * Chat conversations, participants, and messages are stored in Neon PostgreSQL.
 * Project metadata, task assignments, and user profiles are read from MySQL.
 *
 * Rules:
 * 1. When a project is created, automatically create a group chat with the name of the project.
 * 2. The username selected as Project Manager serves as the Group Admin (role = 'admin').
 * 3. If a user is assigned to any active task in the project, they are automatically added to the group chat (role = 'member').
 * 4. When all tasks are retrieved from the user (reassigned, completed, unassigned, or deleted),
 *    the user is automatically removed from the group chat (unless they are the Project Manager).
 */

import { query as mysqlQuery } from "../db/pool.js";
import { neonQuery } from "../db/neonPool.js";
import { getIO } from "../utils/socket.js";

let schemaEnsured = false;

/**
 * Ensures required columns exist in Neon PostgreSQL for group chat and participant roles.
 */
export async function ensureProjectChatSchema() {
  if (schemaEnsured) return;
  try {
    await neonQuery(`
      ALTER TABLE chat_conversations
      ADD COLUMN IF NOT EXISTS is_group BOOLEAN NOT NULL DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS project_id BIGINT NULL,
      ADD COLUMN IF NOT EXISTS description TEXT NULL,
      ADD COLUMN IF NOT EXISTS avatar_url TEXT NULL;
    `);
    await neonQuery(`
      ALTER TABLE chat_conversation_participants
      ADD COLUMN IF NOT EXISTS role VARCHAR(32) NOT NULL DEFAULT 'member';
    `);
    schemaEnsured = true;
  } catch (err) {
    console.warn("[ProjectChatService:Neon] Schema check warning:", err.message);
  }
}

/**
 * Resolves the Project Manager's adm_users record from MySQL.
 * @param {Object} project - The pm_projects row.
 * @param {Object} [options] - Additional context.
 * @returns {Promise<{ id: number, username: string, full_name: string }>}
 */
async function resolveProjectManager(project, options = {}) {
  if (project.manager_id && Number(project.manager_id) > 0) {
    const uRows = await mysqlQuery(
      `SELECT id, username, full_name FROM adm_users WHERE id = :mid LIMIT 1`,
      { mid: Number(project.manager_id) }
    ).catch(() => []);
    if (uRows && uRows[0]) {
      return {
        id: Number(uRows[0].id),
        username: uRows[0].username || "admin",
        full_name: uRows[0].full_name || uRows[0].username || "Project Manager",
      };
    }
  }

  if (project.manager_name && String(project.manager_name).trim()) {
    const mName = String(project.manager_name).trim();
    const uRows = await mysqlQuery(
      `SELECT id, username, full_name FROM adm_users WHERE username = :mName OR full_name = :mName LIMIT 1`,
      { mName }
    ).catch(() => []);
    if (uRows && uRows[0]) {
      return {
        id: Number(uRows[0].id),
        username: uRows[0].username || mName,
        full_name: uRows[0].full_name || uRows[0].username || mName,
      };
    }
  }

  const fallbackId = Number(options.currentUserId || 1);
  const uRows = await mysqlQuery(
    `SELECT id, username, full_name FROM adm_users WHERE id = :uid LIMIT 1`,
    { uid: fallbackId }
  ).catch(() => []);
  if (uRows && uRows[0]) {
    return {
      id: Number(uRows[0].id),
      username: uRows[0].username || "admin",
      full_name: uRows[0].full_name || uRows[0].username || "Project Manager",
    };
  }

  return { id: 1, username: "admin", full_name: "System Admin" };
}

/**
 * Synchronizes a project's group chat and its members in Neon PostgreSQL according to current task assignments.
 *
 * @param {number|string} projectId - The ID of the project to sync.
 * @param {Object} [options] - Optional settings (e.g. currentUserId, io).
 * @returns {Promise<{ conversationId: number, isNewlyCreated: boolean, added: number[], removed: number[] }|null>}
 */
export async function syncProjectGroupChat(projectId, options = {}) {
  const pid = Number(projectId);
  if (!Number.isFinite(pid) || pid <= 0) return null;

  await ensureProjectChatSchema();

  // 1. Fetch project details from MySQL
  const projectRows = await mysqlQuery(
    `SELECT id, company_id, branch_id, project_name, project_code, manager_id, manager_name
     FROM pm_projects
     WHERE id = :pid LIMIT 1`,
    { pid }
  ).catch((e) => {
    console.error("[SyncDebug] project error:", e);
    return [];
  });

  if (!projectRows || projectRows.length === 0) {
    return null;
  }

  const proj = projectRows[0];
  const companyId = Number(proj.company_id || 1);
  const projectName = String(proj.project_name || "").trim() || `Project #${proj.id}`;

  // 2. Resolve Project Manager (Group Admin)
  const pmUser = await resolveProjectManager(proj, options);
  const pmUserId = pmUser.id;

  // 3. Find or Create Group Chat in Neon PostgreSQL
  const convRows = await neonQuery(
    `SELECT id, title, project_id, is_group FROM chat_conversations WHERE project_id = $1 AND is_group = TRUE LIMIT 1`,
    [pid]
  ).catch(() => []);

  let conversationId = convRows?.[0]?.id ? Number(convRows[0].id) : null;
  let isNewlyCreated = false;

  if (!conversationId) {
    const insRows = await neonQuery(
      `INSERT INTO chat_conversations (company_id, title, is_group, project_id, description, created_by, created_at)
       VALUES ($1, $2, TRUE, $3, $4, $5, NOW())
       RETURNING id`,
      [companyId, projectName, pid, `Project group chat for ${projectName}`, pmUserId]
    );
    conversationId = Number(insRows?.[0]?.id);
    isNewlyCreated = true;

    const welcomeText = `Project group chat created for "${projectName}". Project Manager ${pmUser.full_name || pmUser.username} is the Group Admin.`;
    await neonQuery(
      `INSERT INTO chat_messages (conversation_id, sender_id, message_type, content, status, sent_at, created_by)
       VALUES ($1, $2, 'text', $3, 'sent', NOW(), $2)`,
      [conversationId, pmUserId, welcomeText]
    ).catch(() => {});
  } else if (convRows[0].title !== projectName) {
    await neonQuery(
      `UPDATE chat_conversations SET title = $1, description = $2 WHERE id = $3`,
      [projectName, `Project group chat for ${projectName}`, conversationId]
    ).catch(() => {});
  }

  // 4. Ensure Project Manager is Group Admin (role = 'admin') in Neon
  await neonQuery(
    `INSERT INTO chat_conversation_participants (conversation_id, user_id, role, joined_at, created_by)
     VALUES ($1, $2, 'admin', NOW(), $2)
     ON CONFLICT (conversation_id, user_id) DO UPDATE SET role = 'admin'`,
    [conversationId, pmUserId]
  );

  // 5. Query all users assigned to active tasks in this project from MySQL
  const taskAssigneeRows = await mysqlQuery(
    `SELECT DISTINCT assigned_to_id, assigned_to_name
     FROM pm_tasks
     WHERE project_id = :pid
       AND (is_active IS NULL OR is_active = 'Y')
       AND ((assigned_to_id IS NOT NULL AND assigned_to_id > 0) OR (assigned_to_name IS NOT NULL AND assigned_to_name != ''))`,
    { pid }
  ).catch(() => []);

  const activeTaskUserIds = new Set();

  for (const t of taskAssigneeRows) {
    const uid = Number(t.assigned_to_id);
    if (Number.isFinite(uid) && uid > 0) {
      activeTaskUserIds.add(uid);
    } else if (t.assigned_to_name && String(t.assigned_to_name).trim()) {
      const tName = String(t.assigned_to_name).trim();
      const uRows = await mysqlQuery(
        `SELECT id FROM adm_users WHERE username = :tName OR full_name = :tName LIMIT 1`,
        { tName }
      ).catch(() => []);
      if (uRows && uRows[0]?.id) {
        activeTaskUserIds.add(Number(uRows[0].id));
      }
    }
  }

  // 6. Automatically add task assignees to the group chat in Neon
  const addedUserIds = [];
  for (const uid of activeTaskUserIds) {
    if (uid === pmUserId) continue;

    const existing = await neonQuery(
      `SELECT role FROM chat_conversation_participants WHERE conversation_id = $1 AND user_id = $2 LIMIT 1`,
      [conversationId, uid]
    ).catch(() => []);

    if (!existing || existing.length === 0) {
      await neonQuery(
        `INSERT INTO chat_conversation_participants (conversation_id, user_id, role, joined_at, created_by)
         VALUES ($1, $2, 'member', NOW(), $3)
         ON CONFLICT (conversation_id, user_id) DO NOTHING`,
        [conversationId, uid, pmUserId]
      ).catch(() => {});
      addedUserIds.push(uid);

      const u = await mysqlQuery(
        `SELECT username, full_name FROM adm_users WHERE id = :uid`,
        { uid }
      ).catch(() => []);
      const name = u?.[0]?.full_name || u?.[0]?.username || `User #${uid}`;
      await neonQuery(
        `INSERT INTO chat_messages (conversation_id, sender_id, message_type, content, status, sent_at, created_by)
         VALUES ($1, $2, 'text', $3, 'sent', NOW(), $2)`,
        [
          conversationId,
          pmUserId,
          `📌 [TEAM UPDATE] ${name} was assigned to task(s) and automatically added to the project group chat.`,
        ]
      ).catch(() => {});
    }
  }

  // 7. Automatically remove users who have zero tasks remaining (unless Project Manager) in Neon
  const currentParticipants = await neonQuery(
    `SELECT user_id, role FROM chat_conversation_participants WHERE conversation_id = $1`,
    [conversationId]
  ).catch(() => []);

  const removedUserIds = [];
  for (const p of currentParticipants || []) {
    const pUid = Number(p.user_id);
    if (pUid === pmUserId) continue;

    if (!activeTaskUserIds.has(pUid)) {
      await neonQuery(
        `DELETE FROM chat_conversation_participants WHERE conversation_id = $1 AND user_id = $2`,
        [conversationId, pUid]
      ).catch(() => {});
      removedUserIds.push(pUid);

      const u = await mysqlQuery(
        `SELECT username, full_name FROM adm_users WHERE id = :pUid`,
        { pUid }
      ).catch(() => []);
      const name = u?.[0]?.full_name || u?.[0]?.username || `User #${pUid}`;
      await neonQuery(
        `INSERT INTO chat_messages (conversation_id, sender_id, message_type, content, status, sent_at, created_by)
         VALUES ($1, $2, 'text', $3, 'sent', NOW(), $2)`,
        [
          conversationId,
          pmUserId,
          `📌 [TEAM UPDATE] ${name} has no remaining active tasks in this project and was automatically removed from the group chat.`,
        ]
      ).catch(() => {});
    }
  }

  // 8. Real-time Socket.IO emission
  const io = options.io || getIO();
  if (io) {
    try {
      io.to(`conv_${conversationId}`).emit("group_members_updated", {
        conversation_id: conversationId,
        project_id: pid,
        added: addedUserIds,
        removed: removedUserIds,
      });

      for (const uid of addedUserIds) {
        io.to(`user_${uid}`).emit("group_created", {
          id: conversationId,
          title: projectName,
          is_group: true,
          project_id: pid,
          project_name: projectName,
        });
      }

      for (const uid of removedUserIds) {
        io.to(`user_${uid}`).emit("group_left", {
          conversation_id: conversationId,
          project_id: pid,
        });
      }
    } catch (e) {
      console.warn("[ProjectChatService] Socket.io emission warning:", e.message);
    }
  }

  return { conversationId, isNewlyCreated, added: addedUserIds, removed: removedUserIds };
}

/**
 * Syncs all existing projects' group chats (used for initial backfill and verification).
 */
export async function syncAllProjectGroupChats() {
  try {
    const projects = await mysqlQuery(
      `SELECT id FROM pm_projects WHERE (is_active IS NULL OR is_active = 'Y')`
    ).catch(() => []);
    for (const p of projects || []) {
      await syncProjectGroupChat(p.id);
    }
  } catch (err) {
    console.warn("[ProjectChatService] syncAllProjectGroupChats warning:", err.message);
  }
}
