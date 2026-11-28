import { isPlatformBrowser } from "@angular/common";
import { HttpClient } from "@angular/common/http";
import { computed, inject, PLATFORM_ID, Service, signal } from "@angular/core";
import { firstValueFrom } from "rxjs";
import { environment } from "../../../environments/environment";
import type {
  Category,
  CreateCategoryRequest,
  CreateEnterpriseRequest,
  CreateProductRequest,
  CreateStockMovementRequest,
  CreateStockRequest,
  CreateStoreRequest,
  CreateVariantRequest,
  Enterprise,
  MovementRow,
  Product,
  ProductRow,
  StockLevel,
  StockMovement,
  Store,
  StoreSummary,
  UpdateCategoryRequest,
  UpdateEnterpriseRequest,
  UpdateProductRequest,
  UpdateStoreRequest,
  UpdateVariantRequest,
  Variant,
  VariantRow,
  VariantStoreStock,
} from "../models/inventory.models";
import { isToday } from "../utils/inventory-format";
import { toApiFailure } from "../utils/api-error";

/**
 * API-backed inventory workspace.
 *
 * The Kora API is the source of truth for enterprises, stores, categories,
 * products, variants, stock levels, and movements. This service loads the
 * active enterprise into signals and keeps those signals consistent after
 * writes so every page reacts without a manual refresh.
 */
const ACTIVE_ENTERPRISE_STORAGE_KEY = "kora.activeEnterpriseId";
const API_BATCH_SIZE = 8;

async function mapInBatches<T, R>(
  items: readonly T[],
  mapper: (item: T) => Promise<R>,
): Promise<R[]> {
  const result: R[] = [];
  for (let index = 0; index < items.length; index += API_BATCH_SIZE) {
    const batch = items.slice(index, index + API_BATCH_SIZE);
    result.push(...(await Promise.all(batch.map(mapper))));
  }
  return result;
}

@Service()
export class WorkspaceService {
  private readonly http = inject(HttpClient);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly enterprisesState = signal<readonly Enterprise[]>([]);
  private readonly activeEnterpriseIdState = signal<string | null>(
    this.restoreActiveEnterpriseId(),
  );
  private readonly storesState = signal<readonly Store[]>([]);
  private readonly categoriesState = signal<readonly Category[]>([]);
  private readonly productsState = signal<readonly Product[]>([]);
  private readonly variantsState = signal<readonly Variant[]>([]);
  private readonly stocksState = signal<readonly StockLevel[]>([]);
  private readonly movementsState = signal<readonly StockMovement[]>([]);
  private workspaceLoadGeneration = 0;

  readonly enterprises = this.enterprisesState.asReadonly();
  readonly activeEnterpriseId = this.activeEnterpriseIdState.asReadonly();
  readonly stores = this.storesState.asReadonly();
  readonly categories = this.categoriesState.asReadonly();
  readonly products = this.productsState.asReadonly();
  readonly variants = this.variantsState.asReadonly();
  readonly stocks = this.stocksState.asReadonly();
  readonly movements = this.movementsState.asReadonly();

  readonly loading = signal(false);
  readonly ready = signal(false);
  readonly error = signal<string | null>(null);

  readonly activeEnterprise = computed<Enterprise | null>(() => {
    const id = this.activeEnterpriseIdState();
    return this.enterprisesState().find((item) => item.id === id) ?? null;
  });

  readonly currency = computed(
    () => this.activeEnterprise()?.currency ?? "USD",
  );

  readonly hasEnterprises = computed(() => this.enterprisesState().length > 0);

  readonly productRows = computed<readonly ProductRow[]>(() => {
    const variantsByProduct = new Map<string, Variant[]>();
    for (const variant of this.variantsState()) {
      const list = variantsByProduct.get(variant.productId);
      if (list) {
        list.push(variant);
      } else {
        variantsByProduct.set(variant.productId, [variant]);
      }
    }

    const stocksByVariant = new Map<string, StockLevel[]>();
    for (const stock of this.stocksState()) {
      const list = stocksByVariant.get(stock.variantId);
      if (list) {
        list.push(stock);
      } else {
        stocksByVariant.set(stock.variantId, [stock]);
      }
    }

    return this.productsState().map((product) => {
      const variants = variantsByProduct.get(product.id) ?? [];
      const variantRows = variants.map((variant) => {
        const variantStocks = stocksByVariant.get(variant.id) ?? [];
        const stores = this.storesState().map<VariantStoreStock>((store) => {
          const stock =
            variantStocks.find((item) => item.storeId === store.id) ?? null;
          return {
            store,
            stock,
            quantity: stock?.quantity ?? 0,
          };
        });

        return {
          variant,
          stores,
          totalQuantity: stores.reduce((total, row) => total + row.quantity, 0),
        } satisfies VariantRow;
      });

      return {
        product,
        variants: variantRows,
        totalQuantity: variantRows.reduce(
          (total, row) => total + row.totalQuantity,
          0,
        ),
        stockLines: variantRows.reduce(
          (total, row) =>
            total + row.stores.filter((store) => store.stock !== null).length,
          0,
        ),
      } satisfies ProductRow;
    });
  });

  readonly storeSummaries = computed<readonly StoreSummary[]>(() => {
    const stocksByStore = new Map<string, StockLevel[]>();
    for (const stock of this.stocksState()) {
      const list = stocksByStore.get(stock.storeId);
      if (list) {
        list.push(stock);
      } else {
        stocksByStore.set(stock.storeId, [stock]);
      }
    }

    return this.storesState().map((store) => {
      const stock = stocksByStore.get(store.id) ?? [];
      return {
        store,
        units: stock.reduce((total, item) => total + item.quantity, 0),
        stockLines: stock.length,
        variants: new Set(stock.map((item) => item.variantId)).size,
        emptyLines: stock.filter((item) => item.quantity <= 0).length,
      } satisfies StoreSummary;
    });
  });

  readonly movementRows = computed<readonly MovementRow[]>(() => {
    const stocks = new Map(
      this.stocksState().map((stock) => [stock.id, stock]),
    );
    const stores = new Map(
      this.storesState().map((store) => [store.id, store]),
    );

    return this.movementsState()
      .map((movement) => {
        const stock = stocks.get(movement.stockId);
        const store = stock ? stores.get(stock.storeId) : undefined;
        return stock && store ? { movement, stock, store } : null;
      })
      .filter((row): row is MovementRow => row !== null)
      .slice()
      .sort(
        (a, b) =>
          new Date(b.movement.occurredAt).getTime() -
          new Date(a.movement.occurredAt).getTime(),
      );
  });

  readonly movementsToday = computed<readonly MovementRow[]>(() =>
    this.movementRows().filter((row) => isToday(row.movement.occurredAt)),
  );

  readonly entriesToday = computed(() =>
    this.movementsToday()
      .filter((row) => row.movement.type === "IN")
      .reduce((total, row) => total + row.movement.quantity, 0),
  );

  readonly exitsToday = computed(() =>
    this.movementsToday()
      .filter((row) => row.movement.type === "OUT")
      .reduce((total, row) => total + row.movement.quantity, 0),
  );

  readonly unitsOnHand = computed(() =>
    this.stocksState().reduce((total, stock) => total + stock.quantity, 0),
  );

  readonly totalStockLines = computed(() => this.stocksState().length);

  readonly totalVariants = computed(() => this.variantsState().length);

  readonly outOfStockLines = computed<readonly StockLevel[]>(() =>
    this.stocksState().filter((stock) => stock.quantity <= 0),
  );

  readonly unstockedVariants = computed<readonly Variant[]>(() => {
    const stocked = new Set(this.stocksState().map((stock) => stock.variantId));
    return this.variantsState().filter((variant) => !stocked.has(variant.id));
  });

  readonly productsWithoutVariants = computed<readonly Product[]>(() => {
    const withVariants = new Set(
      this.variantsState().map((variant) => variant.productId),
    );
    return this.productsState().filter(
      (product) => !withVariants.has(product.id),
    );
  });

  readonly movementCount = computed(() => this.movementsState().length);

  readonly categoryRows = computed(() => {
    const byCategory = new Map<string, number>();
    for (const stock of this.stocksState()) {
      byCategory.set(
        stock.categoryName,
        (byCategory.get(stock.categoryName) ?? 0) + stock.quantity,
      );
    }

    const total = [...byCategory.values()].reduce(
      (sum, value) => sum + value,
      0,
    );

    return [...byCategory.entries()]
      .map(([category, quantity]) => ({
        category,
        quantity,
        share: total > 0 ? (quantity / total) * 100 : 0,
      }))
      .sort((a, b) => b.quantity - a.quantity);
  });

  /** Loads the caller's enterprises and the first (or remembered) workspace. */
  async loadEnterprises(): Promise<void> {
    const loadId = ++this.workspaceLoadGeneration;
    this.loading.set(true);
    this.error.set(null);

    try {
      const enterprises = await firstValueFrom(
        this.http.get<readonly Enterprise[]>(this.url("/api/enterprises")),
      );
      if (loadId !== this.workspaceLoadGeneration) {
        return;
      }
      this.enterprisesState.set(enterprises);

      const current = this.activeEnterpriseIdState();
      const next =
        enterprises.find((item) => item.id === current)?.id ??
        enterprises[0]?.id ??
        null;

      if (next) {
        this.setActiveEnterpriseId(next);
        await this.loadEnterpriseData(next, loadId);
      } else {
        this.setActiveEnterpriseId(null);
        this.clearWorkspaceData();
        this.loading.set(false);
        this.ready.set(true);
      }
    } catch (error) {
      if (loadId === this.workspaceLoadGeneration) {
        this.error.set(
          toApiFailure(error, "We could not load your enterprises.").message,
        );
      }
    } finally {
      if (loadId === this.workspaceLoadGeneration) {
        this.loading.set(false);
        this.ready.set(true);
      }
    }
  }

  async selectEnterprise(enterpriseId: string): Promise<void> {
    if (enterpriseId === this.activeEnterpriseIdState()) {
      return;
    }

    this.loading.set(true);
    this.error.set(null);
    this.setActiveEnterpriseId(enterpriseId);
    this.clearWorkspaceData();
    const loadId = ++this.workspaceLoadGeneration;

    try {
      await this.loadEnterpriseData(enterpriseId, loadId);
    } catch (error) {
      if (loadId === this.workspaceLoadGeneration) {
        this.error.set(
          toApiFailure(error, "We could not load this enterprise.").message,
        );
      }
    } finally {
      if (loadId === this.workspaceLoadGeneration) {
        this.loading.set(false);
      }
    }
  }

  async refresh(): Promise<void> {
    const id = this.activeEnterpriseIdState();
    if (!id) {
      await this.loadEnterprises();
      return;
    }

    const loadId = ++this.workspaceLoadGeneration;
    this.loading.set(true);
    this.error.set(null);
    try {
      await this.loadEnterpriseData(id, loadId);
    } catch (error) {
      if (loadId === this.workspaceLoadGeneration) {
        this.error.set(
          toApiFailure(error, "We could not refresh this workspace.").message,
        );
      }
    } finally {
      if (loadId === this.workspaceLoadGeneration) {
        this.loading.set(false);
      }
    }
  }

  async createEnterprise(input: CreateEnterpriseRequest): Promise<Enterprise> {
    const enterprise = await firstValueFrom(
      this.http.post<Enterprise>(this.url("/api/enterprises"), input),
    );

    this.enterprisesState.update((items) =>
      [...items, enterprise].sort((a, b) => a.name.localeCompare(b.name)),
    );
    this.setActiveEnterpriseId(enterprise.id);
    this.clearWorkspaceData();
    const loadId = ++this.workspaceLoadGeneration;
    await this.loadEnterpriseData(enterprise.id, loadId);
    return enterprise;
  }

  async updateEnterprise(
    enterpriseId: string,
    input: UpdateEnterpriseRequest,
  ): Promise<Enterprise> {
    const enterprise = await firstValueFrom(
      this.http.put<Enterprise>(
        this.url(`/api/enterprises/${enterpriseId}`),
        input,
      ),
    );

    this.enterprisesState.update((items) =>
      items.map((item) => (item.id === enterprise.id ? enterprise : item)),
    );
    return enterprise;
  }

  async createStore(
    enterpriseId: string,
    input: CreateStoreRequest,
  ): Promise<Store> {
    const store = await firstValueFrom(
      this.http.post<Store>(
        this.url(`/api/enterprises/${enterpriseId}/stores`),
        input,
      ),
    );
    this.storesState.update((items) => [...items, store]);
    return store;
  }

  async updateStore(
    enterpriseId: string,
    storeId: string,
    input: UpdateStoreRequest,
  ): Promise<Store> {
    const store = await firstValueFrom(
      this.http.put<Store>(
        this.url(`/api/enterprises/${enterpriseId}/stores/${storeId}`),
        input,
      ),
    );
    this.storesState.update((items) =>
      items.map((item) => (item.id === store.id ? store : item)),
    );
    return store;
  }

  async deleteStore(enterpriseId: string, storeId: string): Promise<void> {
    await firstValueFrom(
      this.http.delete<void>(
        this.url(`/api/enterprises/${enterpriseId}/stores/${storeId}`),
      ),
    );

    const removedStockIds = new Set(
      this.stocksState()
        .filter((stock) => stock.storeId === storeId)
        .map((stock) => stock.id),
    );

    this.storesState.update((items) =>
      items.filter((item) => item.id !== storeId),
    );
    this.stocksState.update((items) =>
      items.filter((item) => item.storeId !== storeId),
    );
    this.movementsState.update((items) =>
      items.filter((item) => !removedStockIds.has(item.stockId)),
    );
  }

  async createCategory(name: string): Promise<Category> {
    const body: CreateCategoryRequest = { name };
    const category = await firstValueFrom(
      this.http.post<Category>(this.url("/api/categories"), body),
    );
    this.categoriesState.update((items) =>
      [...items, category].sort((a, b) => a.name.localeCompare(b.name)),
    );
    return category;
  }

  async updateCategory(
    categoryId: string,
    input: UpdateCategoryRequest,
  ): Promise<Category> {
    const category = await firstValueFrom(
      this.http.put<Category>(this.url(`/api/categories/${categoryId}`), input),
    );
    this.categoriesState.update((items) =>
      items.map((item) => (item.id === category.id ? category : item)),
    );
    this.productsState.update((items) =>
      items.map((product) =>
        product.categoryId === category.id
          ? { ...product, categoryName: category.name }
          : product,
      ),
    );
    this.stocksState.update((items) =>
      items.map((stock) =>
        stock.categoryId === category.id
          ? { ...stock, categoryName: category.name }
          : stock,
      ),
    );
    return category;
  }

  async createProduct(
    enterpriseId: string,
    input: CreateProductRequest,
  ): Promise<Product> {
    const product = await firstValueFrom(
      this.http.post<Product>(
        this.url(`/api/enterprises/${enterpriseId}/products`),
        input,
      ),
    );
    this.productsState.update((items) =>
      [...items, product].sort((a, b) => a.name.localeCompare(b.name)),
    );
    return product;
  }

  async updateProduct(
    enterpriseId: string,
    productId: string,
    input: UpdateProductRequest,
  ): Promise<Product> {
    const product = await firstValueFrom(
      this.http.put<Product>(
        this.url(`/api/enterprises/${enterpriseId}/products/${productId}`),
        input,
      ),
    );
    this.productsState.update((items) =>
      items.map((item) => (item.id === product.id ? product : item)),
    );
    this.stocksState.update((items) =>
      items.map((stock) =>
        stock.productId === product.id
          ? {
              ...stock,
              productName: product.name,
              categoryId: product.categoryId,
              categoryName: product.categoryName,
            }
          : stock,
      ),
    );
    return product;
  }

  async createVariant(
    enterpriseId: string,
    productId: string,
    input: CreateVariantRequest,
  ): Promise<Variant> {
    const variant = await firstValueFrom(
      this.http.post<Variant>(
        this.url(
          `/api/enterprises/${enterpriseId}/products/${productId}/variants`,
        ),
        input,
      ),
    );
    this.variantsState.update((items) => [...items, variant]);
    return variant;
  }

  async updateVariant(
    enterpriseId: string,
    productId: string,
    variantId: string,
    input: UpdateVariantRequest,
  ): Promise<Variant> {
    const variant = await firstValueFrom(
      this.http.put<Variant>(
        this.url(
          `/api/enterprises/${enterpriseId}/products/${productId}/variants/${variantId}`,
        ),
        input,
      ),
    );
    this.variantsState.update((items) =>
      items.map((item) => (item.id === variant.id ? variant : item)),
    );
    this.stocksState.update((items) =>
      items.map((stock) =>
        stock.variantId === variant.id
          ? {
              ...stock,
              variantName: variant.name,
              unit: variant.unit,
              sku: variant.sku,
            }
          : stock,
      ),
    );
    return variant;
  }

  async openStock(
    enterpriseId: string,
    storeId: string,
    input: CreateStockRequest,
  ): Promise<StockLevel> {
    const stock = await firstValueFrom(
      this.http.post<StockLevel>(
        this.url(`/api/enterprises/${enterpriseId}/stores/${storeId}/stock`),
        input,
      ),
    );
    this.stocksState.update((items) => [...items, stock]);
    return stock;
  }

  async recordMovement(
    enterpriseId: string,
    storeId: string,
    stockId: string,
    input: CreateStockMovementRequest,
  ): Promise<StockMovement> {
    const movement = await firstValueFrom(
      this.http.post<StockMovement>(
        this.url(
          `/api/enterprises/${enterpriseId}/stores/${storeId}/stock/${stockId}/movements`,
        ),
        input,
      ),
    );

    this.stocksState.update((items) =>
      items.map((stock) =>
        stock.id === stockId
          ? {
              ...stock,
              quantity:
                stock.quantity +
                (movement.type === "IN"
                  ? movement.quantity
                  : -movement.quantity),
            }
          : stock,
      ),
    );
    this.movementsState.update((items) => [movement, ...items]);
    return movement;
  }

  stockForStore(storeId: string): readonly StockLevel[] {
    return this.stocksState().filter((stock) => stock.storeId === storeId);
  }

  stockById(stockId: string): StockLevel | null {
    return this.stocksState().find((stock) => stock.id === stockId) ?? null;
  }

  storeById(storeId: string): Store | null {
    return this.storesState().find((store) => store.id === storeId) ?? null;
  }

  variantsForProduct(productId: string): readonly Variant[] {
    return this.variantsState().filter(
      (variant) => variant.productId === productId,
    );
  }

  variantsWithoutStockInStore(storeId: string): readonly Variant[] {
    const stocked = new Set(
      this.stocksState()
        .filter((stock) => stock.storeId === storeId)
        .map((stock) => stock.variantId),
    );
    return this.variantsState().filter((variant) => !stocked.has(variant.id));
  }

  clearWorkspaceData(): void {
    this.workspaceLoadGeneration += 1;
    this.storesState.set([]);
    this.categoriesState.set([]);
    this.productsState.set([]);
    this.variantsState.set([]);
    this.stocksState.set([]);
    this.movementsState.set([]);
  }

  private async loadEnterpriseData(
    enterpriseId: string,
    loadId: number,
  ): Promise<void> {
    const [stores, categories, products] = await Promise.all([
      firstValueFrom(
        this.http.get<readonly Store[]>(
          this.url(`/api/enterprises/${enterpriseId}/stores`),
        ),
      ),
      firstValueFrom(
        this.http.get<readonly Category[]>(this.url("/api/categories")),
      ),
      firstValueFrom(
        this.http.get<readonly Product[]>(
          this.url(`/api/enterprises/${enterpriseId}/products`),
        ),
      ),
    ]);
    if (loadId !== this.workspaceLoadGeneration) {
      return;
    }

    const variantLists = await mapInBatches(products, (product) =>
      firstValueFrom(
        this.http.get<readonly Variant[]>(
          this.url(
            `/api/enterprises/${enterpriseId}/products/${product.id}/variants`,
          ),
        ),
      ),
    );
    if (loadId !== this.workspaceLoadGeneration) {
      return;
    }

    const stockLists = await mapInBatches(stores, (store) =>
      firstValueFrom(
        this.http.get<readonly StockLevel[]>(
          this.url(`/api/enterprises/${enterpriseId}/stores/${store.id}/stock`),
        ),
      ),
    );
    if (loadId !== this.workspaceLoadGeneration) {
      return;
    }

    const stocks = stockLists.flat();
    const movementLists = await mapInBatches(stocks, (stock) =>
      firstValueFrom(
        this.http.get<readonly StockMovement[]>(
          this.url(
            `/api/enterprises/${enterpriseId}/stores/${stock.storeId}/stock/${stock.id}/movements`,
          ),
        ),
      ),
    );

    if (loadId !== this.workspaceLoadGeneration) {
      return;
    }

    this.storesState.set(stores);
    this.categoriesState.set(categories);
    this.productsState.set(products);
    this.variantsState.set(variantLists.flat());
    this.stocksState.set(stocks);
    this.movementsState.set(movementLists.flat());
  }

  private setActiveEnterpriseId(enterpriseId: string | null): void {
    this.activeEnterpriseIdState.set(enterpriseId);
    if (!this.isBrowser) {
      return;
    }

    try {
      if (enterpriseId) {
        window.localStorage.setItem(ACTIVE_ENTERPRISE_STORAGE_KEY, enterpriseId);
      } else {
        window.localStorage.removeItem(ACTIVE_ENTERPRISE_STORAGE_KEY);
      }
    } catch {
      // Storage unavailable in private contexts.
    }
  }

  private restoreActiveEnterpriseId(): string | null {
    if (!this.isBrowser) {
      return null;
    }

    try {
      return window.localStorage.getItem(ACTIVE_ENTERPRISE_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  private url(path: string): string {
    return `${environment.apiBaseUrl}${path}`;
  }
}
