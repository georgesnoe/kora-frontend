import { Component, computed, inject, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatDialogModule, MatDialogRef } from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import type { Category } from "../../../core/models/inventory.models";
import { WorkspaceService } from "../../../core/services/workspace.service";
import { toApiFailure } from "../../../core/utils/api-error";

@Component({
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  selector: "app-category-dialog",
  styles: `
    .cat-list {
      display: grid;
      gap: 0.45rem;
      max-height: 16rem;
      overflow-y: auto;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .cat-item {
      display: flex;
      gap: 0.5rem;
      align-items: center;
      justify-content: space-between;
      padding: 0.5rem 0.65rem;
      border: 1px solid var(--kora-border);
      border-radius: var(--kora-radius-sm);
      background: var(--kora-surface-subtle);
    }
    .cat-item__name {
      color: var(--kora-ink);
      font-size: 0.86rem;
      font-weight: 500;
    }
    .cat-edit-form {
      display: flex;
      gap: 0.45rem;
      align-items: center;
      width: 100%;
    }
    .cat-edit-form .kora-input {
      min-height: 2.2rem;
      padding: 0.35rem 0.55rem;
      font-size: 0.85rem;
    }
    .cat-create {
      display: flex;
      gap: 0.5rem;
      align-items: flex-end;
    }
    .cat-create .kora-label {
      flex: 1 1 auto;
    }
  `,
  template: `
    <div class="kora-dialog">
      <div class="kora-dialog__head">
        <div>
          <h2>Catégories</h2>
          <p>
            Catégories de produits globales partagées entre les espaces de
            travail.
          </p>
        </div>
        <button
          type="button"
          class="kora-dialog__close"
          aria-label="Fermer la boîte de dialogue"
          (click)="close()"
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

      <form class="cat-create" (submit)="create($event)" novalidate>
        <label class="kora-label" for="cat-new-name">
          <span class="kora-label__text">Nouvelle catégorie</span>
          <input
            id="cat-new-name"
            class="kora-input"
            type="text"
            [value]="newName()"
            (input)="onNewNameInput($event)"
            placeholder="p. ex. Boissons"
            maxlength="255"
            [attr.aria-invalid]="newNameError() ? 'true' : null"
          />
        </label>
        <button
          matButton="filled"
          class="kora-cta kora-cta--inline"
          type="submit"
          [disabled]="saving()"
        >
          <mat-icon fontSet="material-symbols-outlined">add</mat-icon>
          <span>Ajouter</span>
        </button>
      </form>

      @if (newNameError(); as message) {
        <p class="field-error" role="alert">
          <span class="material-symbols-outlined" aria-hidden="true"
            >error</span
          >
          <span>{{ message }}</span>
        </p>
      }

      @if (workspace.categories().length) {
        <ul class="cat-list">
          @for (cat of workspace.categories(); track cat.id) {
            <li class="cat-item">
              @if (editingId() === cat.id) {
                <form
                  class="cat-edit-form"
                  (submit)="saveEdit($event, cat)"
                  novalidate
                >
                  <input
                    class="kora-input"
                    type="text"
                    [value]="editName()"
                    (input)="onEditNameInput($event)"
                    aria-label="Nom de la catégorie"
                    maxlength="255"
                  />
                  <button
                    type="submit"
                    class="kora-inline-btn"
                    [disabled]="saving()"
                  >
                    Enregistrer
                  </button>
                  <button
                    type="button"
                    class="kora-inline-btn"
                    (click)="cancelEdit()"
                    [disabled]="saving()"
                  >
                    Annuler
                  </button>
                </form>
              } @else {
                <span class="cat-item__name">{{ cat.name }}</span>
                <button
                  type="button"
                  class="kora-inline-btn"
                  (click)="startEdit(cat)"
                >
                  <span class="material-symbols-outlined" aria-hidden="true"
                    >edit</span
                  >
                  <span>Renommer</span>
                </button>
              }
            </li>
          }
        </ul>
      } @else {
        <div class="kora-empty">
          <strong>Aucune catégorie pour le moment</strong>
          <span
            >Créez une catégorie ci-dessus avant d'ajouter des produits.</span
          >
        </div>
      }

      <div class="kora-dialog__actions">
        <button
          matButton="outlined"
          class="kora-secondary kora-secondary--inline"
          type="button"
          (click)="close()"
        >
          Terminé
        </button>
      </div>
    </div>
  `,
})
export class CategoryDialog {
  readonly workspace = inject(WorkspaceService);
  private readonly dialogRef = inject(MatDialogRef<CategoryDialog>);

  readonly newName = signal("");
  readonly submitted = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly editName = signal("");
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly newNameError = computed(() => {
    if (!this.submitted()) {
      return null;
    }
    return this.newName().trim().length === 0
      ? "Saisissez un nom de catégorie."
      : null;
  });

  onNewNameInput(event: Event): void {
    this.newName.set((event.target as HTMLInputElement).value);
  }

  onEditNameInput(event: Event): void {
    this.editName.set((event.target as HTMLInputElement).value);
  }

  startEdit(category: Category): void {
    this.editingId.set(category.id);
    this.editName.set(category.name);
    this.error.set(null);
  }

  cancelEdit(): void {
    this.editingId.set(null);
  }

  close(): void {
    this.dialogRef.close();
  }

  async create(event: Event): Promise<void> {
    event.preventDefault();
    this.submitted.set(true);
    this.error.set(null);

    const trimmed = this.newName().trim();
    if (!trimmed) {
      return;
    }

    this.saving.set(true);
    try {
      await this.workspace.createCategory(trimmed);
      this.newName.set("");
      this.submitted.set(false);
    } catch (error) {
      this.error.set(
        toApiFailure(error, "Nous n’avons pas pu créer cette catégorie.")
          .message,
      );
    } finally {
      this.saving.set(false);
    }
  }

  async saveEdit(event: Event, category: Category): Promise<void> {
    event.preventDefault();
    const trimmed = this.editName().trim();
    if (!trimmed) {
      this.error.set("Le nom de la catégorie ne peut pas être vide.");
      return;
    }

    this.saving.set(true);
    this.error.set(null);
    try {
      await this.workspace.updateCategory(category.id, { name: trimmed });
      this.editingId.set(null);
    } catch (error) {
      this.error.set(
        toApiFailure(error, "Nous n’avons pas pu renommer cette catégorie.")
          .message,
      );
    } finally {
      this.saving.set(false);
    }
  }
}
