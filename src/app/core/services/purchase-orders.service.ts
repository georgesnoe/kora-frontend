import { HttpClient } from "@angular/common/http";
import { inject, Service, signal } from "@angular/core";
import { firstValueFrom } from "rxjs";
import type {
  CreatePurchaseOrderRequest,
  PurchaseOrder,
  ReceivePurchaseOrderRequest,
  UpdatePurchaseOrderRequest,
} from "../models/commerce.models";
import { toApiFailure } from "../utils/api-error";
import { apiUrl } from "../utils/api-url";
import { WorkspaceService } from "./workspace.service";

/** Supplier orders and goods receipt for the active enterprise. */
@Service()
export class PurchaseOrdersService {
  private readonly http = inject(HttpClient);
  private readonly workspace = inject(WorkspaceService);

  readonly orders = signal<readonly PurchaseOrder[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  private loadedFor: string | null = null;

  async load(force = false): Promise<void> {
    const enterpriseId = this.workspace.activeEnterpriseId();
    if (!enterpriseId) {
      this.orders.set([]);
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
      this.orders.set(
        await firstValueFrom(
          this.http.get<readonly PurchaseOrder[]>(
            apiUrl(`/api/enterprises/${enterpriseId}/purchase-orders`),
          ),
        ),
      );
    } catch (error) {
      this.error.set(
        toApiFailure(error, "Impossible de charger les bons de commande.").message,
      );
    } finally {
      this.loading.set(false);
    }
  }

  async create(input: CreatePurchaseOrderRequest): Promise<PurchaseOrder> {
    const order = await firstValueFrom(
      this.http.post<PurchaseOrder>(
        apiUrl(`/api/enterprises/${this.enterpriseId()}/purchase-orders`),
        input,
      ),
    );
    this.orders.update((items) => [order, ...items]);
    return order;
  }

  async update(
    orderId: string,
    input: UpdatePurchaseOrderRequest,
  ): Promise<PurchaseOrder> {
    const order = await firstValueFrom(
      this.http.put<PurchaseOrder>(
        apiUrl(
          `/api/enterprises/${this.enterpriseId()}/purchase-orders/${orderId}`,
        ),
        input,
      ),
    );
    this.replace(order);
    return order;
  }

  async action(
    orderId: string,
    action: "send" | "cancel",
  ): Promise<PurchaseOrder> {
    const order = await firstValueFrom(
      this.http.post<PurchaseOrder>(
        apiUrl(
          `/api/enterprises/${this.enterpriseId()}/purchase-orders/${orderId}/${action}`,
        ),
        {},
      ),
    );
    this.replace(order);
    return order;
  }

  async receive(
    orderId: string,
    input: ReceivePurchaseOrderRequest,
  ): Promise<PurchaseOrder> {
    const order = await firstValueFrom(
      this.http.post<PurchaseOrder>(
        apiUrl(
          `/api/enterprises/${this.enterpriseId()}/purchase-orders/${orderId}/receive`,
        ),
        input,
      ),
    );
    this.replace(order);
    await this.workspace.refresh();
    return order;
  }

  orderById(orderId: string): PurchaseOrder | null {
    return this.orders().find((order) => order.id === orderId) ?? null;
  }

  private enterpriseId(): string {
    const id = this.workspace.activeEnterpriseId();
    if (!id) {
      throw new Error("Aucune entreprise n'est sélectionnée.");
    }
    return id;
  }

  private replace(order: PurchaseOrder): void {
    this.orders.update((items) =>
      items.map((item) => (item.id === order.id ? order : item)),
    );
  }
}
