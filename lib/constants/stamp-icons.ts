import {
  Cake,
  Check,
  Coffee,
  Croissant,
  CupSoda,
  Flower2,
  Heart,
  Pizza,
  Sandwich,
  Scissors,
  Sparkles,
  Star,
  type LucideIcon,
} from "lucide-react";
import { fr } from "@/lib/i18n";

export const STAMP_ICON_KEYS = [
  "check",
  "coffee",
  "croissant",
  "scissors",
  "pizza",
  "burger",
  "cake",
  "star",
  "heart",
  "flower",
  "sparkles",
  "cup",
] as const;

export type StampIconKey = (typeof STAMP_ICON_KEYS)[number];

export interface StampIconMeta {
  key: StampIconKey;
  label: string;
  Icon: LucideIcon;
}

export const STAMP_ICON_MAP: Record<StampIconKey, StampIconMeta> = {
  check: { key: "check", label: fr.stampIcons.check, Icon: Check },
  coffee: { key: "coffee", label: fr.stampIcons.coffee, Icon: Coffee },
  croissant: { key: "croissant", label: fr.stampIcons.croissant, Icon: Croissant },
  scissors: { key: "scissors", label: fr.stampIcons.scissors, Icon: Scissors },
  pizza: { key: "pizza", label: fr.stampIcons.pizza, Icon: Pizza },
  burger: { key: "burger", label: fr.stampIcons.burger, Icon: Sandwich },
  cake: { key: "cake", label: fr.stampIcons.cake, Icon: Cake },
  star: { key: "star", label: fr.stampIcons.star, Icon: Star },
  heart: { key: "heart", label: fr.stampIcons.heart, Icon: Heart },
  flower: { key: "flower", label: fr.stampIcons.flower, Icon: Flower2 },
  sparkles: { key: "sparkles", label: fr.stampIcons.sparkles, Icon: Sparkles },
  cup: { key: "cup", label: fr.stampIcons.cup, Icon: CupSoda },
};

export function normalizeStampIcon(value: string | null | undefined): StampIconKey {
  if (!value) return "check";
  const normalized = value.trim().toLowerCase();
  if ((STAMP_ICON_KEYS as readonly string[]).includes(normalized)) {
    return normalized as StampIconKey;
  }
  return "check";
}

export function getStampIconMeta(value: string | null | undefined): StampIconMeta {
  return STAMP_ICON_MAP[normalizeStampIcon(value)];
}
