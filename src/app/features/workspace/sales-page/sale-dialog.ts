import { Component, computed, inject, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import {
  createDraftLine,
  type DraftLine,
  type OrderLineInput,
  type Sale,
  type VariantOption,
} from "../../../core/models/commerce.models";
import { SalesService } from "../../../core/services/sales.service";
import { WorkspaceService } from "../../../core/services/workspace.service";
import { toApiFailure } from "../../../core/utils/api-error";
import { LineItemsEditor } from "../../../shared/line-items-editor/line-items-editor";

export interface SaleDialogData {
  readonly storeId: string;
  readonly sale?: Sale;
}

@Component({
  imports: [MatButtonModule, MatDialogModule, MatIconModule, LineItemsEditor],
  selector: "app-sale-dialog",
  template: `
    <div class="kora-dialog">
      <div class="kora-dialog__head">
        <div>
          <h2>{{ isEdit ? "Modifier la vente" : "Nouvelle vente" }}</h2>
          <p>
            {{
              isEdit
                ? "Modifiez les détails de la vente et ses lignes."
                : "Ajoutez des lignes avec une variante, une quantité et un prix unitaire."
            }}
          </p>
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
        @if (isEdit && data.sale) {
          <div class="kora-label">
            <span class="kora-label__text">Reference de vente</span>
            <div class="kora-input" aria-readonly="true">{{ data.sale.reference }}</div>
          </div>
        } @else {
          <p class="kora-lede">Reference et date attribuees automatiquement a la creation.</p>
        }

        <label class="kora-label" for="sale-dlg-customer">
          <span class="kora-label__text">Client</span>
          <input
            id="sale-dlg-customer"
            class="kora-input"
            type="text"
            [value]="customerName()"
            (input)="onCustomerInput($event)"
            placeholder="Nom du client (facultatif)"
            maxlength="255"
          />
        </label>

        <label class="kora-label" for="sale-dlg-notes">
          <span class="kora-label__text">Notes</span>
          <textarea
            id="sale-dlg-notes"
            class="kora-textarea"
            [value]="notes()"
            (input)="onNotesInput($event)"
            placeholder="Notes (facultatif)"
            rows="3"
          ></textarea>
        </label>

        <div
          class="editor-wrapper"
          [attr.aria-invalid]="linesError() ? 'true' : null"
        >
          <p class="kora-lede">Saisissez pour rechercher un article.</p>
          <app-line-items-editor
            mode="price"
            [variants]="variantOptions()"
            [(lines)]="lines"
          />
          @if (linesError(); as message) {
            <span class="field-error" role="alert">
              <span class="material-symbols-outlined" aria-hidden="true"
                >error</span
              >
              <span>{{ message }}</span>
            </span>
          }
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
              saving() ? "Enregistrement…" : isEdit ? "Enregistrer la vente" : "Créer la vente"
            }}</span>
          </button>
        </div>
      </form>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .editor-wrapper {
      display: grid;
      gap: 0.15rem;
    }
  `,
})
export class SaleDialog {
  private readonly workspace = inject(WorkspaceService);
  private readonly salesService = inject(SalesService);
  private readonly dialogRef =
    inject<MatDialogRef<SaleDialog, boolean>>(MatDialogRef);
  readonly data = inject<SaleDialogData>(MAT_DIALOG_DATA);

  readonly isEdit = Boolean(this.data.sale);
  readonly customerName = signal(this.data.sale?.customerName ?? "");
  readonly notes = signal(this.data.sale?.notes ?? "");
  readonly lines = signal<readonly DraftLine[]>(
    this.data.sale && this.data.sale.lines.length > 0
      ? this.data.sale.lines.map((line) =>
          createDraftLine({
            variantId: line.variantId,
            quantity: String(line.quantity),
            value: String(line.unitPrice),
            discount: String(line.discount),
          }),
        )
      : [createDraftLine()],
  );

  readonly submitted = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly fieldErrors = signal<Readonly<Record<string, string>>>({});

  readonly variantOptions = computed<readonly VariantOption[]>(() =>
    this.workspace.variants().map((variant) => ({
      id: variant.id,
      label: variant.name,
      sku: variant.sku,
      unit: variant.unit,
    })),
  );

  readonly linesError = computed(() => {
    if (!this.submitted()) {
      return null;
    }

    const lines = this.lines();
    if (!lines.some((line) => line.variantId)) {
      return "Sélectionnez une variante pour au moins une ligne.";
    }

    for (const line of lines) {
      if (!line.variantId) {
        continue;
      }
      const quantity = Number(line.quantity);
      const unitPrice = Number(line.value);
      const discount = Number(line.discount);

      if (
        line.quantity.trim() === "" ||
        Number.isNaN(quantity) ||
        quantity <= 0
      ) {
        return "La quantité doit être supérieure à zéro.";
      }
      if (
        line.value.trim() === "" ||
        Number.isNaN(unitPrice) ||
        unitPrice < 0
      ) {
        return "Le prix unitaire ne peut pas être négatif.";
      }
      if (
        line.discount.trim() === "" ||
        Number.isNaN(discount) ||
        discount < 0
      ) {
        return "La remise ne peut pas être négative.";
      }
    }
    return null;
  });

  onCustomerInput(event: Event): void {
    this.customerName.set((event.target as HTMLInputElement).value);
  }

  onNotesInput(event: Event): void {
    this.notes.set((event.target as HTMLTextAreaElement).value);
  }

  cancel(): void {
    this.dialogRef.close(false);
  }

  async save(event: Event): Promise<void> {
    event.preventDefault();
    this.submitted.set(true);
    this.error.set(null);
    this.fieldErrors.set({});

    const lines = this.lines().filter((line) => line.variantId);
    if (this.linesError()) {
      return;
    }

    const orderLines: readonly OrderLineInput[] = lines.map((line) => ({
      variantId: line.variantId,
      quantity: Number(line.quantity),
      unitPrice: Number(line.value),
      discount: Number(line.discount),
      ...(line.notes.trim() ? { notes: line.notes.trim() } : {}),
    }));

    const customerName = this.customerName().trim();
    const notes = this.notes().trim();

    this.saving.set(true);
    try {
      if (this.data.sale) {
        await this.salesService.update(this.data.storeId, this.data.sale.id, {
          ...(customerName ? { customerName } : {}),
          ...(notes ? { notes } : {}),
          lines: orderLines,
        });
      } else {
        await this.salesService.create(this.data.storeId, {
          ...(customerName ? { customerName } : {}),
          ...(notes ? { notes } : {}),
          lines: orderLines,
        });
      }
      this.dialogRef.close(true);
    } catch (error) {
      const failure = toApiFailure(error, "Impossible d'enregistrer cette vente.");
      this.error.set(failure.message);
      this.fieldErrors.set(failure.fieldErrors);
    } finally {
      this.saving.set(false);
    }
  }
}
