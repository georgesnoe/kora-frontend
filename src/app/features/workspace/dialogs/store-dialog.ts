import { Component, computed, inject, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import type { Store } from "../../../core/models/inventory.models";
import { WorkspaceService } from "../../../core/services/workspace.service";
import { toApiFailure } from "../../../core/utils/api-error";

export interface StoreDialogData {
  readonly enterpriseId: string;
  readonly store?: Store;
}

@Component({
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  selector: "app-store-dialog",
  template: `
    <div class="kora-dialog">
      <div class="kora-dialog__head">
        <div>
          <h2>{{ isEdit ? "Edit store" : "Add store" }}</h2>
          <p>
            {{
              isEdit
                ? "Update the display name or physical location."
                : "Add a warehouse, boutique, or stockroom to this enterprise."
            }}
          </p>
        </div>
        <button
          type="button"
          class="kora-dialog__close"
          aria-label="Close dialog"
          (click)="cancel()"
        >
          <span class="material-symbols-outlined" aria-hidden="true">close</span>
        </button>
      </div>

      @if (error(); as errorText) {
        <div class="status-banner status-banner--error" role="alert">
          <span class="material-symbols-outlined" aria-hidden="true">error</span>
          <span>{{ errorText }}</span>
        </div>
      }

      <form class="kora-dialog__form" (submit)="save($event)" novalidate>
        <label class="kora-label" for="store-dlg-name">
          <span class="kora-label__text">Store name (optional)</span>
          <input
            id="store-dlg-name"
            class="kora-input"
            type="text"
            [value]="name()"
            (input)="onNameInput($event)"
            placeholder="Central Warehouse"
            maxlength="255"
          />
        </label>

        <label class="kora-label" for="store-dlg-location">
          <span class="kora-label__text">Location *</span>
          <input
            id="store-dlg-location"
            class="kora-input"
            type="text"
            [value]="location()"
            (input)="onLocationInput($event)"
            placeholder="Accra, Industrial Zone"
            maxlength="255"
            [attr.aria-invalid]="locationError() ? 'true' : null"
            [attr.aria-describedby]="
              locationError() ? 'store-dlg-location-err' : null
            "
          />
          @if (locationError(); as message) {
            <span class="field-error" id="store-dlg-location-err" role="alert">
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
            Cancel
          </button>
          <button
            matButton="filled"
            class="kora-cta kora-cta--inline"
            type="submit"
            [disabled]="saving()"
          >
            <mat-icon fontSet="material-symbols-outlined">check</mat-icon>
            <span>{{
              saving() ? "Saving…" : isEdit ? "Save store" : "Create store"
            }}</span>
          </button>
        </div>
      </form>
    </div>
  `,
})
export class StoreDialog {
  private readonly workspace = inject(WorkspaceService);
  private readonly dialogRef =
    inject<MatDialogRef<StoreDialog, boolean>>(MatDialogRef);
  private readonly data = inject<StoreDialogData>(MAT_DIALOG_DATA);

  readonly isEdit = Boolean(this.data.store);
  readonly name = signal(this.data.store?.name ?? "");
  readonly location = signal(this.data.store?.location ?? "");
  readonly submitted = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly fieldErrors = signal<Readonly<Record<string, string>>>({});

  readonly locationError = computed(() => {
    if (this.fieldErrors()["location"]) {
      return this.fieldErrors()["location"];
    }
    if (this.submitted() && this.location().trim().length === 0) {
      return "Enter a store location.";
    }
    return null;
  });

  onNameInput(event: Event): void {
    this.name.set((event.target as HTMLInputElement).value);
  }

  onLocationInput(event: Event): void {
    this.location.set((event.target as HTMLInputElement).value);
  }

  cancel(): void {
    this.dialogRef.close(false);
  }

  async save(event: Event): Promise<void> {
    event.preventDefault();
    this.submitted.set(true);
    this.error.set(null);
    this.fieldErrors.set({});

    const trimmedLocation = this.location().trim();
    if (!trimmedLocation) {
      return;
    }

    const trimmedName = this.name().trim();
    const payload = trimmedName
      ? { name: trimmedName, location: trimmedLocation }
      : { location: trimmedLocation };

    this.saving.set(true);
    try {
      if (this.data.store) {
        await this.workspace.updateStore(
          this.data.enterpriseId,
          this.data.store.id,
          payload,
        );
      } else {
        await this.workspace.createStore(this.data.enterpriseId, payload);
      }
      this.dialogRef.close(true);
    } catch (error) {
      const failure = toApiFailure(error, "We could not save this store.");
      this.error.set(failure.message);
      this.fieldErrors.set(failure.fieldErrors);
    } finally {
      this.saving.set(false);
    }
  }
}
