import { Component, computed, effect, inject, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatDialog } from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import { MatSnackBar, MatSnackBarModule } from "@angular/material/snack-bar";
import {
  statusMeta,
  type Batch,
  type Packaging,
  type SerialNumber,
} from "../../../core/models/commerce.models";
import type { Variant } from "../../../core/models/inventory.models";
import { VariantTrackingService } from "../../../core/services/variant-tracking.service";
import { WorkspaceService } from "../../../core/services/workspace.service";
import { toApiFailure } from "../../../core/utils/api-error";
import { formatDate, formatNumber } from "../../../core/utils/inventory-format";
import { WorkspaceEmptyState } from "../../../shared/workspace-empty-state/workspace-empty-state";
import { BatchDialog, PackagingDialog, SerialDialog } from "./tracking-dialogs";

type TrackingTab = "batches" | "serials" | "packagings";

function displayDate(value: string | undefined): string {
  if (!value) {
    return "—";
  }
  return formatDate(value.length === 10 ? `${value}T00:00:00` : value);
}

@Component({
  imports: [
    MatButtonModule,
    MatIconModule,
    MatSnackBarModule,
    WorkspaceEmptyState,
  ],
  selector: "app-tracking-page",
  styleUrl: "./tracking-page.scss",
  templateUrl: "./tracking-page.html",
})
export class VariantTrackingPage {
  readonly workspace = inject(WorkspaceService);
  readonly tracking = inject(VariantTrackingService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  readonly tabs: readonly {
    readonly id: TrackingTab;
    readonly label: string;
    readonly icon: string;
  }[] = [
    { id: "batches", label: "Lots", icon: "inventory_2" },
    { id: "serials", label: "Numéros de série", icon: "numbers" },
    { id: "packagings", label: "Conditionnements", icon: "deployed_code" },
  ];

  readonly statusMeta = statusMeta;
  readonly number = formatNumber;
  readonly date = displayDate;

  readonly productId = signal("");
  readonly variantId = signal("");
  readonly activeTab = signal<TrackingTab>("batches");

  readonly effectiveProductId = computed(
    () => this.productId() || this.workspace.products()[0]?.id || "",
  );

  readonly variantsForProduct = computed<readonly Variant[]>(() => {
    const productId = this.effectiveProductId();
    return this.workspace
      .variants()
      .filter((variant) => variant.productId === productId);
  });

  readonly effectiveVariantId = computed(() => {
    const chosen = this.variantId();
    const variants = this.variantsForProduct();
    return variants.some((variant) => variant.id === chosen)
      ? chosen
      : (variants[0]?.id ?? "");
  });

  readonly selectedVariant = computed<Variant | null>(
    () =>
      this.workspace
        .variants()
        .find((variant) => variant.id === this.effectiveVariantId()) ?? null,
  );

  readonly totalCount = computed(
    () =>
      this.tracking.batches().length +
      this.tracking.serialNumbers().length +
      this.tracking.packagings().length,
  );

  private lastEnterpriseId = this.workspace.activeEnterpriseId();

  constructor() {
    effect(() => {
      const enterpriseId = this.workspace.activeEnterpriseId();
      const productId = this.effectiveProductId();
      const variantId = this.effectiveVariantId();
      if (enterpriseId && productId && variantId) {
        void this.tracking.load({ productId, variantId });
      } else {
        this.tracking.clear();
      }
    });

    effect(() => {
      const next = this.workspace.activeEnterpriseId();
      if (next !== this.lastEnterpriseId) {
        this.lastEnterpriseId = next;
        this.productId.set("");
        this.variantId.set("");
        this.activeTab.set("batches");
      }
    });
  }

  onProductChange(event: Event): void {
    this.productId.set((event.target as HTMLSelectElement).value);
    this.variantId.set("");
  }

  onVariantChange(event: Event): void {
    this.variantId.set((event.target as HTMLSelectElement).value);
  }

  setTab(tab: TrackingTab): void {
    this.activeTab.set(tab);
  }

  private context(): { productId: string; variantId: string } | null {
    const productId = this.effectiveProductId();
    const variantId = this.effectiveVariantId();
    return productId && variantId ? { productId, variantId } : null;
  }

  openBatchDialog(batch?: Batch): void {
    const context = this.context();
    if (!context) {
      return;
    }

    const ref = this.dialog.open(BatchDialog, {
      panelClass: "kora-dialog-panel",
      width: "min(34rem, calc(100vw - 2rem))",
      data: { ...context, batch },
    });
    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.snackBar.open(
          batch ? "Lot mis à jour." : "Lot ajouté.",
          "Fermer",
          {
            duration: 3000,
          },
        );
      }
    });
  }

  openSerialDialog(serial?: SerialNumber): void {
    const context = this.context();
    if (!context) {
      return;
    }

    const ref = this.dialog.open(SerialDialog, {
      panelClass: "kora-dialog-panel",
      width: "min(34rem, calc(100vw - 2rem))",
      data: { ...context, serial },
    });
    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.snackBar.open(
          serial ? "Numéro de série mis à jour." : "Numéro de série ajouté.",
          "Fermer",
          { duration: 3000 },
        );
      }
    });
  }

  openPackagingDialog(packaging?: Packaging): void {
    const context = this.context();
    if (!context) {
      return;
    }

    const ref = this.dialog.open(PackagingDialog, {
      panelClass: "kora-dialog-panel",
      width: "min(34rem, calc(100vw - 2rem))",
      data: { ...context, packaging },
    });
    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.snackBar.open(
          packaging ? "Conditionnement mis à jour." : "Conditionnement ajouté.",
          "Fermer",
          { duration: 3000 },
        );
      }
    });
  }

  async deleteBatch(batch: Batch): Promise<void> {
    try {
      await this.tracking.deleteBatch(batch.id);
      this.snackBar.open("Lot supprimé.", "Fermer", { duration: 3000 });
    } catch (error) {
      this.snackBar.open(
        toApiFailure(error, "Impossible de supprimer ce lot.").message,
        "Fermer",
        { duration: 5000 },
      );
    }
  }

  async deleteSerial(serial: SerialNumber): Promise<void> {
    try {
      await this.tracking.deleteSerial(serial.id);
      this.snackBar.open("Numéro de série supprimé.", "Fermer", {
        duration: 3000,
      });
    } catch (error) {
      this.snackBar.open(
        toApiFailure(error, "Impossible de supprimer ce numéro de série.").message,
        "Fermer",
        { duration: 5000 },
      );
    }
  }

  async deletePackaging(packaging: Packaging): Promise<void> {
    try {
      await this.tracking.deletePackaging(packaging.id);
      this.snackBar.open("Conditionnement supprimé.", "Fermer", { duration: 3000 });
    } catch (error) {
      this.snackBar.open(
        toApiFailure(error, "Impossible de supprimer ce conditionnement.").message,
        "Fermer",
        { duration: 5000 },
      );
    }
  }
}
