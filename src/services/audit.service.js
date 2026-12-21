import prisma from '../config/prisma.js';

/**
 * Writes an immutable audit record. Metadata must never contain secrets.
 */
export async function recordAudit(
  { actorId = null, action, entityType, entityId = null, metadata, req = null },
  client = prisma
) {
  return client.auditLog.create({
    data: {
      actorId,
      action,
      entityType,
      entityId,
      metadata: metadata ?? undefined,
      ipAddress: req?.ip || null,
      userAgent: req?.headers?.['user-agent']?.slice(0, 500) || null,
    },
  });
}

export default { recordAudit };
