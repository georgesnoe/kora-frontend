import { Component, computed, inject, signal } from "@angular/core";
import {
  email,
  form,
  FormField,
  required,
  submit,
  type FieldState,
} from "@angular/forms/signals";
import { MatButtonModule } from "@angular/material/button";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatIconModule } from "@angular/material/icon";
import { MatInputModule } from "@angular/material/input";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { AuthLayout } from "../../../shared/auth-layout/auth-layout";
import { AuthService } from "../../../core/services/auth.service";
import { toApiFailure } from "../../../core/utils/api-error";

interface LoginModel {
  email: string;
  password: string;
}

@Component({
  imports: [
    AuthLayout,
    FormField,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    RouterLink,
  ],
  selector: "app-login-page",
  styleUrl: "./login-page.scss",
  templateUrl: "./login-page.html",
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  private readonly initialEmail =
    this.route.snapshot.queryParamMap.get("email") ?? "";
  private readonly returnUrl = this.safeReturnUrl(
    this.route.snapshot.queryParamMap.get("returnUrl"),
  );

  readonly model = signal<LoginModel>({
    email: this.initialEmail,
    password: "",
  });

  readonly loginForm = form(this.model, (path) => {
    required(path.email, {
      message: "Enter the email address for your account.",
    });
    email(path.email, { message: "Enter a valid email address." });
    required(path.password, { message: "Enter your password." });
  });

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly needsVerification = signal(false);
  readonly notice = signal<string | null>(
    this.route.snapshot.queryParamMap.get("signedOut") === "1"
      ? "You have been signed out securely on this device."
      : this.route.snapshot.queryParamMap.get("expired") === "1"
        ? "Your session expired. Sign in again to continue."
        : null,
  );
  readonly showPassword = signal(false);

  readonly emailError = computed(() => this.fieldError(this.loginForm.email()));
  readonly passwordError = computed(() =>
    this.fieldError(this.loginForm.password()),
  );

  togglePassword(): void {
    this.showPassword.update((visible) => !visible);
  }

  async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    this.error.set(null);
    this.needsVerification.set(false);

    await submit(this.loginForm, {
      action: async () => {
        await this.signIn();
      },
      onInvalid: (field) => {
        field().markAsTouched();
      },
    });
  }

  private async signIn(): Promise<void> {
    this.loading.set(true);

    try {
      await this.auth.signIn({
        email: this.model().email.trim().toLowerCase(),
        password: this.model().password,
      });

      await this.router.navigateByUrl(this.returnUrl);
    } catch (error) {
      const failure = toApiFailure(
        error,
        "We could not sign you in right now. Please try again.",
      );

      this.needsVerification.set(failure.status === 403);

      if (failure.status === 401) {
        this.error.set(
          "That email and password combination does not match our records.",
        );
      } else if (failure.status === 403) {
        this.error.set(
          "Your email address is not verified yet. Enter the verification code from your inbox to continue.",
        );
      } else {
        this.error.set(failure.message);
      }
    } finally {
      this.loading.set(false);
    }
  }

  private fieldError(state: FieldState<string, string>): string | null {
    return state.touched() && state.invalid()
      ? (state.errors()[0]?.message ?? "Check this field and try again.")
      : null;
  }

  private safeReturnUrl(value: string | null): string {
    if (!value || !value.startsWith("/") || value.startsWith("//")) {
      return "/app/dashboard";
    }

    return value;
  }
}
