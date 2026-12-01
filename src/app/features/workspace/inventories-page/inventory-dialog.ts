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
  type CountLineInput,
  type CreateInventoryRequest,
  type DraftLine,
  type Inventory,
  type UpdateInventoryRequest,
  type VariantOption,
} from "../../../core/models/commerce.models";
import { UNIT_META } from "../../../core/models/inventory.models";
import { InventoriesService } from "../../../core/services/inventories.service";
import { WorkspaceService } from "../../../core/services/workspace.service";
import { toApiFailure } from "../../../core/utils/api-error";
import { formatNumber } from "../../../core/utils/inventory-format";
import { LineItemsEditor } from "../../../shared/line-items-editor/line-items-editor";

export interface InventoryDialogData {
  readonly storeId: string;
  readonly inventory?: Inventory;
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
  selector: "app-inventory-dialog",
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
  `,
  template: `
    <div class="kora-dialog">
      <div class="kora-dialog__head">
        <div>
          <h2>{{ isEdit ? "Edit stock count" : "New stock count" }}</h2>
          <p>
            {{
              isEdit
                ? "Adjust the lines for this draft count before starting it."
                : "Record a physical count in " + storeName + "."
            }}
          </p>
        </div>
        <button
          type="button"
          class="kora-dialog__close"
          aria-label="Close dialog"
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

      @if (!isEdit) {
        <div class="status-banner status-banner--info" role="status">
          <span class="material-symbols-outlined" aria-hidden="true">info</span>
          <span>
            Counted values start at the current on-hand quantity for each
            variant. Change them to match your physical count.
          </span>
        </div>
      }

      <form class="kora-dialog__form" (submit)="onSubmit($event)" novalidate>
        <label class="kora-label" for="inventory-reference">
          <span class="kora-label__text">Reference *</span>
          <input
            id="inventory-reference"
            class="kora-input"
            type="text"
            maxlength="255"
            placeholder="CNT-2026-001"
            [value]="reference()"
            (input)="onReferenceInput($event)"
            [disabled]="isEdit"
            [attr.aria-invalid]="referenceError() ? 'true' : null"
            [attr.aria-describedby]="
              referenceError() ? 'inventory-reference-error' : null
            "
          />
          @if (referenceError(); as message) {
            <span
              class="field-error"
              id="inventory-reference-error"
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
          <label class="kora-label" for="inventory-counted">
            <span class="kora-label__text">Counted at (optional)</span>
            <input
              id="inventory-counted"
              class="kora-input"
              type="datetime-local"
              [value]="countedAtText()"
              (input)="onCountedAtInput($event)"
              [attr.aria-invalid]="dateError() ? 'true' : null"
              [attr.aria-describedby]="
                dateError() ? 'inventory-counted-error' : null
              "
            />
            @if (dateError(); as message) {
              <span
                class="field-error"
                id="inventory-counted-error"
                role="alert"
              >
                <span class="material-symbols-outlined" aria-hidden="true"
                  >error</span
                >
                <span>{{ message }}</span>
              </span>
            }
          </label>

          <label class="kora-label" for="inventory-notes">
            <span class="kora-label__text">Notes (optional)</span>
            <input
              id="inventory-notes"
              class="kora-input"
              type="text"
              maxlength="500"
              placeholder="Count notes"
              [value]="notes()"
              (input)="onNotesInput($event)"
            />
          </label>
        </div>

        @if (isEdit) {
          <p class="kora-lede">
            The reference and store are fixed after a count is created.
          </p>
        }

        <div>
          <p class="kora-label__text" id="inventory-lines-label">
            Counted lines *
          </p>
          <app-line-items-editor
            mode="count"
            [variants]="variantOptions()"
            [(lines)]="lines"
            aria-labelledby="inventory-lines-label"
          />
          @if (linesError(); as message) {
            <span class="field-error" role="alert">
              <span class="material-symbols-outlined" aria-hidden="true"
                >error</span
              >
              <span>{{ message }}</span>
            </span>
          }
          <ul class="line-hints" aria-label="On-hand stock for each line">
            @for (line of lines(); track line.key; let index = $index) {
              <li>
                <span>Line {{ index + 1 }}: {{ onHandHint(line) }}</span>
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
            Cancel
          </button>
          <button
            matButton="filled"
            class="kora-cta kora-cta--inline"
            type="submit"
            [disabled]="saving() || variantOptions().length === 0"
          >
            <mat-icon fontSet="material-symbols-outlined">check</mat-icon>
            <span>{{
              saving() ? "Saving…" : isEdit ? "Save count" : "Create count"
            }}</span>
          </button>
        </div>
      </form>
    </div>
  `,
})
export class InventoryDialog {
  readonly workspace = inject(WorkspaceService);
  private readonly inventories = inject(InventoriesService);
  private readonly dialogRef =
    inject<MatDialogRef<InventoryDialog, boolean>>(MatDialogRef);
  private readonly data = inject<InventoryDialogData | null>(MAT_DIALOG_DATA, {
    optional: true,
  });

  readonly storeId = this.data?.storeId ?? this.workspace.stores()[0]?.id ?? "";
  readonly storeName = this.storeLabel(this.storeId);
  readonly isEdit = Boolean(this.data?.inventory);
  readonly number = formatNumber;

  readonly reference = signal(this.data?.inventory?.reference ?? "");
  readonly countedAtText = signal(
    toLocalInputValue(this.data?.inventory?.countedAt),
  );
  readonly notes = signal(this.data?.inventory?.notes ?? "");
  readonly lines = model<readonly DraftLine[]>(this.initialLines());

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
    for (const stock of this.workspace.stockForStore(this.storeId)) {
      quantities.set(
        stock.variantId,
        (quantities.get(stock.variantId) ?? 0) + stock.quantity,
      );
    }
    return quantities;
  });

  readonly referenceError = computed(() =>
    this.submitted() && !this.reference().trim()
      ? "Enter a count reference."
      : null,
  );

  readonly dateError = computed(() => {
    const value = this.countedAtText().trim();
    return this.submitted() && value && !this.isValidDate(value)
      ? "Enter a valid count date and time."
      : null;
  });

  readonly linesError = computed(() =>
    this.submitted() && !this.hasValidLines()
      ? "Add at least one line with a variant and a counted quantity of 0 or more."
      : null,
  );

  onReferenceInput(event: Event): void {
    this.reference.set((event.target as HTMLInputElement).value);
  }

  onCountedAtInput(event: Event): void {
    this.countedAtText.set((event.target as HTMLInputElement).value);
  }

  onNotesInput(event: Event): void {
    this.notes.set((event.target as HTMLInputElement).value);
  }

  onHandHint(line: DraftLine): string {
    if (!line.variantId) {
      return "Select a variant to see on-hand stock.";
    }
    const quantity = this.onHand().get(line.variantId) ?? 0;
    const variant = this.workspace
      .variants()
      .find((item) => item.id === line.variantId);
    const unit = variant ? UNIT_META[variant.unit].short : "";
    return `On hand in this store: ${formatNumber(quantity)}${unit ? ` ${unit}` : ""}`;
  }

  onCancel(): void {
    this.dialogRef.close(false);
  }

  async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    this.submitted.set(true);
    this.formError.set(null);

    const reference = this.reference().trim();
    const dateText = this.countedAtText().trim();
    const countedAt =
      dateText && this.isValidDate(dateText)
        ? new Date(dateText).toISOString()
        : undefined;

    if (
      !this.storeId ||
      (!this.isEdit && !reference) ||
      (dateText && !countedAt) ||
      !this.hasValidLines()
    ) {
      return;
    }

    const notes = this.notes().trim();
    this.saving.set(true);
    try {
      if (this.data?.inventory) {
        const input: UpdateInventoryRequest = {
          ...(countedAt ? { countedAt } : {}),
          notes,
          lines: this.validLineInputs(),
        };
        await this.inventories.update(
          this.storeId,
          this.data.inventory.id,
          input,
        );
      } else {
        const input: CreateInventoryRequest = {
          reference,
          ...(countedAt ? { countedAt } : {}),
          ...(notes ? { notes } : {}),
          lines: this.validLineInputs(),
        };
        await this.inventories.create(this.storeId, input);
      }
      this.dialogRef.close(true);
    } catch (error) {
      this.formError.set(
        toApiFailure(error, "We could not save this count.").message,
      );
    } finally {
      this.saving.set(false);
    }
  }

  private storeLabel(storeId: string): string {
    const store = this.workspace.stores().find((item) => item.id === storeId);
    return store ? store.name?.trim() || store.location : "this store";
  }

  private initialLines(): readonly DraftLine[] {
    const existing = this.data?.inventory;
    if (existing) {
      return existing.lines.map((line) =>
        createDraftLine({
          variantId: line.variantId,
          value: String(line.countedQuantity),
          notes: line.notes ?? "",
        }),
      );
    }

    const quantities = new Map<string, number>();
    for (const stock of this.workspace.stockForStore(this.storeId)) {
      quantities.set(
        stock.variantId,
        (quantities.get(stock.variantId) ?? 0) + stock.quantity,
      );
    }
    if (quantities.size === 0) {
      return [createDraftLine()];
    }
    return [...quantities.entries()].map(([variantId, quantity]) =>
      createDraftLine({ variantId, value: String(quantity) }),
    );
  }

  private isValidDate(value: string): boolean {
    const text = value.trim();
    return !text || !Number.isNaN(new Date(text).getTime());
  }

  private hasValidLines(): boolean {
    return this.lines().some((line) => {
      const quantity = Number(line.value);
      return (
        Boolean(line.variantId) && Number.isFinite(quantity) && quantity >= 0
      );
    });
  }

  private validLineInputs(): readonly CountLineInput[] {
    return this.lines()
      .filter((line) => {
        const quantity = Number(line.value);
        return (
          Boolean(line.variantId) && Number.isFinite(quantity) && quantity >= 0
        );
      })
      .map((line) => ({
        variantId: line.variantId,
        countedQuantity: Number(line.value),
        ...(line.notes.trim() ? { notes: line.notes.trim() } : {}),
      }));
  }
}
