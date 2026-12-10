import {
  Baby,
  BookOpen,
  Car,
  Dumbbell,
  Gift,
  Hammer,
  Palette,
  PawPrint,
  Pill,
  Shirt,
  ShoppingBasket,
  Smartphone,
  Sofa,
  Sparkles,
  Tag,
  WashingMachine,
  type LucideIcon,
} from "lucide-react";

/**
 * One-color vector icon per top-level category (Lucide, ISC license). Subcategories use
 * their parent's icon. Colored with `currentColor`, so the parent's text color decides it.
 */
const ICONS: Record<string, LucideIcon> = {
  electronics: Smartphone,
  appliances: WashingMachine,
  fashion: Shirt,
  "kids-baby": Baby,
  beauty: Sparkles,
  health: Pill,
  "home-garden": Sofa,
  "tools-diy": Hammer,
  "sports-outdoor": Dumbbell,
  grocery: ShoppingBasket,
  "books-office": BookOpen,
  "auto-moto": Car,
  pets: PawPrint,
  "gifts-flowers": Gift,
  hobbies: Palette,
};

export function CategoryIcon({ slug, className = "h-6 w-6", strokeWidth = 2.25 }: { slug: string | undefined; className?: string; strokeWidth?: number }) {
  const Icon = (slug && ICONS[slug]) || Tag;
  return <Icon aria-hidden className={className} strokeWidth={strokeWidth} />;
}
