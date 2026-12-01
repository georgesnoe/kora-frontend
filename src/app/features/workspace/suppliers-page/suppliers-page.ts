import { Component, computed, effect, inject, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatDialog } from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import { MatSnackBar, MatSnackBarModule } from "@angular/material/snack-bar";
import type { Supplier } from "../../../core/models/commerce.models";
import { SuppliersService } from "../../../core/services/suppliers.service";
import { WorkspaceService } from "../../../core/services/workspace.service";
import { toApiFailure } from "../../../core/utils/api-error";
import { WorkspaceEmptyState } from "../../../shared/workspace-empty-state/workspace-empty-state";
import { SupplierDialog, type SupplierDialogData } from "./supplier-dialog";

type ActiveFilter = "all" | "active" | "inactive";

@Component({
  imports: [
    MatButtonModule,
    MatIconModule,
    MatSnackBarModule,
    WorkspaceEmptyState,
  ],
  selector: "app-suppliers-page",
  styleUrl: "./suppliers-page.scss",
  templateUrl: "./suppliers-page.html",
})
export class SuppliersPage {
  readonly workspace = inject(WorkspaceService);
  readonly suppliers = inject(SuppliersService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  readonly search = signal("");
  readonly activeFilter = signal<ActiveFilter>("all");

  readonly filtered = computed<readonly Supplier[]>(() => {
    const term = this.search().trim().toLowerCase();
    const filter = this.activeFilter();

    return this.suppliers.suppliers().filter((supplier) => {
      if (filter === "active" && !supplier.isActive) {
        return false;
      }
      if (filter === "inactive" && supplier.isActive) {
        return false;
      }
      if (!term) {
        return true;
      }

      const haystack = [
        supplier.name,
        supplier.code ?? "",
        supplier.contactName ?? "",
        supplier.email ?? "",
        supplier.phone ?? "",
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(term);
    });
  });

  readonly summary = computed(() => {
    const all = this.suppliers.suppliers();
    return {
      total: all.length,
      active: all.filter((supplier) => supplier.isActive).length,
      inactive: all.filter((supplier) => !supplier.isActive).length,
    };
  });

  readonly hasFilters = computed(
    () => this.search().trim().length > 0 || this.activeFilter() !== "all",
  );

  private lastEnterpriseId = this.workspace.activeEnterpriseId();

  constructor() {
    effect(() => {
      const enterpriseId = this.workspace.activeEnterpriseId();
      const force = enterpriseId !== this.lastEnterpriseId;
      if (force) {
        this.lastEnterpriseId = enterpriseId;
        this.clearFilters();
      }
      void this.suppliers.load(force);
    });
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  onActiveFilterChange(event: Event): void {
    this.activeFilter.set(
      (event.target as HTMLSelectElement).value as ActiveFilter,
    );
  }

  clearFilters(): void {
    this.search.set("");
    this.activeFilter.set("all");
  }

  openSupplierDialog(supplier?: Supplier): void {
    const data: SupplierDialogData = { supplier };
    const ref = this.dialog.open<SupplierDialog, SupplierDialogData, boolean>(
      SupplierDialog,
      {
        panelClass: "kora-dialog-panel",
        width: "min(38rem, calc(100vw - 2rem))",
        data,
      },
    );

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.snackBar.open(
          supplier ? "Fournisseur mis à jour." : "Fournisseur créé.",
          "Fermer",
          { duration: 3000 },
        );
      }
    });
  }

  async removeSupplier(supplier: Supplier): Promise<void> {
    const confirmed = window.confirm(
      `Supprimer le fournisseur ${supplier.name} ? Cette action est irréversible.`,
    );
    if (!confirmed) {
      return;
    }

    try {
      await this.suppliers.remove(supplier.id);
      this.snackBar.open("Fournisseur supprimé.", "Fermer", {
        duration: 3000,
      });
    } catch (error) {
      this.snackBar.open(
        toApiFailure(error, "Impossible de supprimer ce fournisseur.").message,
        "Fermer",
        { duration: 5000 },
      );
    }
  }
}
