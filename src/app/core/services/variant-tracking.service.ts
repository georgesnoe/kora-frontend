import { HttpClient } from "@angular/common/http";
import { inject, Service, signal } from "@angular/core";
import { firstValueFrom } from "rxjs";
import type {
  Batch,
  CreateBatchRequest,
  CreatePackagingRequest,
  CreateSerialNumberRequest,
  Packaging,
  SerialNumber,
  UpdateBatchRequest,
  UpdatePackagingRequest,
  UpdateSerialNumberRequest,
} from "../models/commerce.models";
import { toApiFailure } from "../utils/api-error";
import { apiUrl } from "../utils/api-url";
import { WorkspaceService } from "./workspace.service";

export interface VariantContext {
  readonly productId: string;
  readonly variantId: string;
}

/** Batches, serial numbers and packaging conversions of one variant. */
@Service()
export class VariantTrackingService {
  private readonly http = inject(HttpClient);
  private readonly workspace = inject(WorkspaceService);

  readonly batches = signal<readonly Batch[]>([]);
  readonly serialNumbers = signal<readonly SerialNumber[]>([]);
  readonly packagings = signal<readonly Packaging[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  private readonly context = signal<VariantContext | null>(null);
  private loadedKey: string | null = null;

  async load(context: VariantContext, force = false): Promise<void> {
    const key = `${context.productId}:${context.variantId}`;
    if (!force && this.loadedKey === key) {
      return;
    }

    this.context.set(context);
    this.loadedKey = key;
    this.batches.set([]);
    this.serialNumbers.set([]);
    this.packagings.set([]);
    this.loading.set(true);
    this.error.set(null);
    try {
      const [batches, serialNumbers, packagings] = await Promise.all([
        firstValueFrom(
          this.http.get<readonly Batch[]>(apiUrl(`${this.basePath()}/batches`)),
        ),
        firstValueFrom(
          this.http.get<readonly SerialNumber[]>(
            apiUrl(`${this.basePath()}/serial-numbers`),
          ),
        ),
        firstValueFrom(
          this.http.get<readonly Packaging[]>(
            apiUrl(`${this.basePath()}/packagings`),
          ),
        ),
      ]);
      this.batches.set(batches);
      this.serialNumbers.set(serialNumbers);
      this.packagings.set(packagings);
    } catch (error) {
      this.error.set(
        toApiFailure(error, "Impossible de charger le suivi des variantes.").message,
      );
    } finally {
      this.loading.set(false);
    }
  }

  clear(): void {
    this.context.set(null);
    this.loadedKey = null;
    this.batches.set([]);
    this.serialNumbers.set([]);
    this.packagings.set([]);
  }

  async createBatch(input: CreateBatchRequest): Promise<Batch> {
    const batch = await firstValueFrom(
      this.http.post<Batch>(apiUrl(`${this.basePath()}/batches`), input),
    );
    this.batches.update((items) => [batch, ...items]);
    return batch;
  }

  async updateBatch(
    batchId: string,
    input: UpdateBatchRequest,
  ): Promise<Batch> {
    const batch = await firstValueFrom(
      this.http.put<Batch>(
        apiUrl(`${this.basePath()}/batches/${batchId}`),
        input,
      ),
    );
    this.batches.update((items) =>
      items.map((item) => (item.id === batch.id ? batch : item)),
    );
    return batch;
  }

  async deleteBatch(batchId: string): Promise<void> {
    await firstValueFrom(
      this.http.delete<void>(apiUrl(`${this.basePath()}/batches/${batchId}`)),
    );
    this.batches.update((items) => items.filter((item) => item.id !== batchId));
  }

  async createSerial(input: CreateSerialNumberRequest): Promise<SerialNumber> {
    const serial = await firstValueFrom(
      this.http.post<SerialNumber>(
        apiUrl(`${this.basePath()}/serial-numbers`),
        input,
      ),
    );
    this.serialNumbers.update((items) => [serial, ...items]);
    return serial;
  }

  async updateSerial(
    serialId: string,
    input: UpdateSerialNumberRequest,
  ): Promise<SerialNumber> {
    const serial = await firstValueFrom(
      this.http.put<SerialNumber>(
        apiUrl(`${this.basePath()}/serial-numbers/${serialId}`),
        input,
      ),
    );
    this.serialNumbers.update((items) =>
      items.map((item) => (item.id === serial.id ? serial : item)),
    );
    return serial;
  }

  async deleteSerial(serialId: string): Promise<void> {
    await firstValueFrom(
      this.http.delete<void>(
        apiUrl(`${this.basePath()}/serial-numbers/${serialId}`),
      ),
    );
    this.serialNumbers.update((items) =>
      items.filter((item) => item.id !== serialId),
    );
  }

  async createPackaging(input: CreatePackagingRequest): Promise<Packaging> {
    const packaging = await firstValueFrom(
      this.http.post<Packaging>(apiUrl(`${this.basePath()}/packagings`), input),
    );
    this.packagings.update((items) => [...items, packaging]);
    return packaging;
  }

  async updatePackaging(
    packagingId: string,
    input: UpdatePackagingRequest,
  ): Promise<Packaging> {
    const packaging = await firstValueFrom(
      this.http.put<Packaging>(
        apiUrl(`${this.basePath()}/packagings/${packagingId}`),
        input,
      ),
    );
    this.packagings.update((items) =>
      items.map((item) => (item.id === packaging.id ? packaging : item)),
    );
    return packaging;
  }

  async deletePackaging(packagingId: string): Promise<void> {
    await firstValueFrom(
      this.http.delete<void>(
        apiUrl(`${this.basePath()}/packagings/${packagingId}`),
      ),
    );
    this.packagings.update((items) =>
      items.filter((item) => item.id !== packagingId),
    );
  }

  private basePath(): string {
    const context = this.context();
    const enterpriseId = this.workspace.activeEnterpriseId();
    if (!context || !enterpriseId) {
      throw new Error("Sélectionnez d'abord une variante de produit.");
    }
    return `/api/enterprises/${enterpriseId}/products/${context.productId}/variants/${context.variantId}`;
  }
}
