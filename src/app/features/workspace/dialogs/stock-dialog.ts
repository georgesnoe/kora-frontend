import { Component, computed, inject, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import { UNIT_META } from "../../../core/models/inventory.models";
import { WorkspaceService } from "../../../core/services/workspace.service";
import { toApiFailure } from "../../../core/utils/api-error";

export interface StockDialogData {
  readonly enterpriseId: string;
  readonly storeId?: string;
  readonly variantId?: string;
}

@Component({
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  selector: "app-stock-dialog",
  template: `
    <div class="kora-dialog">
      <div class="kora-dialog__head">
        <div>
          <h2>Ouvrir une ligne de stock</h2>
          <p>
            Commencez à suivre une variante dans un magasin avec une quantité
            initiale facultative.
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
        <label class="kora-label" for="stock-dlg-store">
          <span class="kora-label__text">Magasin *</span>
          <select
            id="stock-dlg-store"
            class="kora-select"
            [value]="storeId()"
            (change)="onStoreChange($event)"
            [attr.aria-invalid]="storeError() ? 'true' : null"
          >
            <option value="">Sélectionnez un magasin</option>
            @for (store of workspace.stores(); track store.id) {
              <option [value]="store.id">
                {{ store.name || store.location }} ({{ store.location }})
              </option>
            }
          </select>
          @if (storeError(); as message) {
            <span class="field-error" role="alert">
              <span class="material-symbols-outlined" aria-hidden="true"
                >error</span
              >
              <span>{{ message }}</span>
            </span>
          }
        </label>

        <label class="kora-label" for="stock-dlg-variant">
          <span class="kora-label__text">Variante *</span>
          <select
            id="stock-dlg-variant"
            class="kora-select"
            [value]="variantId()"
            (change)="onVariantChange($event)"
            [attr.aria-invalid]="variantError() ? 'true' : null"
          >
            <option value="">Sélectionnez une variante sans stock</option>
            @for (option of availableVariants(); track option.id) {
              <option [value]="option.id">
                {{ productName(option.productId) }} · {{ option.name }} ({{
                  option.sku
                }}
                · {{ unitMeta[option.unit].short }})
              </option>
            }
          </select>
          @if (variantError(); as message) {
            <span class="field-error" role="alert">
              <span class="material-symbols-outlined" aria-hidden="true"
                >error</span
              >
              <span>{{ message }}</span>
            </span>
          }
        </label>

        @if (storeId() && availableVariants().length === 0) {
          <div class="status-banner status-banner--info" role="status">
            <span class="material-symbols-outlined" aria-hidden="true"
              >info</span
            >
            <span
              >Toutes les variantes de cette entreprise sont déjà en stock dans
              ce magasin.</span
            >
          </div>
        }

        <label class="kora-label" for="stock-dlg-qty">
          <span class="kora-label__text">Quantité initiale</span>
          <input
            id="stock-dlg-qty"
            class="kora-input"
            type="number"
            min="0"
            step="any"
            inputmode="decimal"
            [value]="initialQuantity()"
            (input)="onQtyInput($event)"
            placeholder="0"
          />
          @if (qtyError(); as message) {
            <span class="field-error" role="alert">
              <span class="material-symbols-outlined" aria-hidden="true"
                >error</span
              >
              <span>{{ message }}</span>
            </span>
          }
        </label>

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
            [disabled]="
              saving() || (!!storeId() && availableVariants().length === 0)
            "
          >
            <mat-icon fontSet="material-symbols-outlined">check</mat-icon>
            <span>{{
              saving() ? "Ouverture…" : "Ouvrir une ligne de stock"
            }}</span>
          </button>
        </div>
      </form>
    </div>
  `,
})
export class StockDialog {
  readonly workspace = inject(WorkspaceService);
  private readonly dialogRef =
    inject<MatDialogRef<StockDialog, boolean>>(MatDialogRef);
  private readonly data = inject<StockDialogData>(MAT_DIALOG_DATA);

  readonly unitMeta = UNIT_META;

  readonly storeId = signal(
    this.data.storeId ?? this.workspace.stores()[0]?.id ?? "",
  );
  readonly variantId = signal(this.data.variantId ?? "");
  readonly initialQuantity = signal("0");
  readonly submitted = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly availableVariants = computed(() => {
    const store = this.storeId();
    const list = store
      ? this.workspace.variantsWithoutStockInStore(store)
      : this.workspace.variants();
    return list;
  });

  readonly storeError = computed(() =>
    this.submitted() && !this.storeId() ? "Choisissez un magasin." : null,
  );

  readonly variantError = computed(() =>
    this.submitted() && !this.variantId() ? "Choisissez une variante." : null,
  );

  readonly qtyError = computed(() => {
    const parsed = Number(this.initialQuantity());
    if (
      this.submitted() &&
      (this.initialQuantity().trim() === "" ||
        Number.isNaN(parsed) ||
        parsed < 0)
    ) {
      return "La quantité initiale doit être supérieure ou égale à 0.";
    }
    return null;
  });

  productName(productId: string): string {
    return (
      this.workspace.products().find((p) => p.id === productId)?.name ??
      "Produit"
    );
  }

  onStoreChange(event: Event): void {
    const nextStore = (event.target as HTMLSelectElement).value;
    this.storeId.set(nextStore);
    const stillAvailable = this.workspace
      .variantsWithoutStockInStore(nextStore)
      .some((v) => v.id === this.variantId());
    if (!stillAvailable) {
      this.variantId.set("");
    }
  }

  onVariantChange(event: Event): void {
    this.variantId.set((event.target as HTMLSelectElement).value);
  }

  onQtyInput(event: Event): void {
    this.initialQuantity.set((event.target as HTMLInputElement).value);
  }

  cancel(): void {
    this.dialogRef.close(false);
  }

  async save(event: Event): Promise<void> {
    event.preventDefault();
    this.submitted.set(true);
    this.error.set(null);

    const store = this.storeId();
    const variant = this.variantId();
    const qty = Number(this.initialQuantity());
    if (!store || !variant || Number.isNaN(qty) || qty < 0) {
      return;
    }

    this.saving.set(true);
    try {
      await this.workspace.openStock(this.data.enterpriseId, store, {
        variantId: variant,
        initialQuantity: qty,
      });
      this.dialogRef.close(true);
    } catch (error) {
      this.error.set(
        toApiFailure(error, "Nous n’avons pas pu ouvrir cette ligne de stock.")
          .message,
      );
    } finally {
      this.saving.set(false);
    }
  }
}
