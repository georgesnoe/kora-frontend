import { Component, computed, input, model } from "@angular/core";
import {
  createDraftLine,
  type DraftLine,
  type VariantOption,
} from "../../core/models/commerce.models";

export type LineEditorMode = "cost" | "price" | "count" | "transfer";

type LineField = "variantId" | "quantity" | "value" | "discount" | "notes";

/** Reusable editor for document lines (orders, transfers, sales, counts). */
@Component({
  selector: "app-line-items-editor",
  styles: `
    :host {
      display: block;
    }

    .editor {
      display: grid;
      gap: 0.6rem;
    }

    .editor__scroll {
      width: 100%;
      overflow-x: auto;
      border: 1px solid var(--kora-border);
      border-radius: var(--kora-radius-md);
    }

    .editor__table {
      width: 100%;
      min-width: 33rem;
      border-collapse: collapse;
      font-size: 0.82rem;
    }

    .editor__table th,
    .editor__table td {
      padding: 0.4rem 0.5rem;
      text-align: start;
      vertical-align: middle;
    }

    .editor__table thead th {
      border-bottom: 1px solid var(--kora-border);
      background: var(--kora-surface-subtle);
      color: var(--kora-muted);
      font-size: 0.68rem;
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }

    .editor__table tbody tr + tr td {
      border-top: 1px solid var(--kora-border);
    }

    .editor__table input,
    .editor__table select {
      width: 100%;
      min-width: 5rem;
      min-height: 2.4rem;
      padding: 0.35rem 0.5rem;
      border: 1px solid var(--kora-border-strong);
      border-radius: var(--kora-radius-sm);
      background: var(--kora-surface);
      color: var(--kora-ink);
      font: inherit;
      font-size: 0.82rem;
    }

    .editor__table input[type="number"] {
      text-align: end;
      font-variant-numeric: tabular-nums;
    }

    .editor__variant {
      min-width: 13rem !important;
    }

    .editor__remove {
      display: inline-grid;
      place-items: center;
      width: 2rem;
      height: 2rem;
      padding: 0;
      border: 1px solid var(--kora-border-strong);
      border-radius: var(--kora-radius-sm);
      background: var(--kora-surface);
      color: var(--kora-muted);
      cursor: pointer;
    }

    .editor__remove:hover:not(:disabled) {
      border-color: var(--kora-danger);
      color: var(--kora-danger);
    }

    .editor__remove .material-symbols-outlined {
      font-size: 1.05rem;
    }

    .editor__hint {
      color: var(--kora-muted);
      font-size: var(--kora-text-small);
    }
  `,
  template: `
    <div class="editor">
      @if (variants().length === 0) {
        <p class="editor__hint">
          Add a product variant before creating this document.
        </p>
      }

      <div class="editor__scroll">
        <table class="editor__table">
          <thead>
            <tr>
              <th scope="col">Variant</th>
              <th scope="col">Quantity</th>
              @if (showValue()) {
                <th scope="col">{{ valueLabel() }}</th>
              }
              @if (showDiscount()) {
                <th scope="col">Discount</th>
              }
              @if (showNotes()) {
                <th scope="col">Note</th>
              }
              <th scope="col"><span class="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            @for (line of lines(); track line.key; let index = $index) {
              <tr>
                <td>
                  <select
                    class="editor__variant"
                    [attr.aria-label]="'Variant for line ' + (index + 1)"
                    [value]="line.variantId"
                    (change)="onFieldChange(line.key, 'variantId', $event)"
                  >
                    <option value="">Select a variant</option>
                    @for (option of variants(); track option.id) {
                      <option [value]="option.id">
                        {{ option.label }} · {{ option.sku }}
                      </option>
                    }
                  </select>
                </td>
                <td>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    inputmode="decimal"
                    [attr.aria-label]="'Quantity for line ' + (index + 1)"
                    [value]="line.quantity"
                    (input)="onFieldChange(line.key, 'quantity', $event)"
                  />
                </td>
                @if (showValue()) {
                  <td>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      inputmode="decimal"
                      [attr.aria-label]="
                        valueLabel() + ' for line ' + (index + 1)
                      "
                      [value]="line.value"
                      (input)="onFieldChange(line.key, 'value', $event)"
                    />
                  </td>
                }
                @if (showDiscount()) {
                  <td>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      inputmode="decimal"
                      [attr.aria-label]="'Discount for line ' + (index + 1)"
                      [value]="line.discount"
                      (input)="onFieldChange(line.key, 'discount', $event)"
                    />
                  </td>
                }
                @if (showNotes()) {
                  <td>
                    <input
                      type="text"
                      [attr.aria-label]="'Note for line ' + (index + 1)"
                      [value]="line.notes"
                      (input)="onFieldChange(line.key, 'notes', $event)"
                    />
                  </td>
                }
                <td>
                  <button
                    type="button"
                    class="editor__remove"
                    [attr.aria-label]="'Remove line ' + (index + 1)"
                    [disabled]="lines().length === 1"
                    (click)="removeLine(line.key)"
                  >
                    <span class="material-symbols-outlined" aria-hidden="true"
                      >close</span
                    >
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      <div>
        <button
          type="button"
          class="kora-inline-btn"
          [disabled]="variants().length === 0"
          (click)="addLine()"
        >
          <span class="material-symbols-outlined" aria-hidden="true">add</span>
          <span>Add line</span>
        </button>
      </div>
    </div>
  `,
})
export class LineItemsEditor {
  readonly variants = input<readonly VariantOption[]>([]);
  readonly mode = input<LineEditorMode>("cost");
  readonly lines = model<readonly DraftLine[]>([createDraftLine()]);

  readonly showValue = computed(() => this.mode() !== "transfer");
  readonly showDiscount = computed(() => this.mode() === "price");
  readonly showNotes = computed(() => this.mode() !== "transfer");
  readonly valueLabel = computed(() => {
    switch (this.mode()) {
      case "cost":
        return "Unit cost";
      case "price":
        return "Unit price";
      case "count":
        return "Counted";
      default:
        return "";
    }
  });

  addLine(): void {
    this.lines.update((lines) => [...lines, createDraftLine()]);
  }

  removeLine(key: string): void {
    this.lines.update((lines) => lines.filter((line) => line.key !== key));
  }

  onFieldChange(key: string, field: LineField, event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLSelectElement).value;
    this.lines.update((lines) =>
      lines.map((line) =>
        line.key === key ? { ...line, [field]: value } : line,
      ),
    );
  }
}
