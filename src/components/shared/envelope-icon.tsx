import {
  BookOpen,
  CalendarClock,
  CircleEllipsis,
  Clapperboard,
  Fuel,
  Gem,
  Heart,
  HeartPulse,
  House,
  type LucideIcon,
  Receipt,
  Shield,
  ShoppingBag,
  TrendingUp,
  Users,
  Utensils,
  Wallet,
} from "lucide-react";
import type { ReactElement } from "react";

const ICONS: Record<string, LucideIcon> = {
  "book-open": BookOpen,
  "calendar-clock": CalendarClock,
  "circle-ellipsis": CircleEllipsis,
  clapperboard: Clapperboard,
  fuel: Fuel,
  gem: Gem,
  heart: Heart,
  "heart-pulse": HeartPulse,
  house: House,
  receipt: Receipt,
  shield: Shield,
  "shopping-bag": ShoppingBag,
  "trending-up": TrendingUp,
  users: Users,
  utensils: Utensils,
};

export type EnvelopeIconProps = { name: string | null; className?: string };

/** Decorative icon of an envelope; always shown next to its name. */
export function EnvelopeIcon({ name, className }: EnvelopeIconProps): ReactElement {
  const Icon = (name !== null && ICONS[name]) || Wallet;
  return <Icon aria-hidden className={className} />;
}
