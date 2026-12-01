import { Component, computed, inject, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import {
  MOVEMENT_META,
  type MovementDirection,
} from "../../../core/models/inventory.models";
import { WorkspaceService } from "../../../core/services/workspace.service";
import { toApiFailure } from "../../../core/utils/api-error";
import { formatQuantity } from "../../../core/utils/inventory-format";

export interface MovementDialogData {
  readonly enterpriseId?: string;
  readonly storeId?: string;
  readonly stockId?: string;
  readonly type?: MovementDirection;
}

@Component({
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  selector: "app-movement-dialog",
  styleUrl: "./movement-dialog.scss",
  templateUrl: "./movement-dialog.html",
})
export class MovementDialog {
  readonly workspace = inject(WorkspaceService);
  private readonly dialogRef =
    inject<MatDialogRef<MovementDialog, boolean>>(MatDialogRef);
  private readonly data = inject<MovementDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });

  readonly meta = MOVEMENT_META;
  readonly directions: readonly MovementDirection[] = ["IN", "OUT"];

  private readonly enterpriseId =
    this.data?.enterpriseId ?? this.workspace.activeEnterpriseId() ?? "";

  readonly direction = signal<MovementDirection>(this.data?.type ?? "IN");
  readonly storeId = signal(
    this.data?.storeId ??
      (this.data?.stockId
        ? this.workspace.stockById(this.data.stockId)?.storeId
        : undefined) ??
      this.workspace.stores()[0]?.id ??
      "",
  );
  readonly stockId = signal(
    this.data?.stockId ??
      this.workspace.stockForStore(this.storeId())[0]?.id ??
      "",
  );
  readonly quantityText = signal("1");
  readonly occurredAt = signal("");

  readonly submitted = signal(false);
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);

  readonly storeStocks = computed(() =>
    this.storeId() ? this.workspace.stockForStore(this.storeId()) : [],
  );

  readonly selectedStock = computed(
    () => this.storeStocks().find((item) => item.id === this.stockId()) ?? null,
  );

  readonly storeError = computed(() =>
    this.submitted() && !this.storeId() ? "Choisissez un magasin." : null,
  );

  readonly stockError = computed(() =>
    this.submitted() && !this.stockId()
      ? "Choisissez une variante en stock."
      : null,
  );

  readonly quantityError = computed(() => {
    if (!this.submitted()) {
      return null;
    }
    const qty = Number(this.quantityText());
    if (this.quantityText().trim() === "" || Number.isNaN(qty) || qty < 0.001) {
      return "Saisissez une quantité d’au moins 0,001.";
    }
    const stock = this.selectedStock();
    if (this.direction() === "OUT" && stock && qty > stock.quantity) {
      return `Le stock disponible est de ${formatQuantity(stock.quantity, stock.unit)}.`;
    }
    return null;
  });

  readonly availableHint = computed(() => {
    const stock = this.selectedStock();
    if (!stock) {
      return "Sélectionnez un magasin et une ligne de stock pour voir la quantité disponible.";
    }
    return `Stock disponible : ${formatQuantity(stock.quantity, stock.unit)} (${stock.sku})`;
  });

  setDirection(next: MovementDirection): void {
    this.direction.set(next);
  }

  onStoreChange(event: Event): void {
    const nextStore = (event.target as HTMLSelectElement).value;
    this.storeId.set(nextStore);
    this.stockId.set(this.workspace.stockForStore(nextStore)[0]?.id ?? "");
  }

  onStockChange(event: Event): void {
    this.stockId.set((event.target as HTMLSelectElement).value);
  }

  onQuantityInput(event: Event): void {
    this.quantityText.set((event.target as HTMLInputElement).value);
  }

  onOccurredAtInput(event: Event): void {
    this.occurredAt.set((event.target as HTMLInputElement).value);
  }

  onCancel(): void {
    this.dialogRef.close(false);
  }

  async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    this.submitted.set(true);
    this.formError.set(null);

    const store = this.storeId();
    const stock = this.selectedStock();
    const qty = Number(this.quantityText());

    if (
      !this.enterpriseId ||
      !store ||
      !stock ||
      Number.isNaN(qty) ||
      qty < 0.001 ||
      (this.direction() === "OUT" && qty > stock.quantity)
    ) {
      return;
    }

    const occurredValue = this.occurredAt().trim();
    const payload = occurredValue
      ? {
          type: this.direction(),
          quantity: qty,
          occurredAt: new Date(occurredValue).toISOString(),
        }
      : {
          type: this.direction(),
          quantity: qty,
        };

    this.saving.set(true);
    try {
      await this.workspace.recordMovement(
        this.enterpriseId,
        store,
        stock.id,
        payload,
      );
      this.dialogRef.close(true);
    } catch (error) {
      this.formError.set(
        toApiFailure(error, "Nous n’avons pas pu enregistrer ce mouvement.")
          .message,
      );
    } finally {
      this.saving.set(false);
    }
  }
}
