import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { toast } from "sonner";

import { getUserFacingErrorMessage } from "@/enbox/effect/errors";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function toastSuccess(message: string, description?: string) {
  toast.success(message, { description });
}

export function toastError(message: string, error?: unknown) {
  const errorMessage = error ? getUserFacingErrorMessage(error) : undefined;
  toast.error(message, { description: errorMessage });
}
