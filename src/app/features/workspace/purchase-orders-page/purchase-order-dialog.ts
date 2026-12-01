import { Component, computed, effect, inject, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import {
  createDraftLine,
  type CreatePurchaseOrderRequest,
  type DraftLine,
  type OrderLineInput,
  type PurchaseOrder,
  type UpdatePurchaseOrderRequest,
  type VariantOption,
} from "../../../core/models/commerce.models";
import { PurchaseOrdersService } from "../../../core/services/purchase-orders.service";
import { SuppliersService } from "../../../core/services/suppliers.service";
import { WorkspaceService } from "../../../core/services/workspace.service";
import { toApiFailure } from "../../../core/utils/api-error";
import { LineItemsEditor } from "../../../shared/line-items-editor/line-items-editor";

export interface PurchaseOrderDialogData {
  readonly order?: PurchaseOrder;
  readonly storeId?: string;
  readonly variantOptions?: readonly VariantOption[];
}

function toIsoDate(value: string): string | undefined {
  if (!value) {
    return undefined;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

@Component({
  imports: [LineItemsEditor, MatButtonModule, MatDialogModule, MatIconModule],
  selector: "app-purchase-order-dialog",
  styles: `
    .dialog-scroll {
      max-height: min(60vh, 32rem);
      overflow-y: auto;
    }
  `,
  template: `
    <div class="kora-dialog">
      <div class="kora-dialog__head">
        <div>
          <h2>{{ isEdit ? "Modifier le bon de commande" : "Nouveau bon de commande" }}</h2>
          <p>
            {{
              isEdit
                ? "Modifiez la date prévue, les notes ou les lignes de commande."
                : "Choisissez un fournisseur et un magasin, puis ajoutez les articles à commander."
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
        <div class="dialog-scroll">
          <label class="kora-label" for="po-dlg-reference">
            <span class="kora-label__text">Référence *</span>
            <input
              id="po-dlg-reference"
              class="kora-input"
              type="text"
              [value]="reference()"
              (input)="onReferenceInput($event)"
              placeholder="PO-2026-001"
              maxlength="100"
              [disabled]="isEdit"
              [attr.aria-invalid]="referenceError() ? 'true' : null"
              [attr.aria-describedby]="
                referenceError() ? 'po-dlg-reference-err' : null
              "
            />
            @if (referenceError(); as message) {
              <span class="field-error" id="po-dlg-reference-err" role="alert">
                <span class="material-symbols-outlined" aria-hidden="true"
                  >error</span
                >
                <span>{{ message }}</span>
              </span>
            }
          </label>

          <div class="kora-dialog__row-2">
            <label class="kora-label" for="po-dlg-supplier">
              <span class="kora-label__text">Fournisseur *</span>
              <select
                id="po-dlg-supplier"
                class="kora-select"
                [value]="supplierId()"
                (change)="onSupplierChange($event)"
                [disabled]="isEdit"
                [attr.aria-invalid]="supplierError() ? 'true' : null"
                [attr.aria-describedby]="
                  supplierError() ? 'po-dlg-supplier-err' : null
                "
              >
                <option value="">Sélectionnez un fournisseur</option>
                @for (supplier of suppliers.suppliers(); track supplier.id) {
                  <option [value]="supplier.id">{{ supplier.name }}</option>
                }
              </select>
              @if (supplierError(); as message) {
                <span class="field-error" id="po-dlg-supplier-err" role="alert">
                  <span class="material-symbols-outlined" aria-hidden="true"
                    >error</span
                  >
                  <span>{{ message }}</span>
                </span>
              }
            </label>

            <label class="kora-label" for="po-dlg-store">
              <span class="kora-label__text">Magasin *</span>
              <select
                id="po-dlg-store"
                class="kora-select"
                [value]="storeId()"
                (change)="onStoreChange($event)"
                [disabled]="isEdit"
                [attr.aria-invalid]="storeError() ? 'true' : null"
                [attr.aria-describedby]="
                  storeError() ? 'po-dlg-store-err' : null
                "
              >
                <option value="">Sélectionnez un magasin</option>
                @for (store of workspace.stores(); track store.id) {
                  <option [value]="store.id">
                    {{ store.name || store.location }}
                  </option>
                }
              </select>
              @if (storeError(); as message) {
                <span class="field-error" id="po-dlg-store-err" role="alert">
                  <span class="material-symbols-outlined" aria-hidden="true"
                    >error</span
                  >
                  <span>{{ message }}</span>
                </span>
              }
            </label>
          </div>

          <label class="kora-label" for="po-dlg-expected">
            <span class="kora-label__text">Date prévue (facultative)</span>
            <input
              id="po-dlg-expected"
              class="kora-input"
              type="date"
              [value]="expectedDate()"
              (input)="onExpectedDateInput($event)"
            />
          </label>

          <label class="kora-label" for="po-dlg-notes">
            <span class="kora-label__text">Notes</span>
            <textarea
              id="po-dlg-notes"
              class="kora-textarea"
              rows="3"
              [value]="notes()"
              (input)="onNotesInput($event)"
              placeholder="Instructions de livraison ou conditions"
              maxlength="2000"
            ></textarea>
          </label>

          <div class="kora-label">
            <span class="kora-label__text">Lignes de commande *</span>
            <app-line-items-editor
              mode="cost"
              [variants]="variantOptions()"
              [(lines)]="lines"
            />
            @if (linesError(); as message) {
              <span class="field-error" id="po-dlg-lines-err" role="alert">
                <span class="material-symbols-outlined" aria-hidden="true"
                  >error</span
                >
                <span>{{ message }}</span>
              </span>
            }
          </div>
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
              saving() ? "Enregistrement…" : isEdit ? "Enregistrer la commande" : "Créer la commande"
            }}</span>
          </button>
        </div>
      </form>
    </div>
  `,
})
export class PurchaseOrderDialog {
  readonly workspace = inject(WorkspaceService);
  readonly suppliers = inject(SuppliersService);
  private readonly service = inject(PurchaseOrdersService);
  private readonly dialogRef =
    inject<MatDialogRef<PurchaseOrderDialog, boolean>>(MatDialogRef);
  private readonly data = inject<PurchaseOrderDialogData>(MAT_DIALOG_DATA);

  readonly isEdit = Boolean(this.data.order);

  readonly reference = signal(this.data.order?.reference ?? "");
  readonly supplierId = signal(
    this.data.order?.supplierId ?? this.suppliers.suppliers()[0]?.id ?? "",
  );
  readonly storeId = signal(
    this.data.order?.storeId ??
      this.data.storeId ??
      this.workspace.stores()[0]?.id ??
      "",
  );
  readonly expectedDate = signal(
    this.data.order?.expectedDate?.slice(0, 10) ?? "",
  );
  readonly notes = signal(this.data.order?.notes ?? "");
  readonly lines = signal<readonly DraftLine[]>(
    this.data.order
      ? this.data.order.lines.map((line) =>
          createDraftLine({
            variantId: line.variantId,
            quantity: String(line.quantity),
            value: String(line.unitCost),
            discount: "0",
            notes: line.notes ?? "",
          }),
        )
      : [createDraftLine()],
  );

  readonly submitted = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly fieldErrors = signal<Readonly<Record<string, string>>>({});

  readonly variantOptions = computed<readonly VariantOption[]>(() => {
    const provided = this.data.variantOptions;
    if (provided) {
      return provided;
    }

    const productNames = new Map<string, string>();
    for (const product of this.workspace.products()) {
      productNames.set(product.id, product.name);
    }
    return this.workspace.variants().map((variant) => ({
      id: variant.id,
      label: `${productNames.get(variant.productId) ?? "Product"} · ${variant.name}`,
      sku: variant.sku,
      unit: variant.unit,
    }));
  });

  readonly referenceError = computed(() => {
    const apiError = this.fieldErrors()["reference"];
    if (apiError) {
      return apiError;
    }
    if (this.submitted() && !this.isEdit && !this.reference().trim()) {
      return "Saisissez une référence de commande.";
    }
    return null;
  });

  readonly supplierError = computed(() => {
    const apiError = this.fieldErrors()["supplierId"];
    if (apiError) {
      return apiError;
    }
    if (this.submitted() && !this.isEdit && !this.supplierId()) {
      return "Choisissez un fournisseur.";
    }
    return null;
  });

  readonly storeError = computed(() => {
    const apiError = this.fieldErrors()["storeId"];
    if (apiError) {
      return apiError;
    }
    if (this.submitted() && !this.isEdit && !this.storeId()) {
      return "Choisissez un magasin.";
    }
    return null;
  });

  readonly linesError = computed(() => {
    const apiError = this.fieldErrors()["lines"];
    if (apiError) {
      return apiError;
    }
    if (!this.submitted()) {
      return null;
    }

    const lines = this.lines();
    if (lines.length === 0) {
      return "Ajoutez au moins une ligne de commande.";
    }

    const invalid = lines.some((line) => {
      const quantity = Number(line.quantity);
      const unitCost = Number(line.value);
      return (
        !line.variantId ||
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        !Number.isFinite(unitCost) ||
        unitCost < 0
      );
    });

    return invalid
      ? "Chaque ligne doit comporter une variante, une quantité supérieure à 0 et un coût unitaire non négatif."
      : null;
  });

  constructor() {
    effect(() => {
      const suppliers = this.suppliers.suppliers();
      const current = this.supplierId();
      if (
        suppliers.length > 0 &&
        !suppliers.some((item) => item.id === current)
      ) {
        this.supplierId.set(suppliers[0]?.id ?? "");
      }
    });
  }

  onReferenceInput(event: Event): void {
    this.reference.set((event.target as HTMLInputElement).value);
  }

  onSupplierChange(event: Event): void {
    this.supplierId.set((event.target as HTMLSelectElement).value);
  }

  onStoreChange(event: Event): void {
    this.storeId.set((event.target as HTMLSelectElement).value);
  }

  onExpectedDateInput(event: Event): void {
    this.expectedDate.set((event.target as HTMLInputElement).value);
  }

  onNotesInput(event: Event): void {
    this.notes.set((event.target as HTMLTextAreaElement).value);
  }

  cancel(): void {
    this.dialogRef.close(false);
  }

  private orderLines(): readonly OrderLineInput[] {
    return this.lines().map((line) => {
      const notes = line.notes.trim();
      return {
        variantId: line.variantId,
        quantity: Number(line.quantity),
        unitCost: Number(line.value),
        ...(notes ? { notes } : {}),
      };
    });
  }

  async save(event: Event): Promise<void> {
    event.preventDefault();
    this.submitted.set(true);
    this.error.set(null);
    this.fieldErrors.set({});

    if (
      (!this.isEdit &&
        (!this.reference().trim() || !this.supplierId() || !this.storeId())) ||
      this.linesError()
    ) {
      return;
    }

    const expectedDate = toIsoDate(this.expectedDate());
    const notes = this.notes().trim();

    this.saving.set(true);
    try {
      if (this.data.order) {
        const input: UpdatePurchaseOrderRequest = {
          expectedDate,
          notes: notes || undefined,
          lines: this.orderLines(),
        };
        await this.service.update(this.data.order.id, input);
      } else {
        const input: CreatePurchaseOrderRequest = {
          reference: this.reference().trim(),
          supplierId: this.supplierId(),
          storeId: this.storeId(),
          expectedDate,
          notes: notes || undefined,
          lines: this.orderLines(),
        };
        await this.service.create(input);
      }
      this.dialogRef.close(true);
    } catch (error) {
      const failure = toApiFailure(error, "Impossible d'enregistrer cette commande.");
      this.error.set(failure.message);
      this.fieldErrors.set(failure.fieldErrors);
    } finally {
      this.saving.set(false);
    }
  }
}
