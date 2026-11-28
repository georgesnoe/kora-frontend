import { Component, input } from "@angular/core";
import { MatIconModule } from "@angular/material/icon";
import type { Tone } from "../../core/models/inventory.models";

@Component({
  imports: [MatIconModule],
  selector: "app-stat-card",
  styleUrl: "./stat-card.scss",
  template: `
    <article class="stat" [class]="'stat stat--' + tone()">
      <span class="stat__icon" aria-hidden="true">
        <mat-icon fontSet="material-symbols-outlined">{{ icon() }}</mat-icon>
      </span>
      <div class="stat__body">
        <p class="stat__label">{{ label() }}</p>
        <p class="stat__value">{{ value() }}</p>
        @if (hint()) {
          <p class="stat__hint">{{ hint() }}</p>
        }
      </div>
    </article>
  `,
})
export class StatCard {
  readonly icon = input.required<string>();
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly hint = input("");
  readonly tone = input<Tone>("primary");
}
