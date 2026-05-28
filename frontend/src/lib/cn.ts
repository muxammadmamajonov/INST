import clsx, { type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** clsx + tailwind-merge — the canonical "join class names without conflicts" helper. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
