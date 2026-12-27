import { type Express, type RequestHandler } from "express";
import {
  PendingRevocationsSchema,
  RevocationAckSchema,
  type RevocationEpisodeKey,
  RevocationEpisodeKeySchema,
  RevocationStatusSchema,
} from "@core/types/sync/revocation-alert.contracts";
import {
  ensureConnected,
  internalRateLimit,
  respondInternalError,
} from "@sync/server/internal-http";
import { ProviderCalendarRepository } from "@sync/storage/repositories/provider-calendar.repository";
import { ProviderConnectionRepository } from "@sync/storage/repositories/provider-connection.repository";
import { type SyncMongoService } from "@sync/storage/sync-mongo.service";

export function registerRevocationAlertRoutes(
  app: Express,
  deps: {
    serviceAuthMiddleware: RequestHandler;
    mongo: SyncMongoService;
  },
) {
  const repo = () => new ProviderConnectionRepository(deps.mongo.db);
  const current = async (key: RevocationEpisodeKey) => {
    const record = await repo().findById(
      key.tenantId,
      key.principalId,
      key.connectionId,
    );
    if (
      record?.state !== "actionRequired" ||
      record.stateReason !== "authorizationRevoked" ||
      record.revocationEpisode?.id !== key.episodeId
    )
      return null;
    const calendars = await new ProviderCalendarRepository(
      deps.mongo.db,
    ).listByConnection(key.tenantId, key.principalId, key.connectionId);
    return {
      ...key,
      startedAt: record.revocationEpisode.startedAt.toISOString(),
      calendarIds: calendars.filter((c) => c.active).map((c) => c._id),
    };
  };

  app.get(
    "/internal/revocations/pending",
    internalRateLimit,
    deps.serviceAuthMiddleware,
    async (_req, res) => {
      if (!ensureConnected(deps.mongo, res)) return;
      try {
        const rows = await repo().listPendingRevocations();
        const episodes = await Promise.all(
          rows.flatMap((row) =>
            row.revocationEpisode
              ? [
                  current({
                    tenantId: row.tenantId,
                    principalId: row.principalId,
                    connectionId: row._id,
                    episodeId: row.revocationEpisode.id,
                  }),
                ]
              : [],
          ),
        );
        res.json(
          PendingRevocationsSchema.parse({
            episodes: episodes.filter((e) => e !== null),
          }),
        );
      } catch {
        respondInternalError(res);
      }
    },
  );

  app.post(
    "/internal/revocations/status",
    internalRateLimit,
    deps.serviceAuthMiddleware,
    async (req, res) => {
      if (!ensureConnected(deps.mongo, res)) return;
      const key = RevocationEpisodeKeySchema.safeParse(req.body);
      if (!key.success) {
        res.status(400).json({ error: "invalid_episode" });
        return;
      }
      try {
        res.json(
          RevocationStatusSchema.parse({ episode: await current(key.data) }),
        );
      } catch {
        respondInternalError(res);
      }
    },
  );

  app.post(
    "/internal/revocations/ack",
    internalRateLimit,
    deps.serviceAuthMiddleware,
    async (req, res) => {
      if (!ensureConnected(deps.mongo, res)) return;
      const key = RevocationEpisodeKeySchema.safeParse(req.body);
      if (!key.success) {
        res.status(400).json({ error: "invalid_episode" });
        return;
      }
      try {
        await repo().acknowledgeRevocation(
          key.data.tenantId,
          key.data.principalId,
          key.data.connectionId,
          key.data.episodeId,
        );
        res.json(RevocationAckSchema.parse({ acknowledged: true }));
      } catch {
        respondInternalError(res);
      }
    },
  );
}
