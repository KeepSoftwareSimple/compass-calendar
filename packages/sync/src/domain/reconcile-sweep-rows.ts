import { type ProviderKind } from "@core/types/sync/identity.contracts";
import {
  RECONCILE_SWEEP_INTERVAL_MS_PUSH_DEFAULT,
  RECONCILE_SWEEP_LIMIT_DEFAULT,
  reconcileStaleAfterMsFor,
  reconcileSweepIntervalMsFor,
  reconcileSweepLimitFor,
  type SyncConfig,
} from "@sync/config/sync.config";
import { type ProviderRegistry } from "@sync/providers/provider-registry";
import {
  type ListStaleEventsOptions,
  type SyncResourceRepository,
} from "@sync/storage/repositories/sync-resource.repository";

export interface ReconcileSweepRowSpec {
  readonly name: string;
  readonly windowMs: number;
  readonly intervalMs?: number;
  readonly limit: number;
  readonly listOptions: ListStaleEventsOptions;
}

export function pollOnlyProviderKinds(
  registry: ProviderRegistry,
): ProviderKind[] {
  return registry
    .kinds()
    .filter(
      (kind) =>
        !registry.get(kind).capabilities.includes("changeNotifications"),
    );
}

export function buildReconcileSweepRows(
  registry: ProviderRegistry,
  config: SyncConfig,
): ReconcileSweepRowSpec[] {
  const pollOnly = pollOnlyProviderKinds(registry);
  const rows: ReconcileSweepRowSpec[] = [
    {
      name: "reconcile",
      windowMs: -config.RECONCILE_STALE_AFTER_MS,
      intervalMs: RECONCILE_SWEEP_INTERVAL_MS_PUSH_DEFAULT,
      limit: RECONCILE_SWEEP_LIMIT_DEFAULT,
      listOptions: pollOnly.length > 0 ? { excludeProviders: pollOnly } : {},
    },
  ];
  for (const kind of pollOnly) {
    rows.push({
      name: `reconcile-${kind}`,
      windowMs: -reconcileStaleAfterMsFor(config, kind),
      intervalMs: reconcileSweepIntervalMsFor(config, kind),
      limit: reconcileSweepLimitFor(config, kind),
      listOptions: { provider: kind },
    });
  }
  return rows;
}

export function listStaleEventsForRow(
  resources: SyncResourceRepository,
  row: ReconcileSweepRowSpec,
): (
  before: Date,
  limit: number,
) => ReturnType<SyncResourceRepository["listStaleEvents"]> {
  return (before, limit) =>
    resources.listStaleEvents(before, limit, row.listOptions);
}
