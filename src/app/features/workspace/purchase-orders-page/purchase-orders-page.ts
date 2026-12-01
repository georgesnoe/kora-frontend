import { Component, computed, effect, inject, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatDialog } from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import { MatSnackBar, MatSnackBarModule } from "@angular/material/snack-bar";
import {
  statusMeta,
  type PurchaseOrder,
  type PurchaseOrderStatus,
  type VariantOption,
} from "../../../core/models/commerce.models";
import { PurchaseOrdersService } from "../../../core/services/purchase-orders.service";
import { SuppliersService } from "../../../core/services/suppliers.service";
import { WorkspaceService } from "../../../core/services/workspace.service";
import { toApiFailure } from "../../../core/utils/api-error";
import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
} from "../../../core/utils/inventory-format";
import { WorkspaceEmptyState } from "../../../shared/workspace-empty-state/workspace-empty-state";
import {
  PurchaseOrderDialog,
  type PurchaseOrderDialogData,
} from "./purchase-order-dialog";
import { ReceiveDialog, type ReceiveDialogData } from "./receive-dialog";

@Component({
  imports: [
    MatButtonModule,
    MatIconModule,
    MatSnackBarModule,
    WorkspaceEmptyState,
  ],
  selector: "app-purchase-orders-page",
  styleUrl: "./purchase-orders-page.scss",
  templateUrl: "./purchase-orders-page.html",
})
export class PurchaseOrdersPage {
  readonly workspace = inject(WorkspaceService);
  readonly orders = inject(PurchaseOrdersService);
  readonly suppliers = inject(SuppliersService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  readonly statuses: readonly PurchaseOrderStatus[] = [
    "DRAFT",
    "SENT",
    "PARTIALLY_RECEIVED",
    "RECEIVED",
    "CANCELLED",
  ];
  readonly status = statusMeta;
  readonly number = formatNumber;
  readonly date = formatDate;
  readonly dateTime = formatDateTime;

  readonly search = signal("");
  readonly statusFilter = signal<PurchaseOrderStatus | "all">("all");
  readonly storeId = signal("");
  readonly expandedOrderId = signal<string | null>(null);

  readonly variantOptions = computed<readonly VariantOption[]>(() => {
    const productNames = new Map<string, string>();
    for (const product of this.workspace.products()) {
      productNames.set(product.id, product.name);
    }

    return this.workspace.variants().map((variant) => ({
      id: variant.id,
      label: `${productNames.get(variant.productId) ?? "Produit"} · ${variant.name}`,
      sku: variant.sku,
      unit: variant.unit,
    }));
  });

  readonly selectedOrder = computed<PurchaseOrder | null>(() => {
    const id = this.expandedOrderId();
    return id ? this.orders.orderById(id) : null;
  });

  readonly filtered = computed<readonly PurchaseOrder[]>(() => {
    const term = this.search().trim().toLowerCase();
    const status = this.statusFilter();
    const storeId = this.storeId();

    return this.orders.orders().filter((order) => {
      if (storeId && order.storeId !== storeId) {
        return false;
      }
      if (status !== "all" && order.status !== status) {
        return false;
      }
      if (!term) {
        return true;
      }

      const haystack = [
        order.reference,
        this.supplierName(order.supplierId),
        this.storeName(order.storeId),
        ...order.lines.flatMap((line) => [line.variantName, line.sku]),
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(term);
    });
  });

  readonly summary = computed(() => {
    const storeId = this.storeId();
    const inStore = this.orders
      .orders()
      .filter((order) => !storeId || order.storeId === storeId);

    let ordered = 0;
    let received = 0;
    for (const order of inStore) {
      ordered += order.totalAmount;
      for (const line of order.lines) {
        received += line.receivedQuantity * line.unitCost;
      }
    }

    return {
      count: inStore.length,
      ordered,
      received,
      outstanding: Math.max(0, ordered - received),
    };
  });

  readonly hasFilters = computed(
    () => this.search().trim().length > 0 || this.statusFilter() !== "all",
  );

  private lastEnterpriseId = this.workspace.activeEnterpriseId();
  private lastStoreId = this.storeId();

  constructor() {
    effect(() => {
      const stores = this.workspace.stores();
      const current = this.storeId();
      if (!stores.some((store) => store.id === current)) {
        this.storeId.set(stores[0]?.id ?? "");
      }
    });

    effect(() => {
      const enterpriseId = this.workspace.activeEnterpriseId();
      const storeId = this.storeId();
      const force = enterpriseId !== this.lastEnterpriseId;
      if (force) {
        this.lastEnterpriseId = enterpriseId;
        this.clearFilters();
        this.expandedOrderId.set(null);
      }
      if (storeId !== this.lastStoreId) {
        this.lastStoreId = storeId;
        this.expandedOrderId.set(null);
      }
      void this.suppliers.load(force);
      void this.orders.load(force);
    });
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  onStatusChange(event: Event): void {
    this.statusFilter.set(
      (event.target as HTMLSelectElement).value as PurchaseOrderStatus | "all",
    );
  }

  onStoreChange(event: Event): void {
    this.storeId.set((event.target as HTMLSelectElement).value);
  }

  clearFilters(): void {
    this.search.set("");
    this.statusFilter.set("all");
  }

  supplierName(supplierId: string): string {
    return (
      this.suppliers.suppliers().find((supplier) => supplier.id === supplierId)
        ?.name ?? "Fournisseur inconnu"
    );
  }

  storeName(storeId: string): string {
    const store = this.workspace.stores().find((item) => item.id === storeId);
    if (!store) {
      return "Magasin inconnu";
    }
    return store.name || store.location;
  }

  money(value: number): string {
    return formatMoney(value, this.workspace.currency());
  }

  progress(order: PurchaseOrder): {
    received: number;
    total: number;
    percent: number;
  } {
    let received = 0;
    let total = 0;
    for (const line of order.lines) {
      received += line.receivedQuantity;
      total += line.quantity;
    }
    return {
      received,
      total,
      percent: total > 0 ? Math.round((received / total) * 100) : 0,
    };
  }

  toggleOrder(orderId: string): void {
    this.expandedOrderId.update((current) =>
      current === orderId ? null : orderId,
    );
  }

  openOrderDialog(order?: PurchaseOrder): void {
    const data: PurchaseOrderDialogData = {
      order,
      storeId: this.storeId(),
      variantOptions: this.variantOptions(),
    };
    const ref = this.dialog.open<
      PurchaseOrderDialog,
      PurchaseOrderDialogData,
      boolean
    >(PurchaseOrderDialog, {
      panelClass: "kora-dialog-panel",
      width: "min(38rem, calc(100vw - 2rem))",
      data,
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.snackBar.open(
          order ? "Bon de commande mis à jour." : "Bon de commande créé.",
          "Fermer",
          { duration: 3000 },
        );
        void this.workspace.refresh();
      }
    });
  }

  openReceiveDialog(order: PurchaseOrder): void {
    const data: ReceiveDialogData = { order };
    const ref = this.dialog.open<ReceiveDialog, ReceiveDialogData, boolean>(
      ReceiveDialog,
      {
        panelClass: "kora-dialog-panel",
        width: "min(38rem, calc(100vw - 2rem))",
        data,
      },
    );

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.snackBar.open("Marchandises réceptionnées et stock mis à jour.", "Fermer", {
          duration: 3000,
        });
      }
    });
  }

  async runAction(
    order: PurchaseOrder,
    action: "send" | "cancel",
  ): Promise<void> {
    if (action === "cancel") {
      const confirmed = window.confirm(
        `Annuler le bon de commande ${order.reference} ? Cette action est irréversible.`,
      );
      if (!confirmed) {
        return;
      }
    }

    try {
      await this.orders.action(order.id, action);
      this.snackBar.open(
        action === "send"
          ? `Bon de commande ${order.reference} envoyé.`
          : `Bon de commande ${order.reference} annulé.`,
        "Fermer",
        { duration: 3000 },
      );
    } catch (error) {
      this.snackBar.open(
        toApiFailure(error, "Impossible de mettre à jour ce bon de commande.").message,
        "Fermer",
        { duration: 5000 },
      );
    }
  }
}
