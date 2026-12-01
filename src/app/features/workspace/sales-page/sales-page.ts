import { Component, computed, effect, inject, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatDialog } from "@angular/material/dialog";
import { MatIconModule } from "@angular/material/icon";
import { MatSnackBar, MatSnackBarModule } from "@angular/material/snack-bar";
import {
  PAYMENT_METHOD_META,
  statusMeta,
  type Payment,
  type Sale,
  type SaleStatus,
} from "../../../core/models/commerce.models";
import { SalesService } from "../../../core/services/sales.service";
import { WorkspaceService } from "../../../core/services/workspace.service";
import { toApiFailure } from "../../../core/utils/api-error";
import {
  formatDateTime,
  formatMoney,
  formatNumber,
} from "../../../core/utils/inventory-format";
import { WorkspaceEmptyState } from "../../../shared/workspace-empty-state/workspace-empty-state";
import { PaymentDialog } from "./payment-dialog";
import { SaleDialog } from "./sale-dialog";

type SaleAction = "complete" | "cancel" | "refund";

@Component({
  imports: [
    MatButtonModule,
    MatIconModule,
    MatSnackBarModule,
    WorkspaceEmptyState,
  ],
  selector: "app-sales-page",
  styleUrl: "./sales-page.scss",
  templateUrl: "./sales-page.html",
})
export class SalesPage {
  readonly workspace = inject(WorkspaceService);
  readonly salesService = inject(SalesService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  readonly statuses: readonly SaleStatus[] = [
    "DRAFT",
    "COMPLETED",
    "CANCELLED",
    "REFUNDED",
  ];
  readonly statusMeta = statusMeta;
  readonly paymentMeta = PAYMENT_METHOD_META;
  readonly money = formatMoney;
  readonly dateTime = formatDateTime;
  readonly number = formatNumber;

  readonly search = signal("");
  readonly statusFilter = signal<SaleStatus | "all">("all");
  readonly storeId = signal("");
  readonly selectedSaleId = signal<string | null>(null);

  readonly effectiveStoreId = computed(
    () => this.storeId() || this.workspace.stores()[0]?.id || "",
  );

  readonly storeStockCount = computed(() =>
    this.effectiveStoreId()
      ? this.workspace.stockForStore(this.effectiveStoreId()).length
      : 0,
  );

  readonly filtered = computed<readonly Sale[]>(() => {
    const term = this.search().trim().toLowerCase();
    const status = this.statusFilter();

    return this.salesService
      .sales()
      .filter((sale) => {
        if (status !== "all" && sale.status !== status) {
          return false;
        }
        if (!term) {
          return true;
        }
        return [
          sale.reference,
          sale.customerName ?? "",
          sale.notes ?? "",
          ...sale.lines.flatMap((line) => [line.variantName, line.sku]),
        ]
          .join(" ")
          .toLowerCase()
          .includes(term);
      })
      .slice()
      .sort(
        (a, b) => new Date(b.soldAt).getTime() - new Date(a.soldAt).getTime(),
      );
  });

  readonly summary = computed(() => {
    const sales = this.salesService.sales();
    return {
      count: sales.length,
      revenue: sales
        .filter((sale) => sale.status === "COMPLETED")
        .reduce((total, sale) => total + sale.total, 0),
      outstanding: sales.reduce(
        (total, sale) => total + Math.max(0, sale.amountDue),
        0,
      ),
    };
  });

  readonly selectedSale = computed<Sale | null>(() => {
    const id = this.selectedSaleId();
    return id ? this.salesService.saleById(id) : null;
  });

  private lastEnterpriseId = this.workspace.activeEnterpriseId();

  constructor() {
    effect(() => {
      const enterpriseId = this.workspace.activeEnterpriseId();
      const storeId = this.effectiveStoreId();
      this.selectedSaleId.set(null);
      this.salesService.clearPayments();
      void this.salesService.load(enterpriseId && storeId ? storeId : "", true);
    });

    effect(() => {
      const saleId = this.selectedSaleId();
      const storeId = this.effectiveStoreId();
      if (!saleId || !storeId) {
        this.salesService.clearPayments();
        return;
      }
      void this.salesService.loadPayments(storeId, saleId);
    });

    effect(() => {
      const next = this.workspace.activeEnterpriseId();
      if (next !== this.lastEnterpriseId) {
        this.lastEnterpriseId = next;
        this.storeId.set("");
        this.search.set("");
        this.statusFilter.set("all");
      }
    });
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  onStatusChange(event: Event): void {
    this.statusFilter.set(
      (event.target as HTMLSelectElement).value as SaleStatus | "all",
    );
  }

  onStoreChange(event: Event): void {
    this.storeId.set((event.target as HTMLSelectElement).value);
  }

  refresh(): void {
    void this.workspace.refresh();
    void this.salesService.load(this.effectiveStoreId(), true);
  }

  storeName(storeId: string): string {
    const store = this.workspace.stores().find((item) => item.id === storeId);
    return store ? (store.name ?? store.location) : "Magasin inconnu";
  }

  selectSale(sale: Sale): void {
    this.selectedSaleId.set(sale.id);
  }

  closeDetail(): void {
    this.selectedSaleId.set(null);
    this.salesService.clearPayments();
  }

  openSaleDialog(sale?: Sale): void {
    const storeId = this.effectiveStoreId();
    if (!storeId) {
      return;
    }

    const ref = this.dialog.open(SaleDialog, {
      panelClass: "kora-dialog-panel",
      width: "min(34rem, calc(100vw - 2rem))",
      data: { storeId, sale },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.snackBar.open(
          sale ? "Vente mise à jour." : "Vente créée.",
          "Fermer",
          { duration: 3000 },
        );
        void this.salesService.load(storeId, true);
      }
    });
  }

  openPaymentDialog(sale: Sale): void {
    const storeId = this.effectiveStoreId();
    if (!storeId) {
      return;
    }

    const ref = this.dialog.open(PaymentDialog, {
      panelClass: "kora-dialog-panel",
      width: "min(34rem, calc(100vw - 2rem))",
      data: { storeId, sale },
    });

    ref.afterClosed().subscribe((saved) => {
      if (saved) {
        this.snackBar.open("Paiement enregistré.", "Fermer", {
          duration: 3000,
        });
        void this.salesService.loadPayments(storeId, sale.id);
      }
    });
  }

  async runAction(sale: Sale, action: SaleAction): Promise<void> {
    const storeId = this.effectiveStoreId();
    if (!storeId) {
      return;
    }

    try {
      await this.salesService.action(storeId, sale.id, action);
      const message =
        action === "complete"
          ? "Vente terminée."
          : action === "cancel"
            ? "Vente annulée."
            : "Vente remboursée.";
      this.snackBar.open(message, "Fermer", { duration: 3000 });
    } catch (error) {
      this.snackBar.open(
        toApiFailure(error, "Impossible de mettre à jour cette vente.").message,
        "Fermer",
        { duration: 5000 },
      );
    }
  }

  async deletePayment(sale: Sale, payment: Payment): Promise<void> {
    const storeId = this.effectiveStoreId();
    if (!storeId) {
      return;
    }

    try {
      await this.salesService.deletePayment(storeId, sale.id, payment.id);
      this.snackBar.open("Paiement supprimé.", "Fermer", { duration: 3000 });
    } catch (error) {
      this.snackBar.open(
        toApiFailure(error, "Impossible de supprimer ce paiement.").message,
        "Fermer",
        { duration: 5000 },
      );
    }
  }
}
