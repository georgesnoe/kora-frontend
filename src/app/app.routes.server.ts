import { RenderMode, ServerRoute } from "@angular/ssr";

export const serverRoutes: ServerRoute[] = [
  {
    // The workspace depends on browser storage and live signals, so every
    // authenticated page is rendered on the client only.
    path: "app/**",
    renderMode: RenderMode.Client,
  },
  {
    // Verification depends on query parameters (identifier + optional code),
    // so a prerendered shell would not match the hydrated page.
    path: "verify",
    renderMode: RenderMode.Client,
  },
  {
    path: "**",
    renderMode: RenderMode.Prerender,
  },
];
