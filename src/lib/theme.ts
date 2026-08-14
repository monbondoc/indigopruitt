import {
  IconApple, IconBasket, IconBottle, IconBowlChopsticks, IconBread, IconCake,
  IconCandy, IconCarrot, IconCheese, IconChefHat, IconCoffee, IconCookie,
  IconCooker, IconEgg, IconFish, IconFlame, IconGlassCocktail, IconGrill,
  IconIceCream, IconLeaf, IconLemon, IconMeat, IconMicrowave, IconMilk,
  IconPepper, IconPizza, IconSalad, IconSoup, IconToolsKitchen2,
} from '@tabler/icons-react'
import type { ComponentType } from 'react'

export interface IconProps {
  size?: number | string
  stroke?: number
  color?: string
  className?: string
  style?: React.CSSProperties
}

/**
 * Recipes store an icon as a stable slug, so renaming or reordering this list
 * never repoints an existing recipe at a different picture.
 */
export const RECIPE_ICONS: Record<string, ComponentType<IconProps>> = {
  'chef-hat': IconChefHat,
  fish: IconFish,
  lemon: IconLemon,
  'bowl-chopsticks': IconBowlChopsticks,
  flame: IconFlame,
  'glass-cocktail': IconGlassCocktail,
  cooker: IconCooker,
  salad: IconSalad,
  soup: IconSoup,
  bread: IconBread,
  egg: IconEgg,
  cake: IconCake,
  coffee: IconCoffee,
  pizza: IconPizza,
  meat: IconMeat,
  carrot: IconCarrot,
  cheese: IconCheese,
  'ice-cream': IconIceCream,
  bottle: IconBottle,
  grill: IconGrill,
  microwave: IconMicrowave,
  apple: IconApple,
  candy: IconCandy,
  milk: IconMilk,
  cookie: IconCookie,
  leaf: IconLeaf,
  pepper: IconPepper,
  basket: IconBasket,
  kitchen: IconToolsKitchen2,
}

export const ICON_SLUGS = Object.keys(RECIPE_ICONS)

export function recipeIcon(slug: string | null | undefined): ComponentType<IconProps> {
  return (slug && RECIPE_ICONS[slug]) || IconChefHat
}

/** Cover gradients, carried over from the mockup plus a few more. */
export const COVER_GRADIENTS: string[] = [
  'linear-gradient(135deg, #E8A87C, #C05B2E)',
  'linear-gradient(135deg, #F2D57E, #D9A03F)',
  'linear-gradient(135deg, #B7A5DC, #7A63B8)',
  'linear-gradient(135deg, #A9D3B2, #5E9A6E)',
  'linear-gradient(135deg, #F5E1A4, #D8B155)',
  'linear-gradient(135deg, #D9C6EE, #9C7FC9)',
  'linear-gradient(135deg, #F4B8C1, #C9647A)',
  'linear-gradient(135deg, #9FC9E8, #4E7FA8)',
  'linear-gradient(135deg, #EBC7A8, #B07B4E)',
  'linear-gradient(135deg, #C7E3DE, #5C978E)',
]

/** Palette offered when creating a new Dish chip. Matches the mockup's tones. */
export const DISH_PALETTE: Array<{ bg: string; fg: string }> = [
  { bg: '#FBF0DB', fg: '#8A5A12' },
  { bg: '#F7E8DF', fg: '#8F3F1D' },
  { bg: '#F1E8DB', fg: '#6E5426' },
  { bg: '#E4EEF6', fg: '#2E567C' },
  { bg: '#E7F1E9', fg: '#2C5A39' },
  { bg: '#ECEAF8', fg: '#4A4390' },
  { bg: '#FBEAF0', fg: '#8A3352' },
  { bg: '#E3EFF0', fg: '#2B6068' },
]

/** Neutral styling shared by every Type chip. */
export const TYPE_CHIP = { bg: '#EFEAE3', fg: '#5A5049' }

/** Deterministic pick so a new recipe's cover doesn't change on every render. */
export function coverForName(name: string): string {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0
  return COVER_GRADIENTS[hash % COVER_GRADIENTS.length]
}
