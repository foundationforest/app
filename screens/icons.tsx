// The icons: Phosphor's, the one place they are imported, by Phosphor's own names, as the old app
// did. Each draws in its text's color, hidden from screen readers unless given words. The markets'
// icons are named in their files (format/files.json, `icon`), and drawn here too.

import {
  ArrowLeftIcon,
  ArrowSquareOutIcon,
  BarnIcon,
  BroomIcon,
  ChatCircleIcon,
  CheckIcon,
  CodeIcon,
  CoinsIcon,
  CopyIcon,
  CouchIcon,
  EnvelopeSimpleIcon,
  FlagIcon,
  GraduationCapIcon,
  HandHeartIcon,
  HouseIcon,
  IdentificationCardIcon,
  type Icon as PhosphorIcon,
  KeyIcon,
  MapTrifoldIcon,
  PaperPlaneRightIcon,
  PlantIcon,
  PlusIcon,
  ScanSmileyIcon,
  SealCheckIcon,
  SoccerBallIcon,
  SparkleIcon,
  TagIcon,
  TranslateIcon,
  UserCircleIcon,
  UsersThreeIcon,
  WrenchIcon,
  XIcon,
} from '@phosphor-icons/react'

const ICONS = {
  'arrow-left': ArrowLeftIcon,
  'arrow-square-out': ArrowSquareOutIcon,
  barn: BarnIcon,
  broom: BroomIcon,
  chat: ChatCircleIcon,
  check: CheckIcon,
  code: CodeIcon,
  coins: CoinsIcon,
  copy: CopyIcon,
  couch: CouchIcon,
  envelope: EnvelopeSimpleIcon,
  flag: FlagIcon,
  'graduation-cap': GraduationCapIcon,
  'hand-heart': HandHeartIcon,
  house: HouseIcon,
  'identification-card': IdentificationCardIcon,
  key: KeyIcon,
  'map-trifold': MapTrifoldIcon,
  send: PaperPlaneRightIcon,
  plant: PlantIcon,
  plus: PlusIcon,
  'scan-smiley': ScanSmileyIcon,
  'seal-check': SealCheckIcon,
  'soccer-ball': SoccerBallIcon,
  sparkle: SparkleIcon,
  tag: TagIcon,
  translate: TranslateIcon,
  user: UserCircleIcon,
  people: UsersThreeIcon,
  wrench: WrenchIcon,
  x: XIcon,
} satisfies Record<string, PhosphorIcon>

export type IconName = keyof typeof ICONS

export function Icon({ name, size = 22, fill = false, bold = false, label }: { name: string; size?: number; fill?: boolean; bold?: boolean; label?: string }) {
  const Drawn = ICONS[name as IconName] ?? TagIcon
  return <Drawn size={size} weight={fill ? 'fill' : bold ? 'bold' : 'regular'} aria-hidden={label ? undefined : true} aria-label={label} />
}
