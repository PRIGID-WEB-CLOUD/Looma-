import { and, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import {
  db,
  financialLedgerEntriesTable,
  orderItemsTable,
  ordersTable,
  paymentRefundsTable,
  paymentTransactionsTable,
  productsTable,
  storesTable,
  usersTable,
} from "@workspace/db";
import {
  deleteFirestoreMarketplaceDocs,
  enqueueOutboxEvent,
  processPendingOutbox,
} from "../services/firestoreSyncWorker";

export const DEVELOPER_ADMIN_EMAILS = new Set<string>([
  "prigidwebcloud@gmail.com",
  "prigidholdings@gmail.com",
]);

export const DEVELOPER_ADMIN_UIDS = new Set<string>([
  "JC4GQxv4fnPAQ4EJuapgNDrfh4a2",
]);

export const SEEDED_OR_PROBE_STORE_IDS = new Set<string>([
  "store-001",
  "store-002",
  "store-003",
  "store-004",
  "store-005",
  "store-50e1d6d8e7e0",
  "store_luxe_atelier",
]);

export const SEEDED_ORDER_IDS = new Set<string>([
  "ord-001",
  "ord-002",
  "ord-003",
  "ord-004",
  "ord-005",
  "ord-006",
]);

export function getAllowedDeveloperEmails(): Set<string> {
  const allowed = new Set<string>(DEVELOPER_ADMIN_EMAILS);
  const extra = `${process.env.COMMERCE_DEVELOPER_EMAILS || ""},${process.env.DEVELOPER_ADMIN_EMAILS || ""}`;
  for (const raw of extra.split(",")) {
    const clean = raw.trim().toLowerCase();
    if (clean) allowed.add(clean);
  }
  return allowed;
}

export function isDeveloperEmail(email?: string | null): boolean {
  const clean = (email || "").trim().toLowerCase();
  if (!clean) return false;
  return getAllowedDeveloperEmails().has(clean);
}

export function isDeveloperStoreRecord(
  store: {
    id?: string | null;
    ownerFirebaseUid?: string | null;
    businessProfileId?: string | null;
  },
  ownerEmail?: string | null
): boolean {
  const id = (store?.id || "").trim();
  const uid = (store?.ownerFirebaseUid || "").trim();
  const bpId = (store?.businessProfileId || "").trim();

  if (!id || SEEDED_OR_PROBE_STORE_IDS.has(id)) return false;
  if (!uid || uid === "test_probe_uid" || bpId === "test_verification_probe") return false;
  if (id === "store-2e1aa9db76a7" || DEVELOPER_ADMIN_UIDS.has(uid)) return true;
  if (isDeveloperEmail(ownerEmail)) return true;
  return false;
}

export async function deleteOrdersSafely(params: {
  orderIds: string[];
  storeId?: string;
}): Promise<Array<{ id: string; storeId: string }>> {
  const uniqueIds = Array.from(
    new Set(params.orderIds.map((id) => id.trim()).filter(Boolean))
  );
  if (uniqueIds.length === 0) return [];

  const deletedRows: Array<{ id: string; storeId: string }> = await db.transaction(
    async (tx: any) => {
      if (typeof tx.execute === "function") {
        await tx
          .execute(sql`SET LOCAL looma.allow_order_cleanup = 'on'`)
          .catch(() => {});
      }

      const ledgerWhere = params.storeId
        ? and(
            inArray(financialLedgerEntriesTable.orderId, uniqueIds),
            eq(financialLedgerEntriesTable.storeId, params.storeId)
          )
        : inArray(financialLedgerEntriesTable.orderId, uniqueIds);
      await tx
        .update(financialLedgerEntriesTable)
        .set({ orderId: null })
        .where(ledgerWhere);

      const txWhere = params.storeId
        ? and(
            inArray(paymentTransactionsTable.orderId, uniqueIds),
            eq(paymentTransactionsTable.storeId, params.storeId)
          )
        : inArray(paymentTransactionsTable.orderId, uniqueIds);
      await tx
        .update(paymentTransactionsTable)
        .set({ orderId: null })
        .where(txWhere);

      const refundWhere = params.storeId
        ? and(
            inArray(paymentRefundsTable.orderId, uniqueIds),
            eq(paymentRefundsTable.storeId, params.storeId)
          )
        : inArray(paymentRefundsTable.orderId, uniqueIds);
      await tx
        .update(paymentRefundsTable)
        .set({ orderId: null })
        .where(refundWhere);

      const itemWhere = params.storeId
        ? and(
            inArray(orderItemsTable.orderId, uniqueIds),
            eq(orderItemsTable.storeId, params.storeId)
          )
        : inArray(orderItemsTable.orderId, uniqueIds);
      await tx.delete(orderItemsTable).where(itemWhere);

      const orderWhere = params.storeId
        ? and(
            inArray(ordersTable.id, uniqueIds),
            eq(ordersTable.storeId, params.storeId)
          )
        : inArray(ordersTable.id, uniqueIds);
      const removed = await tx
        .delete(ordersTable)
        .where(orderWhere)
        .returning();

      const cleaned: Array<{ id: string; storeId: string }> = [];
      for (const row of removed as Array<{ id?: string; storeId?: string }>) {
        if (!row?.id || !row?.storeId) continue;
        cleaned.push({ id: row.id, storeId: row.storeId });
        await enqueueOutboxEvent(
          {
            aggregateType: "ORDER",
            aggregateId: row.id,
            storeId: row.storeId,
            eventType: "ORDER_DELETED",
            payload: { id: row.id, storeId: row.storeId },
          },
          tx
        );
      }
      return cleaned;
    }
  );

  if (deletedRows.length > 0) {
    processPendingOutbox({
      storeId: params.storeId,
      limit: Math.max(25, deletedRows.length),
    }).catch(() => {});
  }

  return deletedRows;
}

export async function purgeNonDeveloperStoresAndStuckOrders(options?: {
  clearAllStuckAndTestOrders?: boolean;
  clearAllOrders?: boolean;
  purgeNonDeveloperStores?: boolean;
}): Promise<{
  deletedStoreIds: string[];
  deletedProductIds: string[];
  deletedOrderIds: string[];
}> {
  const doPurgeStores = options?.purgeNonDeveloperStores !== false;
  const doClearStuck = options?.clearAllStuckAndTestOrders !== false;
  const doClearAllOrders = Boolean(options?.clearAllOrders);

  const deletedStoreIds: string[] = [];
  const deletedProductIds: string[] = [];
  const deletedOrderIds: string[] = [];

  await db.transaction(async (tx: any) => {
    if (typeof tx.execute === "function") {
      await tx
        .execute(sql`SET LOCAL looma.allow_order_cleanup = 'on'`)
        .catch(() => {});
    }

    if (doPurgeStores) {
      const [allStores, ownerUsers] = await Promise.all([
        tx.select().from(storesTable),
        tx.select().from(usersTable),
      ]);

      const ownerEmailByStore = new Map<string, string>();
      for (const u of ownerUsers as Array<{ storeId?: string; email?: string; role?: string }>) {
        if (
          u.storeId &&
          u.email &&
          (u.role === "BUSINESS_OWNER" || !ownerEmailByStore.has(u.storeId))
        ) {
          ownerEmailByStore.set(u.storeId, u.email.trim().toLowerCase());
        }
      }

      const targetStoreIds: string[] = [];
      for (const s of allStores as Array<{
        id: string;
        ownerFirebaseUid?: string | null;
        businessProfileId?: string | null;
      }>) {
        const ownerEmail = ownerEmailByStore.get(s.id) || null;
        if (!isDeveloperStoreRecord(s, ownerEmail)) {
          targetStoreIds.push(s.id);
        }
      }

      if (targetStoreIds.length > 0) {
        const [storeProducts, storeOrders] = await Promise.all([
          tx
            .select({ id: productsTable.id })
            .from(productsTable)
            .where(inArray(productsTable.storeId, targetStoreIds)),
          tx
            .select({ id: ordersTable.id })
            .from(ordersTable)
            .where(inArray(ordersTable.storeId, targetStoreIds)),
        ]);

        for (const p of storeProducts as Array<{ id: string }>) {
          deletedProductIds.push(p.id);
        }
        for (const o of storeOrders as Array<{ id: string }>) {
          deletedOrderIds.push(o.id);
        }

        await tx
          .delete(orderItemsTable)
          .where(inArray(orderItemsTable.storeId, targetStoreIds));
        await tx
          .update(financialLedgerEntriesTable)
          .set({ reversalOfEntryId: null })
          .where(
            and(
              inArray(financialLedgerEntriesTable.storeId, targetStoreIds),
              isNotNull(financialLedgerEntriesTable.reversalOfEntryId)
            )
          );
        await tx
          .delete(financialLedgerEntriesTable)
          .where(inArray(financialLedgerEntriesTable.storeId, targetStoreIds));
        await tx
          .delete(paymentRefundsTable)
          .where(inArray(paymentRefundsTable.storeId, targetStoreIds));
        await tx
          .delete(paymentTransactionsTable)
          .where(inArray(paymentTransactionsTable.storeId, targetStoreIds));
        await tx
          .delete(ordersTable)
          .where(inArray(ordersTable.storeId, targetStoreIds));
        await tx
          .delete(storesTable)
          .where(inArray(storesTable.id, targetStoreIds));

        deletedStoreIds.push(...targetStoreIds);
      }
    }

    if (doClearStuck || doClearAllOrders) {
      const remainingOrders = await tx.select().from(ordersTable);
      const ledgerOrderIds = new Set<string>();
      const ledgerRows = await tx
        .select({ orderId: financialLedgerEntriesTable.orderId })
        .from(financialLedgerEntriesTable)
        .where(isNotNull(financialLedgerEntriesTable.orderId));
      for (const lr of ledgerRows as Array<{ orderId?: string | null }>) {
        if (lr.orderId) ledgerOrderIds.add(lr.orderId);
      }

      const targetOrders = (remainingOrders as Array<{
        id: string;
        storeId: string;
        status?: string | null;
        paymentStatus?: string | null;
        deletedByBuyerAt?: Date | string | null;
        buyerFirebaseUid?: string | null;
        customerEmail?: string | null;
      }>).filter((ord) => {
        if (doClearAllOrders) return true;
        if (SEEDED_ORDER_IDS.has(ord.id)) return true;
        if (ord.deletedByBuyerAt) return true;
        if (ledgerOrderIds.has(ord.id)) return true;
        const st = String(ord.status || "").toUpperCase();
        const pay = String(ord.paymentStatus || "").toUpperCase();
        if (
          st === "CANCELLED" ||
          st === "REFUNDED" ||
          st === "FAILED" ||
          st === "PENDING"
        ) {
          return true;
        }
        if (pay === "FAILED" || pay === "REFUNDED") return true;
        if (!ord.buyerFirebaseUid || !ord.buyerFirebaseUid.trim()) return true;
        if (
          ord.customerEmail &&
          ord.customerEmail.trim().toLowerCase().endsWith("@example.com")
        ) {
          return true;
        }
        return false;
      });

      const orderIdsToDelete = targetOrders.map((o) => o.id);
      if (orderIdsToDelete.length > 0) {
        await tx
          .update(financialLedgerEntriesTable)
          .set({ orderId: null })
          .where(inArray(financialLedgerEntriesTable.orderId, orderIdsToDelete));
        await tx
          .update(paymentTransactionsTable)
          .set({ orderId: null })
          .where(inArray(paymentTransactionsTable.orderId, orderIdsToDelete));
        await tx
          .update(paymentRefundsTable)
          .set({ orderId: null })
          .where(inArray(paymentRefundsTable.orderId, orderIdsToDelete));
        await tx
          .delete(orderItemsTable)
          .where(inArray(orderItemsTable.orderId, orderIdsToDelete));
        await tx
          .delete(ordersTable)
          .where(inArray(ordersTable.id, orderIdsToDelete));

        for (const ord of targetOrders) {
          deletedOrderIds.push(ord.id);
          await enqueueOutboxEvent(
            {
              aggregateType: "ORDER",
              aggregateId: ord.id,
              storeId: ord.storeId,
              eventType: "ORDER_DELETED",
              payload: { id: ord.id, storeId: ord.storeId },
            },
            tx
          );
        }
      }
    }
  });

  if (
    deletedStoreIds.length > 0 ||
    deletedProductIds.length > 0 ||
    deletedOrderIds.length > 0
  ) {
    await deleteFirestoreMarketplaceDocs({
      storeIds: deletedStoreIds,
      productIds: deletedProductIds,
      orderIds: deletedOrderIds,
    }).catch(() => {});
    await processPendingOutbox({ limit: 100 }).catch(() => {});
  }

  return {
    deletedStoreIds: Array.from(new Set(deletedStoreIds)),
    deletedProductIds: Array.from(new Set(deletedProductIds)),
    deletedOrderIds: Array.from(new Set(deletedOrderIds)),
  };
}
