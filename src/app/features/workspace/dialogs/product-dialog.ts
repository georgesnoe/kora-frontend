import { Component, computed, inject, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatCheckboxModule } from "@angular/material/checkbox";
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { MatSelectModule } from "@angular/material/select";
import {
  UNIT_META,
  UNITS,
  type Product,
  type Unit,
} from "../../../core/models/inventory.models";
import { WorkspaceService } from "../../../core/services/workspace.service";
import { toApiFailure } from "../../../core/utils/api-error";

export interface ProductDialogData {
  readonly enterpriseId: string;
  readonly product?: Product;
}

@Component({
  imports: [
    MatButtonModule,
    MatCheckboxModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
  ],
  selector: "app-product-dialog",
  styles: `
    .inline-cat {
      display: flex;
      gap: 0.45rem;
      align-items: center;
    }
    .inline-cat mat-form-field {
      flex: 1 1 auto;
    }
    .quick-cat {
      display: flex;
      gap: 0.45rem;
      align-items: center;
      margin-top: 0.35rem;
    }
    .quick-cat mat-form-field {
      flex: 1 1 auto;
    }
    .variant-box {
      display: grid;
      gap: 0.7rem;
      padding: 0.75rem;
      border: 1px solid var(--kora-border);
      border-radius: var(--kora-radius-md);
      background: var(--kora-surface-subtle);
    }
    .variant-box__toggle {
      display: flex;
      gap: 0.5rem;
      align-items: center;
      color: var(--kora-ink);
      font-size: 0.82rem;
      font-weight: 600;
      cursor: pointer;
    }
  `,
  template: `
    <div class="kora-dialog">
      <div class="kora-dialog__head">
        <div>
          <h2>{{ isEdit ? "Modifier le produit" : "Ajouter un produit" }}</h2>
          <p>
            {{
              isEdit
                ? "Modifiez le nom ou la catégorie du produit."
                : "Créez un produit du catalogue et, si vous le souhaitez, sa première variante vendable."
            }}
          </p>
        </div>
        <button
          matButton="outlined"
          type="button"
          class="kora-secondary kora-secondary--inline kora-dialog__close"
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
        <div class="kora-label">
          <mat-form-field
            appearance="outline"
            class="kora-field"
            subscriptSizing="dynamic"
          >
            <mat-label>Nom du produit</mat-label>
            <input
              id="prod-dlg-name"
              matInput
              type="text"
              [value]="name()"
              (input)="onNameInput($event)"
              placeholder="Café d'origine unique"
              maxlength="255"
              [attr.aria-invalid]="nameError() ? 'true' : null"
              [attr.aria-describedby]="nameError() ? 'prod-dlg-name-err' : null"
            />
            @if (nameError(); as message) {
              <mat-error id="prod-dlg-name-err">{{ message }}</mat-error>
            }
          </mat-form-field>
        </div>

        <div class="kora-label">
          <div class="inline-cat">
            <mat-form-field
              appearance="outline"
              class="kora-field"
              subscriptSizing="dynamic"
            >
              <mat-label>Catégorie</mat-label>
              <mat-select
                id="prod-dlg-category"
                [value]="categoryId()"
                (selectionChange)="onCategoryChange($event.value)"
                [attr.aria-invalid]="categoryError() ? 'true' : null"
              >
                <mat-option value="">Sélectionnez une catégorie</mat-option>
                @for (cat of workspace.categories(); track cat.id) {
                  <mat-option [value]="cat.id">{{ cat.name }}</mat-option>
                }
              </mat-select>
              @if (categoryError(); as message) {
                <mat-error>{{ message }}</mat-error>
              }
            </mat-form-field>
            <button
              matButton="outlined"
              type="button"
              class="kora-secondary kora-secondary--inline"
              (click)="toggleQuickCategory()"
            >
              <span class="material-symbols-outlined" aria-hidden="true">{{
                addingCategory() ? "close" : "add"
              }}</span>
              <span>{{ addingCategory() ? "Annuler" : "Nouvelle" }}</span>
            </button>
          </div>

          @if (addingCategory()) {
            <div class="quick-cat">
              <mat-form-field
                appearance="outline"
                class="kora-field"
                subscriptSizing="dynamic"
              >
                <mat-label>Nom de la nouvelle catégorie</mat-label>
                <input
                  matInput
                  type="text"
                  [value]="newCategoryName()"
                  (input)="onNewCategoryInput($event)"
                  maxlength="255"
                />
              </mat-form-field>
              <button
                matButton="outlined"
                type="button"
                class="kora-secondary kora-secondary--inline"
                (click)="createQuickCategory()"
                [disabled]="creatingCategory()"
              >
                {{ creatingCategory() ? "Ajout…" : "Ajouter" }}
              </button>
            </div>
          }
        </div>

        @if (!isEdit) {
          <div class="variant-box">
            <mat-checkbox
              [checked]="includeFirstVariant()"
              (change)="toggleFirstVariant($event.checked)"
            >
              Créer la première variante immédiatement
            </mat-checkbox>

            @if (includeFirstVariant()) {
              <div class="kora-label">
                <mat-form-field
                  appearance="outline"
                  class="kora-field"
                  subscriptSizing="dynamic"
                >
                  <mat-label>Nom de la variante</mat-label>
                  <input
                    id="prod-dlg-var-name"
                    matInput
                    type="text"
                    [value]="variantName()"
                    (input)="onVariantNameInput($event)"
                    placeholder="Sachet de grains entiers 1 kg"
                    maxlength="255"
                  />
                  @if (variantNameError(); as message) {
                    <mat-error>{{ message }}</mat-error>
                  }
                </mat-form-field>
              </div>

              <div class="kora-dialog__row-2">
                <div class="kora-label">
                  <mat-form-field
                    appearance="outline"
                    class="kora-field"
                    subscriptSizing="dynamic"
                  >
                    <mat-label>Unité</mat-label>
                    <mat-select
                      id="prod-dlg-var-unit"
                      [value]="variantUnit()"
                      (selectionChange)="onVariantUnitChange($event.value)"
                    >
                      @for (unit of units; track unit) {
                        <mat-option [value]="unit">
                          {{ unitMeta[unit].label }} ({{
                            unitMeta[unit].short
                          }})
                        </mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                </div>

                <div class="kora-label">
                  <mat-form-field
                    appearance="outline"
                    class="kora-field"
                    subscriptSizing="dynamic"
                  >
                    <mat-label>SKU</mat-label>
                    <input
                      id="prod-dlg-var-sku"
                      matInput
                      type="text"
                      [value]="variantSku()"
                      (input)="onVariantSkuInput($event)"
                      placeholder="COF-1KG-001"
                      maxlength="255"
                    />
                    @if (variantSkuError(); as message) {
                      <mat-error>{{ message }}</mat-error>
                    }
                  </mat-form-field>
                </div>
              </div>
            }
          </div>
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
            <span>{{
              saving()
                ? "Enregistrement…"
                : isEdit
                  ? "Enregistrer le produit"
                  : "Créer le produit"
            }}</span>
          </button>
        </div>
      </form>
    </div>
  `,
})
export class ProductDialog {
  readonly workspace = inject(WorkspaceService);
  private readonly dialogRef =
    inject<MatDialogRef<ProductDialog, boolean>>(MatDialogRef);
  private readonly data = inject<ProductDialogData>(MAT_DIALOG_DATA);

  readonly isEdit = Boolean(this.data.product);
  readonly units = UNITS;
  readonly unitMeta = UNIT_META;

  readonly name = signal(this.data.product?.name ?? "");
  readonly categoryId = signal(
    this.data.product?.categoryId ?? this.workspace.categories()[0]?.id ?? "",
  );
  readonly addingCategory = signal(false);
  readonly newCategoryName = signal("");
  readonly creatingCategory = signal(false);

  readonly includeFirstVariant = signal(!this.isEdit);
  readonly variantName = signal("");
  readonly variantUnit = signal<Unit>("PIECE");
  readonly variantSku = signal("");

  readonly submitted = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly fieldErrors = signal<Readonly<Record<string, string>>>({});

  readonly nameError = computed(() => {
    if (this.fieldErrors()["name"]) {
      return this.fieldErrors()["name"];
    }
    if (this.submitted() && this.name().trim().length === 0) {
      return "Saisissez un nom de produit.";
    }
    return null;
  });

  readonly categoryError = computed(() => {
    if (this.fieldErrors()["categoryId"]) {
      return this.fieldErrors()["categoryId"];
    }
    if (this.submitted() && !this.categoryId()) {
      return "Choisissez une catégorie.";
    }
    return null;
  });

  readonly variantNameError = computed(() => {
    if (
      this.submitted() &&
      !this.isEdit &&
      this.includeFirstVariant() &&
      this.variantName().trim().length === 0
    ) {
      return "Saisissez un nom de variante.";
    }
    return null;
  });

  readonly variantSkuError = computed(() => {
    if (
      this.submitted() &&
      !this.isEdit &&
      this.includeFirstVariant() &&
      this.variantSku().trim().length === 0
    ) {
      return "Saisissez un SKU unique.";
    }
    return null;
  });

  onNameInput(event: Event): void {
    this.name.set((event.target as HTMLInputElement).value);
  }

  onCategoryChange(categoryId: string): void {
    this.categoryId.set(categoryId);
  }

  toggleQuickCategory(): void {
    this.addingCategory.update((open) => !open);
    this.newCategoryName.set("");
  }

  onNewCategoryInput(event: Event): void {
    this.newCategoryName.set((event.target as HTMLInputElement).value);
  }

  async createQuickCategory(): Promise<void> {
    const trimmed = this.newCategoryName().trim();
    if (!trimmed || this.creatingCategory()) {
      return;
    }

    this.creatingCategory.set(true);
    this.error.set(null);
    try {
      const category = await this.workspace.createCategory(trimmed);
      this.categoryId.set(category.id);
      this.addingCategory.set(false);
      this.newCategoryName.set("");
    } catch (error) {
      this.error.set(
        toApiFailure(error, "Nous n’avons pas pu créer cette catégorie.")
          .message,
      );
    } finally {
      this.creatingCategory.set(false);
    }
  }

  toggleFirstVariant(checked: boolean): void {
    this.includeFirstVariant.set(checked);
  }

  onVariantNameInput(event: Event): void {
    this.variantName.set((event.target as HTMLInputElement).value);
  }

  onVariantUnitChange(unit: Unit): void {
    this.variantUnit.set(unit);
  }

  onVariantSkuInput(event: Event): void {
    this.variantSku.set((event.target as HTMLInputElement).value);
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
    const catId = this.categoryId();
    const createVar = !this.isEdit && this.includeFirstVariant();
    const vName = this.variantName().trim();
    const vSku = this.variantSku().trim();

    if (!trimmedName || !catId || (createVar && (!vName || !vSku))) {
      return;
    }

    this.saving.set(true);
    try {
      if (this.data.product) {
        await this.workspace.updateProduct(
          this.data.enterpriseId,
          this.data.product.id,
          { name: trimmedName, categoryId: catId },
        );
      } else {
        const product = await this.workspace.createProduct(
          this.data.enterpriseId,
          { name: trimmedName, categoryId: catId },
        );
        if (createVar) {
          await this.workspace.createVariant(
            this.data.enterpriseId,
            product.id,
            {
              name: vName,
              unit: this.variantUnit(),
              sku: vSku,
            },
          );
        }
      }
      this.dialogRef.close(true);
    } catch (error) {
      const failure = toApiFailure(
        error,
        "Nous n’avons pas pu enregistrer ce produit.",
      );
      this.error.set(failure.message);
      this.fieldErrors.set(failure.fieldErrors);
    } finally {
      this.saving.set(false);
    }
  }
}
