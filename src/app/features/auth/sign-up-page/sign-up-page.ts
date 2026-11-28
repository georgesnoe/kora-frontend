import { Component, computed, inject, signal } from "@angular/core";
import {
  email,
  form,
  FormField,
  maxLength,
  minLength,
  pattern,
  required,
  submit,
  validate,
  type FieldState,
} from "@angular/forms/signals";
import { MatButtonModule } from "@angular/material/button";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatIconModule } from "@angular/material/icon";
import { MatInputModule } from "@angular/material/input";
import { Router, RouterLink } from "@angular/router";
import { AuthService } from "../../../core/services/auth.service";
import { toApiFailure } from "../../../core/utils/api-error";
import { AuthLayout } from "../../../shared/auth-layout/auth-layout";

interface SignUpModel {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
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
  selector: "app-sign-up-page",
  styleUrl: "./sign-up-page.scss",
  templateUrl: "./sign-up-page.html",
})
export class SignUpPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly model = signal<SignUpModel>({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  readonly signUpForm = form(this.model, (path) => {
    required(path.name, { message: "Enter your full name." });
    minLength(path.name, 2, {
      message: "Your name must be at least 2 characters.",
    });
    maxLength(path.name, 100, {
      message: "Your name must be 100 characters or fewer.",
    });

    required(path.email, { message: "Enter your email address." });
    email(path.email, { message: "Enter a valid email address." });

    required(path.password, { message: "Choose a password." });
    minLength(path.password, 8, {
      message: "Use at least 8 characters.",
    });
    maxLength(path.password, 72, {
      message: "Use 72 characters or fewer.",
    });
    pattern(path.password, /^(?=.*[A-Za-z])(?=.*\d).*$/, {
      message: "Include at least one letter and one number.",
    });

    required(path.confirmPassword, { message: "Re-enter your password." });
    validate(path.confirmPassword, ({ value, valueOf }) =>
      value() === valueOf(path.password)
        ? null
        : { kind: "passwordMismatch", message: "Passwords do not match." },
    );
  });

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly accountExists = signal(false);
  readonly showPassword = signal(false);
  readonly showConfirmPassword = signal(false);

  readonly nameError = computed(() => this.fieldError(this.signUpForm.name()));
  readonly emailError = computed(() =>
    this.fieldError(this.signUpForm.email()),
  );
  readonly passwordError = computed(() =>
    this.fieldError(this.signUpForm.password()),
  );
  readonly confirmPasswordError = computed(() =>
    this.fieldError(this.signUpForm.confirmPassword()),
  );

  togglePassword(): void {
    this.showPassword.update((visible) => !visible);
  }

  toggleConfirmPassword(): void {
    this.showConfirmPassword.update((visible) => !visible);
  }

  async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    this.error.set(null);
    this.accountExists.set(false);

    await submit(this.signUpForm, {
      action: async () => {
        await this.createAccount();
      },
      onInvalid: (field) => {
        field().markAsTouched();
      },
    });
  }

  private async createAccount(): Promise<void> {
    this.loading.set(true);

    const emailAddress = this.model().email.trim().toLowerCase();

    try {
      await this.auth.signUp({
        name: this.model().name.trim(),
        email: emailAddress,
        password: this.model().password,
      });

      await this.router.navigate(["/verify"], {
        queryParams: { identifier: emailAddress },
      });
    } catch (error) {
      const failure = toApiFailure(
        error,
        "We could not create your account right now. Please try again.",
      );

      const firstFieldError = Object.values(failure.fieldErrors)[0];

      this.accountExists.set(failure.status === 409);
      this.error.set(
        failure.status === 409
          ? "An account with this email already exists. Sign in instead."
          : (firstFieldError ?? failure.message),
      );
    } finally {
      this.loading.set(false);
    }
  }

  private fieldError(state: FieldState<string, string>): string | null {
    return state.touched() && state.invalid()
      ? (state.errors()[0]?.message ?? "Check this field and try again.")
      : null;
  }
}
