import { HttpErrorResponse, type HttpInterceptorFn } from "@angular/common/http";
import { inject } from "@angular/core";
import { Router } from "@angular/router";
import { catchError, from, switchMap, throwError } from "rxjs";
import { AuthService } from "../services/auth.service";

const PUBLIC_AUTH_PATHS = [
  "/api/auth/sign-in",
  "/api/auth/sign-up",
  "/api/auth/verify",
  "/api/auth/resend-verification",
  "/api/auth/refresh",
];

/** Attaches the bearer access token and silently refreshes expired tokens once on 401. */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const token = auth.accessToken();

  const isPublicEndpoint = PUBLIC_AUTH_PATHS.some((path) =>
    request.url.includes(path),
  );

  if (!token || isPublicEndpoint) {
    return next(request);
  }

  const authorizedRequest = request.clone({
    setHeaders: {
      Authorization: `${auth.tokenType()} ${token}`,
    },
  });

  return next(authorizedRequest).pipe(
    catchError((error: unknown) => {
      if (
        !(error instanceof HttpErrorResponse) ||
        error.status !== 401 ||
        request.url.includes("/api/auth/sign-out")
      ) {
        return throwError(() => error);
      }

      return from(auth.refreshSession()).pipe(
        switchMap((refreshed) => {
          if (!refreshed) {
            auth.clearSession();
            void router.navigate(["/login"], {
              queryParams: { expired: "1", returnUrl: router.url },
            });
            return throwError(() => error);
          }

          return next(
            request.clone({
              setHeaders: {
                Authorization: `${refreshed.tokenType || "Bearer"} ${refreshed.accessToken}`,
              },
            }),
          );
        }),
        catchError((refreshError: unknown) => {
          auth.clearSession();
          void router.navigate(["/login"], {
            queryParams: { expired: "1", returnUrl: router.url },
          });
          return throwError(() => refreshError);
        }),
      );
    }),
  );
};
