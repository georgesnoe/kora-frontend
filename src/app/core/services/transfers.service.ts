import { HttpClient } from "@angular/common/http";
import { inject, Service, signal } from "@angular/core";
import { firstValueFrom } from "rxjs";
import type {
  CreateTransferRequest,
  Transfer,
  UpdateTransferRequest,
} from "../models/commerce.models";
import { toApiFailure } from "../utils/api-error";
import { apiUrl } from "../utils/api-url";
import { WorkspaceService } from "./workspace.service";

/** Inter-store stock transfers for the active enterprise. */
@Service()
export class TransfersService {
  private readonly http = inject(HttpClient);
  private readonly workspace = inject(WorkspaceService);

  readonly transfers = signal<readonly Transfer[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  private loadedFor: string | null = null;

  async load(force = false): Promise<void> {
    const enterpriseId = this.workspace.activeEnterpriseId();
    if (!enterpriseId) {
      this.transfers.set([]);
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
      this.transfers.set(
        await firstValueFrom(
          this.http.get<readonly Transfer[]>(
            apiUrl(`/api/enterprises/${enterpriseId}/transfers`),
          ),
        ),
      );
    } catch (error) {
      this.error.set(
        toApiFailure(error, "Impossible de charger les transferts.").message,
      );
    } finally {
      this.loading.set(false);
    }
  }

  async create(input: CreateTransferRequest): Promise<Transfer> {
    const transfer = await firstValueFrom(
      this.http.post<Transfer>(
        apiUrl(`/api/enterprises/${this.enterpriseId()}/transfers`),
        input,
      ),
    );
    this.transfers.update((items) => [transfer, ...items]);
    return transfer;
  }

  async update(
    transferId: string,
    input: UpdateTransferRequest,
  ): Promise<Transfer> {
    const transfer = await firstValueFrom(
      this.http.put<Transfer>(
        apiUrl(
          `/api/enterprises/${this.enterpriseId()}/transfers/${transferId}`,
        ),
        input,
      ),
    );
    this.replace(transfer);
    return transfer;
  }

  async action(
    transferId: string,
    action: "ship" | "complete" | "cancel",
  ): Promise<Transfer> {
    const transfer = await firstValueFrom(
      this.http.post<Transfer>(
        apiUrl(
          `/api/enterprises/${this.enterpriseId()}/transfers/${transferId}/${action}`,
        ),
        {},
      ),
    );
    this.replace(transfer);
    await this.workspace.refresh();
    return transfer;
  }

  transferById(transferId: string): Transfer | null {
    return this.transfers().find((item) => item.id === transferId) ?? null;
  }

  private enterpriseId(): string {
    const id = this.workspace.activeEnterpriseId();
    if (!id) {
      throw new Error("Aucune entreprise n'est sélectionnée.");
    }
    return id;
  }

  private replace(transfer: Transfer): void {
    this.transfers.update((items) =>
      items.map((item) => (item.id === transfer.id ? transfer : item)),
    );
  }
}
