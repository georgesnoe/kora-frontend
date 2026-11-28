import { inject } from "@angular/core";
import type { CanActivateFn } from "@angular/router";
import { Router } from "@angular/router";
import { AuthService } from "../services/auth.service";

/** Protects authenticated pages and remembers where the user was heading. */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.isAuthenticated()) {
    return true;
  }

  return router.createUrlTree(["/login"], {
    queryParams: { returnUrl: state.url },
  });
};

/** Keeps signed-in users away from the login / verification screens. */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  return auth.isAuthenticated()
    ? router.createUrlTree(["/app/dashboard"])
    : true;
};

/**
 * Verification is the second half of sign-up, so it is only reachable for an
 * email address that sign-up (or a verification email link) supplied.
 */
export const verificationGuard: CanActivateFn = (route) => {
  const router = inject(Router);
  const identifier =
    route.queryParamMap.get("identifier") ?? route.queryParamMap.get("email");

  return identifier?.trim() ? true : router.createUrlTree(["/sign-up"]);
};
