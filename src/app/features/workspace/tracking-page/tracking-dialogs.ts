import { Component, computed, inject, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import {
  BATCH_STATUSES,
  SERIAL_STATUSES,
  statusMeta,
  type Batch,
  type BatchStatus,
  type Packaging,
  type SerialNumber,
  type SerialStatus,
} from "../../../core/models/commerce.models";
import { VariantTrackingService } from "../../../core/services/variant-tracking.service";
import { toApiFailure } from "../../../core/utils/api-error";

export interface TrackingDialogData {
  readonly productId: string;
  readonly variantId: string;
}

export interface BatchDialogData extends TrackingDialogData {
  readonly batch?: Batch;
}

export interface SerialDialogData extends TrackingDialogData {
  readonly serial?: SerialNumber;
}

export interface PackagingDialogData extends TrackingDialogData {
  readonly packaging?: Packaging;
}

@Component({
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  selector: "app-batch-dialog",
  template: `
    <div class="kora-dialog">
      <div class="kora-dialog__head">
        <div>
          <h2>{{ isEdit ? "Modifier le lot" : "Ajouter un lot" }}</h2>
          <p>Suivez un lot de cette variante.</p>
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
        <label class="kora-label" for="batch-dlg-number">
          <span class="kora-label__text">Numéro de lot *</span>
          <input
            id="batch-dlg-number"
            class="kora-input"
            type="text"
            [value]="number()"
            (input)="onNumberInput($event)"
            placeholder="LOT-2026-001"
            maxlength="255"
            [attr.aria-invalid]="numberError() ? 'true' : null"
          />
          @if (numberError(); as message) {
            <span class="field-error" role="alert">
              <span class="material-symbols-outlined" aria-hidden="true"
                >error</span
              >
              <span>{{ message }}</span>
            </span>
          }
        </label>

        <div class="kora-dialog__row-2">
          <label class="kora-label" for="batch-dlg-manufactured">
            <span class="kora-label__text">Date de fabrication</span>
            <input
              id="batch-dlg-manufactured"
              class="kora-input"
              type="date"
              [value]="manufacturingDate()"
              (input)="onManufacturingDateInput($event)"
            />
          </label>

          <label class="kora-label" for="batch-dlg-expiry">
            <span class="kora-label__text">Date d'expiration</span>
            <input
              id="batch-dlg-expiry"
              class="kora-input"
              type="date"
              [value]="expiryDate()"
              (input)="onExpiryDateInput($event)"
            />
          </label>
        </div>

        <div class="kora-dialog__row-2">
          <label class="kora-label" for="batch-dlg-quantity">
            <span class="kora-label__text">Quantité</span>
            <input
              id="batch-dlg-quantity"
              class="kora-input"
              type="number"
              min="0"
              step="any"
              inputmode="decimal"
              [value]="quantityText()"
              (input)="onQuantityInput($event)"
              [attr.aria-invalid]="quantityError() ? 'true' : null"
            />
            @if (quantityError(); as message) {
              <span class="field-error" role="alert">
                <span class="material-symbols-outlined" aria-hidden="true"
                  >error</span
                >
                <span>{{ message }}</span>
              </span>
            }
          </label>

          @if (isEdit) {
            <label class="kora-label" for="batch-dlg-status">
              <span class="kora-label__text">Statut</span>
              <select
                id="batch-dlg-status"
                class="kora-select"
                [value]="status()"
                (change)="onStatusChange($event)"
              >
                @for (option of statuses; track option) {
                  <option [value]="option">
                    {{ statusMeta(option).label }}
                  </option>
                }
              </select>
            </label>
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
              saving() ? "Enregistrement…" : isEdit ? "Enregistrer le lot" : "Ajouter un lot"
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
  `,
})
export class BatchDialog {
  private readonly tracking = inject(VariantTrackingService);
  private readonly dialogRef =
    inject<MatDialogRef<BatchDialog, boolean>>(MatDialogRef);
  readonly data = inject<BatchDialogData>(MAT_DIALOG_DATA);

  readonly statuses = BATCH_STATUSES;
  readonly statusMeta = statusMeta;
  readonly isEdit = Boolean(this.data.batch);

  readonly number = signal(this.data.batch?.number ?? "");
  readonly manufacturingDate = signal(this.data.batch?.manufacturingDate ?? "");
  readonly expiryDate = signal(this.data.batch?.expiryDate ?? "");
  readonly quantityText = signal(String(this.data.batch?.quantity ?? 0));
  readonly status = signal<BatchStatus>(this.data.batch?.status ?? "AVAILABLE");

  readonly submitted = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly numberError = computed(() =>
    this.submitted() && this.number().trim().length === 0
      ? "Saisissez un numéro de lot."
      : null,
  );

  readonly quantityError = computed(() => {
    if (!this.submitted()) {
      return null;
    }
    const raw = this.quantityText().trim();
    const quantity = Number(raw);
    return raw === "" || Number.isNaN(quantity) || quantity < 0
      ? "La quantité ne peut pas être négative."
      : null;
  });

  onNumberInput(event: Event): void {
    this.number.set((event.target as HTMLInputElement).value);
  }

  onManufacturingDateInput(event: Event): void {
    this.manufacturingDate.set((event.target as HTMLInputElement).value);
  }

  onExpiryDateInput(event: Event): void {
    this.expiryDate.set((event.target as HTMLInputElement).value);
  }

  onQuantityInput(event: Event): void {
    this.quantityText.set((event.target as HTMLInputElement).value);
  }

  onStatusChange(event: Event): void {
    this.status.set((event.target as HTMLSelectElement).value as BatchStatus);
  }

  cancel(): void {
    this.dialogRef.close(false);
  }

  async save(event: Event): Promise<void> {
    event.preventDefault();
    this.submitted.set(true);
    this.error.set(null);

    const number = this.number().trim();
    const quantity = Number(this.quantityText());
    if (!number || this.quantityError()) {
      return;
    }

    const manufacturingDate = this.manufacturingDate() || undefined;
    const expiryDate = this.expiryDate() || undefined;

    this.saving.set(true);
    try {
      if (this.data.batch) {
        await this.tracking.updateBatch(this.data.batch.id, {
          number,
          ...(manufacturingDate ? { manufacturingDate } : {}),
          ...(expiryDate ? { expiryDate } : {}),
          quantity,
          status: this.status(),
        });
      } else {
        await this.tracking.createBatch({
          number,
          ...(manufacturingDate ? { manufacturingDate } : {}),
          ...(expiryDate ? { expiryDate } : {}),
          quantity,
        });
      }
      this.dialogRef.close(true);
    } catch (error) {
      this.error.set(
        toApiFailure(error, "Impossible d'enregistrer ce lot.").message,
      );
    } finally {
      this.saving.set(false);
    }
  }
}

@Component({
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  selector: "app-serial-dialog",
  template: `
    <div class="kora-dialog">
      <div class="kora-dialog__head">
        <div>
          <h2>{{ isEdit ? "Modifier le numéro de série" : "Ajouter un numéro de série" }}</h2>
          <p>
            {{
              isEdit
                ? "Modifiez le statut ou la note de cette unité."
                : "Enregistrez une unité individuelle avec son numéro de série."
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
        @if (data.serial; as serial) {
          <p class="serial-readonly">
            Numéro de série <strong>{{ serial.number }}</strong>
          </p>
        } @else {
          <label class="kora-label" for="serial-dlg-number">
            <span class="kora-label__text">Numéro de série *</span>
            <input
              id="serial-dlg-number"
              class="kora-input"
              type="text"
              [value]="number()"
              (input)="onNumberInput($event)"
              placeholder="SN-000001"
              maxlength="255"
              [attr.aria-invalid]="numberError() ? 'true' : null"
            />
            @if (numberError(); as message) {
              <span class="field-error" role="alert">
                <span class="material-symbols-outlined" aria-hidden="true"
                  >error</span
                >
                <span>{{ message }}</span>
              </span>
            }
          </label>
        }

        @if (isEdit) {
          <label class="kora-label" for="serial-dlg-status">
            <span class="kora-label__text">Statut</span>
            <select
              id="serial-dlg-status"
              class="kora-select"
              [value]="status()"
              (change)="onStatusChange($event)"
            >
              @for (option of statuses; track option) {
                <option [value]="option">{{ statusMeta(option).label }}</option>
              }
            </select>
          </label>
        }

        <label class="kora-label" for="serial-dlg-note">
          <span class="kora-label__text">Note</span>
          <input
            id="serial-dlg-note"
            class="kora-input"
            type="text"
            [value]="note()"
            (input)="onNoteInput($event)"
            placeholder="Note (facultative)"
            maxlength="500"
          />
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
            [disabled]="saving()"
          >
            <mat-icon fontSet="material-symbols-outlined">check</mat-icon>
            <span>
              {{ saving() ? "Enregistrement…" : isEdit ? "Enregistrer le numéro de série" : "Ajouter un numéro de série" }}
            </span>
          </button>
        </div>
      </form>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .serial-readonly {
      padding: 0.6rem 0.75rem;
      border: 1px solid var(--kora-border);
      border-radius: var(--kora-radius-sm);
      background: var(--kora-surface-subtle);
      color: var(--kora-muted);
      font-size: var(--kora-text-small);
    }

    .serial-readonly strong {
      color: var(--kora-ink);
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class SerialDialog {
  private readonly tracking = inject(VariantTrackingService);
  private readonly dialogRef =
    inject<MatDialogRef<SerialDialog, boolean>>(MatDialogRef);
  readonly data = inject<SerialDialogData>(MAT_DIALOG_DATA);

  readonly statuses = SERIAL_STATUSES;
  readonly statusMeta = statusMeta;
  readonly isEdit = Boolean(this.data.serial);

  readonly number = signal(this.data.serial?.number ?? "");
  readonly status = signal<SerialStatus>(
    this.data.serial?.status ?? "IN_STOCK",
  );
  readonly note = signal(this.data.serial?.note ?? "");

  readonly submitted = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly numberError = computed(() =>
    this.submitted() && !this.isEdit && this.number().trim().length === 0
      ? "Saisissez un numéro de série."
      : null,
  );

  onNumberInput(event: Event): void {
    this.number.set((event.target as HTMLInputElement).value);
  }

  onStatusChange(event: Event): void {
    this.status.set((event.target as HTMLSelectElement).value as SerialStatus);
  }

  onNoteInput(event: Event): void {
    this.note.set((event.target as HTMLInputElement).value);
  }

  cancel(): void {
    this.dialogRef.close(false);
  }

  async save(event: Event): Promise<void> {
    event.preventDefault();
    this.submitted.set(true);
    this.error.set(null);

    const number = this.number().trim();
    const note = this.note().trim();
    if (!this.isEdit && !number) {
      return;
    }

    this.saving.set(true);
    try {
      if (this.data.serial) {
        await this.tracking.updateSerial(this.data.serial.id, {
          status: this.status(),
          ...(note ? { note } : { note: "" }),
        });
      } else {
        await this.tracking.createSerial({
          number,
          ...(note ? { note } : {}),
        });
      }
      this.dialogRef.close(true);
    } catch (error) {
      this.error.set(
        toApiFailure(error, "Impossible d'enregistrer ce numéro de série.").message,
      );
    } finally {
      this.saving.set(false);
    }
  }
}

@Component({
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  selector: "app-packaging-dialog",
  template: `
    <div class="kora-dialog">
      <div class="kora-dialog__head">
        <div>
          <h2>{{ isEdit ? "Modifier le conditionnement" : "Ajouter un conditionnement" }}</h2>
          <p>Définissez combien d'unités de base représente un emballage.</p>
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
        <label class="kora-label" for="packaging-dlg-label">
          <span class="kora-label__text">Libellé *</span>
          <input
            id="packaging-dlg-label"
            class="kora-input"
            type="text"
            [value]="label()"
            (input)="onLabelInput($event)"
            placeholder="Boîte de 12"
            maxlength="255"
            [attr.aria-invalid]="labelError() ? 'true' : null"
          />
          @if (labelError(); as message) {
            <span class="field-error" role="alert">
              <span class="material-symbols-outlined" aria-hidden="true"
                >error</span
              >
              <span>{{ message }}</span>
            </span>
          }
        </label>

        <div class="kora-dialog__row-2">
          <label class="kora-label" for="packaging-dlg-factor">
            <span class="kora-label__text">Facteur de conversion *</span>
            <input
              id="packaging-dlg-factor"
              class="kora-input"
              type="number"
              min="0"
              step="any"
              inputmode="decimal"
              [value]="conversionFactorText()"
              (input)="onConversionFactorInput($event)"
              [attr.aria-invalid]="conversionFactorError() ? 'true' : null"
            />
            @if (conversionFactorError(); as message) {
              <span class="field-error" role="alert">
                <span class="material-symbols-outlined" aria-hidden="true"
                  >error</span
                >
                <span>{{ message }}</span>
              </span>
            }
          </label>

          <label class="kora-label" for="packaging-dlg-barcode">
            <span class="kora-label__text">Code-barres</span>
            <input
              id="packaging-dlg-barcode"
              class="kora-input"
              type="text"
              [value]="barcode()"
              (input)="onBarcodeInput($event)"
              placeholder="Code-barres (facultatif)"
              maxlength="255"
            />
          </label>
        </div>

        <label class="checkbox-label" for="packaging-dlg-default">
          <input
            id="packaging-dlg-default"
            type="checkbox"
            [checked]="isDefault()"
            (change)="onDefaultChange($event)"
          />
          <span>Utiliser ce conditionnement par défaut</span>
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
            [disabled]="saving()"
          >
            <mat-icon fontSet="material-symbols-outlined">check</mat-icon>
            <span>
              {{
                saving()
                  ? "Enregistrement…"
                  : isEdit
                    ? "Enregistrer le conditionnement"
                    : "Ajouter un conditionnement"
              }}
            </span>
          </button>
        </div>
      </form>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .checkbox-label {
      display: inline-flex;
      gap: 0.5rem;
      align-items: center;
      color: var(--kora-ink-soft);
      font-size: var(--kora-text-small);
    }

    .checkbox-label input {
      width: 1rem;
      height: 1rem;
      accent-color: var(--kora-primary);
    }
  `,
})
export class PackagingDialog {
  private readonly tracking = inject(VariantTrackingService);
  private readonly dialogRef =
    inject<MatDialogRef<PackagingDialog, boolean>>(MatDialogRef);
  readonly data = inject<PackagingDialogData>(MAT_DIALOG_DATA);

  readonly isEdit = Boolean(this.data.packaging);

  readonly label = signal(this.data.packaging?.label ?? "");
  readonly conversionFactorText = signal(
    String(this.data.packaging?.conversionFactor ?? 1),
  );
  readonly barcode = signal(this.data.packaging?.barcode ?? "");
  readonly isDefault = signal(this.data.packaging?.isDefault ?? false);

  readonly submitted = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly labelError = computed(() =>
    this.submitted() && this.label().trim().length === 0
      ? "Saisissez un libellé de conditionnement."
      : null,
  );

  readonly conversionFactorError = computed(() => {
    if (!this.submitted()) {
      return null;
    }
    const raw = this.conversionFactorText().trim();
    const factor = Number(raw);
    return raw === "" || Number.isNaN(factor) || factor <= 0
      ? "Le facteur de conversion doit être supérieur à zéro."
      : null;
  });

  onLabelInput(event: Event): void {
    this.label.set((event.target as HTMLInputElement).value);
  }

  onConversionFactorInput(event: Event): void {
    this.conversionFactorText.set((event.target as HTMLInputElement).value);
  }

  onBarcodeInput(event: Event): void {
    this.barcode.set((event.target as HTMLInputElement).value);
  }

  onDefaultChange(event: Event): void {
    this.isDefault.set((event.target as HTMLInputElement).checked);
  }

  cancel(): void {
    this.dialogRef.close(false);
  }

  async save(event: Event): Promise<void> {
    event.preventDefault();
    this.submitted.set(true);
    this.error.set(null);

    const label = this.label().trim();
    const conversionFactor = Number(this.conversionFactorText());
    const barcode = this.barcode().trim();
    if (!label || this.conversionFactorError()) {
      return;
    }

    this.saving.set(true);
    try {
      if (this.data.packaging) {
        await this.tracking.updatePackaging(this.data.packaging.id, {
          label,
          conversionFactor,
          ...(barcode ? { barcode } : { barcode: "" }),
          isDefault: this.isDefault(),
        });
      } else {
        await this.tracking.createPackaging({
          label,
          conversionFactor,
          ...(barcode ? { barcode } : {}),
          isDefault: this.isDefault(),
        });
      }
      this.dialogRef.close(true);
    } catch (error) {
      this.error.set(
        toApiFailure(error, "Impossible d'enregistrer ce conditionnement.").message,
      );
    } finally {
      this.saving.set(false);
    }
  }
}
