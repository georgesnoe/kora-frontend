import { Component, input } from "@angular/core";

@Component({
  selector: "app-brand-mark",
  styleUrl: "./brand-mark.scss",
  template: `
    <span
      class="brand__mark"
      [style.--mark-size]="size() + 'px'"
      aria-hidden="true"
    >
      <span class="brand__letter">K</span>
    </span>
    @if (showName()) {
      <span class="brand__name">Kora</span>
    }
  `,
})
export class BrandMark {
  readonly size = input(44);
  readonly showName = input(true);
}
