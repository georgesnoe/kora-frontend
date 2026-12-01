import { Component, computed, inject, model, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import {
  createDraftLine,
  type CreateTransferRequest,
  type DraftLine,
  type OrderLineInput,
  type Transfer,
  type UpdateTransferRequest,
  type VariantOption,
} from "../../../core/models/commerce.models";
import { UNIT_META } from "../../../core/models/inventory.models";
import { TransfersService } from "../../../core/services/transfers.service";
import { WorkspaceService } from "../../../core/services/workspace.service";
import { toApiFailure } from "../../../core/utils/api-error";
import { formatNumber } from "../../../core/utils/inventory-format";
import { LineItemsEditor } from "../../../shared/line-items-editor/line-items-editor";

export interface TransferDialogData {
  readonly transfer?: Transfer;
}

function toLocalInputValue(iso?: string): string {
  if (!iso) {
    return "";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

@Component({
  imports: [MatButtonModule, MatDialogModule, MatIconModule, LineItemsEditor],
  selector: "app-transfer-dialog",
  styles: `
    .kora-dialog {
      width: 100%;
    }

    .line-hints {
      display: grid;
      gap: 0.3rem;
      margin: 0;
      padding: 0.5rem 0 0;
      border-top: 1px solid var(--kora-border);
      list-style: none;
      color: var(--kora-muted);
      font-size: var(--kora-text-small);
    }

    .line-hints li {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 0.65rem;
      align-items: center;
    }

    .line-hints__warn {
      display: inline-flex;
      gap: 0.25rem;
      align-items: center;
      color: var(--kora-warning);
    }

    .line-hints__warn .material-symbols-outlined {
      font-size: 1rem;
    }
  `,
  template: `
    <div class="kora-dialog">
      <div class="kora-dialog__head">
        <div>
          <h2>{{ isEdit ? "Modifier le transfert" : "Nouveau transfert" }}</h2>
          <p>
            {{
              isEdit
                ? "Modifiez la date de demande, les notes ou les lignes de ce brouillon de transfert."
                : "Déplacez du stock entre deux magasins. Les lignes sont expédiées depuis le magasin d'origine."
            }}
          </p>
        </div>
        <button
          type="button"
          class="kora-dialog__close"
          aria-label="Fermer la boîte de dialogue"
          (click)="onCancel()"
        >
          <span class="material-symbols-outlined" aria-hidden="true"
            >close</span
          >
        </button>
      </div>

      @if (formError(); as errorText) {
        <div class="status-banner status-banner--error" role="alert">
          <span class="material-symbols-outlined" aria-hidden="true"
            >error</span
          >
          <span>{{ errorText }}</span>
        </div>
      }

      <form class="kora-dialog__form" (submit)="onSubmit($event)" novalidate>
        <label class="kora-label" for="transfer-reference">
          <span class="kora-label__text">Référence *</span>
          <input
            id="transfer-reference"
            class="kora-input"
            type="text"
            maxlength="255"
            placeholder="TRF-2026-001"
            [value]="reference()"
            (input)="onReferenceInput($event)"
            [disabled]="isEdit"
            [attr.aria-invalid]="referenceError() ? 'true' : null"
            [attr.aria-describedby]="
              referenceError() ? 'transfer-reference-error' : null
            "
          />
          @if (referenceError(); as message) {
            <span
              class="field-error"
              id="transfer-reference-error"
              role="alert"
            >
              <span class="material-symbols-outlined" aria-hidden="true"
                >error</span
              >
              <span>{{ message }}</span>
            </span>
          }
        </label>

        <div class="kora-dialog__row-2">
          <label class="kora-label" for="transfer-source">
            <span class="kora-label__text">Magasin d'origine *</span>
            <select
              id="transfer-source"
              class="kora-select"
              [value]="sourceStoreId()"
              (change)="onSourceChange($event)"
              [disabled]="isEdit"
              [attr.aria-invalid]="
                sourceError() || routeError() ? 'true' : null
              "
            >
              <option value="">Sélectionnez un magasin</option>
              @for (store of workspace.stores(); track store.id) {
                <option [value]="store.id">
                  {{ store.name || store.location }} ({{ store.location }})
                </option>
              }
            </select>
            @if (sourceError(); as message) {
              <span class="field-error" role="alert">
                <span class="material-symbols-outlined" aria-hidden="true"
                  >error</span
                >
                <span>{{ message }}</span>
              </span>
            }
          </label>

          <label class="kora-label" for="transfer-destination">
            <span class="kora-label__text">Magasin de destination *</span>
            <select
              id="transfer-destination"
              class="kora-select"
              [value]="destinationStoreId()"
              (change)="onDestinationChange($event)"
              [disabled]="isEdit"
              [attr.aria-invalid]="
                destinationError() || routeError() ? 'true' : null
              "
              [attr.aria-describedby]="
                destinationError() ? 'transfer-destination-error' : null
              "
            >
              <option value="">Sélectionnez un magasin</option>
              @for (store of workspace.stores(); track store.id) {
                <option [value]="store.id">
                  {{ store.name || store.location }} ({{ store.location }})
                </option>
              }
            </select>
            @if (destinationError(); as message) {
              <span
                class="field-error"
                id="transfer-destination-error"
                role="alert"
              >
                <span class="material-symbols-outlined" aria-hidden="true"
                  >error</span
                >
                <span>{{ message }}</span>
              </span>
            }
          </label>
        </div>

        @if (isEdit) {
          <p class="kora-lede">
            La référence et le trajet sont figés après la création du transfert.
          </p>
        }

        <div class="kora-dialog__row-2">
          <label class="kora-label" for="transfer-requested">
            <span class="kora-label__text">Demandé le (facultatif)</span>
            <input
              id="transfer-requested"
              class="kora-input"
              type="datetime-local"
              [value]="requestedAtText()"
              (input)="onRequestedAtInput($event)"
              [attr.aria-invalid]="dateError() ? 'true' : null"
              [attr.aria-describedby]="
                dateError() ? 'transfer-requested-error' : null
              "
            />
            @if (dateError(); as message) {
              <span
                class="field-error"
                id="transfer-requested-error"
                role="alert"
              >
                <span class="material-symbols-outlined" aria-hidden="true"
                  >error</span
                >
                <span>{{ message }}</span>
              </span>
            }
          </label>

          <label class="kora-label" for="transfer-notes">
            <span class="kora-label__text">Notes (facultatif)</span>
            <input
              id="transfer-notes"
              class="kora-input"
              type="text"
              maxlength="500"
              placeholder="Motif de ce transfert"
              [value]="notes()"
              (input)="onNotesInput($event)"
            />
          </label>
        </div>

        <div>
          <p class="kora-label__text" id="transfer-lines-label">Lignes *</p>
          <app-line-items-editor
            mode="transfer"
            [variants]="variantOptions()"
            [(lines)]="lines"
            aria-labelledby="transfer-lines-label"
          />
          @if (linesError(); as message) {
            <span class="field-error" role="alert">
              <span class="material-symbols-outlined" aria-hidden="true"
                >error</span
              >
              <span>{{ message }}</span>
            </span>
          }
          <ul class="line-hints" aria-label="Indications de stock pour chaque ligne">
            @for (line of lines(); track line.key; let index = $index) {
              <li>
                <span>Ligne {{ index + 1 }} : {{ onHandHint(line) }}</span>
                @if (quantityWarning(line); as warning) {
                  <span class="line-hints__warn" role="status">
                    <span class="material-symbols-outlined" aria-hidden="true"
                      >warning</span
                    >
                    <span>{{ warning }}</span>
                  </span>
                }
              </li>
            }
          </ul>
        </div>

        <div class="kora-dialog__actions">
          <button
            matButton="outlined"
            class="kora-secondary kora-secondary--inline"
            type="button"
            (click)="onCancel()"
            [disabled]="saving()"
          >
            Annuler
          </button>
          <button
            matButton="filled"
            class="kora-cta kora-cta--inline"
            type="submit"
            [disabled]="saving() || variantOptions().length === 0"
          >
            <mat-icon fontSet="material-symbols-outlined">check</mat-icon>
            <span>{{
              saving()
                ? "Enregistrement…"
                : isEdit
                  ? "Enregistrer le transfert"
                  : "Créer le transfert"
            }}</span>
          </button>
        </div>
      </form>
    </div>
  `,
})
export class TransferDialog {
  readonly workspace = inject(WorkspaceService);
  private readonly transfers = inject(TransfersService);
  private readonly dialogRef =
    inject<MatDialogRef<TransferDialog, boolean>>(MatDialogRef);
  private readonly data = inject<TransferDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });

  readonly isEdit = Boolean(this.data?.transfer);
  readonly number = formatNumber;

  readonly reference = signal(this.data?.transfer?.reference ?? "");
  readonly sourceStoreId = signal(
    this.data?.transfer?.sourceStoreId ?? this.workspace.stores()[0]?.id ?? "",
  );
  readonly destinationStoreId = signal(
    this.data?.transfer?.destinationStoreId ??
      this.workspace.stores()[1]?.id ??
      "",
  );
  readonly requestedAtText = signal(
    toLocalInputValue(this.data?.transfer?.requestedAt),
  );
  readonly notes = signal(this.data?.transfer?.notes ?? "");
  readonly lines = model<readonly DraftLine[]>(
    this.data?.transfer
      ? this.data.transfer.lines.map((line) =>
          createDraftLine({
            variantId: line.variantId,
            quantity: String(line.quantity),
          }),
        )
      : [createDraftLine()],
  );

  readonly submitted = signal(false);
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);

  readonly variantOptions = computed<readonly VariantOption[]>(() =>
    this.workspace.variants().map((variant) => ({
      id: variant.id,
      label: variant.name,
      sku: variant.sku,
      unit: variant.unit,
    })),
  );

  readonly onHand = computed(() => {
    const quantities = new Map<string, number>();
    for (const stock of this.workspace.stockForStore(this.sourceStoreId())) {
      quantities.set(
        stock.variantId,
        (quantities.get(stock.variantId) ?? 0) + stock.quantity,
      );
    }
    return quantities;
  });

  readonly referenceError = computed(() =>
    this.submitted() && !this.reference().trim()
      ? "Saisissez une référence de transfert."
      : null,
  );

  readonly sourceError = computed(() =>
    this.submitted() && !this.sourceStoreId() ? "Choisissez un magasin d'origine." : null,
  );

  readonly routeError = computed(() => {
    if (
      this.submitted() &&
      this.sourceStoreId() &&
      this.sourceStoreId() === this.destinationStoreId()
    ) {
      return "Le magasin de destination doit être différent du magasin d'origine.";
    }
    return null;
  });

  readonly destinationError = computed(() => {
    if (!this.submitted()) {
      return null;
    }
    if (!this.destinationStoreId()) {
      return "Choisissez un magasin de destination.";
    }
    return this.routeError();
  });

  readonly dateError = computed(() => {
    const value = this.requestedAtText().trim();
    return this.submitted() && value && !this.isValidDate(value)
      ? "Saisissez une date et une heure de demande valides."
      : null;
  });

  readonly linesError = computed(() =>
    this.submitted() && !this.hasValidLines()
      ? "Ajoutez au moins une ligne avec une variante et une quantité supérieure à 0."
      : null,
  );

  onReferenceInput(event: Event): void {
    this.reference.set((event.target as HTMLInputElement).value);
  }

  onSourceChange(event: Event): void {
    this.sourceStoreId.set((event.target as HTMLSelectElement).value);
  }

  onDestinationChange(event: Event): void {
    this.destinationStoreId.set((event.target as HTMLSelectElement).value);
  }

  onRequestedAtInput(event: Event): void {
    this.requestedAtText.set((event.target as HTMLInputElement).value);
  }

  onNotesInput(event: Event): void {
    this.notes.set((event.target as HTMLInputElement).value);
  }

  onHandHint(line: DraftLine): string {
    if (!line.variantId) {
      return "Sélectionnez une variante pour voir le stock disponible.";
    }
    const quantity = this.onHand().get(line.variantId) ?? 0;
    const variant = this.workspace
      .variants()
      .find((item) => item.id === line.variantId);
    const unit = variant ? UNIT_META[variant.unit].short : "";
    return `Stock disponible dans le magasin d'origine : ${formatNumber(quantity)}${unit ? ` ${unit}` : ""}`;
  }

  quantityWarning(line: DraftLine): string | null {
    const quantity = Number(line.quantity);
    if (!line.variantId || !Number.isFinite(quantity) || quantity <= 0) {
      return null;
    }
    const onHand = this.onHand().get(line.variantId) ?? 0;
    if (quantity <= onHand) {
      return null;
    }
    return `Quantité supérieure aux ${formatNumber(onHand)} unités disponibles dans le magasin d'origine. Vous pouvez quand même enregistrer, mais le stock pourrait devenir négatif lors de l'expédition.`;
  }

  onCancel(): void {
    this.dialogRef.close(false);
  }

  async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    this.submitted.set(true);
    this.formError.set(null);

    const reference = this.reference().trim();
    const sourceStoreId = this.sourceStoreId();
    const destinationStoreId = this.destinationStoreId();
    const dateText = this.requestedAtText().trim();
    const requestedAt =
      dateText && this.isValidDate(dateText)
        ? new Date(dateText).toISOString()
        : undefined;

    if (
      !reference ||
      !sourceStoreId ||
      !destinationStoreId ||
      sourceStoreId === destinationStoreId ||
      (dateText && !requestedAt) ||
      !this.hasValidLines()
    ) {
      return;
    }

    const notes = this.notes().trim();
    this.saving.set(true);
    try {
      if (this.data?.transfer) {
        const input: UpdateTransferRequest = {
          ...(requestedAt ? { requestedAt } : {}),
          notes,
          lines: this.validLineInputs(),
        };
        await this.transfers.update(this.data.transfer.id, input);
      } else {
        const input: CreateTransferRequest = {
          reference,
          sourceStoreId,
          destinationStoreId,
          ...(requestedAt ? { requestedAt } : {}),
          ...(notes ? { notes } : {}),
          lines: this.validLineInputs(),
        };
        await this.transfers.create(input);
      }
      this.dialogRef.close(true);
    } catch (error) {
      this.formError.set(
        toApiFailure(error, "Impossible d'enregistrer ce transfert.").message,
      );
    } finally {
      this.saving.set(false);
    }
  }

  private isValidDate(value: string): boolean {
    const text = value.trim();
    return !text || !Number.isNaN(new Date(text).getTime());
  }

  private hasValidLines(): boolean {
    return this.lines().some((line) => {
      const quantity = Number(line.quantity);
      return (
        Boolean(line.variantId) && Number.isFinite(quantity) && quantity > 0
      );
    });
  }

  private validLineInputs(): readonly OrderLineInput[] {
    return this.lines()
      .filter((line) => {
        const quantity = Number(line.quantity);
        return (
          Boolean(line.variantId) && Number.isFinite(quantity) && quantity > 0
        );
      })
      .map((line) => ({
        variantId: line.variantId,
        quantity: Number(line.quantity),
        ...(line.notes.trim() ? { notes: line.notes.trim() } : {}),
      }));
  }
}
