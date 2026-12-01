import { Component, computed, effect, inject, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatDialog } from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import { MatSnackBar, MatSnackBarModule } from "@angular/material/snack-bar";
import {
  UNIT_META,
  UNITS,
  type MovementDirection,
  type Product,
  type ProductRow,
  type Unit,
  type Variant,
} from "../../../core/models/inventory.models";
import { WorkspaceService } from "../../../core/services/workspace.service";
import {
  formatNumber,
  formatQuantity,
  unitShort,
} from "../../../core/utils/inventory-format";
import { WorkspaceEmptyState } from "../../../shared/workspace-empty-state/workspace-empty-state";
import { CategoryDialog } from "../dialogs/category-dialog";
import { ProductDialog } from "../dialogs/product-dialog";
import { StockDialog } from "../dialogs/stock-dialog";
import { VariantDialog } from "../dialogs/variant-dialog";
import { MovementDialog } from "../movements-page/movement-dialog";

type StockFilter = "all" | "stocked" | "out" | "unstocked";

@Component({
  imports: [
    MatButtonModule,
    MatIconModule,
    MatSnackBarModule,
    WorkspaceEmptyState,
  ],
  selector: "app-products-page",
  styleUrl: "./products-page.scss",
  templateUrl: "./products-page.html",
})
export class ProductsPage {
  readonly workspace = inject(WorkspaceService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  readonly units = UNITS;
  readonly unitMeta = UNIT_META;

  readonly search = signal("");
  readonly categoryFilter = signal("all");
  readonly unitFilter = signal<Unit | "all">("all");
  readonly stockFilter = signal<StockFilter>("all");

  readonly filtered = computed<readonly ProductRow[]>(() => {
    const term = this.search().trim().toLowerCase();
    const category = this.categoryFilter();
    const unit = this.unitFilter();
    const stockState = this.stockFilter();

    return this.workspace.productRows().filter((row) => {
      if (category !== "all" && row.product.categoryId !== category) {
        return false;
      }

      if (
        unit !== "all" &&
        !row.variants.some((v) => v.variant.unit === unit)
      ) {
        return false;
      }

      if (stockState === "stocked" && row.totalQuantity <= 0) {
        return false;
      }
      if (
        stockState === "out" &&
        !row.variants.some((v) =>
          v.stores.some((s) => s.stock !== null && s.quantity <= 0),
        )
      ) {
        return false;
      }
      if (
        stockState === "unstocked" &&
        row.variants.length > 0 &&
        row.stockLines > 0
      ) {
        return false;
      }

      if (!term) {
        return true;
      }

      const haystack = [
        row.product.name,
        row.product.categoryName,
        ...row.variants.flatMap((v) => [v.variant.name, v.variant.sku]),
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(term);
    });
  });

  readonly summary = computed(() => ({
    products: this.workspace.products().length,
    variants: this.workspace.totalVariants(),
    stockLines: this.workspace.totalStockLines(),
    outOfStock: this.workspace.outOfStockLines().length,
  }));

  readonly hasFilters = computed(
    () =>
      this.search().trim().length > 0 ||
      this.categoryFilter() !== "all" ||
      this.unitFilter() !== "all" ||
      this.stockFilter() !== "all",
  );

  readonly number = formatNumber;
  readonly quantity = formatQuantity;
  readonly unitShort = unitShort;

  private lastEnterpriseId = this.workspace.activeEnterpriseId();

  constructor() {
    effect(() => {
      const next = this.workspace.activeEnterpriseId();
      if (next !== this.lastEnterpriseId) {
        this.lastEnterpriseId = next;
        this.clearFilters();
      }
    });
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  onCategoryChange(event: Event): void {
    this.categoryFilter.set((event.target as HTMLSelectElement).value);
  }

  onUnitChange(event: Event): void {
    this.unitFilter.set(
      (event.target as HTMLSelectElement).value as Unit | "all",
    );
  }

  onStockFilterChange(event: Event): void {
    this.stockFilter.set(
      (event.target as HTMLSelectElement).value as StockFilter,
    );
  }

  clearFilters(): void {
    this.search.set("");
    this.categoryFilter.set("all");
    this.unitFilter.set("all");
    this.stockFilter.set("all");
  }

  openCategories(): void {
    this.dialog.open(CategoryDialog, {
      panelClass: "kora-dialog-panel",
      width: "min(32rem, calc(100vw - 2rem))",
    });
  }

  openProductDialog(product?: Product): void {
    const enterpriseId = this.workspace.activeEnterpriseId();
    if (!enterpriseId) {
      return;
    }

    const ref = this.dialog.open(ProductDialog, {
      panelClass: "kora-dialog-panel",
      width: "min(32rem, calc(100vw - 2rem))",
      data: { enterpriseId, product },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.snackBar.open(
          product ? "Produit mis à jour." : "Produit créé.",
          "Fermer",
          { duration: 3000 },
        );
      }
    });
  }

  openVariantDialog(product: Product, variant?: Variant): void {
    const enterpriseId = this.workspace.activeEnterpriseId();
    if (!enterpriseId) {
      return;
    }

    const ref = this.dialog.open(VariantDialog, {
      panelClass: "kora-dialog-panel",
      width: "min(32rem, calc(100vw - 2rem))",
      data: { enterpriseId, product, variant },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.snackBar.open(
          variant ? "Variante mise à jour." : "Variante ajoutée.",
          "Fermer",
          { duration: 3000 },
        );
      }
    });
  }

  openStockDialog(variantId?: string, storeId?: string): void {
    const enterpriseId = this.workspace.activeEnterpriseId();
    if (!enterpriseId) {
      return;
    }

    const ref = this.dialog.open(StockDialog, {
      panelClass: "kora-dialog-panel",
      width: "min(32rem, calc(100vw - 2rem))",
      data: { enterpriseId, variantId, storeId },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.snackBar.open("Ligne de stock ouverte.", "Fermer", {
          duration: 3000,
        });
      }
    });
  }

  openMovement(
    storeId: string,
    stockId: string,
    type: MovementDirection,
  ): void {
    const enterpriseId = this.workspace.activeEnterpriseId();
    if (!enterpriseId) {
      return;
    }

    const ref = this.dialog.open(MovementDialog, {
      panelClass: "kora-dialog-panel",
      width: "min(32rem, calc(100vw - 2rem))",
      data: { enterpriseId, storeId, stockId, type },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.snackBar.open("Mouvement de stock enregistré.", "Fermer", {
          duration: 3000,
        });
      }
    });
  }
}
