import { Component, computed, inject, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_META,
  type PaymentMethod,
  type Sale,
} from "../../../core/models/commerce.models";
import { SalesService } from "../../../core/services/sales.service";
import { WorkspaceService } from "../../../core/services/workspace.service";
import { toApiFailure } from "../../../core/utils/api-error";
import { formatMoney } from "../../../core/utils/inventory-format";

export interface PaymentDialogData {
  readonly storeId: string;
  readonly sale: Sale;
}

@Component({
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  selector: "app-payment-dialog",
  template: `
    <div class="kora-dialog">
      <div class="kora-dialog__head">
        <div>
          <h2>Enregistrer un paiement</h2>
          <p>
            {{ data.sale.reference }} · Montant à régler
            {{ money(data.sale.amountDue, currency()) }}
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
        <label class="kora-label" for="payment-dlg-amount">
          <span class="kora-label__text">Montant *</span>
          <input
            id="payment-dlg-amount"
            class="kora-input"
            type="number"
            min="0"
            step="any"
            inputmode="decimal"
            [value]="amountText()"
            (input)="onAmountInput($event)"
            [attr.aria-invalid]="amountError() ? 'true' : null"
          />
          @if (amountError(); as message) {
            <span class="field-error" role="alert">
              <span class="material-symbols-outlined" aria-hidden="true"
                >error</span
              >
              <span>{{ message }}</span>
            </span>
          }
        </label>

        <label class="kora-label" for="payment-dlg-method">
          <span class="kora-label__text">Méthode *</span>
          <select
            id="payment-dlg-method"
            class="kora-select"
            [value]="method()"
            (change)="onMethodChange($event)"
          >
            @for (option of methods; track option) {
              <option [value]="option">{{ methodMeta[option].label }}</option>
            }
          </select>
        </label>

        <label class="kora-label" for="payment-dlg-paid-at">
          <span class="kora-label__text">Payé le</span>
          <input
            id="payment-dlg-paid-at"
            class="kora-input"
            type="datetime-local"
            [value]="paidAtLocal()"
            (input)="onPaidAtInput($event)"
          />
        </label>

        <label class="kora-label" for="payment-dlg-reference">
          <span class="kora-label__text">Référence</span>
          <input
            id="payment-dlg-reference"
            class="kora-input"
            type="text"
            [value]="reference()"
            (input)="onReferenceInput($event)"
            placeholder="Numéro de reçu ou de transaction"
            maxlength="255"
          />
        </label>

        <label class="kora-label" for="payment-dlg-notes">
          <span class="kora-label__text">Notes</span>
          <textarea
            id="payment-dlg-notes"
            class="kora-textarea"
            [value]="notes()"
            (input)="onNotesInput($event)"
            placeholder="Notes (facultatif)"
            rows="3"
          ></textarea>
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
            <span>{{ saving() ? "Enregistrement…" : "Enregistrer un paiement" }}</span>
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
export class PaymentDialog {
  private readonly workspace = inject(WorkspaceService);
  private readonly salesService = inject(SalesService);
  private readonly dialogRef =
    inject<MatDialogRef<PaymentDialog, boolean>>(MatDialogRef);
  readonly data = inject<PaymentDialogData>(MAT_DIALOG_DATA);

  readonly methods = PAYMENT_METHODS;
  readonly methodMeta = PAYMENT_METHOD_META;
  readonly money = formatMoney;
  readonly currency = computed(() => this.workspace.currency());

  readonly amountText = signal(String(this.data.sale.amountDue));
  readonly method = signal<PaymentMethod>("CASH");
  readonly paidAtLocal = signal("");
  readonly reference = signal("");
  readonly notes = signal("");

  readonly submitted = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly amountError = computed(() => {
    if (!this.submitted()) {
      return null;
    }
    const raw = this.amountText().trim();
    const amount = Number(raw);
    if (raw === "" || Number.isNaN(amount) || amount <= 0) {
      return "Saisissez un montant supérieur à zéro.";
    }
    if (amount > this.data.sale.amountDue) {
      return `Le montant ne peut pas dépasser ${formatMoney(this.data.sale.amountDue, this.currency())}.`;
    }
    return null;
  });

  onAmountInput(event: Event): void {
    this.amountText.set((event.target as HTMLInputElement).value);
  }

  onMethodChange(event: Event): void {
    this.method.set((event.target as HTMLSelectElement).value as PaymentMethod);
  }

  onPaidAtInput(event: Event): void {
    this.paidAtLocal.set((event.target as HTMLInputElement).value);
  }

  onReferenceInput(event: Event): void {
    this.reference.set((event.target as HTMLInputElement).value);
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

    const amount = Number(this.amountText());
    if (this.amountError()) {
      return;
    }

    const paidAtText = this.paidAtLocal().trim();
    const paidAtDate = paidAtText ? new Date(paidAtText) : null;
    const paidAt =
      paidAtDate && !Number.isNaN(paidAtDate.getTime())
        ? paidAtDate.toISOString()
        : undefined;
    const reference = this.reference().trim();
    const notes = this.notes().trim();

    this.saving.set(true);
    try {
      await this.salesService.recordPayment(
        this.data.storeId,
        this.data.sale.id,
        {
          amount,
          method: this.method(),
          ...(paidAt ? { paidAt } : {}),
          ...(reference ? { reference } : {}),
          ...(notes ? { notes } : {}),
        },
      );
      this.dialogRef.close(true);
    } catch (error) {
      this.error.set(
        toApiFailure(error, "Impossible d'enregistrer ce paiement.").message,
      );
    } finally {
      this.saving.set(false);
    }
  }
}
