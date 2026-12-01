import { Component, computed, effect, inject, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatDialog } from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import { MatSnackBar, MatSnackBarModule } from "@angular/material/snack-bar";
import {
  statusMeta,
  type Transfer,
  type TransferStatus,
} from "../../../core/models/commerce.models";
import { TransfersService } from "../../../core/services/transfers.service";
import { WorkspaceService } from "../../../core/services/workspace.service";
import { toApiFailure } from "../../../core/utils/api-error";
import {
  formatDate,
  formatDateTime,
  formatNumber,
} from "../../../core/utils/inventory-format";
import { WorkspaceEmptyState } from "../../../shared/workspace-empty-state/workspace-empty-state";
import { TransferDialog } from "./transfer-dialog";

type TransferFilter = TransferStatus | "all";
type TransferAction = "ship" | "complete" | "cancel";

@Component({
  imports: [
    MatButtonModule,
    MatIconModule,
    MatSnackBarModule,
    WorkspaceEmptyState,
  ],
  selector: "app-transfers-page",
  styleUrl: "./transfers-page.scss",
  templateUrl: "./transfers-page.html",
})
export class TransfersPage {
  readonly workspace = inject(WorkspaceService);
  readonly transfersService = inject(TransfersService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  readonly statuses: readonly TransferStatus[] = [
    "DRAFT",
    "IN_TRANSIT",
    "COMPLETED",
    "CANCELLED",
  ];
  readonly meta = statusMeta;
  readonly number = formatNumber;
  readonly dateTime = formatDateTime;
  readonly date = formatDate;

  readonly search = signal("");
  readonly statusFilter = signal<TransferFilter>("all");
  readonly selectedId = signal<string | null>(null);
  readonly busyId = signal<string | null>(null);

  readonly storeNames = computed(() => {
    const names = new Map<string, string>();
    for (const store of this.workspace.stores()) {
      names.set(store.id, store.name?.trim() ? store.name : store.location);
    }
    return names;
  });

  readonly filtered = computed<readonly Transfer[]>(() => {
    const term = this.search().trim().toLowerCase();
    const status = this.statusFilter();
    const names = this.storeNames();

    return this.transfersService.transfers().filter((transfer) => {
      if (status !== "all" && transfer.status !== status) {
        return false;
      }
      if (!term) {
        return true;
      }

      const haystack = [
        transfer.reference,
        transfer.notes ?? "",
        names.get(transfer.sourceStoreId) ?? "",
        names.get(transfer.destinationStoreId) ?? "",
        ...transfer.lines.map((line) => line.sku),
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(term);
    });
  });

  readonly selected = computed<Transfer | null>(() => {
    const id = this.selectedId();
    if (!id) {
      return null;
    }
    return (
      this.transfersService.transfers().find((item) => item.id === id) ?? null
    );
  });

  readonly summary = computed(() => {
    let unitsInTransit = 0;
    let completed = 0;

    for (const transfer of this.transfersService.transfers()) {
      if (transfer.status === "IN_TRANSIT") {
        for (const line of transfer.lines) {
          unitsInTransit += line.quantity;
        }
      } else if (transfer.status === "COMPLETED") {
        completed += 1;
      }
    }

    return {
      count: this.transfersService.transfers().length,
      unitsInTransit,
      completed,
    };
  });

  readonly hasFilters = computed(
    () => this.search().trim().length > 0 || this.statusFilter() !== "all",
  );

  private lastEnterpriseId = this.workspace.activeEnterpriseId();

  constructor() {
    effect(() => {
      const enterpriseId = this.workspace.activeEnterpriseId();
      if (enterpriseId !== this.lastEnterpriseId) {
        this.lastEnterpriseId = enterpriseId;
        this.selectedId.set(null);
        this.clearFilters();
      }
      void this.transfersService.load();
    });
  }

  storeLabel(storeId: string): string {
    return this.storeNames().get(storeId) ?? "Magasin inconnu";
  }

  units(transfer: Transfer): number {
    return transfer.lines.reduce((total, line) => total + line.quantity, 0);
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  onStatusChange(event: Event): void {
    this.statusFilter.set(
      (event.target as HTMLSelectElement).value as TransferFilter,
    );
  }

  clearFilters(): void {
    this.search.set("");
    this.statusFilter.set("all");
  }

  toggleSelected(transferId: string): void {
    this.selectedId.update((current) =>
      current === transferId ? null : transferId,
    );
  }

  closeDetail(): void {
    this.selectedId.set(null);
  }

  openTransferDialog(transfer?: Transfer): void {
    if (this.workspace.stores().length < 2) {
      this.snackBar.open(
        "Créez au moins deux magasins avant de transférer du stock.",
        "Fermer",
        { duration: 4000 },
      );
      return;
    }

    const ref = this.dialog.open(TransferDialog, {
      panelClass: "kora-dialog-panel",
      width: "min(38rem, calc(100vw - 2rem))",
      data: { transfer },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.snackBar.open(
          transfer ? "Transfert mis à jour." : "Transfert créé.",
          "Fermer",
          { duration: 3000 },
        );
      }
    });
  }

  async runAction(transfer: Transfer, action: TransferAction): Promise<void> {
    if (this.busyId()) {
      return;
    }

    this.busyId.set(transfer.id);
    try {
      await this.transfersService.action(transfer.id, action);
      const message =
        action === "ship"
          ? "Transfert expédié."
          : action === "complete"
            ? "Transfert terminé."
            : "Transfert annulé.";
      this.snackBar.open(message, "Fermer", { duration: 3000 });
    } catch (error) {
      this.snackBar.open(
        toApiFailure(error, "Impossible de mettre à jour ce transfert.").message,
        "Fermer",
        { duration: 4000 },
      );
    } finally {
      this.busyId.set(null);
    }
  }
}
