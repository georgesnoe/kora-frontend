import { Component, computed, effect, inject, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatDialog } from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import { MatSnackBar, MatSnackBarModule } from "@angular/material/snack-bar";
import {
  statusMeta,
  type Inventory,
  type InventoryStatus,
} from "../../../core/models/commerce.models";
import { InventoriesService } from "../../../core/services/inventories.service";
import { WorkspaceService } from "../../../core/services/workspace.service";
import { toApiFailure } from "../../../core/utils/api-error";
import {
  formatDateTime,
  formatNumber,
} from "../../../core/utils/inventory-format";
import { WorkspaceEmptyState } from "../../../shared/workspace-empty-state/workspace-empty-state";
import { InventoryDialog } from "./inventory-dialog";

type InventoryFilter = InventoryStatus | "all";
type InventoryAction = "start" | "complete" | "cancel";

@Component({
  imports: [
    MatButtonModule,
    MatIconModule,
    MatSnackBarModule,
    WorkspaceEmptyState,
  ],
  selector: "app-inventories-page",
  styleUrl: "./inventories-page.scss",
  templateUrl: "./inventories-page.html",
})
export class InventoriesPage {
  readonly workspace = inject(WorkspaceService);
  readonly inventoriesService = inject(InventoriesService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  readonly statuses: readonly InventoryStatus[] = [
    "DRAFT",
    "IN_PROGRESS",
    "COMPLETED",
    "CANCELLED",
  ];
  readonly meta = statusMeta;
  readonly number = formatNumber;
  readonly dateTime = formatDateTime;

  readonly storeId = signal("");
  readonly search = signal("");
  readonly statusFilter = signal<InventoryFilter>("all");
  readonly selectedId = signal<string | null>(null);
  readonly busyId = signal<string | null>(null);

  readonly selectedStoreName = computed(() => {
    const store = this.workspace
      .stores()
      .find((item) => item.id === this.storeId());
    return store ? store.name?.trim() || store.location : "";
  });

  readonly filtered = computed<readonly Inventory[]>(() => {
    const term = this.search().trim().toLowerCase();
    const status = this.statusFilter();

    return this.inventoriesService.inventories().filter((inventory) => {
      if (status !== "all" && inventory.status !== status) {
        return false;
      }
      if (!term) {
        return true;
      }

      const haystack = [
        inventory.reference,
        inventory.notes ?? "",
        this.selectedStoreName(),
        ...inventory.lines.flatMap((line) => [line.variantName, line.sku]),
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(term);
    });
  });

  readonly selected = computed<Inventory | null>(() => {
    const id = this.selectedId();
    if (!id) {
      return null;
    }
    return (
      this.inventoriesService.inventories().find((item) => item.id === id) ??
      null
    );
  });

  readonly summary = computed(() => {
    let lines = 0;
    let variance = 0;

    for (const inventory of this.inventoriesService.inventories()) {
      for (const line of inventory.lines) {
        lines += 1;
        variance += line.varianceQuantity;
      }
    }

    return {
      sessions: this.inventoriesService.inventories().length,
      lines,
      variance,
    };
  });

  readonly hasFilters = computed(
    () => this.search().trim().length > 0 || this.statusFilter() !== "all",
  );

  private lastEnterpriseId = this.workspace.activeEnterpriseId();

  constructor() {
    effect(() => {
      const enterpriseId = this.workspace.activeEnterpriseId();
      const stores = this.workspace.stores();
      const currentStoreId = this.storeId();

      if (enterpriseId !== this.lastEnterpriseId) {
        this.lastEnterpriseId = enterpriseId;
        this.selectedId.set(null);
        this.clearFilters();
        const firstStoreId = stores[0]?.id ?? "";
        this.storeId.set(firstStoreId);
        void this.inventoriesService.load(firstStoreId);
        return;
      }

      if (!currentStoreId && stores.length > 0) {
        const firstStoreId = stores[0]?.id ?? "";
        this.storeId.set(firstStoreId);
        void this.inventoriesService.load(firstStoreId);
        return;
      }

      void this.inventoriesService.load(currentStoreId);
    });
  }

  onStoreChange(event: Event): void {
    this.storeId.set((event.target as HTMLSelectElement).value);
    this.selectedId.set(null);
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  onStatusChange(event: Event): void {
    this.statusFilter.set(
      (event.target as HTMLSelectElement).value as InventoryFilter,
    );
  }

  clearFilters(): void {
    this.search.set("");
    this.statusFilter.set("all");
  }

  toggleSelected(inventoryId: string): void {
    this.selectedId.update((current) =>
      current === inventoryId ? null : inventoryId,
    );
  }

  closeDetail(): void {
    this.selectedId.set(null);
  }

  inventoryVariance(inventory: Inventory): number {
    return inventory.lines.reduce(
      (total, line) => total + line.varianceQuantity,
      0,
    );
  }

  varianceLabel(value: number): string {
    if (value > 0) {
      return `+${formatNumber(value)}`;
    }
    if (value < 0) {
      return `−${formatNumber(Math.abs(value))}`;
    }
    return formatNumber(0);
  }

  varianceTone(value: number): "success" | "danger" | "neutral" {
    if (value > 0) {
      return "success";
    }
    if (value < 0) {
      return "danger";
    }
    return "neutral";
  }

  openInventoryDialog(inventory?: Inventory): void {
    const storeId = this.storeId();
    if (!storeId) {
      this.snackBar.open("Choisissez un magasin avant de démarrer un inventaire.", "Fermer", {
        duration: 4000,
      });
      return;
    }

    const ref = this.dialog.open(InventoryDialog, {
      panelClass: "kora-dialog-panel",
      width: "min(38rem, calc(100vw - 2rem))",
      data: { storeId, inventory },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.snackBar.open(
          inventory ? "Inventaire mis à jour." : "Inventaire créé.",
          "Fermer",
          { duration: 3000 },
        );
      }
    });
  }

  async runAction(
    inventory: Inventory,
    action: InventoryAction,
  ): Promise<void> {
    if (this.busyId()) {
      return;
    }

    const storeId = this.storeId();
    if (!storeId) {
      return;
    }

    this.busyId.set(inventory.id);
    try {
      await this.inventoriesService.action(storeId, inventory.id, action);
      const message =
        action === "start"
          ? "Inventaire démarré."
          : action === "complete"
            ? "Inventaire terminé et écart enregistré."
            : "Inventaire annulé.";
      this.snackBar.open(message, "Fermer", { duration: 3000 });
    } catch (error) {
      this.snackBar.open(
        toApiFailure(error, "Impossible de mettre à jour cet inventaire.").message,
        "Fermer",
        { duration: 4000 },
      );
    } finally {
      this.busyId.set(null);
    }
  }
}
