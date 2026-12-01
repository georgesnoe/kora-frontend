import { Component, computed, input, model, signal } from "@angular/core";
import { MatAutocompleteModule } from "@angular/material/autocomplete";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import {
  createDraftLine,
  type DraftLine,
  type VariantOption,
} from "../../core/models/commerce.models";

export type LineEditorMode = "cost" | "price" | "count" | "transfer";

type LineField = "quantity" | "value" | "discount" | "notes";

const MAX_SUGGESTIONS = 50;

/** Reusable editor for document lines (orders, transfers, sales, counts). */
@Component({
  imports: [MatAutocompleteModule, MatFormFieldModule, MatInputModule],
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
      min-width: 34rem;
      border-collapse: collapse;
      font-size: 0.82rem;
    }

    .editor__table th,
    .editor__table td {
      padding: 0.35rem 0.5rem;
      text-align: start;
      vertical-align: top;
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

    .editor__table input:not([matinput]) {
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

    .editor__variant-field {
      width: 100%;
      min-width: 13rem;
    }

    .editor__remove {
      display: inline-grid;
      place-items: center;
      width: 2rem;
      height: 2rem;
      margin-top: 0.2rem;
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
          Ajoutez une variante de produit avant de créer ce document.
        </p>
      }

      <div class="editor__scroll">
        <table class="editor__table">
          <thead>
            <tr>
              <th scope="col">Article</th>
              <th scope="col">Quantité</th>
              @if (showValue()) {
                <th scope="col">{{ valueLabel() }}</th>
              }
              @if (showDiscount()) {
                <th scope="col">Remise</th>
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
                  <mat-form-field
                    appearance="outline"
                    subscriptSizing="dynamic"
                    class="editor__variant-field"
                  >
                    <mat-label>Article</mat-label>
                    <input
                      matInput
                      type="text"
                      autocomplete="off"
                      placeholder="Saisissez pour rechercher…"
                      [matAutocomplete]="variantAutocomplete"
                      [value]="displayValue(line)"
                      [attr.aria-label]="'Article de la ligne ' + (index + 1)"
                      (input)="onVariantInput(line, $event)"
                      (blur)="onVariantBlur(line)"
                    />
                    <mat-autocomplete
                      #variantAutocomplete="matAutocomplete"
                      (optionSelected)="
                        onOptionSelected(line, $event.option.value)
                      "
                    >
                      @for (option of optionsFor(line); track option.id) {
                        <mat-option [value]="option">
                          {{ option.label }} · {{ option.sku }}
                        </mat-option>
                      }
                    </mat-autocomplete>
                  </mat-form-field>
                </td>
                <td>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    inputmode="decimal"
                    [attr.aria-label]="'Quantité de la ligne ' + (index + 1)"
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
                        valueLabel() + ' de la ligne ' + (index + 1)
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
                      [attr.aria-label]="'Remise de la ligne ' + (index + 1)"
                      [value]="line.discount"
                      (input)="onFieldChange(line.key, 'discount', $event)"
                    />
                  </td>
                }
                @if (showNotes()) {
                  <td>
                    <input
                      type="text"
                      [attr.aria-label]="'Note de la ligne ' + (index + 1)"
                      [value]="line.notes"
                      (input)="onFieldChange(line.key, 'notes', $event)"
                    />
                  </td>
                }
                <td>
                  <button
                    type="button"
                    class="editor__remove"
                    [attr.aria-label]="'Supprimer la ligne ' + (index + 1)"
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
          <span>Ajouter une ligne</span>
        </button>
      </div>
    </div>
  `,
})
export class LineItemsEditor {
  readonly variants = input<readonly VariantOption[]>([]);
  readonly mode = input<LineEditorMode>("cost");
  readonly lines = model<readonly DraftLine[]>([createDraftLine()]);

  /** Free-text typed by the user, kept per line until an article is chosen. */
  private readonly queries = signal<Readonly<Record<string, string>>>({});

  readonly sortedVariants = computed(() =>
    [...this.variants()].sort((a, b) =>
      a.label.localeCompare(b.label, "fr", { sensitivity: "base" }),
    ),
  );

  readonly showValue = computed(() => this.mode() !== "transfer");
  readonly showDiscount = computed(() => this.mode() === "price");
  readonly showNotes = computed(() => this.mode() !== "transfer");
  readonly valueLabel = computed(() => {
    switch (this.mode()) {
      case "cost":
        return "Coût unitaire";
      case "price":
        return "Prix unitaire";
      case "count":
        return "Compté";
      default:
        return "";
    }
  });

  addLine(): void {
    this.lines.update((lines) => [...lines, createDraftLine()]);
  }

  removeLine(key: string): void {
    this.lines.update((lines) => lines.filter((line) => line.key !== key));
    this.queries.update((queries) => {
      const next = { ...queries };
      delete next[key];
      return next;
    });
  }

  onFieldChange(key: string, field: LineField, event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLSelectElement).value;
    this.lines.update((lines) =>
      lines.map((line) =>
        line.key === key ? { ...line, [field]: value } : line,
      ),
    );
  }

  displayValue(line: DraftLine): string {
    const query = this.queries()[line.key];
    return query !== undefined ? query : this.labelFor(line.variantId);
  }

  optionsFor(line: DraftLine): readonly VariantOption[] {
    const query = (this.queries()[line.key] ?? "")
      .trim()
      .toLocaleLowerCase("fr");
    const options = this.sortedVariants();
    if (!query) {
      return options.slice(0, MAX_SUGGESTIONS);
    }

    return options
      .filter(
        (option) =>
          option.label.toLocaleLowerCase("fr").includes(query) ||
          option.sku.toLocaleLowerCase("fr").includes(query),
      )
      .slice(0, MAX_SUGGESTIONS);
  }

  onVariantInput(line: DraftLine, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.queries.update((queries) => ({ ...queries, [line.key]: value }));

    const exact = this.findExactMatch(value);
    if (exact) {
      this.updateLine(line.key, { variantId: exact.id });
    }
  }

  onVariantBlur(line: DraftLine): void {
    if (this.queries()[line.key] === undefined) {
      return;
    }
    const query = this.queries()[line.key] ?? "";
    const match = this.findExactMatch(query);
    this.clearQuery(line.key);
    this.updateLine(line.key, { variantId: match?.id ?? "" });
  }

  onOptionSelected(line: DraftLine, option: VariantOption): void {
    this.clearQuery(line.key);
    this.updateLine(line.key, { variantId: option.id });
  }

  private labelFor(variantId: string): string {
    const option = this.sortedVariants().find((item) => item.id === variantId);
    return option ? `${option.label} · ${option.sku}` : "";
  }

  private findExactMatch(value: string): VariantOption | undefined {
    const needle = value.trim().toLocaleLowerCase("fr");
    if (!needle) {
      return undefined;
    }
    return this.sortedVariants().find(
      (option) =>
        option.label.toLocaleLowerCase("fr") === needle ||
        `${option.label} · ${option.sku}`.toLocaleLowerCase("fr") === needle ||
        option.sku.toLocaleLowerCase("fr") === needle,
    );
  }

  private clearQuery(key: string): void {
    this.queries.update((queries) => {
      const next = { ...queries };
      delete next[key];
      return next;
    });
  }

  private updateLine(key: string, patch: Partial<DraftLine>): void {
    this.lines.update((lines) =>
      lines.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );
  }
}
