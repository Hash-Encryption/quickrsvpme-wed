import {
  Calendar,
  Car,
  Clock,
  Gift,
  Heart,
  Info,
  MapPin,
  Music2,
  Shield,
  Shirt,
  Sparkles,
  Utensils,
  type LucideIcon,
} from 'lucide-react';
import type { CustomBlockIconId } from '../utils/customBlocks';

const ICON_MAP: Record<Exclude<CustomBlockIconId, 'none'>, LucideIcon> = {
  sparkles: Sparkles,
  calendar: Calendar,
  clock: Clock,
  'map-pin': MapPin,
  utensils: Utensils,
  shirt: Shirt,
  gift: Gift,
  car: Car,
  heart: Heart,
  music: Music2,
  shield: Shield,
  info: Info,
};

export function CustomBlockIcon({
  icon,
  size = 16,
  className = '',
}: {
  icon?: string;
  size?: number;
  className?: string;
}) {
  if (!icon || icon === 'none') return null;
  const Icon = ICON_MAP[icon as Exclude<CustomBlockIconId, 'none'>];
  if (!Icon) return null;
  return <Icon size={size} className={className} aria-hidden="true" />;
}
