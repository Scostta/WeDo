import {
  Baby,
  Bike,
  BookOpen,
  Briefcase,
  Car,
  Cat,
  Dog,
  Dumbbell,
  Gamepad2,
  GraduationCap,
  Heart,
  House,
  Luggage,
  MountainSnow,
  Music,
  PartyPopper,
  Plane,
  Ship,
  ShoppingCart,
  Sprout,
  Tent,
  TreePalm,
  Users,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import { CATEGORY_CHIP, groupColor } from "@/lib/colors";
import { isGroupIcon, type GroupIcon } from "@/lib/group-icons";

export const GROUP_ICON_COMPONENTS: Record<GroupIcon, LucideIcon> = {
  house: House,
  users: Users,
  heart: Heart,
  baby: Baby,
  dog: Dog,
  cat: Cat,
  plane: Plane,
  luggage: Luggage,
  tent: Tent,
  mountain: MountainSnow,
  palm: TreePalm,
  car: Car,
  ship: Ship,
  bike: Bike,
  briefcase: Briefcase,
  school: GraduationCap,
  food: Utensils,
  cart: ShoppingCart,
  sport: Dumbbell,
  music: Music,
  games: Gamepad2,
  book: BookOpen,
  plants: Sprout,
  party: PartyPopper,
};

const SIZES = {
  28: { box: "size-7 rounded-lg text-[13px]", icon: 16 },
  40: { box: "size-10 rounded-xl text-[17px]", icon: 20 },
  48: { box: "size-12 rounded-2xl text-xl", icon: 24 },
};

/**
 * A group's picture: its icon (or initial) on its pastel color (from its id,
 * the same in every screen). Decoration: the group's name is always next to it.
 */
export function GroupBadge({
  id,
  name,
  icon,
  size = 40,
}: {
  id: string;
  name: string;
  icon: string;
  size?: keyof typeof SIZES;
}) {
  const s = SIZES[size];
  const Icon = isGroupIcon(icon) ? GROUP_ICON_COMPONENTS[icon] : null;
  // A group not created yet has no id (and no color of its own).
  const color = id ? groupColor(id) : "slate";
  return (
    // The initial is drawn with CSS, not text, so it doesn't leak into the name of the link around it (WCAG 2.5.3).
    <span
      aria-hidden
      data-initial={Icon ? undefined : name.trim().charAt(0).toUpperCase() || "?"}
      className={`grid shrink-0 place-items-center font-bold before:content-[attr(data-initial)] ${s.box} ${CATEGORY_CHIP[color]}`}
    >
      {Icon ? <Icon size={s.icon} strokeWidth={2} /> : null}
    </span>
  );
}
