import { Component, computed, inject, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import {
  UNIT_META,
  UNITS,
  type Product,
  type Unit,
  type Variant,
} from "../../../core/models/inventory.models";
import { WorkspaceService } from "../../../core/services/workspace.service";
import { toApiFailure } from "../../../core/utils/api-error";

export interface VariantDialogData {
  readonly enterpriseId: string;
  readonly product: Product;
  readonly variant?: Variant;
}

@Component({
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  selector: "app-variant-dialog",
  template: `
    <div class="kora-dialog">
      <div class="kora-dialog__head">
        <div>
          <h2>
            {{ isEdit ? "Modifier la variante" : "Ajouter une variante" }}
          </h2>
          <p>{{ data.product.name }} · {{ data.product.categoryName }}</p>
        </div>
        <button
          type="button"
          class="kora-dialog__close"
          aria-label="Fermer la boîte de dialogue"
          (click)="cancel()"
        >
          <span class="material-symbols-outlined" aria-hidden="true"
            >close</span
          >
        </button>
      </div>

      @if (error(); as errorText) {
        <div class="status-banner status-banner--error" role="alert">
          <span class="material-symbols-outlined" aria-hidden="true"
            >error</span
          >
          <span>{{ errorText }}</span>
        </div>
      }

      <form class="kora-dialog__form" (submit)="save($event)" novalidate>
        <label class="kora-label" for="var-dlg-name">
          <span class="kora-label__text">Nom de la variante *</span>
          <input
            id="var-dlg-name"
            class="kora-input"
            type="text"
            [value]="name()"
            (input)="onNameInput($event)"
            placeholder="Bouteille en verre 750 ml"
            maxlength="255"
            [attr.aria-invalid]="nameError() ? 'true' : null"
          />
          @if (nameError(); as message) {
            <span class="field-error" role="alert">
              <span class="material-symbols-outlined" aria-hidden="true"
                >error</span
              >
              <span>{{ message }}</span>
            </span>
          }
        </label>

        <div class="kora-dialog__row-2">
          <label class="kora-label" for="var-dlg-unit">
            <span class="kora-label__text">Unité *</span>
            <select
              id="var-dlg-unit"
              class="kora-select"
              [value]="unit()"
              (change)="onUnitChange($event)"
            >
              @for (item of units; track item) {
                <option [value]="item">
                  {{ unitMeta[item].label }} ({{ unitMeta[item].short }})
                </option>
              }
            </select>
          </label>

          <label class="kora-label" for="var-dlg-sku">
            <span class="kora-label__text">SKU *</span>
            <input
              id="var-dlg-sku"
              class="kora-input"
              type="text"
              [value]="sku()"
              (input)="onSkuInput($event)"
              placeholder="OLV-750-01"
              maxlength="255"
              [attr.aria-invalid]="skuError() ? 'true' : null"
            />
            @if (skuError(); as message) {
              <span class="field-error" role="alert">
                <span class="material-symbols-outlined" aria-hidden="true"
                  >error</span
                >
                <span>{{ message }}</span>
              </span>
            }
          </label>
        </div>

        <div class="kora-dialog__actions">
          <button
            matButton="outlined"
            class="kora-secondary kora-secondary--inline"
            type="button"
            (click)="cancel()"
            [disabled]="saving()"
          >
            Annuler
          </button>
          <button
            matButton="filled"
            class="kora-cta kora-cta--inline"
            type="submit"
            [disabled]="saving()"
          >
            <mat-icon fontSet="material-symbols-outlined">check</mat-icon>
            <span>{{
              saving()
                ? "Enregistrement…"
                : isEdit
                  ? "Enregistrer la variante"
                  : "Créer la variante"
            }}</span>
          </button>
        </div>
      </form>
    </div>
  `,
})
export class VariantDialog {
  private readonly workspace = inject(WorkspaceService);
  private readonly dialogRef =
    inject<MatDialogRef<VariantDialog, boolean>>(MatDialogRef);
  readonly data = inject<VariantDialogData>(MAT_DIALOG_DATA);

  readonly isEdit = Boolean(this.data.variant);
  readonly units = UNITS;
  readonly unitMeta = UNIT_META;

  readonly name = signal(this.data.variant?.name ?? "");
  readonly unit = signal<Unit>(this.data.variant?.unit ?? "PIECE");
  readonly sku = signal(this.data.variant?.sku ?? "");
  readonly submitted = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly fieldErrors = signal<Readonly<Record<string, string>>>({});

  readonly nameError = computed(() => {
    if (this.fieldErrors()["name"]) {
      return this.fieldErrors()["name"];
    }
    if (this.submitted() && this.name().trim().length === 0) {
      return "Saisissez un nom de variante.";
    }
    return null;
  });

  readonly skuError = computed(() => {
    if (this.fieldErrors()["sku"]) {
      return this.fieldErrors()["sku"];
    }
    if (this.submitted() && this.sku().trim().length === 0) {
      return "Saisissez un SKU.";
    }
    return null;
  });

  onNameInput(event: Event): void {
    this.name.set((event.target as HTMLInputElement).value);
  }

  onUnitChange(event: Event): void {
    this.unit.set((event.target as HTMLSelectElement).value as Unit);
  }

  onSkuInput(event: Event): void {
    this.sku.set((event.target as HTMLInputElement).value);
  }

  cancel(): void {
    this.dialogRef.close(false);
  }

  async save(event: Event): Promise<void> {
    event.preventDefault();
    this.submitted.set(true);
    this.error.set(null);
    this.fieldErrors.set({});

    const trimmedName = this.name().trim();
    const trimmedSku = this.sku().trim();
    if (!trimmedName || !trimmedSku) {
      return;
    }

    this.saving.set(true);
    try {
      if (this.data.variant) {
        await this.workspace.updateVariant(
          this.data.enterpriseId,
          this.data.product.id,
          this.data.variant.id,
          {
            name: trimmedName,
            unit: this.unit(),
            sku: trimmedSku,
          },
        );
      } else {
        await this.workspace.createVariant(
          this.data.enterpriseId,
          this.data.product.id,
          {
            name: trimmedName,
            unit: this.unit(),
            sku: trimmedSku,
          },
        );
      }
      this.dialogRef.close(true);
    } catch (error) {
      const failure = toApiFailure(
        error,
        "Nous n’avons pas pu enregistrer cette variante.",
      );
      this.error.set(failure.message);
      this.fieldErrors.set(failure.fieldErrors);
    } finally {
      this.saving.set(false);
    }
  }
}
