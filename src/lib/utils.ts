import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** 12345 → "12,3 mil". Métrica nula vira travessão. */
export function formatarMetrica(valor: number | null): string {
  if (valor === null || valor === undefined) return "—";
  if (valor < 1000) return String(valor);
  if (valor < 1_000_000) return `${(valor / 1000).toFixed(1).replace(".", ",")} mil`;
  return `${(valor / 1_000_000).toFixed(1).replace(".", ",")} mi`;
}
