import { DOCUMENT } from "@angular/common";
import { inject, Service, signal } from "@angular/core";

export type PlatformKind = "ios" | "android" | "desktop";

/**
 * Detects the host platform once at bootstrap and exposes it through a data
 * attribute on <html>. Global typography and touch metrics adapt to it.
 */
@Service()
export class PlatformService {
  private readonly document = inject(DOCUMENT);
  private readonly platformState = signal<PlatformKind>("desktop");

  readonly platform = this.platformState.asReadonly();

  detect(): void {
    if (typeof window === "undefined") {
      return;
    }

    const userAgent = window.navigator.userAgent.toLowerCase();
    const navigatorHints = window.navigator as Navigator & {
      userAgentData?: { platform?: string; mobile?: boolean };
    };

    const isIpad =
      navigatorHints.platform === "MacIntel" &&
      window.navigator.maxTouchPoints > 1;
    const isIos =
      /iphone|ipad|ipod/.test(userAgent) ||
      isIpad ||
      navigatorHints.userAgentData?.platform === "iOS";
    const isAndroid =
      userAgent.includes("android") ||
      navigatorHints.userAgentData?.platform === "Android";

    const platform: PlatformKind = isIos
      ? "ios"
      : isAndroid
        ? "android"
        : "desktop";

    this.platformState.set(platform);
    this.document.documentElement.dataset["platform"] = platform;
  }
}
