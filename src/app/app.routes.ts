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
    title: "Sign in · Kora",
    canActivate: [guestGuard],
    loadComponent: () =>
      import("./features/auth/login-page/login-page").then(
        (module) => module.LoginPage,
      ),
  },
  {
    path: "sign-up",
    title: "Create your account · Kora",
    canActivate: [guestGuard],
    loadComponent: () =>
      import("./features/auth/sign-up-page/sign-up-page").then(
        (module) => module.SignUpPage,
      ),
  },
  {
    path: "verify",
    title: "Verify your email · Kora",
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
        title: "Dashboard · Kora",
        loadComponent: () =>
          import("./features/workspace/dashboard-page/dashboard-page").then(
            (module) => module.DashboardPage,
          ),
      },
      {
        path: "products",
        title: "Products & stock · Kora",
        loadComponent: () =>
          import("./features/workspace/products-page/products-page").then(
            (module) => module.ProductsPage,
          ),
      },
      {
        path: "stores",
        title: "Stores · Kora",
        loadComponent: () =>
          import("./features/workspace/stores-page/stores-page").then(
            (module) => module.StoresPage,
          ),
      },
      {
        path: "movements",
        title: "Stock movements · Kora",
        loadComponent: () =>
          import("./features/workspace/movements-page/movements-page").then(
            (module) => module.MovementsPage,
          ),
      },
      {
        path: "enterprises/new",
        title: "New enterprise · Kora",
        loadComponent: () =>
          import(
            "./features/workspace/enterprise-onboarding-page/enterprise-onboarding-page"
          ).then((module) => module.EnterpriseOnboardingPage),
      },
      {
        path: "reports",
        title: "Reports · Kora",
        loadComponent: () =>
          import("./features/workspace/reports-page/reports-page").then(
            (module) => module.ReportsPage,
          ),
      },
      {
        path: "settings",
        title: "Settings · Kora",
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
