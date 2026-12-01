import { HttpClient } from "@angular/common/http";
import { inject, Service, signal } from "@angular/core";
import { firstValueFrom } from "rxjs";
import type {
  CreatePaymentRequest,
  CreateSaleRequest,
  Payment,
  Sale,
  UpdateSaleRequest,
} from "../models/commerce.models";
import { toApiFailure } from "../utils/api-error";
import { apiUrl } from "../utils/api-url";
import { WorkspaceService } from "./workspace.service";

/** Store sales, fulfilment and their payments. */
@Service()
export class SalesService {
  private readonly http = inject(HttpClient);
  private readonly workspace = inject(WorkspaceService);

  readonly sales = signal<readonly Sale[]>([]);
  readonly payments = signal<readonly Payment[]>([]);
  readonly paymentsForSaleId = signal<string | null>(null);
  readonly loading = signal(false);
  readonly paymentsLoading = signal(false);
  readonly error = signal<string | null>(null);

  private loadedFor: string | null = null;

  async load(storeId?: string, force = false): Promise<void> {
    const enterpriseId = this.workspace.activeEnterpriseId();
    if (!enterpriseId || !storeId) {
      this.sales.set([]);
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
      this.sales.set(
        await firstValueFrom(
          this.http.get<readonly Sale[]>(
            apiUrl(`/api/enterprises/${enterpriseId}/stores/${storeId}/sales`),
          ),
        ),
      );
    } catch (error) {
      this.error.set(toApiFailure(error, "Impossible de charger les ventes.").message);
    } finally {
      this.loading.set(false);
    }
  }

  async loadPayments(storeId: string, saleId: string): Promise<void> {
    this.paymentsForSaleId.set(saleId);
    this.paymentsLoading.set(true);
    try {
      this.payments.set(
        await firstValueFrom(
          this.http.get<readonly Payment[]>(
            apiUrl(this.paymentPath(storeId, saleId)),
          ),
        ),
      );
    } catch (error) {
      this.error.set(
        toApiFailure(error, "Impossible de charger les paiements.").message,
      );
    } finally {
      this.paymentsLoading.set(false);
    }
  }

  clearPayments(): void {
    this.payments.set([]);
    this.paymentsForSaleId.set(null);
  }

  async create(storeId: string, input: CreateSaleRequest): Promise<Sale> {
    const sale = await firstValueFrom(
      this.http.post<Sale>(
        apiUrl(
          `/api/enterprises/${this.enterpriseId()}/stores/${storeId}/sales`,
        ),
        input,
      ),
    );
    this.sales.update((items) => [sale, ...items]);
    return sale;
  }

  async update(
    storeId: string,
    saleId: string,
    input: UpdateSaleRequest,
  ): Promise<Sale> {
    const sale = await firstValueFrom(
      this.http.put<Sale>(
        apiUrl(
          `/api/enterprises/${this.enterpriseId()}/stores/${storeId}/sales/${saleId}`,
        ),
        input,
      ),
    );
    this.replace(sale);
    return sale;
  }

  async action(
    storeId: string,
    saleId: string,
    action: "complete" | "cancel" | "refund",
  ): Promise<Sale> {
    const sale = await firstValueFrom(
      this.http.post<Sale>(
        apiUrl(
          `/api/enterprises/${this.enterpriseId()}/stores/${storeId}/sales/${saleId}/${action}`,
        ),
        {},
      ),
    );
    this.replace(sale);
    await this.workspace.refresh();
    return sale;
  }

  async recordPayment(
    storeId: string,
    saleId: string,
    input: CreatePaymentRequest,
  ): Promise<Payment> {
    const payment = await firstValueFrom(
      this.http.post<Payment>(apiUrl(this.paymentPath(storeId, saleId)), input),
    );
    if (this.paymentsForSaleId() === saleId) {
      this.payments.update((items) => [payment, ...items]);
    }
    this.sales.update((items) =>
      items.map((sale) =>
        sale.id === saleId
          ? {
              ...sale,
              amountPaid: sale.amountPaid + payment.amount,
              amountDue: Math.max(0, sale.amountDue - payment.amount),
            }
          : sale,
      ),
    );
    return payment;
  }

  async deletePayment(
    storeId: string,
    saleId: string,
    paymentId: string,
  ): Promise<void> {
    await firstValueFrom(
      this.http.delete<void>(
        apiUrl(`${this.paymentPath(storeId, saleId)}/${paymentId}`),
      ),
    );
    const removed = this.payments().find((item) => item.id === paymentId);
    this.payments.update((items) =>
      items.filter((item) => item.id !== paymentId),
    );
    if (removed) {
      this.sales.update((items) =>
        items.map((sale) =>
          sale.id === saleId
            ? {
                ...sale,
                amountPaid: Math.max(0, sale.amountPaid - removed.amount),
                amountDue: sale.amountDue + removed.amount,
              }
            : sale,
        ),
      );
    }
  }

  saleById(saleId: string): Sale | null {
    return this.sales().find((sale) => sale.id === saleId) ?? null;
  }

  private paymentPath(storeId: string, saleId: string): string {
    return `/api/enterprises/${this.enterpriseId()}/stores/${storeId}/sales/${saleId}/payments`;
  }

  private enterpriseId(): string {
    const id = this.workspace.activeEnterpriseId();
    if (!id) {
      throw new Error("Aucune entreprise n'est sélectionnée.");
    }
    return id;
  }

  private replace(sale: Sale): void {
    this.sales.update((items) =>
      items.map((item) => (item.id === sale.id ? sale : item)),
    );
  }
}
