import { DatePipe, isPlatformBrowser } from "@angular/common";
import {
  Component,
  computed,
  DestroyRef,
  inject,
  PLATFORM_ID,
  signal,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatIconModule } from "@angular/material/icon";
import { Router, RouterLink } from "@angular/router";
import type { Enterprise } from "../../../core/models/inventory.models";
import { AuthService } from "../../../core/services/auth.service";
import { WorkspaceService } from "../../../core/services/workspace.service";
import { toApiFailure } from "../../../core/utils/api-error";

@Component({
  imports: [DatePipe, MatButtonModule, MatIconModule, RouterLink],
  selector: "app-settings-page",
  styleUrl: "./settings-page.scss",
  templateUrl: "./settings-page.html",
})
export class SettingsPage {
  readonly auth = inject(AuthService);
  readonly workspace = inject(WorkspaceService);
  private readonly router = inject(Router);

  readonly user = this.auth.user;
  readonly roles = this.auth.roles;
  readonly tokenType = this.auth.tokenType;
  readonly expiresAt = this.auth.expiresAt;
  readonly enterprises = this.workspace.enterprises;
  readonly emailVerified = computed(() => this.user()?.emailVerified ?? false);

  /** Refreshes once a minute so the remaining-session readout stays honest. */
  private readonly now = signal(Date.now());
  readonly minutesRemaining = computed(() => {
    const expiry = this.auth.expiresAt();
    if (!expiry) {
      return 0;
    }

    return Math.max(0, Math.ceil((expiry - this.now()) / 60_000));
  });

  readonly initials = computed(() => {
    const name = this.user()?.name?.trim();
    if (!name) {
      return "K";
    }

    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("");
  });

  readonly loading = signal(false);
  readonly syncingProfile = signal(false);
  readonly editingEnterpriseId = signal<string | null>(null);
  readonly editEnterpriseName = signal("");
  readonly editEnterpriseCurrency = signal("");
  readonly savingEnterprise = signal(false);

  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  constructor() {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) {
      return;
    }

    const timer = setInterval(() => this.now.set(Date.now()), 60_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  formatRole(role: string): string {
    return role
      .toLowerCase()
      .replaceAll("_", " ")
      .replace(/\b\w/g, (character) => character.toUpperCase());
  }

  isOwner(enterprise: Enterprise): boolean {
    return enterprise.ownerId === this.user()?.id;
  }

  async syncProfile(): Promise<void> {
    if (this.syncingProfile()) {
      return;
    }

    this.syncingProfile.set(true);
    this.error.set(null);
    this.notice.set(null);

    try {
      await this.auth.loadCurrentUser();
      this.notice.set("Profile synced from the Kora API.");
    } catch (error) {
      this.error.set(
        toApiFailure(error, "We could not sync your profile right now.")
          .message,
      );
    } finally {
      this.syncingProfile.set(false);
    }
  }

  async switchEnterprise(enterpriseId: string): Promise<void> {
    this.error.set(null);
    this.notice.set(null);
    await this.workspace.selectEnterprise(enterpriseId);
    this.notice.set(
      "Active enterprise updated. Every page now reflects this workspace.",
    );
  }

  startEditEnterprise(enterprise: Enterprise): void {
    this.editingEnterpriseId.set(enterprise.id);
    this.editEnterpriseName.set(enterprise.name);
    this.editEnterpriseCurrency.set(enterprise.currency);
    this.error.set(null);
    this.notice.set(null);
  }

  cancelEditEnterprise(): void {
    this.editingEnterpriseId.set(null);
  }

  onEditNameInput(event: Event): void {
    this.editEnterpriseName.set((event.target as HTMLInputElement).value);
  }

  onEditCurrencyInput(event: Event): void {
    this.editEnterpriseCurrency.set(
      (event.target as HTMLInputElement).value.toUpperCase().slice(0, 3),
    );
  }

  async saveEnterprise(event: Event, enterprise: Enterprise): Promise<void> {
    event.preventDefault();
    if (this.savingEnterprise()) {
      return;
    }

    const name = this.editEnterpriseName().trim();
    const currency = this.editEnterpriseCurrency().trim().toUpperCase();

    if (name.length < 2) {
      this.error.set("Enterprise name must be at least 2 characters.");
      return;
    }

    if (!/^[A-Z]{3}$/.test(currency)) {
      this.error.set("Currency must be a 3-letter ISO code such as USD or EUR.");
      return;
    }

    this.savingEnterprise.set(true);
    this.error.set(null);
    this.notice.set(null);

    try {
      await this.workspace.updateEnterprise(enterprise.id, { name, currency });
      this.editingEnterpriseId.set(null);
      this.notice.set(`Updated ${name} (${currency}).`);
    } catch (error) {
      const failure = toApiFailure(
        error,
        "We could not update this enterprise.",
      );
      this.error.set(
        failure.status === 403
          ? "Only the owner of an enterprise can edit its details."
          : failure.message,
      );
    } finally {
      this.savingEnterprise.set(false);
    }
  }

  async extendSession(): Promise<void> {
    if (this.loading()) {
      return;
    }

    this.loading.set(true);
    this.error.set(null);
    this.notice.set(null);

    try {
      await this.auth.refreshSession();
      this.notice.set(
        "Session extended. Your refresh token was rotated and the previous one is now invalid.",
      );
    } catch (error) {
      const failure = toApiFailure(
        error,
        "We could not extend this session. Sign in again to continue.",
      );

      if (failure.status === 400 || failure.status === 401) {
        this.auth.clearSession();
        await this.router.navigate(["/login"], {
          queryParams: { expired: "1", returnUrl: "/app/settings" },
        });
        return;
      }

      this.error.set(failure.message);
    } finally {
      this.loading.set(false);
    }
  }

  async signOut(): Promise<void> {
    if (this.loading()) {
      return;
    }

    this.loading.set(true);
    try {
      await this.auth.signOut();
      this.workspace.clearWorkspaceData();
      await this.router.navigate(["/login"], {
        queryParams: { signedOut: "1" },
      });
    } finally {
      this.loading.set(false);
    }
  }
}
