import { BreakpointObserver, type BreakpointState } from "@angular/cdk/layout";
import { Component, computed, effect, inject, signal } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { MatIconModule } from "@angular/material/icon";
import { MatSidenavModule } from "@angular/material/sidenav";
import {
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from "@angular/router";
import { AuthService } from "../../core/services/auth.service";
import { WorkspaceService } from "../../core/services/workspace.service";
import { BrandMark } from "../brand-mark/brand-mark";

interface NavItem {
  readonly path: string;
  readonly label: string;
  readonly icon: string;
  readonly mobile: boolean;
  readonly badge?: "out";
}

@Component({
  imports: [
    BrandMark,
    MatIconModule,
    MatSidenavModule,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
  ],
  selector: "app-shell",
  styleUrl: "./app-shell.scss",
  templateUrl: "./app-shell.html",
})
export class AppShell {
  readonly workspace = inject(WorkspaceService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly breakpoint = inject(BreakpointObserver);

  readonly user = this.auth.user;
  readonly activeEnterprise = this.workspace.activeEnterprise;
  readonly menuOpen = signal(false);
  readonly signingOut = signal(false);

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

  readonly navItems: readonly NavItem[] = [
    {
      path: "/app/dashboard",
      label: "Tableau de bord",
      icon: "dashboard",
      mobile: true,
    },
    {
      path: "/app/products",
      label: "Produits",
      icon: "inventory_2",
      mobile: true,
      badge: "out",
    },
    {
      path: "/app/stores",
      label: "Magasins",
      icon: "storefront",
      mobile: true,
    },
    {
      path: "/app/movements",
      label: "Mouvements",
      icon: "swap_horiz",
      mobile: true,
    },
    {
      path: "/app/sales",
      label: "Ventes",
      icon: "point_of_sale",
      mobile: false,
    },
    {
      path: "/app/suppliers",
      label: "Fournisseurs",
      icon: "groups",
      mobile: false,
    },
    {
      path: "/app/purchase-orders",
      label: "Bons de commande",
      icon: "shopping_cart",
      mobile: false,
    },
    {
      path: "/app/transfers",
      label: "Transferts",
      icon: "move_up",
      mobile: false,
    },
    {
      path: "/app/inventories",
      label: "Inventaires",
      icon: "fact_check",
      mobile: false,
    },
    {
      path: "/app/tracking",
      label: "Suivi des variantes",
      icon: "qr_code_2",
      mobile: false,
    },
    {
      path: "/app/reports",
      label: "Rapports",
      icon: "monitoring",
      mobile: false,
    },
    {
      path: "/app/settings",
      label: "Parametres",
      icon: "settings",
      mobile: false,
    },
  ];

  readonly bottomNav = this.navItems.filter((item) => item.mobile);

  private readonly desktopState = toSignal(
    this.breakpoint.observe("(min-width: 1024px)"),
    {
      initialValue: { matches: false, breakpoints: {} } as BreakpointState,
    },
  );
  readonly desktop = computed(() => this.desktopState().matches);

  constructor() {
    void this.auth.loadCurrentUser().catch(() => undefined);
    void this.workspace.loadEnterprises();

    effect(() => {
      if (this.desktop()) {
        this.menuOpen.set(false);
      }
    });
  }

  onEnterpriseChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    if (select.value) {
      void this.workspace.selectEnterprise(select.value);
    }
  }

  openMenu(): void {
    this.menuOpen.set(true);
  }

  onNavigate(): void {
    if (!this.desktop()) {
      this.menuOpen.set(false);
    }
  }

  async signOut(): Promise<void> {
    if (this.signingOut()) {
      return;
    }

    this.signingOut.set(true);
    try {
      await this.auth.signOut();
      this.workspace.clearWorkspaceData();
      await this.router.navigate(["/login"], {
        queryParams: { signedOut: "1" },
      });
    } finally {
      this.signingOut.set(false);
    }
  }

  badgeCount(item: NavItem): number {
    return item.badge === "out" ? this.workspace.outOfStockLines().length : 0;
  }
}
