import { environment } from "../../../environments/environment";

/** Absolute path of a Kora API endpoint, including the configured base URL. */
export function apiUrl(path: string): string {
  return `${environment.apiBaseUrl}${path}`;
}
