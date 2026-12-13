"use client";

import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Loader2 } from "lucide-react";

interface ActionConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => Promise<boolean | void>;
}

export function ActionConfirmDialog({ open, onOpenChange, title, description, confirmLabel, onConfirm }: ActionConfirmDialogProps) {
  const [busy, setBusy] = useState(false);

  async function confirm() {
    if (busy) return;
    setBusy(true);
    try {
      const completed = await onConfirm();
      if (completed !== false) onOpenChange(false);
    } finally {
      setBusy(false);
    }
  }

  return <AlertDialog open={open} onOpenChange={(nextOpen) => { if (!busy) onOpenChange(nextOpen); }}>
    <AlertDialogContent size="sm" className="max-w-[calc(100%-2rem)] gap-5 rounded-2xl p-5 sm:max-w-md sm:p-6">
      <AlertDialogHeader>
        <AlertDialogTitle className="text-base font-semibold">{title}</AlertDialogTitle>
        <AlertDialogDescription className="text-sm leading-6">{description}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter className="-mx-5 -mb-5 rounded-b-2xl sm:-mx-6 sm:-mb-6">
        <AlertDialogCancel disabled={busy} className="cursor-pointer rounded-full">Keep it</AlertDialogCancel>
        <AlertDialogAction type="button" variant="destructive" disabled={busy} onClick={() => void confirm()} className="cursor-pointer rounded-full">
          {busy && <Loader2 className="mr-2 size-4 animate-spin" />}{busy ? "Please wait…" : confirmLabel}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
