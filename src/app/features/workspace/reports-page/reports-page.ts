import { DOCUMENT, isPlatformBrowser } from "@angular/common";
import {
  Component,
  computed,
  inject,
  PLATFORM_ID,
  signal,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatIconModule } from "@angular/material/icon";
import {
  MOVEMENT_META,
  type MovementDirection,
} from "../../../core/models/inventory.models";
import { WorkspaceService } from "../../../core/services/workspace.service";
import {
  formatNumber,
  formatPercent,
  percentage,
  unitShort,
} from "../../../core/utils/inventory-format";
import { StatCard } from "../../../shared/stat-card/stat-card";
import { WorkspaceEmptyState } from "../../../shared/workspace-empty-state/workspace-empty-state";

const PERIOD_OPTIONS = [7, 30, 90] as const;

@Component({
  imports: [MatButtonModule, MatIconModule, StatCard, WorkspaceEmptyState],
  selector: "app-reports-page",
  styleUrl: "./reports-page.scss",
  templateUrl: "./reports-page.html",
})
export class ReportsPage {
  readonly workspace = inject(WorkspaceService);
  private readonly document = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly meta = MOVEMENT_META;
  readonly directions: readonly MovementDirection[] = ["IN", "OUT"];
  readonly periods = PERIOD_OPTIONS;
  readonly period = signal<number>(30);

  readonly periodMovements = computed(() => {
    const cutoff = Date.now() - this.period() * 86_400_000;
    return this.workspace
      .movementRows()
      .filter((row) => new Date(row.movement.occurredAt).getTime() >= cutoff);
  });

  readonly movementMix = computed(() => {
    const rows = this.periodMovements();
    const total = rows.length;
    const counts = new Map<MovementDirection, { count: number; units: number }>(
      [
        ["IN", { count: 0, units: 0 }],
        ["OUT", { count: 0, units: 0 }],
      ],
    );

    for (const row of rows) {
      const bucket = counts.get(row.movement.type);
      if (bucket) {
        bucket.count += 1;
        bucket.units += row.movement.quantity;
      }
    }

    const max = Math.max(
      1,
      ...[...counts.values()].map((item) => item.count),
    );

    return this.directions.map((dir) => {
      const stats = counts.get(dir) ?? { count: 0, units: 0 };
      return {
        type: dir,
        label: this.meta[dir].label,
        icon: this.meta[dir].icon,
        tone: this.meta[dir].tone,
        count: stats.count,
        units: stats.units,
        share: total > 0 ? (stats.count / total) * 100 : 0,
        width: percentage(stats.count, max),
      };
    });
  });

  readonly categoryRows = this.workspace.categoryRows;
  readonly storeRows = this.workspace.storeSummaries;

  readonly periodStats = computed(() => {
    const rows = this.periodMovements();
    let inUnits = 0;
    let outUnits = 0;
    for (const row of rows) {
      if (row.movement.type === "IN") {
        inUnits += row.movement.quantity;
      } else {
        outUnits += row.movement.quantity;
      }
    }
    return {
      count: rows.length,
      inUnits,
      outUnits,
    };
  });

  readonly number = formatNumber;
  readonly percent = formatPercent;
  readonly unitShort = unitShort;

  periodLabel(): string {
    return `Last ${this.period()} days`;
  }

  onPeriodChange(event: Event): void {
    this.period.set(Number((event.target as HTMLSelectElement).value));
  }

  exportStockCsv(): void {
    if (!this.isBrowser) {
      return;
    }

    const header = [
      "Store",
      "Location",
      "Category",
      "Product",
      "Variant",
      "SKU",
      "Unit",
      "Quantity",
      "UpdatedAt",
    ];
    const lines = [header.join(",")];

    for (const stock of this.workspace.stocks()) {
      const store = this.workspace.storeById(stock.storeId);
      const row = [
        this.csvCell(store?.name || store?.location || stock.storeId),
        this.csvCell(store?.location || ""),
        this.csvCell(stock.categoryName),
        this.csvCell(stock.productName),
        this.csvCell(stock.variantName),
        this.csvCell(stock.sku),
        this.csvCell(stock.unit),
        String(stock.quantity),
        this.csvCell(stock.updatedAt),
      ];
      lines.push(row.join(","));
    }

    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = this.document.createElement("a");
    const slug = (this.workspace.activeEnterprise()?.name ?? "kora")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-");
    link.href = url;
    link.download = `${slug}-stock-report.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  private csvCell(value: string): string {
    return `"${value.replaceAll('"', '""')}"`;
  }
}
