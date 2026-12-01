import { isPlatformBrowser } from "@angular/common";
import { Component, PLATFORM_ID, inject, signal } from "@angular/core";
import { RouterOutlet } from "@angular/router";

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

@Component({
  imports: [RouterOutlet],
  selector: "app-root",
  styleUrl: "./app.scss",
  templateUrl: "./app.html",
})
export class App {
  private readonly platformId = inject(PLATFORM_ID);
  private deferredInstallPrompt: InstallPromptEvent | null = null;

  readonly canInstall = signal(false);
  readonly isIosInstallable = signal(false);
  readonly isInstalled = signal(false);
  readonly showIosHelp = signal(false);
  readonly installing = signal(false);

  constructor() {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const standalone =
      (window.matchMedia?.("(display-mode: standalone)").matches ?? false) ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    this.isInstalled.set(standalone);

    const userAgent = navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(userAgent);
    this.isIosInstallable.set(isIos && !standalone);

    window.addEventListener("beforeinstallprompt", (event: Event) => {
      event.preventDefault();
      this.deferredInstallPrompt = event as InstallPromptEvent;
      this.canInstall.set(true);
    });

    window.addEventListener("appinstalled", () => {
      this.deferredInstallPrompt = null;
      this.canInstall.set(false);
      this.isInstalled.set(true);
      this.showIosHelp.set(false);
    });
  }

  async installApp(): Promise<void> {
    const prompt = this.deferredInstallPrompt;
    if (!prompt || this.installing()) {
      return;
    }

    this.installing.set(true);
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice.outcome === "accepted") {
        this.deferredInstallPrompt = null;
        this.canInstall.set(false);
      }
    } finally {
      this.installing.set(false);
    }
  }

  openInstallHelp(): void {
    this.showIosHelp.update((visible) => !visible);
  }
}
