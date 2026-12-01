import type { Tone, Unit } from "./inventory.models";

/** Visual treatment shared by every status badge in the workspace. */
export interface StatusMeta {
  readonly label: string;
  readonly tone: Tone;
  readonly icon: string;
}

const STATUS_VALUES: Readonly<Record<string, StatusMeta>> = {
  DRAFT: { label: "Brouillon", tone: "neutral", icon: "edit_note" },
  SENT: { label: "Envoyée", tone: "primary", icon: "send" },
  PARTIALLY_RECEIVED: {
    label: "Partiellement reçue",
    tone: "warning",
    icon: "local_shipping",
  },
  RECEIVED: { label: "Reçue", tone: "success", icon: "inventory" },
  CANCELLED: { label: "Annulée", tone: "danger", icon: "block" },
  IN_TRANSIT: { label: "En transit", tone: "warning", icon: "local_shipping" },
  COMPLETED: { label: "Terminée", tone: "success", icon: "check_circle" },
  IN_PROGRESS: { label: "En cours", tone: "warning", icon: "fact_check" },
  REFUNDED: { label: "Remboursée", tone: "warning", icon: "undo" },
  AVAILABLE: { label: "Disponible", tone: "success", icon: "check_circle" },
  QUARANTINE: { label: "Quarantaine", tone: "warning", icon: "coronavirus" },
  BLOCKED: { label: "Bloquée", tone: "danger", icon: "block" },
  EXPIRED: { label: "Expirée", tone: "neutral", icon: "event_busy" },
  IN_STOCK: { label: "En stock", tone: "success", icon: "inventory_2" },
  RESERVED: { label: "Réservée", tone: "warning", icon: "bookmark" },
  SOLD: { label: "Vendue", tone: "primary", icon: "sell" },
  RETURNED: { label: "Retournée", tone: "neutral", icon: "keyboard_return" },
  IN_REPAIR: { label: "En réparation", tone: "warning", icon: "build" },
  SCRAPPED: { label: "Mise au rebut", tone: "danger", icon: "delete" },
};

const FALLBACK_STATUS: StatusMeta = {
  label: "Inconnu",
  tone: "neutral",
  icon: "help",
};

export function statusMeta(status: string): StatusMeta {
  return STATUS_VALUES[status] ?? { ...FALLBACK_STATUS, label: status };
}

export interface Supplier {
  readonly id: string;
  readonly enterpriseId: string;
  readonly name: string;
  readonly code?: string;
  readonly contactName?: string;
  readonly email?: string;
  readonly phone?: string;
  readonly address?: string;
  readonly taxId?: string;
  readonly isActive: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateSupplierRequest {
  readonly name: string;
  readonly code?: string;
  readonly contactName?: string;
  readonly email?: string;
  readonly phone?: string;
  readonly address?: string;
  readonly taxId?: string;
  readonly isActive?: boolean;
}

export interface UpdateSupplierRequest extends Partial<CreateSupplierRequest> {}

export type PurchaseOrderStatus =
  "DRAFT" | "SENT" | "PARTIALLY_RECEIVED" | "RECEIVED" | "CANCELLED";

export interface PurchaseOrderLine {
  readonly id: string;
  readonly purchaseOrderId: string;
  readonly variantId: string;
  readonly variantName: string;
  readonly sku: string;
  readonly quantity: number;
  readonly unitCost: number;
  readonly receivedQuantity: number;
  readonly lineTotal: number;
  readonly notes?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface PurchaseOrder {
  readonly id: string;
  readonly enterpriseId: string;
  readonly supplierId: string;
  readonly storeId: string;
  readonly reference: string;
  readonly status: PurchaseOrderStatus;
  readonly orderDate: string;
  readonly expectedDate?: string;
  readonly totalAmount: number;
  readonly notes?: string;
  readonly lines: readonly PurchaseOrderLine[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface OrderLineInput {
  readonly variantId: string;
  readonly quantity: number;
  readonly unitCost?: number;
  readonly unitPrice?: number;
  readonly discount?: number;
  readonly notes?: string;
}

export interface CreatePurchaseOrderRequest {
  readonly reference: string;
  readonly supplierId: string;
  readonly storeId: string;
  readonly orderDate?: string;
  readonly expectedDate?: string;
  readonly notes?: string;
  readonly lines: readonly OrderLineInput[];
}

export interface UpdatePurchaseOrderRequest {
  readonly expectedDate?: string;
  readonly notes?: string;
  readonly lines?: readonly OrderLineInput[];
}

export interface ReceivedLineInput {
  readonly lineId: string;
  readonly quantity: number;
}

export interface ReceivePurchaseOrderRequest {
  readonly lines: readonly ReceivedLineInput[];
}

export type TransferStatus = "DRAFT" | "IN_TRANSIT" | "COMPLETED" | "CANCELLED";

export interface TransferLine {
  readonly id: string;
  readonly transferId: string;
  readonly variantId: string;
  readonly variantName: string;
  readonly sku: string;
  readonly quantity: number;
  readonly receivedQuantity: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Transfer {
  readonly id: string;
  readonly enterpriseId: string;
  readonly sourceStoreId: string;
  readonly destinationStoreId: string;
  readonly reference: string;
  readonly status: TransferStatus;
  readonly requestedAt: string;
  readonly completedAt?: string;
  readonly notes?: string;
  readonly lines: readonly TransferLine[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateTransferRequest {
  readonly reference: string;
  readonly sourceStoreId: string;
  readonly destinationStoreId: string;
  readonly requestedAt?: string;
  readonly notes?: string;
  readonly lines: readonly OrderLineInput[];
}

export interface UpdateTransferRequest {
  readonly requestedAt?: string;
  readonly notes?: string;
  readonly lines?: readonly OrderLineInput[];
}

export type SaleStatus = "DRAFT" | "COMPLETED" | "CANCELLED" | "REFUNDED";

export interface SaleLine {
  readonly id: string;
  readonly saleId: string;
  readonly variantId: string;
  readonly variantName: string;
  readonly sku: string;
  readonly quantity: number;
  readonly unitPrice: number;
  readonly discount: number;
  readonly lineTotal: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Sale {
  readonly id: string;
  readonly enterpriseId: string;
  readonly storeId: string;
  readonly reference: string;
  readonly status: SaleStatus;
  readonly total: number;
  readonly amountPaid: number;
  readonly amountDue: number;
  readonly soldAt: string;
  readonly customerName?: string;
  readonly notes?: string;
  readonly lines: readonly SaleLine[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateSaleRequest {
  readonly reference: string;
  readonly soldAt?: string;
  readonly customerName?: string;
  readonly notes?: string;
  readonly lines: readonly OrderLineInput[];
}

export interface UpdateSaleRequest {
  readonly soldAt?: string;
  readonly customerName?: string;
  readonly notes?: string;
  readonly lines?: readonly OrderLineInput[];
}

export type PaymentMethod =
  "CASH" | "CARD" | "BANK_TRANSFER" | "MOBILE_MONEY" | "CHECK" | "OTHER";

export const PAYMENT_METHODS: readonly PaymentMethod[] = [
  "CASH",
  "CARD",
  "MOBILE_MONEY",
  "BANK_TRANSFER",
  "CHECK",
  "OTHER",
];

export const PAYMENT_METHOD_META: Readonly<
  Record<PaymentMethod, { readonly label: string; readonly icon: string }>
> = {
  CASH: { label: "Espèces", icon: "payments" },
  CARD: { label: "Carte", icon: "credit_card" },
  BANK_TRANSFER: { label: "Virement bancaire", icon: "account_balance" },
  MOBILE_MONEY: { label: "Mobile money", icon: "smartphone" },
  CHECK: { label: "Chèque", icon: "receipt_long" },
  OTHER: { label: "Autre", icon: "more_horiz" },
};

export interface Payment {
  readonly id: string;
  readonly saleId: string;
  readonly amount: number;
  readonly method: PaymentMethod;
  readonly paidAt: string;
  readonly reference?: string;
  readonly notes?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreatePaymentRequest {
  readonly amount: number;
  readonly method: PaymentMethod;
  readonly paidAt?: string;
  readonly reference?: string;
  readonly notes?: string;
}

export type InventoryStatus =
  "DRAFT" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";

export interface InventoryLine {
  readonly id: string;
  readonly inventoryId: string;
  readonly variantId: string;
  readonly variantName: string;
  readonly sku: string;
  readonly expectedQuantity: number;
  readonly countedQuantity: number;
  readonly varianceQuantity: number;
  readonly notes?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Inventory {
  readonly id: string;
  readonly storeId: string;
  readonly reference: string;
  readonly status: InventoryStatus;
  readonly countedAt: string;
  readonly completedAt?: string;
  readonly notes?: string;
  readonly lines: readonly InventoryLine[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CountLineInput {
  readonly variantId: string;
  readonly countedQuantity: number;
  readonly notes?: string;
}

export interface CreateInventoryRequest {
  readonly reference: string;
  readonly countedAt?: string;
  readonly notes?: string;
  readonly lines: readonly CountLineInput[];
}

export interface UpdateInventoryRequest {
  readonly countedAt?: string;
  readonly notes?: string;
  readonly lines?: readonly CountLineInput[];
}

export type BatchStatus = "AVAILABLE" | "QUARANTINE" | "BLOCKED" | "EXPIRED";

export const BATCH_STATUSES: readonly BatchStatus[] = [
  "AVAILABLE",
  "QUARANTINE",
  "BLOCKED",
  "EXPIRED",
];

export interface Batch {
  readonly id: string;
  readonly variantId: string;
  readonly number: string;
  readonly manufacturingDate?: string;
  readonly expiryDate?: string;
  readonly quantity: number;
  readonly status: BatchStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateBatchRequest {
  readonly number: string;
  readonly manufacturingDate?: string;
  readonly expiryDate?: string;
  readonly quantity?: number;
}

export interface UpdateBatchRequest {
  readonly number?: string;
  readonly manufacturingDate?: string;
  readonly expiryDate?: string;
  readonly quantity?: number;
  readonly status?: BatchStatus;
}

export type SerialStatus =
  "IN_STOCK" | "RESERVED" | "SOLD" | "RETURNED" | "IN_REPAIR" | "SCRAPPED";

export const SERIAL_STATUSES: readonly SerialStatus[] = [
  "IN_STOCK",
  "RESERVED",
  "SOLD",
  "RETURNED",
  "IN_REPAIR",
  "SCRAPPED",
];

export interface SerialNumber {
  readonly id: string;
  readonly variantId: string;
  readonly number: string;
  readonly status: SerialStatus;
  readonly note?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateSerialNumberRequest {
  readonly number: string;
  readonly note?: string;
}

export interface UpdateSerialNumberRequest {
  readonly status?: SerialStatus;
  readonly note?: string;
}

export interface Packaging {
  readonly id: string;
  readonly variantId: string;
  readonly label: string;
  readonly conversionFactor: number;
  readonly barcode?: string;
  readonly isDefault: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreatePackagingRequest {
  readonly label: string;
  readonly conversionFactor: number;
  readonly barcode?: string;
  readonly isDefault?: boolean;
}

export interface UpdatePackagingRequest {
  readonly label?: string;
  readonly conversionFactor?: number;
  readonly barcode?: string;
  readonly isDefault?: boolean;
}

/** Editable line used by the shared document line editor. */
export interface DraftLine {
  /** Stable identity for @for tracking while the user reorders or removes rows. */
  readonly key: string;
  variantId: string;
  quantity: string;
  /** Unit cost, unit price or counted quantity depending on the document. */
  value: string;
  discount: string;
  notes: string;
}

let draftLineSequence = 0;

export function createDraftLine(init: Partial<DraftLine> = {}): DraftLine {
  draftLineSequence += 1;
  return {
    key: `draft-line-${draftLineSequence}`,
    variantId: init.variantId ?? "",
    quantity: init.quantity ?? "1",
    value: init.value ?? "0",
    discount: init.discount ?? "0",
    notes: init.notes ?? "",
  };
}

/** A product variant annotated with its display label and base unit. */
export interface VariantOption {
  readonly id: string;
  readonly label: string;
  readonly sku: string;
  readonly unit: Unit;
}
