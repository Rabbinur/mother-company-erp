"use client";

import {
  enqueuePendingAction,
  listPendingActions,
  saveCachedBootstrap,
  updatePendingActionStatus,
  type QueuedDeliveryOperation,
} from "./delivery-indexeddb";

const OP_PRIORITY: Record<string, number> = {
  trip_start: 1,
  stop_proof: 2,
  stop_deliver: 3,
  stop_fail: 3,
  stop_collection: 4,
  stop_return: 4,
  stop_damage: 4,
};

export function createClientOpId(prefix = "op"): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function bootstrapOfflineSnapshot() {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return null;
  }
  const res = await fetch("/api/v1/delivery-man/sync/bootstrap", {
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error(`Bootstrap failed (${res.status})`);
  }
  const json = await res.json();
  if (json.success && json.data) {
    await saveCachedBootstrap(json.data);
    return json.data;
  }
  return null;
}

export async function queueActionForSync(
  input: Omit<
    QueuedDeliveryOperation,
    "clientOperationId" | "idempotencyKey" | "payloadVersion" | "clientCreatedAt" | "status"
  >
) {
  const clientOperationId = createClientOpId(input.operationType);
  const op: QueuedDeliveryOperation = {
    ...input,
    clientOperationId,
    idempotencyKey: clientOperationId,
    payloadVersion: 1,
    clientCreatedAt: new Date().toISOString(),
    status: "Pending",
  };
  await enqueuePendingAction(op);
  return op;
}

export interface SyncCycleResult {
  synced: number;
  conflicts: number;
  failed: number;
  sessionExpired: boolean;
}

let inFlightSyncPromise: Promise<SyncCycleResult> | null = null;

export function isSyncInFlight(): boolean {
  return inFlightSyncPromise !== null;
}

export async function synchronizePendingActions(): Promise<SyncCycleResult> {
  if (inFlightSyncPromise) {
    return inFlightSyncPromise;
  }
  const run = runSynchronizePendingActions().finally(() => {
    if (inFlightSyncPromise === run) {
      inFlightSyncPromise = null;
    }
  });
  inFlightSyncPromise = run;
  return run;
}

async function runSynchronizePendingActions(): Promise<SyncCycleResult> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { synced: 0, conflicts: 0, failed: 0, sessionExpired: false };
  }

  const all = await listPendingActions();
  const actionable = all
    .filter((op) => op.status === "Pending" || op.status === "Failed")
    .sort((a, b) => {
      const pDiff = (OP_PRIORITY[a.operationType] || 9) - (OP_PRIORITY[b.operationType] || 9);
      return pDiff !== 0 ? pDiff : a.clientCreatedAt.localeCompare(b.clientCreatedAt);
    });

  if (actionable.length === 0) {
    await bootstrapOfflineSnapshot().catch(() => {});
    return { synced: 0, conflicts: 0, failed: 0, sessionExpired: false };
  }

  for (const op of actionable) {
    await updatePendingActionStatus(op.clientOperationId, "Uploading");
  }

  let synced = 0;
  let conflicts = 0;
  let failed = 0;

  try {
    const res = await fetch("/api/v1/delivery-man/sync/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        operations: actionable.map((op) => ({
          clientOperationId: op.clientOperationId,
          idempotencyKey: op.idempotencyKey,
          operationType: op.operationType,
          dispatchId: op.dispatchId,
          orderId: op.orderId,
          payloadVersion: op.payloadVersion,
          clientCreatedAt: op.clientCreatedAt,
          payload: op.payload,
        })),
      }),
    });

    if (res.status === 401 || res.status === 403) {
      for (const op of actionable) {
        await updatePendingActionStatus(
          op.clientOperationId,
          "Failed",
          "Session expired or driver authorization revoked"
        );
      }
      return { synced: 0, conflicts: 0, failed: actionable.length, sessionExpired: true };
    }

    const json = await res.json();
    const results: Array<{
      clientOperationId: string;
      status: "synced" | "conflict" | "failed";
      conflictReason?: string;
    }> = json?.data?.results || [];

    const byId = new Map(results.map((r) => [r.clientOperationId, r]));
    for (const op of actionable) {
      const r = byId.get(op.clientOperationId);
      if (r?.status === "synced") {
        await updatePendingActionStatus(op.clientOperationId, "Synced");
        synced += 1;
      } else if (r?.status === "conflict") {
        await updatePendingActionStatus(
          op.clientOperationId,
          "Needs Review",
          r.conflictReason || "Server conflict detected"
        );
        conflicts += 1;
      } else {
        await updatePendingActionStatus(
          op.clientOperationId,
          "Failed",
          r?.conflictReason || "Sync failed"
        );
        failed += 1;
      }
    }

    await bootstrapOfflineSnapshot().catch(() => {});
  } catch (err: any) {
    for (const op of actionable) {
      await updatePendingActionStatus(
        op.clientOperationId,
        "Failed",
        err?.message || "Network error during sync"
      );
    }
    failed = actionable.length;
  }

  return { synced, conflicts, failed, sessionExpired: false };
}
