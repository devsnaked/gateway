import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type Tone = "success" | "progress" | "danger" | "neutral";

const TONE: Record<string, Tone> = {
  paid: "success",
  completed: "success",
  delivered: "success",
  active: "success",
  pending: "progress",
  created: "progress",
  authorized: "progress",
  processing: "progress",
  expired: "neutral",
  refunded: "neutral",
  returned: "neutral",
  failed: "danger",
  suspended: "danger",
};

const TONE_CLASS: Record<Tone, string> = {
  success: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  progress: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  danger: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
  neutral: "border-border bg-muted text-muted-foreground",
};

const DOT_CLASS: Record<Tone, string> = {
  success: "bg-emerald-500",
  progress: "bg-amber-500 animate-pulse",
  danger: "bg-red-500",
  neutral: "bg-muted-foreground/60",
};

/** Status traduzido (`status.*`) com cor e ponto por gravidade. */
export function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  const tone = TONE[status] ?? "neutral";

  return (
    <Badge variant="outline" className={cn("gap-1.5 font-medium", TONE_CLASS[tone])}>
      <span className={cn("size-1.5 rounded-full", DOT_CLASS[tone])} />
      {t(`status.${status}`)}
    </Badge>
  );
}
