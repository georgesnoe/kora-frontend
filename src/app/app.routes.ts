import type { Routes } from "@angular/router";
import {
  authGuard,
  guestGuard,
  verificationGuard,
} from "./core/guards/auth.guard";

export const routes: Routes = [
  {
    path: "",
    pathMatch: "full",
    redirectTo: "app/dashboard",
  },
  {
    path: "login",
    title: "Se connecter · Kora",
    canActivate: [guestGuard],
    loadComponent: () =>
      import("./features/auth/login-page/login-page").then(
        (module) => module.LoginPage,
      ),
  },
  {
    path: "sign-up",
    title: "Créer votre compte · Kora",
    canActivate: [guestGuard],
    loadComponent: () =>
      import("./features/auth/sign-up-page/sign-up-page").then(
        (module) => module.SignUpPage,
      ),
  },
  {
    path: "verify",
    title: "Vérifier votre e-mail · Kora",
    canActivate: [guestGuard, verificationGuard],
    loadComponent: () =>
      import("./features/auth/verify-page/verify-page").then(
        (module) => module.VerifyPage,
      ),
  },
  {
    path: "account",
    pathMatch: "full",
    redirectTo: "app/settings",
  },
  {
    path: "app",
    canActivate: [authGuard],
    loadComponent: () =>
      import("./shared/app-shell/app-shell").then((module) => module.AppShell),
    children: [
      {
        path: "",
        pathMatch: "full",
        redirectTo: "dashboard",
      },
      {
        path: "dashboard",
        title: "Tableau de bord · Kora",
        loadComponent: () =>
          import("./features/workspace/dashboard-page/dashboard-page").then(
            (module) => module.DashboardPage,
          ),
      },
      {
        path: "products",
        title: "Produits et stocks · Kora",
        loadComponent: () =>
          import("./features/workspace/products-page/products-page").then(
            (module) => module.ProductsPage,
          ),
      },
      {
        path: "stores",
        title: "Magasins · Kora",
        loadComponent: () =>
          import("./features/workspace/stores-page/stores-page").then(
            (module) => module.StoresPage,
          ),
      },
      {
        path: "movements",
        title: "Mouvements de stock · Kora",
        loadComponent: () =>
          import("./features/workspace/movements-page/movements-page").then(
            (module) => module.MovementsPage,
          ),
      },
      {
        path: "suppliers",
        title: "Fournisseurs · Kora",
        loadComponent: () =>
          import("./features/workspace/suppliers-page/suppliers-page").then(
            (module) => module.SuppliersPage,
          ),
      },
      {
        path: "purchase-orders",
        title: "Bons de commande · Kora",
        loadComponent: () =>
          import("./features/workspace/purchase-orders-page/purchase-orders-page").then(
            (module) => module.PurchaseOrdersPage,
          ),
      },
      {
        path: "transfers",
        title: "Transferts de stock · Kora",
        loadComponent: () =>
          import("./features/workspace/transfers-page/transfers-page").then(
            (module) => module.TransfersPage,
          ),
      },
      {
        path: "sales",
        title: "Ventes · Kora",
        loadComponent: () =>
          import("./features/workspace/sales-page/sales-page").then(
            (module) => module.SalesPage,
          ),
      },
      {
        path: "inventories",
        title: "Inventaires · Kora",
        loadComponent: () =>
          import("./features/workspace/inventories-page/inventories-page").then(
            (module) => module.InventoriesPage,
          ),
      },
      {
        path: "tracking",
        title: "Suivi des variantes · Kora",
        loadComponent: () =>
          import("./features/workspace/tracking-page/tracking-page").then(
            (module) => module.VariantTrackingPage,
          ),
      },
      {
        path: "enterprises/new",
        title: "Nouvelle entreprise · Kora",
        loadComponent: () =>
          import("./features/workspace/enterprise-onboarding-page/enterprise-onboarding-page").then(
            (module) => module.EnterpriseOnboardingPage,
          ),
      },
      {
        path: "reports",
        title: "Rapports · Kora",
        loadComponent: () =>
          import("./features/workspace/reports-page/reports-page").then(
            (module) => module.ReportsPage,
          ),
      },
      {
        path: "settings",
        title: "Paramètres · Kora",
        loadComponent: () =>
          import("./features/workspace/settings-page/settings-page").then(
            (module) => module.SettingsPage,
          ),
      },
    ],
  },
  {
    path: "**",
    redirectTo: "app/dashboard",
  },
];
