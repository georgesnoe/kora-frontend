import {
  afterNextRender,
  Component,
  computed,
  effect,
  inject,
  signal,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatDialog } from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import { MatSnackBar, MatSnackBarModule } from "@angular/material/snack-bar";
import { ActivatedRoute, Router } from "@angular/router";
import {
  MOVEMENT_META,
  type MovementDirection,
  type MovementRow,
} from "../../../core/models/inventory.models";
import { WorkspaceService } from "../../../core/services/workspace.service";
import {
  dayLabel,
  formatDateTime,
  formatMovementQuantity,
  formatNumber,
  movementTone,
  relativeTime,
  unitShort,
} from "../../../core/utils/inventory-format";
import { WorkspaceEmptyState } from "../../../shared/workspace-empty-state/workspace-empty-state";
import { MovementDialog } from "./movement-dialog";

@Component({
  imports: [
    MatButtonModule,
    MatIconModule,
    MatSnackBarModule,
    WorkspaceEmptyState,
  ],
  selector: "app-movements-page",
  styleUrl: "./movements-page.scss",
  templateUrl: "./movements-page.html",
})
export class MovementsPage {
  readonly workspace = inject(WorkspaceService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly meta = MOVEMENT_META;
  readonly directions: readonly MovementDirection[] = ["IN", "OUT"];
  readonly number = formatNumber;
  readonly quantity = formatMovementQuantity;
  readonly tone = movementTone;
  readonly relative = relativeTime;
  readonly dateTime = formatDateTime;
  readonly unitShort = unitShort;

  readonly search = signal("");
  readonly directionFilter = signal<MovementDirection | "all">("all");
  readonly storeFilter = signal(
    this.route.snapshot.queryParamMap.get("store") ?? "all",
  );

  private lastEnterpriseId = this.workspace.activeEnterpriseId();

  readonly filtered = computed<readonly MovementRow[]>(() => {
    const term = this.search().trim().toLowerCase();
    const direction = this.directionFilter();
    const store = this.storeFilter();

    return this.workspace.movementRows().filter((row) => {
      if (direction !== "all" && row.movement.type !== direction) {
        return false;
      }
      if (store !== "all" && row.store.id !== store) {
        return false;
      }
      if (!term) {
        return true;
      }

      const haystack = [
        row.stock.productName,
        row.stock.variantName,
        row.stock.sku,
        row.stock.categoryName,
        row.store.name ?? "",
        row.store.location,
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(term);
    });
  });

  readonly groups = computed(() => {
    const grouped = new Map<string, MovementRow[]>();
    for (const row of this.filtered()) {
      const label = dayLabel(row.movement.occurredAt);
      const bucket = grouped.get(label);
      if (bucket) {
        bucket.push(row);
      } else {
        grouped.set(label, [row]);
      }
    }
    return [...grouped.entries()].map(([label, rows]) => ({
      label,
      rows,
    }));
  });

  readonly totals = computed(() => {
    let entries = 0;
    let exits = 0;
    for (const row of this.filtered()) {
      if (row.movement.type === "IN") {
        entries += row.movement.quantity;
      } else {
        exits += row.movement.quantity;
      }
    }
    return { entries, exits };
  });

  readonly hasFilters = computed(
    () =>
      this.search().trim().length > 0 ||
      this.directionFilter() !== "all" ||
      this.storeFilter() !== "all",
  );

  constructor() {
    effect(() => {
      const next = this.workspace.activeEnterpriseId();
      if (next !== this.lastEnterpriseId) {
        this.lastEnterpriseId = next;
        this.clearFilters();
      }
    });

    afterNextRender(() => {
      if (
        this.route.snapshot.queryParamMap.get("new") === "1" &&
        this.workspace.stocks().length > 0
      ) {
        this.openRecordDialog();
        void this.router.navigate([], {
          queryParams: { new: null },
          queryParamsHandling: "merge",
          replaceUrl: true,
        });
      }
    });
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  onDirectionChange(event: Event): void {
    this.directionFilter.set(
      (event.target as HTMLSelectElement).value as MovementDirection | "all",
    );
  }

  onStoreChange(event: Event): void {
    this.storeFilter.set((event.target as HTMLSelectElement).value);
  }

  clearFilters(): void {
    this.search.set("");
    this.directionFilter.set("all");
    this.storeFilter.set("all");
  }

  openRecordDialog(): void {
    const enterpriseId = this.workspace.activeEnterpriseId();
    if (!enterpriseId) {
      return;
    }

    const storeId =
      this.storeFilter() !== "all" ? this.storeFilter() : undefined;

    const ref = this.dialog.open(MovementDialog, {
      panelClass: "kora-dialog-panel",
      width: "min(32rem, calc(100vw - 2rem))",
      data: { enterpriseId, storeId },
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
