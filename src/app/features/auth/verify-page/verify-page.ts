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
      message: "Saisissez l'adresse e-mail utilisée lors de votre inscription.",
    });
    email(path.identifier, { message: "Saisissez une adresse e-mail valide." });
    required(path.code, { message: "Saisissez le code reçu par e-mail." });
    maxLength(path.code, 12, {
      message: "Les codes de vérification comportent au maximum 12 chiffres.",
    });
    pattern(path.code, /^\d{4,12}$/, {
      message: "Le code doit contenir uniquement des chiffres.",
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
        response.message ||
          "Un nouveau code de vérification a été envoyé à votre adresse e-mail.",
      );
    } catch (error) {
      const failure = toApiFailure(
        error,
        "Nous n'avons pas pu renvoyer le code de vérification pour le moment.",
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
        "Nous n'avons pas pu vérifier ce code. Veuillez réessayer.",
      );

      this.error.set(
        failure.status === 400
          ? "Ce code de vérification est invalide ou a expiré. Consultez le dernier e-mail de Kora et réessayez."
          : failure.message,
      );
    } finally {
      this.loading.set(false);
    }
  }

  private fieldError(state: FieldState<string, string>): string | null {
    return state.touched() && state.invalid()
      ? (state.errors()[0]?.message ?? "Vérifiez ce champ et réessayez.")
      : null;
  }
}
