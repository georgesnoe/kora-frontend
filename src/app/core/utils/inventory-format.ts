import type {
  MovementDirection,
  StockMovement,
  Unit,
} from "../models/inventory.models";
import { UNIT_META } from "../models/inventory.models";

const moneyFormatterCache = new Map<string, Intl.NumberFormat>();

function moneyFormatter(currency: string, maximumFractionDigits: number) {
  const key = `${currency}:${maximumFractionDigits}`;
  const cached = moneyFormatterCache.get(key);
  if (cached) {
    return cached;
  }

  const formatter = new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits,
  });
  moneyFormatterCache.set(key, formatter);
  return formatter;
}

export function formatMoney(
  value: number,
  currency = "USD",
  maximumFractionDigits = 2,
): string {
  return moneyFormatter(currency, maximumFractionDigits).format(value);
}

export function formatNumber(value: number, maximumFractionDigits = 3): string {
  return new Intl.NumberFormat("fr-FR", {
    maximumFractionDigits,
  }).format(value);
}

export function formatPercent(value: number): string {
  return `${Math.round(value)}%`;
}

export function unitShort(unit: Unit): string {
  return UNIT_META[unit].short;
}

export function unitLabel(unit: Unit): string {
  return UNIT_META[unit].label;
}

export function formatQuantity(value: number, unit: Unit): string {
  return `${formatNumber(value)} ${unitShort(unit)}`;
}

export function formatMovementQuantity(movement: StockMovement): string {
  return `${movement.type === "IN" ? "+" : "−"}${formatNumber(movement.quantity)}`;
}

export function movementTone(direction: MovementDirection): "in" | "out" {
  return direction === "IN" ? "in" : "out";
}

const startOfDay = (value: Date): number =>
  new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();

export function isToday(value: string | number, now = Date.now()): boolean {
  const reference = new Date(now);
  const date = new Date(value);
  return (
    date.getFullYear() === reference.getFullYear() &&
    date.getMonth() === reference.getMonth() &&
    date.getDate() === reference.getDate()
  );
}

export function dayLabel(value: string | number, now = Date.now()): string {
  const today = startOfDay(new Date(now));
  const day = startOfDay(new Date(value));
  const diff = Math.round((today - day) / 86_400_000);

  if (diff === 0) {
    return "Aujourd'hui";
  }
  if (diff === 1) {
    return "Hier";
  }

  return new Intl.DateTimeFormat("fr-FR", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}

export function relativeTime(value: string | number, now = Date.now()): string {
  const diffSeconds = Math.max(
    0,
    Math.round((now - new Date(value).getTime()) / 1000),
  );

  if (diffSeconds < 60) {
    return "à l'instant";
  }

  const minutes = Math.round(diffSeconds / 60);
  if (minutes < 60) {
    return `il y a ${minutes} min`;
  }

  const hours = Math.round(minutes / 60);
  if (hours < 24) {
    return `il y a ${hours} h`;
  }

  const days = Math.round(hours / 24);
  if (days < 7) {
    return `il y a ${days} j`;
  }

  return new Intl.DateTimeFormat("fr-FR", {
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}

export function formatDate(value: string | number): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function formatShortDate(value: string | number): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
  }).format(new Date(value));
}

export function formatDateTime(value: string | number): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function percentage(part: number, whole: number): number {
  return whole > 0 ? Math.min(100, Math.round((part / whole) * 100)) : 0;
}
