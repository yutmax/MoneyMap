import {
  ArrowLeftRight,
  ArrowUpDown,
  Banknote,
  Bitcoin,
  Bell,
  Briefcase,
  Calendar,
  ChevronDown,
  ChevronRight,
  Bus,
  Car,
  ChartPie,
  CircleAlert,
  CircleCheck,
  CircleEllipsis,
  Clapperboard,
  Coins,
  CreditCard,
  Dumbbell,
  Eye,
  EyeOff,
  FileUp,
  Gift,
  GraduationCap,
  HandCoins,
  HandHeart,
  HeartPulse,
  House,
  KeyRound,
  Info,
  Landmark,
  Languages,
  LogOut,
  MailWarning,
  MonitorSmartphone,
  Moon,
  Palette,
  PartyPopper,
  Pause,
  PawPrint,
  Pencil,
  PiggyBank,
  Plus,
  Plane,
  Play,
  Plug,
  Repeat,
  RotateCcw,
  Search,
  Shirt,
  ShoppingCart,
  Sparkles,
  Sun,
  Tags,
  Trash2,
  TrendingUp,
  User,
  Utensils,
  Wallet,
  Wifi,
  X,
  type LucideIcon,
} from 'lucide-react';

/**
 * Единственное место, где проект знает про lucide.
 *
 * Карта явная, а не `import * as icons`, по двум причинам.
 *
 * Первая: в бандл попадает только перечисленное здесь. Звёздочка притащила бы
 * все полторы тысячи.
 *
 * Вторая важнее. В фазе 1 у счетов и категорий появится поле `icon` — имя
 * иконки строкой в БД (§7). Показывать человеку полторы тысячи вариантов
 * бессмысленно, выбирать он будет из подборки в несколько десятков, и этой
 * подборкой станет как раз эта карта. Заодно имя в базе оказывается нашим,
 * а не чужим: переименование иконки в библиотеке чинится здесь, а не
 * миграцией пользовательских данных.
 */
export const ICONS = {
  eye: Eye,
  'eye-off': EyeOff,
  sun: Sun,
  moon: Moon,
  // Разделы приложения: нижняя панель на телефоне, боковая на широком экране.
  home: House,
  transactions: ArrowLeftRight,
  accounts: Wallet,
  reports: ChartPie,
  profile: User,
  bell: Bell,
  'log-out': LogOut,
  // Конвертер валют в шапке и кнопка «поменять местами» в нём.
  converter: Coins,
  swap: ArrowUpDown,
  // Запись о долге в ленте.
  debt: HandCoins,
  // Типы счетов на главной.
  'credit-card': CreditCard,
  'piggy-bank': PiggyBank,
  bitcoin: Bitcoin,
  // Профиль: строки настроек и переходы.
  'chevron-right': ChevronRight,
  tags: Tags,
  devices: MonitorSmartphone,
  languages: Languages,
  palette: Palette,
  'key-round': KeyRound,
  'mail-warning': MailWarning,
  // Панель операций: поиск, фильтры, действия.
  plus: Plus,
  'file-up': FileUp,
  search: Search,
  calendar: Calendar,
  'chevron-down': ChevronDown,
  // Действия над строкой: правка, пауза и возобновление, удаление.
  pencil: Pencil,
  pause: Pause,
  play: Play,
  trash: Trash2,

  // Всплывающие уведомления: свои значки вместо залитых глифов sonner —
  // у них другая толщина и заливка, и на фоне обведённых lucide они
  // читались как чужие.
  'circle-check': CircleCheck,
  'circle-alert': CircleAlert,
  info: Info,
  x: X,

  /*
   * Категории (§8.4). Имена здесь описывают категорию, а не рисунок: в базе
   * лежит `housing`, а не `house`, и подобрать жилью другую картинку значит
   * поправить одну строку ниже, а не переписывать строки у всех пользователей.
   * Поэтому `housing` и `home` — два имени на один компонент, и это намеренно.
   */
  banknote: Banknote,
  briefcase: Briefcase,
  'trending-up': TrendingUp,
  'rotate-ccw': RotateCcw,
  gift: Gift,
  'circle-ellipsis': CircleEllipsis,

  'shopping-cart': ShoppingCart,
  utensils: Utensils,
  bus: Bus,
  car: Car,
  housing: House,
  plug: Plug,
  wifi: Wifi,
  'heart-pulse': HeartPulse,
  sparkles: Sparkles,
  shirt: Shirt,
  clapperboard: Clapperboard,
  dumbbell: Dumbbell,
  'graduation-cap': GraduationCap,
  plane: Plane,
  'paw-print': PawPrint,
  repeat: Repeat,
  'party-popper': PartyPopper,
  'hand-heart': HandHeart,
  landmark: Landmark,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

export function isIconName(value: string): value is IconName {
  return value in ICONS;
}
