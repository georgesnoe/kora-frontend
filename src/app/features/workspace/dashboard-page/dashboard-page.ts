import { DatePipe } from "@angular/common";
import { Component, computed, inject } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatDialog } from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import { MatSnackBar, MatSnackBarModule } from "@angular/material/snack-bar";
import { RouterLink } from "@angular/router";
import {
  MOVEMENT_META,
  type StockLevel,
} from "../../../core/models/inventory.models";
import { AuthService } from "../../../core/services/auth.service";
import { WorkspaceService } from "../../../core/services/workspace.service";
import {
  formatMovementQuantity,
  formatNumber,
  movementTone,
  percentage,
  relativeTime,
  unitShort,
} from "../../../core/utils/inventory-format";
import { StatCard } from "../../../shared/stat-card/stat-card";
import { WorkspaceEmptyState } from "../../../shared/workspace-empty-state/workspace-empty-state";
import { ProductDialog } from "../dialogs/product-dialog";
import { StockDialog } from "../dialogs/stock-dialog";
import {
  MovementDialog,
  type MovementDialogData,
} from "../movements-page/movement-dialog";

@Component({
  imports: [
    DatePipe,
    MatButtonModule,
    MatIconModule,
    MatSnackBarModule,
    RouterLink,
    StatCard,
    WorkspaceEmptyState,
  ],
  selector: "app-dashboard-page",
  styleUrl: "./dashboard-page.scss",
  templateUrl: "./dashboard-page.html",
})
export class DashboardPage {
  readonly workspace = inject(WorkspaceService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  readonly meta = MOVEMENT_META;
  readonly user = this.auth.user;
  readonly enterprise = this.workspace.activeEnterprise;
  readonly today = new Date();

  readonly firstName = computed(
    () => this.user()?.name?.trim().split(/\s+/)[0] ?? "there",
  );

  readonly greeting = computed(() => {
    const hour = new Date().getHours();
    if (hour < 12) {
      return "Good morning";
    }
    if (hour < 18) {
      return "Good afternoon";
    }
    return "Good evening";
  });

  readonly unitsLabel = computed(() =>
    formatNumber(this.workspace.unitsOnHand()),
  );

  readonly outOfStockCount = computed(
    () => this.workspace.outOfStockLines().length,
  );

  readonly movementsTodayLabel = computed(() =>
    formatNumber(this.workspace.movementsToday().length),
  );

  readonly storeSummaries = this.workspace.storeSummaries;

  readonly maxStoreUnits = computed(() =>
    Math.max(
      1,
      ...this.workspace.storeSummaries().map((summary) => summary.units),
    ),
  );

  readonly attention = computed(() =>
    this.workspace.outOfStockLines().slice(0, 5),
  );

  readonly recentMovements = computed(() =>
    this.workspace.movementRows().slice(0, 6),
  );

  readonly number = formatNumber;
  readonly unitShort = unitShort;
  readonly movementQty = formatMovementQuantity;
  readonly movementTone = movementTone;
  readonly relative = relativeTime;
  readonly pct = percentage;

  storeName(storeId: string): string {
    const store = this.workspace.storeById(storeId);
    return store ? store.name || store.location : "Store";
  }

  storeShare(units: number): number {
    return percentage(units, this.maxStoreUnits());
  }

  openMovementDialog(data?: MovementDialogData): void {
    const enterpriseId = this.workspace.activeEnterpriseId();
    if (!enterpriseId) {
      return;
    }

    const ref = this.dialog.open(MovementDialog, {
      panelClass: "kora-dialog-panel",
      width: "min(32rem, calc(100vw - 2rem))",
      data: { enterpriseId, ...data },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.snackBar.open("Stock movement recorded.", "Dismiss", {
          duration: 3000,
        });
      }
    });
  }

  restockLine(stock: StockLevel): void {
    this.openMovementDialog({
      storeId: stock.storeId,
      stockId: stock.id,
      type: "IN",
    });
  }

  openAddProduct(): void {
    const enterpriseId = this.workspace.activeEnterpriseId();
    if (!enterpriseId) {
      return;
    }

    const ref = this.dialog.open(ProductDialog, {
      panelClass: "kora-dialog-panel",
      width: "min(32rem, calc(100vw - 2rem))",
      data: { enterpriseId },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.snackBar.open("Product added to catalogue.", "Dismiss", {
          duration: 3000,
        });
      }
    });
  }

  openOpenStock(): void {
    const enterpriseId = this.workspace.activeEnterpriseId();
    if (!enterpriseId) {
      return;
    }

    const ref = this.dialog.open(StockDialog, {
      panelClass: "kora-dialog-panel",
      width: "min(32rem, calc(100vw - 2rem))",
      data: { enterpriseId },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.snackBar.open("Stock line opened.", "Dismiss", {
          duration: 3000,
        });
      }
    });
  }
}
