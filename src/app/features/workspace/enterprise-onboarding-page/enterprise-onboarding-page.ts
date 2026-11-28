import { Component, computed, inject, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatIconModule } from "@angular/material/icon";
import { Router, RouterLink } from "@angular/router";
import type { CreateStoreRequest } from "../../../core/models/inventory.models";
import { WorkspaceService } from "../../../core/services/workspace.service";
import { toApiFailure } from "../../../core/utils/api-error";

interface StoreDraft {
  readonly id: number;
  readonly name: string;
  readonly location: string;
}

const COMMON_CURRENCIES = ["USD", "EUR", "GBP", "GHS", "XOF", "CAD"] as const;

@Component({
  imports: [MatButtonModule, MatIconModule, RouterLink],
  selector: "app-enterprise-onboarding-page",
  styleUrl: "./enterprise-onboarding-page.scss",
  templateUrl: "./enterprise-onboarding-page.html",
})
export class EnterpriseOnboardingPage {
  readonly workspace = inject(WorkspaceService);
  private readonly router = inject(Router);

  readonly currencies = COMMON_CURRENCIES;
  readonly name = signal("");
  readonly currency = signal("USD");
  readonly stores = signal<readonly StoreDraft[]>([
    { id: 1, name: "Main Warehouse", location: "" },
  ]);

  readonly submitted = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly fieldErrors = signal<Readonly<Record<string, string>>>({});

  private nextStoreDraftId = 2;

  readonly nameError = computed(() => {
    if (!this.submitted()) {
      return this.fieldErrors()["name"] ?? null;
    }
    const trimmed = this.name().trim();
    if (trimmed.length < 2) {
      return "Enter an enterprise name of at least 2 characters.";
    }
    return this.fieldErrors()["name"] ?? null;
  });

  readonly currencyError = computed(() => {
    if (!this.submitted()) {
      return this.fieldErrors()["currency"] ?? null;
    }
    const code = this.currency().trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(code)) {
      return "Use a 3-letter ISO currency code such as USD or EUR.";
    }
    return this.fieldErrors()["currency"] ?? null;
  });

  readonly hasInvalidStore = computed(() =>
    this.stores().some((store) => store.location.trim().length === 0),
  );

  onNameInput(event: Event): void {
    this.name.set((event.target as HTMLInputElement).value);
  }

  onCurrencyInput(event: Event): void {
    this.currency.set(
      (event.target as HTMLInputElement).value.toUpperCase().slice(0, 3),
    );
  }

  selectCurrency(code: string): void {
    this.currency.set(code);
  }

  addStore(): void {
    const id = this.nextStoreDraftId++;
    this.stores.update((list) => [...list, { id, name: "", location: "" }]);
  }

  removeStore(id: number): void {
    if (this.stores().length <= 1) {
      return;
    }
    this.stores.update((list) => list.filter((store) => store.id !== id));
  }

  updateStoreName(id: number, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.stores.update((list) =>
      list.map((store) => (store.id === id ? { ...store, name: value } : store)),
    );
  }

  updateStoreLocation(id: number, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.stores.update((list) =>
      list.map((store) =>
        store.id === id ? { ...store, location: value } : store,
      ),
    );
  }

  storeLocationError(store: StoreDraft, index: number): string | null {
    const serverKey = `stores[${index}].location`;
    if (this.fieldErrors()[serverKey]) {
      return this.fieldErrors()[serverKey];
    }
    if (this.submitted() && store.location.trim().length === 0) {
      return "Enter a city, address, or warehouse location.";
    }
    return null;
  }

  async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    this.submitted.set(true);
    this.error.set(null);
    this.fieldErrors.set({});

    const trimmedName = this.name().trim();
    const code = this.currency().trim().toUpperCase();

    if (
      trimmedName.length < 2 ||
      !/^[A-Z]{3}$/.test(code) ||
      this.hasInvalidStore()
    ) {
      return;
    }

    const storesPayload: CreateStoreRequest[] = this.stores().map((store) => {
      const storeName = store.name.trim();
      return storeName
        ? { name: storeName, location: store.location.trim() }
        : { location: store.location.trim() };
    });

    this.saving.set(true);
    try {
      await this.workspace.createEnterprise({
        name: trimmedName,
        currency: code,
        stores: storesPayload,
      });
      await this.router.navigate(["/app/dashboard"]);
    } catch (error) {
      const failure = toApiFailure(
        error,
        "We could not create this enterprise. Check your entries and try again.",
      );
      this.error.set(failure.message);
      this.fieldErrors.set(failure.fieldErrors);
    } finally {
      this.saving.set(false);
    }
  }
}
