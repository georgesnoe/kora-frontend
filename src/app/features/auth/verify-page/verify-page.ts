import {
  afterNextRender,
  Component,
  computed,
  inject,
  signal,
} from "@angular/core";
import {
  email,
  form,
  FormField,
  maxLength,
  pattern,
  required,
  submit,
  type FieldState,
} from "@angular/forms/signals";
import { MatButtonModule } from "@angular/material/button";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatIconModule } from "@angular/material/icon";
import { MatInputModule } from "@angular/material/input";
import { ActivatedRoute, RouterLink } from "@angular/router";
import { AuthService } from "../../../core/services/auth.service";
import { toApiFailure } from "../../../core/utils/api-error";
import { AuthLayout } from "../../../shared/auth-layout/auth-layout";

interface VerifyModel {
  identifier: string;
  code: string;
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
  selector: "app-verify-page",
  styleUrl: "./verify-page.scss",
  templateUrl: "./verify-page.html",
})
export class VerifyPage {
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);

  private readonly initialIdentifier =
    this.route.snapshot.queryParamMap.get("identifier") ??
    this.route.snapshot.queryParamMap.get("email") ??
    "";
  private readonly initialCode =
    this.route.snapshot.queryParamMap.get("code") ?? "";

  readonly model = signal<VerifyModel>({
    identifier: this.initialIdentifier,
    code: this.initialCode,
  });

  readonly verificationForm = form(this.model, (path) => {
    required(path.identifier, {
      message: "Enter the email address you registered with.",
    });
    email(path.identifier, { message: "Enter a valid email address." });
    required(path.code, { message: "Enter the code from your email." });
    maxLength(path.code, 12, {
      message: "Verification codes are at most 12 digits.",
    });
    pattern(path.code, /^\d{4,12}$/, {
      message: "The code should contain only digits.",
    });
  });

  readonly loading = signal(false);
  readonly resending = signal(false);
  readonly error = signal<string | null>(null);
  readonly resendNotice = signal<string | null>(null);
  readonly verifiedMessage = signal<string | null>(null);
  readonly normalizedIdentifier = computed(() =>
    this.model().identifier.trim().toLowerCase(),
  );

  readonly identifierError = computed(() =>
    this.fieldError(this.verificationForm.identifier()),
  );
  readonly codeError = computed(() =>
    this.fieldError(this.verificationForm.code()),
  );

  constructor() {
    // Email links can deep-link the code. Verify it automatically once the
    // browser has hydrated instead of making the user press the button again.
    afterNextRender(() => {
      if (this.initialIdentifier && this.initialCode) {
        void this.verify();
      }
    });
  }

  async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    this.error.set(null);

    await submit(this.verificationForm, {
      action: async () => {
        await this.verify();
      },
      onInvalid: (field) => {
        field().markAsTouched();
      },
    });
  }

  verifyAnother(): void {
    this.verifiedMessage.set(null);
    this.error.set(null);
    this.resendNotice.set(null);
    this.model.update((value) => ({ ...value, code: "" }));
  }

  async resendCode(): Promise<void> {
    if (this.resending() || this.loading()) {
      return;
    }

    const emailField = this.verificationForm.identifier();
    if (emailField.invalid()) {
      emailField.markAsTouched();
      return;
    }

    this.resending.set(true);
    this.error.set(null);
    this.resendNotice.set(null);

    try {
      const response = await this.auth.resendVerification(
        this.normalizedIdentifier(),
      );
      this.resendNotice.set(
        response.message || "A new verification code has been sent to your email.",
      );
    } catch (error) {
      const failure = toApiFailure(
        error,
        "We could not resend the verification code right now.",
      );
      this.error.set(failure.message);
    } finally {
      this.resending.set(false);
    }
  }

  private async verify(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);

    try {
      const response = await this.auth.verifyAccount({
        identifier: this.normalizedIdentifier(),
        code: this.model().code.trim(),
      });

      this.verifiedMessage.set(response.message);
    } catch (error) {
      const failure = toApiFailure(
        error,
        "We could not verify that code. Please try again.",
      );

      this.error.set(
        failure.status === 400
          ? "That verification code is invalid or has expired. Check the latest email from Kora and try again."
          : failure.message,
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
