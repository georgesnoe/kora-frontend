import { Component, computed, inject, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import type {
  CreateSupplierRequest,
  Supplier,
} from "../../../core/models/commerce.models";
import { SuppliersService } from "../../../core/services/suppliers.service";
import { toApiFailure } from "../../../core/utils/api-error";

export interface SupplierDialogData {
  readonly supplier?: Supplier;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Component({
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  selector: "app-supplier-dialog",
  styles: `
    .check-row {
      display: flex;
      gap: 0.55rem;
      align-items: center;
      color: var(--kora-ink-soft);
      font-size: 0.85rem;
      font-weight: 500;
      cursor: pointer;
    }

    .check-row input {
      width: 1.1rem;
      height: 1.1rem;
      margin: 0;
      accent-color: var(--kora-primary);
    }
  `,
  template: `
    <div class="kora-dialog">
      <div class="kora-dialog__head">
        <div>
          <h2>{{ isEdit ? "Modifier le fournisseur" : "Ajouter un fournisseur" }}</h2>
          <p>
            {{
              isEdit
                ? "Mettez à jour les coordonnées de ce fournisseur."
                : "Ajoutez un fournisseur au répertoire de cette entreprise."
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
        <label class="kora-label" for="supplier-dlg-name">
          <span class="kora-label__text">Nom *</span>
          <input
            id="supplier-dlg-name"
            class="kora-input"
            type="text"
            [value]="name()"
            (input)="onNameInput($event)"
            placeholder="Fournitures Kora SARL"
            maxlength="255"
            [attr.aria-invalid]="nameError() ? 'true' : null"
            [attr.aria-describedby]="
              nameError() ? 'supplier-dlg-name-err' : null
            "
          />
          @if (nameError(); as message) {
            <span class="field-error" id="supplier-dlg-name-err" role="alert">
              <span class="material-symbols-outlined" aria-hidden="true"
                >error</span
              >
              <span>{{ message }}</span>
            </span>
          }
        </label>

        <div class="kora-dialog__row-2">
          <label class="kora-label" for="supplier-dlg-code">
            <span class="kora-label__text">Code</span>
            <input
              id="supplier-dlg-code"
              class="kora-input"
              type="text"
              [value]="code()"
              (input)="onCodeInput($event)"
              placeholder="SUP-001"
              maxlength="100"
            />
          </label>

          <label class="kora-label" for="supplier-dlg-contact">
            <span class="kora-label__text">Nom du contact</span>
            <input
              id="supplier-dlg-contact"
              class="kora-input"
              type="text"
              [value]="contactName()"
              (input)="onContactNameInput($event)"
              placeholder="Ama Mensah"
              maxlength="255"
            />
          </label>
        </div>

        <div class="kora-dialog__row-2">
          <label class="kora-label" for="supplier-dlg-email">
            <span class="kora-label__text">E-mail (facultatif)</span>
            <input
              id="supplier-dlg-email"
              class="kora-input"
              type="email"
              [value]="email()"
              (input)="onEmailInput($event)"
              placeholder="commandes@exemple.com"
              maxlength="255"
              [attr.aria-invalid]="emailError() ? 'true' : null"
              [attr.aria-describedby]="
                emailError() ? 'supplier-dlg-email-err' : null
              "
            />
            @if (emailError(); as message) {
              <span
                class="field-error"
                id="supplier-dlg-email-err"
                role="alert"
              >
                <span class="material-symbols-outlined" aria-hidden="true"
                  >error</span
                >
                <span>{{ message }}</span>
              </span>
            }
          </label>

          <label class="kora-label" for="supplier-dlg-phone">
            <span class="kora-label__text">Téléphone</span>
            <input
              id="supplier-dlg-phone"
              class="kora-input"
              type="tel"
              [value]="phone()"
              (input)="onPhoneInput($event)"
              placeholder="+233 30 000 0000"
              maxlength="100"
            />
          </label>
        </div>

        <div class="kora-dialog__row-2">
          <label class="kora-label" for="supplier-dlg-tax">
            <span class="kora-label__text">Numéro fiscal</span>
            <input
              id="supplier-dlg-tax"
              class="kora-input"
              type="text"
              [value]="taxId()"
              (input)="onTaxIdInput($event)"
              maxlength="100"
            />
          </label>

          <label class="kora-label" for="supplier-dlg-address">
            <span class="kora-label__text">Adresse</span>
            <input
              id="supplier-dlg-address"
              class="kora-input"
              type="text"
              [value]="address()"
              (input)="onAddressInput($event)"
              maxlength="500"
            />
          </label>
        </div>

        <label class="check-row" for="supplier-dlg-active">
          <input
            id="supplier-dlg-active"
            type="checkbox"
            [checked]="isActive()"
            (change)="onActiveChange($event)"
          />
          <span>Fournisseur actif</span>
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
            <span>{{
              saving()
                ? "Enregistrement…"
                : isEdit
                  ? "Enregistrer le fournisseur"
                  : "Créer le fournisseur"
            }}</span>
          </button>
        </div>
      </form>
    </div>
  `,
})
export class SupplierDialog {
  private readonly service = inject(SuppliersService);
  private readonly dialogRef =
    inject<MatDialogRef<SupplierDialog, boolean>>(MatDialogRef);
  private readonly data = inject<SupplierDialogData>(MAT_DIALOG_DATA);

  readonly isEdit = Boolean(this.data.supplier);

  readonly name = signal(this.data.supplier?.name ?? "");
  readonly code = signal(this.data.supplier?.code ?? "");
  readonly contactName = signal(this.data.supplier?.contactName ?? "");
  readonly email = signal(this.data.supplier?.email ?? "");
  readonly phone = signal(this.data.supplier?.phone ?? "");
  readonly address = signal(this.data.supplier?.address ?? "");
  readonly taxId = signal(this.data.supplier?.taxId ?? "");
  readonly isActive = signal(this.data.supplier?.isActive ?? true);

  readonly submitted = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly fieldErrors = signal<Readonly<Record<string, string>>>({});

  readonly nameError = computed(() => {
    const apiError = this.fieldErrors()["name"];
    if (apiError) {
      return apiError;
    }
    if (this.submitted() && this.name().trim().length === 0) {
      return "Saisissez le nom du fournisseur.";
    }
    return null;
  });

  readonly emailError = computed(() => {
    const apiError = this.fieldErrors()["email"];
    if (apiError) {
      return apiError;
    }
    if (!this.submitted()) {
      return null;
    }
    const value = this.email().trim();
    if (value && !EMAIL_PATTERN.test(value)) {
      return "Saisissez une adresse e-mail valide.";
    }
    return null;
  });

  onNameInput(event: Event): void {
    this.name.set((event.target as HTMLInputElement).value);
  }

  onCodeInput(event: Event): void {
    this.code.set((event.target as HTMLInputElement).value);
  }

  onContactNameInput(event: Event): void {
    this.contactName.set((event.target as HTMLInputElement).value);
  }

  onEmailInput(event: Event): void {
    this.email.set((event.target as HTMLInputElement).value);
  }

  onPhoneInput(event: Event): void {
    this.phone.set((event.target as HTMLInputElement).value);
  }

  onAddressInput(event: Event): void {
    this.address.set((event.target as HTMLInputElement).value);
  }

  onTaxIdInput(event: Event): void {
    this.taxId.set((event.target as HTMLInputElement).value);
  }

  onActiveChange(event: Event): void {
    this.isActive.set((event.target as HTMLInputElement).checked);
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
    const trimmedEmail = this.email().trim();
    if (
      !trimmedName ||
      (trimmedEmail !== "" && !EMAIL_PATTERN.test(trimmedEmail))
    ) {
      return;
    }

    const input: CreateSupplierRequest = {
      name: trimmedName,
      code: this.code().trim() || undefined,
      contactName: this.contactName().trim() || undefined,
      email: trimmedEmail,
      phone: this.phone().trim() || undefined,
      address: this.address().trim() || undefined,
      taxId: this.taxId().trim() || undefined,
      isActive: this.isActive(),
    };

    this.saving.set(true);
    try {
      if (this.data.supplier) {
        await this.service.update(this.data.supplier.id, input);
      } else {
        await this.service.create(input);
      }
      this.dialogRef.close(true);
    } catch (error) {
      const failure = toApiFailure(error, "Impossible d'enregistrer ce fournisseur.");
      this.error.set(failure.message);
      this.fieldErrors.set(failure.fieldErrors);
    } finally {
      this.saving.set(false);
    }
  }
}
