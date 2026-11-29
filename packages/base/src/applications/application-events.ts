import { Injectable } from "@nestjs/common";
import type { EntityManager } from "typeorm";

import { AuditService } from "../audit/audit.service";

/**
 * Writes one step of a case's history and its audit event together, in the caller's transaction
 * (AGENTS.md › Audit log): the History tab and the audit log can never disagree.
 */
@Injectable()
export class ApplicationEvents {
  constructor(private readonly audit: AuditService) {}

  async write(
    q: EntityManager,
    applicationId: string,
    actorId: string | null,
    action: string,
    detail: Record<string, unknown> = {},
  ): Promise<void> {
    await q.query(
      `INSERT INTO application_events (application_id, actor_id, action, detail)
       VALUES ($1, $2, $3, $4)`,
      [applicationId, actorId, action, JSON.stringify(detail)],
    );
    const [app] = await q.query<{ tenant_id: string; reference: string }[]>(
      `SELECT tenant_id, reference FROM applications WHERE id = $1`,
      [applicationId],
    );
    await this.audit.record(q, {
      tenantId: app.tenant_id,
      actorId,
      category: "application",
      action,
      entity: { type: "application", id: applicationId, label: app.reference },
      detail,
    });
  }
}
