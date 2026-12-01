import { Component, computed, inject, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import type {
  PurchaseOrder,
  PurchaseOrderLine,
  ReceivedLineInput,
} from "../../../core/models/commerce.models";
import { PurchaseOrdersService } from "../../../core/services/purchase-orders.service";
import { toApiFailure } from "../../../core/utils/api-error";
import { formatNumber } from "../../../core/utils/inventory-format";

export interface ReceiveDialogData {
  readonly order: PurchaseOrder;
}

@Component({
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  selector: "app-receive-dialog",
  styles: `
    .receive-line {
      min-width: 7rem;
    }

    .receive-table input {
      width: 100%;
      min-height: 2.4rem;
      padding: 0.35rem 0.5rem;
      border: 1px solid var(--kora-border-strong);
      border-radius: var(--kora-radius-sm);
      background: var(--kora-surface);
      color: var(--kora-ink);
      font: inherit;
      font-size: 0.85rem;
    }

    .receive-table input[aria-invalid="true"] {
      border-color: var(--kora-danger);
    }
  `,
  template: `
    <div class="kora-dialog">
      <div class="kora-dialog__head">
        <div>
          <h2>Réceptionner le stock</h2>
          <p>
            Saisissez la quantité livrée pour
            <strong>{{ data.order.reference }}</strong
            >. Le stock réceptionné est ajouté au magasin de la commande.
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

      @if (unreceivedLines().length) {
        <form class="kora-dialog__form" (submit)="save($event)" novalidate>
          <div class="kora-table-wrap">
            <table class="kora-table receive-table">
              <caption class="sr-only">
                Lignes non réceptionnées pour
                {{
                  data.order.reference
                }}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Variante</th>
                  <th scope="col" class="numeric">Remaining</th>
                  <th scope="col">À réceptionner</th>
                </tr>
              </thead>
              <tbody>
                @for (line of unreceivedLines(); track line.id) {
                  <tr>
                    <td>
                      <strong>{{ line.variantName }}</strong>
                      <span class="sr-only"> · {{ line.sku }}</span>
                    </td>
                    <td class="numeric">{{ number(remaining(line)) }}</td>
                    <td>
                      <label class="sr-only" [attr.for]="'receive-' + line.id">
                        Quantité à réceptionner pour {{ line.variantName }}
                      </label>
                      <input
                        class="receive-line"
                        id="receive-{{ line.id }}"
                        type="number"
                        min="0"
                        step="any"
                        inputmode="decimal"
                        [value]="quantities()[line.id] ?? ''"
                        (input)="onQuantityInput(line.id, $event)"
                        [attr.aria-invalid]="errorFor(line) ? 'true' : null"
                        [attr.aria-describedby]="
                          errorFor(line) ? 'receive-' + line.id + '-err' : null
                        "
                      />
                      @if (errorFor(line); as message) {
                        <span
                          class="field-error"
                          id="receive-{{ line.id }}-err"
                          role="alert"
                        >
                          <span
                            class="material-symbols-outlined"
                            aria-hidden="true"
                            >error</span
                          >
                          <span>{{ message }}</span>
                        </span>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          @if (submitted() && nothingSelected()) {
            <p class="field-error" role="alert">
              <span class="material-symbols-outlined" aria-hidden="true"
                >error</span
              >
              <span>Enter a quantity for at least one line.</span>
            </p>
          }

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
              <span>{{ saving() ? "Réception…" : "Réceptionner le stock" }}</span>
            </button>
          </div>
        </form>
      } @else {
        <div class="kora-empty">
          <span class="material-symbols-outlined" aria-hidden="true"
            >check_circle</span
          >
          <strong>Everything has been received</strong>
          <span>There are no outstanding quantities on this order.</span>
        </div>
        <div class="kora-dialog__actions">
          <button
            matButton="outlined"
            class="kora-secondary kora-secondary--inline"
            type="button"
            (click)="cancel()"
          >
            Fermer
          </button>
        </div>
      }
    </div>
  `,
})
export class ReceiveDialog {
  private readonly service = inject(PurchaseOrdersService);
  private readonly dialogRef =
    inject<MatDialogRef<ReceiveDialog, boolean>>(MatDialogRef);
  readonly data = inject<ReceiveDialogData>(MAT_DIALOG_DATA);

  readonly number = formatNumber;

  readonly unreceivedLines = computed<readonly PurchaseOrderLine[]>(() =>
    this.data.order.lines.filter(
      (line) => line.quantity - line.receivedQuantity > 0,
    ),
  );

  readonly quantities = signal<Readonly<Record<string, string>>>(
    Object.fromEntries(
      this.unreceivedLines().map(
        (line) => [line.id, String(this.remaining(line))] as const,
      ),
    ),
  );

  readonly submitted = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly nothingSelected = computed(() =>
    this.unreceivedLines().every(
      (line) => Number(this.quantities()[line.id] ?? "0") <= 0,
    ),
  );

  remaining(line: PurchaseOrderLine): number {
    return Math.max(0, line.quantity - line.receivedQuantity);
  }

  errorFor(line: PurchaseOrderLine): string | null {
    if (!this.submitted()) {
      return null;
    }

    const raw = this.quantities()[line.id] ?? "";
    const quantity = Number(raw);
    const remaining = this.remaining(line);
    if (!raw.trim() || !Number.isFinite(quantity) || quantity <= 0) {
      return "Saisissez une quantité supérieure à 0.";
    }
    if (quantity > remaining) {
      return `Il ne reste que ${formatNumber(remaining)}.`;
    }
    return null;
  }

  onQuantityInput(lineId: string, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.quantities.update((quantities) => ({
      ...quantities,
      [lineId]: value,
    }));
  }

  cancel(): void {
    this.dialogRef.close(false);
  }

  async save(event: Event): Promise<void> {
    event.preventDefault();
    this.submitted.set(true);
    this.error.set(null);

    if (
      this.nothingSelected() ||
      this.unreceivedLines().some((line) => this.errorFor(line) !== null)
    ) {
      return;
    }

    const lines: ReceivedLineInput[] = [];
    for (const line of this.unreceivedLines()) {
      const quantity = Number(this.quantities()[line.id] ?? "0");
      if (quantity > 0) {
        lines.push({ lineId: line.id, quantity });
      }
    }
    if (lines.length === 0) {
      return;
    }

    this.saving.set(true);
    try {
      await this.service.receive(this.data.order.id, { lines });
      this.dialogRef.close(true);
    } catch (error) {
      this.error.set(
        toApiFailure(error, "Impossible de réceptionner ce stock.").message,
      );
    } finally {
      this.saving.set(false);
    }
  }
}
