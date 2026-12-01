/** Visual tone for badges, stat cards, and movement indicators. */
export type Tone = "primary" | "success" | "warning" | "danger" | "neutral";

/** Measurement units accepted by the Kora inventory API. */
export type Unit = "GRAM" | "KILOGRAM" | "MILLILITER" | "LITER" | "PIECE";

export interface UnitMeta {
  readonly label: string;
  readonly short: string;
}

export const UNIT_META: Record<Unit, UnitMeta> = {
  GRAM: { label: "Gramme", short: "g" },
  KILOGRAM: { label: "Kilogramme", short: "kg" },
  MILLILITER: { label: "Millilitre", short: "ml" },
  LITER: { label: "Litre", short: "L" },
  PIECE: { label: "Pièce", short: "pc" },
};

export const UNITS: readonly Unit[] = [
  "PIECE",
  "GRAM",
  "KILOGRAM",
  "MILLILITER",
  "LITER",
];

export interface Enterprise {
  readonly id: string;
  readonly name: string;
  readonly currency: string;
  readonly ownerId: string;
  readonly stores?: readonly Store[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Store {
  readonly id: string;
  readonly enterpriseId: string;
  readonly name?: string;
  readonly location: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Category {
  readonly id: string;
  readonly name: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Product {
  readonly id: string;
  readonly enterpriseId: string;
  readonly name: string;
  readonly categoryId: string;
  readonly categoryName: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Variant {
  readonly id: string;
  readonly productId: string;
  readonly name: string;
  readonly unit: Unit;
  readonly sku: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface StockLevel {
  readonly id: string;
  readonly storeId: string;
  readonly variantId: string;
  readonly variantName: string;
  readonly unit: Unit;
  readonly sku: string;
  readonly productId: string;
  readonly productName: string;
  readonly categoryId: string;
  readonly categoryName: string;
  readonly quantity: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type MovementDirection = "IN" | "OUT";

export interface MovementMeta {
  readonly label: string;
  readonly icon: string;
  readonly tone: "success" | "danger";
}

export const MOVEMENT_META: Record<MovementDirection, MovementMeta> = {
  IN: { label: "Entrée de stock", icon: "south_west", tone: "success" },
  OUT: { label: "Sortie de stock", icon: "north_east", tone: "danger" },
};

export interface StockMovement {
  readonly id: string;
  readonly stockId: string;
  readonly type: MovementDirection;
  readonly quantity: number;
  readonly occurredAt: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateEnterpriseRequest {
  readonly name: string;
  readonly currency: string;
  readonly stores: readonly CreateStoreRequest[];
}

export interface UpdateEnterpriseRequest {
  readonly name?: string;
  readonly currency?: string;
}

export interface CreateStoreRequest {
  readonly name?: string;
  readonly location: string;
}

export interface UpdateStoreRequest {
  readonly name?: string;
  readonly location?: string;
}

export interface CreateCategoryRequest {
  readonly name: string;
}

export interface UpdateCategoryRequest {
  readonly name: string;
}

export interface CreateProductRequest {
  readonly name: string;
  readonly categoryId: string;
}

export interface UpdateProductRequest {
  readonly name?: string;
  readonly categoryId?: string;
}

export interface CreateVariantRequest {
  readonly name: string;
  readonly unit: Unit;
  readonly sku: string;
}

export interface UpdateVariantRequest {
  readonly name?: string;
  readonly unit?: Unit;
  readonly sku?: string;
}

export interface CreateStockRequest {
  readonly variantId: string;
  readonly initialQuantity?: number;
}

export interface CreateStockMovementRequest {
  readonly type: MovementDirection;
  readonly quantity: number;
  readonly occurredAt?: string;
}

/** A stock level per store, including stores where the variant is not stocked. */
export interface VariantStoreStock {
  readonly store: Store;
  readonly stock: StockLevel | null;
  readonly quantity: number;
}

/** Product with its variants and quantities across the active enterprise. */
export interface VariantRow {
  readonly variant: Variant;
  readonly stores: readonly VariantStoreStock[];
  readonly totalQuantity: number;
}

export interface ProductRow {
  readonly product: Product;
  readonly variants: readonly VariantRow[];
  readonly totalQuantity: number;
  readonly stockLines: number;
}

export interface StoreSummary {
  readonly store: Store;
  readonly units: number;
  readonly stockLines: number;
  readonly variants: number;
  readonly emptyLines: number;
}

export interface MovementRow {
  readonly movement: StockMovement;
  readonly stock: StockLevel;
  readonly store: Store;
}
