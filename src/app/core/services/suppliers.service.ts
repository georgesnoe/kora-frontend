import { HttpClient } from "@angular/common/http";
import { inject, Service, signal } from "@angular/core";
import { firstValueFrom } from "rxjs";
import type {
  CreateSupplierRequest,
  Supplier,
  UpdateSupplierRequest,
} from "../models/commerce.models";
import { apiUrl } from "../utils/api-url";
import { toApiFailure } from "../utils/api-error";
import { WorkspaceService } from "./workspace.service";

/** Supplier directory for the active enterprise. */
@Service()
export class SuppliersService {
  private readonly http = inject(HttpClient);
  private readonly workspace = inject(WorkspaceService);

  readonly suppliers = signal<readonly Supplier[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  private loadedFor: string | null = null;

  async load(force = false): Promise<void> {
    const enterpriseId = this.workspace.activeEnterpriseId();
    if (!enterpriseId) {
      this.suppliers.set([]);
      this.loadedFor = null;
      return;
    }
    if (!force && this.loadedFor === enterpriseId) {
      return;
    }

    this.loadedFor = enterpriseId;
    this.loading.set(true);
    this.error.set(null);
    try {
      const suppliers = await firstValueFrom(
        this.http.get<readonly Supplier[]>(
          apiUrl(`/api/enterprises/${enterpriseId}/suppliers`),
        ),
      );
      this.suppliers.set(suppliers);
    } catch (error) {
      this.error.set(
        toApiFailure(error, "Impossible de charger les fournisseurs.").message,
      );
    } finally {
      this.loading.set(false);
    }
  }

  async create(input: CreateSupplierRequest): Promise<Supplier> {
    const enterpriseId = this.workspace.activeEnterpriseId();
    if (!enterpriseId) {
      throw new Error("Aucune entreprise n'est sélectionnée.");
    }
    const supplier = await firstValueFrom(
      this.http.post<Supplier>(
        apiUrl(`/api/enterprises/${enterpriseId}/suppliers`),
        input,
      ),
    );
    this.suppliers.update((items) =>
      [...items, supplier].sort((a, b) => a.name.localeCompare(b.name)),
    );
    return supplier;
  }

  async update(
    supplierId: string,
    input: UpdateSupplierRequest,
  ): Promise<Supplier> {
    const enterpriseId = this.workspace.activeEnterpriseId();
    if (!enterpriseId) {
      throw new Error("Aucune entreprise n'est sélectionnée.");
    }
    const supplier = await firstValueFrom(
      this.http.put<Supplier>(
        apiUrl(`/api/enterprises/${enterpriseId}/suppliers/${supplierId}`),
        input,
      ),
    );
    this.replace(supplier);
    return supplier;
  }

  async remove(supplierId: string): Promise<void> {
    const enterpriseId = this.workspace.activeEnterpriseId();
    if (!enterpriseId) {
      throw new Error("Aucune entreprise n'est sélectionnée.");
    }
    await firstValueFrom(
      this.http.delete<void>(
        apiUrl(`/api/enterprises/${enterpriseId}/suppliers/${supplierId}`),
      ),
    );
    this.suppliers.update((items) =>
      items.filter((item) => item.id !== supplierId),
    );
  }

  private replace(supplier: Supplier): void {
    this.suppliers.update((items) =>
      items.map((item) => (item.id === supplier.id ? supplier : item)),
    );
  }
}
