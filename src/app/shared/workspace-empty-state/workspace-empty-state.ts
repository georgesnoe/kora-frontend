import { Component, inject, input } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatIconModule } from "@angular/material/icon";
import { RouterLink } from "@angular/router";
import { WorkspaceService } from "../../core/services/workspace.service";

@Component({
  imports: [MatButtonModule, MatIconModule, RouterLink],
  selector: "app-workspace-empty-state",
  styles: `
    .skeleton-grid {
      display: grid;
      gap: 0.75rem;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
    }
    .onboard-card {
      display: grid;
      gap: 0.85rem;
      justify-items: start;
      max-width: 38rem;
      padding: clamp(1.25rem, 3vw, 1.75rem);
    }
    .onboard-card h2 {
      font-size: 1.15rem;
      font-weight: 600;
    }
    .onboard-card p {
      color: var(--kora-muted);
      font-size: var(--kora-text-small);
      line-height: 1.55;
    }
  `,
  template: `
    @if (workspace.loading() && !workspace.ready()) {
      <div class="kora-page" aria-busy="true" aria-label="Loading workspace">
        <div class="skeleton-grid">
          @for (item of [1, 2, 3, 4]; track item) {
            <div class="kora-skeleton-card">
              <span class="kora-skeleton kora-skeleton-line kora-skeleton-line--sm"></span>
              <span class="kora-skeleton kora-skeleton-line kora-skeleton-line--lg"></span>
              <span class="kora-skeleton kora-skeleton-line"></span>
            </div>
          }
        </div>
        <div class="kora-skeleton-card">
          <span class="kora-skeleton kora-skeleton-line kora-skeleton-line--lg"></span>
          <span class="kora-skeleton kora-skeleton-line"></span>
          <span class="kora-skeleton kora-skeleton-line kora-skeleton-line--sm"></span>
        </div>
      </div>
    } @else if (workspace.ready() && !workspace.hasEnterprises()) {
      <section class="kora-card onboard-card" aria-labelledby="onboard-title">
        <span class="kora-icon-square" aria-hidden="true">
          <span class="material-symbols-outlined">add_business</span>
        </span>
        <div>
          <h2 id="onboard-title">{{ title() }}</h2>
          <p>{{ description() }}</p>
        </div>
        <a
          matButton="filled"
          class="kora-cta kora-cta--inline"
          routerLink="/app/enterprises/new"
        >
          <mat-icon fontSet="material-symbols-outlined">add_business</mat-icon>
          <span>Create your first enterprise</span>
        </a>
      </section>
    }
  `,
})
export class WorkspaceEmptyState {
  readonly workspace = inject(WorkspaceService);
  readonly title = input("Set up your first enterprise");
  readonly description = input(
    "Create an enterprise with at least one store location to manage categories, products, variants, and stock movements.",
  );
}
