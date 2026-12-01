import { HttpClient } from "@angular/common/http";
import { inject, Service, signal } from "@angular/core";
import { firstValueFrom } from "rxjs";
import type {
  CreateInventoryRequest,
  Inventory,
  UpdateInventoryRequest,
} from "../models/commerce.models";
import { toApiFailure } from "../utils/api-error";
import { apiUrl } from "../utils/api-url";
import { WorkspaceService } from "./workspace.service";

/** Stocktaking sessions and variance posting for a store. */
@Service()
export class InventoriesService {
  private readonly http = inject(HttpClient);
  private readonly workspace = inject(WorkspaceService);

  readonly inventories = signal<readonly Inventory[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  private loadedFor: string | null = null;

  async load(storeId?: string, force = false): Promise<void> {
    const enterpriseId = this.workspace.activeEnterpriseId();
    if (!enterpriseId || !storeId) {
      this.inventories.set([]);
      this.loadedFor = null;
      return;
    }
    const cacheKey = `${enterpriseId}:${storeId}`;
    if (!force && this.loadedFor === cacheKey) {
      return;
    }

    this.loadedFor = cacheKey;
    this.loading.set(true);
    this.error.set(null);
    try {
      this.inventories.set(
        await firstValueFrom(
          this.http.get<readonly Inventory[]>(
            apiUrl(
              `/api/enterprises/${enterpriseId}/stores/${storeId}/inventories`,
            ),
          ),
        ),
      );
    } catch (error) {
      this.error.set(
        toApiFailure(error, "Impossible de charger les inventaires.").message,
      );
    } finally {
      this.loading.set(false);
    }
  }

  async create(
    storeId: string,
    input: CreateInventoryRequest,
  ): Promise<Inventory> {
    const inventory = await firstValueFrom(
      this.http.post<Inventory>(
        apiUrl(
          `/api/enterprises/${this.enterpriseId()}/stores/${storeId}/inventories`,
        ),
        input,
      ),
    );
    this.inventories.update((items) => [inventory, ...items]);
    return inventory;
  }

  async update(
    storeId: string,
    inventoryId: string,
    input: UpdateInventoryRequest,
  ): Promise<Inventory> {
    const inventory = await firstValueFrom(
      this.http.put<Inventory>(
        apiUrl(this.inventoryPath(storeId, inventoryId)),
        input,
      ),
    );
    this.replace(inventory);
    return inventory;
  }

  async action(
    storeId: string,
    inventoryId: string,
    action: "start" | "complete" | "cancel",
  ): Promise<Inventory> {
    const inventory = await firstValueFrom(
      this.http.post<Inventory>(
        apiUrl(`${this.inventoryPath(storeId, inventoryId)}/${action}`),
        {},
      ),
    );
    this.replace(inventory);
    if (action === "complete") {
      await this.workspace.refresh();
    }
    return inventory;
  }

  inventoryById(inventoryId: string): Inventory | null {
    return this.inventories().find((item) => item.id === inventoryId) ?? null;
  }

  private inventoryPath(storeId: string, inventoryId: string): string {
    return `/api/enterprises/${this.enterpriseId()}/stores/${storeId}/inventories/${inventoryId}`;
  }

  private enterpriseId(): string {
    const id = this.workspace.activeEnterpriseId();
    if (!id) {
      throw new Error("Aucune entreprise n'est sélectionnée.");
    }
    return id;
  }

  private replace(inventory: Inventory): void {
    this.inventories.update((items) =>
      items.map((item) => (item.id === inventory.id ? inventory : item)),
    );
  }
}
