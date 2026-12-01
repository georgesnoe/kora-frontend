import { Component, computed, inject, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatDialog } from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import { MatSnackBar, MatSnackBarModule } from "@angular/material/snack-bar";
import { RouterLink } from "@angular/router";
import type { StockLevel, Store } from "../../../core/models/inventory.models";
import { WorkspaceService } from "../../../core/services/workspace.service";
import { toApiFailure } from "../../../core/utils/api-error";
import {
  formatNumber,
  formatQuantity,
  percentage,
  unitShort,
} from "../../../core/utils/inventory-format";
import { WorkspaceEmptyState } from "../../../shared/workspace-empty-state/workspace-empty-state";
import { StockDialog } from "../dialogs/stock-dialog";
import { StoreDialog } from "../dialogs/store-dialog";
import { MovementDialog } from "../movements-page/movement-dialog";

@Component({
  imports: [
    MatButtonModule,
    MatIconModule,
    MatSnackBarModule,
    RouterLink,
    WorkspaceEmptyState,
  ],
  selector: "app-stores-page",
  styleUrl: "./stores-page.scss",
  templateUrl: "./stores-page.html",
})
export class StoresPage {
  readonly workspace = inject(WorkspaceService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  readonly summaries = this.workspace.storeSummaries;
  readonly confirmingDeleteId = signal<string | null>(null);
  readonly deletingId = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);

  readonly totals = computed(() => {
    const rows = this.workspace.storeSummaries();
    return {
      stores: rows.length,
      units: rows.reduce((total, row) => total + row.units, 0),
      stockLines: rows.reduce((total, row) => total + row.stockLines, 0),
      emptyLines: rows.reduce((total, row) => total + row.emptyLines, 0),
    };
  });

  readonly maxUnits = computed(() =>
    Math.max(1, ...this.summaries().map((row) => row.units)),
  );

  readonly number = formatNumber;
  readonly quantity = formatQuantity;
  readonly unitShort = unitShort;

  share(units: number): number {
    return percentage(units, this.maxUnits());
  }

  stocksInStore(storeId: string): readonly StockLevel[] {
    return this.workspace.stockForStore(storeId);
  }

  openCreateStore(): void {
    const enterpriseId = this.workspace.activeEnterpriseId();
    if (!enterpriseId) {
      return;
    }

    const ref = this.dialog.open(StoreDialog, {
      panelClass: "kora-dialog-panel",
      width: "min(32rem, calc(100vw - 2rem))",
      data: { enterpriseId },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.snackBar.open("Magasin ajouté.", "Fermer", { duration: 3000 });
      }
    });
  }

  openEditStore(store: Store): void {
    const enterpriseId = this.workspace.activeEnterpriseId();
    if (!enterpriseId) {
      return;
    }

    const ref = this.dialog.open(StoreDialog, {
      panelClass: "kora-dialog-panel",
      width: "min(32rem, calc(100vw - 2rem))",
      data: { enterpriseId, store },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.snackBar.open("Magasin mis à jour.", "Fermer", { duration: 3000 });
      }
    });
  }

  openStockForStore(storeId?: string): void {
    const enterpriseId = this.workspace.activeEnterpriseId();
    if (!enterpriseId) {
      return;
    }

    const ref = this.dialog.open(StockDialog, {
      panelClass: "kora-dialog-panel",
      width: "min(32rem, calc(100vw - 2rem))",
      data: { enterpriseId, storeId },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.snackBar.open("Ligne de stock ouverte.", "Fermer", {
          duration: 3000,
        });
      }
    });
  }

  openMovementForStore(
    storeId?: string,
    stockId?: string,
    type: "IN" | "OUT" = "IN",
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

  requestDelete(storeId: string): void {
    this.actionError.set(null);
    this.confirmingDeleteId.set(storeId);
  }

  cancelDelete(): void {
    this.confirmingDeleteId.set(null);
  }

  async confirmDelete(store: Store): Promise<void> {
    const enterpriseId = this.workspace.activeEnterpriseId();
    if (!enterpriseId || this.deletingId()) {
      return;
    }

    this.deletingId.set(store.id);
    this.actionError.set(null);
    try {
      await this.workspace.deleteStore(enterpriseId, store.id);
      this.confirmingDeleteId.set(null);
      this.snackBar.open(
        `${store.name || store.location} supprimé.`,
        "Fermer",
        { duration: 3000 },
      );
    } catch (error) {
      this.actionError.set(
        toApiFailure(error, "Nous n’avons pas pu supprimer ce magasin.")
          .message,
      );
    } finally {
      this.deletingId.set(null);
    }
  }
}
