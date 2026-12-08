export type IconName =
  | 'alert'
  | 'arrowDown'
  | 'arrowRight'
  | 'arrowUp'
  | 'book'
  | 'check'
  | 'checkCircle'
  | 'chevronDown'
  | 'chevronLeft'
  | 'chevronRight'
  | 'clipboard'
  | 'clock'
  | 'close'
  | 'copy'
  | 'download'
  | 'eye'
  | 'eyeOff'
  | 'file'
  | 'grid'
  | 'info'
  | 'lightbulb'
  | 'listCheck'
  | 'logOut'
  | 'mail'
  | 'maximize'
  | 'menu'
  | 'minus'
  | 'moon'
  | 'more'
  | 'pause'
  | 'pencil'
  | 'phone'
  | 'play'
  | 'plus'
  | 'refresh'
  | 'replay'
  | 'search'
  | 'settings'
  | 'sliders'
  | 'sparkle'
  | 'sun'
  | 'trash'
  | 'upload'
  | 'video'
  | 'volumeOff'
  | 'volumeOn'
  | 'wallet'
  | 'users'
  | 'shuffle'
  | 'target'
  | 'wheel'
  | 'mic'
  | 'dice'
  | 'trophy'
  | 'pin'
  | 'warning'
  | 'gamepad'
  | 'crown'
  | 'letters'
  | 'ban'
  | 'brush'
  | 'rope'
  | 'castle'
  | 'eraser'
  | 'undo'
  | 'bolt'

const PATHS: Record<IconName, React.ReactNode> = {
  alert: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v5M12 16.5v.01" />
    </>
  ),
  arrowDown: <path d="M12 5v14m-6-6 6 6 6-6" />,
  arrowRight: <path d="M4 12h15m-6-6 6 6-6 6" />,
  arrowUp: <path d="M12 19V5m-6 6 6-6 6 6" />,
  book: (
    <>
      <path d="M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2V4Z" />
      <path d="M5 17h13" />
    </>
  ),
  check: <path d="m4.5 12.5 5 5 10-11" />,
  checkCircle: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8 12.5 2.5 2.5L16 9.5" />
    </>
  ),
  chevronDown: <path d="m6 9.5 6 6 6-6" />,
  chevronLeft: <path d="m14.5 6-6 6 6 6" />,
  chevronRight: <path d="m9.5 6 6 6-6 6" />,
  clipboard: (
    <>
      <path d="M9 4h6v3H9z" />
      <path d="M9 5.5H6.5v14h11v-14H15" />
      <path d="m9.5 13 2 2 3.5-4" />
    </>
  ),
  close: <path d="m6 6 12 12M18 6 6 18" />,
  download: <path d="M12 4v11m0 0 4-4m-4 4-4-4M5 19h14" />,
  file: (
    <>
      <path d="M13 4H7a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V9l-5-5Z" />
      <path d="M13 4v5h5" />
    </>
  ),
  grid: (
    <>
      <rect x="4" y="4" width="7" height="7" rx="1" />
      <rect x="13" y="4" width="7" height="7" rx="1" />
      <rect x="4" y="13" width="7" height="7" rx="1" />
      <rect x="13" y="13" width="7" height="7" rx="1" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 7.5v.01" />
    </>
  ),
  lightbulb: (
    <>
      <path d="M9 17h6M10 20h4" />
      <path d="M12 3a6 6 0 0 0-3.5 10.9V17h7v-3.1A6 6 0 0 0 12 3Z" />
    </>
  ),
  logOut: <path d="M14 5H6v14h8M15 12H10m5 0-2.5-2.5M15 12l-2.5 2.5M18 9l3 3-3 3" />,
  mail: (
    <>
      <rect x="3" y="5.5" width="18" height="13" rx="2" />
      <path d="m4 7 8 6 8-6" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  minus: <path d="M6 12h12" />,
  moon: <path d="M20 14.5A8.2 8.2 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" />,
  more: (
    <>
      <circle cx="6" cy="12" r="1.4" />
      <circle cx="12" cy="12" r="1.4" />
      <circle cx="18" cy="12" r="1.4" />
    </>
  ),
  pause: <path d="M9 5v14M15 5v14" />,
  pencil: (
    <>
      <path d="M4 20h4l10-10-4-4L4 16v4Z" />
      <path d="m14 6 4 4" />
    </>
  ),
  phone: (
    <path d="M7 3.5h3l1.5 4-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 5 5.7 2 2 0 0 1 7 3.5Z" />
  ),
  play: <path d="M8 5.5v13l11-6.5-11-6.5Z" />,
  plus: <path d="M12 6v12M6 12h12" />,
  refresh: (
    <>
      <path d="M20 12a8 8 0 1 1-2.6-5.9" />
      <path d="M20 4v4h-4" />
    </>
  ),
  replay: (
    <>
      <path d="M4 12a8 8 0 1 0 2.6-5.9" />
      <path d="M4 4v4h4" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="m16 16 4 4" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.5v2M12 18.5v2M4.9 7.8l1.8 1M17.3 15.2l1.8 1M4.9 16.2l1.8-1M17.3 8.8l1.8-1" />
    </>
  ),
  sliders: (
    <>
      <path d="M5 7h14M5 12h14M5 17h14" />
      <circle cx="9" cy="7" r="2" />
      <circle cx="15" cy="12" r="2" />
      <circle cx="8" cy="17" r="2" />
    </>
  ),
  sparkle: (
    <path d="M12 4l1.8 4.8L18.5 10l-4.7 1.2L12 16l-1.8-4.8L5.5 10l4.7-1.2L12 4Z" />
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" />
    </>
  ),
  trash: (
    <>
      <path d="M5 7h14M10 7V5h4v2M6.5 7l.8 12h9.4l.8-12" />
      <path d="M10.5 11v5M13.5 11v5" />
    </>
  ),
  upload: <path d="M12 20V9m0 0 4 4m-4-4-4 4M5 5h14" />,
  volumeOn: <path d="M15.536 8.464a5 5 0 0 1 0 7.072M12 6 8 10H5v4h3l4 4V6Z" />,
  volumeOff: <path d="M12 6 8 10H5v4h3l4 4V6ZM17 9l4 6m0-6-4 6" />,
  wallet: (
    <>
      <path d="M4 8a2 2 0 0 1 2-2h11v4" />
      <path d="M4 8v9a2 2 0 0 0 2 2h13V10H6a2 2 0 0 1-2-2Z" />
      <path d="M16 14h.01" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  copy: (
    <>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  eyeOff: (
    <>
      <path d="m4 4 16 16" />
      <path d="M10.4 5.6c.5-.07 1.06-.1 1.6-.1 6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.9 3.7M6.7 6.9C4 8.6 2.5 12 2.5 12S6 18.5 12 18.5c1.8 0 3.4-.5 4.7-1.3" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </>
  ),
  listCheck: (
    <>
      <path d="m4 6.5 2 2 3-3M4 16.5l2 2 3-3" />
      <path d="M12 7.5h8M12 17.5h8" />
    </>
  ),
  maximize: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  video: (
    <>
      <rect x="3" y="6" width="13" height="12" rx="2" />
      <path d="m16 10.5 5-3v9l-5-3" />
    </>
  ),
  shuffle: (
    <>
      <path d="M3 7h3.5c2 0 3.2 1 4.3 2.6l2.4 4.8C14.3 16 15.5 17 17.5 17H21" />
      <path d="M3 17h3.5c1.4 0 2.4-.5 3.2-1.4M14.3 8.4c.8-.9 1.8-1.4 3.2-1.4H21" />
      <path d="m18 4 3 3-3 3M18 14l3 3-3 3" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  wheel: (
    <>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 5v16M4 13h16M6.4 7.4l11.2 11.2M17.6 7.4 6.4 18.6" />
      <path d="M10 2.5h4L12 5Z" />
    </>
  ),
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
    </>
  ),
  dice: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3.5" />
      <path d="M8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01" strokeWidth="2.6" />
    </>
  ),
  trophy: (
    <>
      <path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" />
      <path d="M8 6H4.5c0 3 1.5 4.5 3.7 4.8M16 6h3.5c0 3-1.5 4.5-3.7 4.8M12 13v4M8.5 20h7M9.5 17h5v3h-5z" />
    </>
  ),
  pin: (
    <>
      <path d="M9 3.5h6l-1 5 3 3v2H7v-2l3-3-1-5Z" />
      <path d="M12 13.5V20.5" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8.5" r="3.2" />
      <path d="M3 19.5c.6-3.3 3-5.2 6-5.2s5.4 1.9 6 5.2" />
      <path d="M15.5 5.6a3 3 0 0 1 0 5.8M17.5 14.6c2 .7 3.2 2.4 3.5 4.9" />
    </>
  ),
  warning: (
    <>
      <path d="M12 4 2.8 20h18.4L12 4Z" />
      <path d="M12 10v4M12 17.5v.01" />
    </>
  ),
  gamepad: (
    <>
      <path d="M7 7h10a5 5 0 0 1 4.6 6.9l-1 2.4a2.6 2.6 0 0 1-4.3.8L14.5 15h-5l-1.8 2.1a2.6 2.6 0 0 1-4.3-.8l-1-2.4A5 5 0 0 1 7 7Z" />
      <path d="M8 10v3M6.5 11.5h3M15.5 11h.01M17.5 12.5h.01" />
    </>
  ),
  crown: (
    <>
      <path d="m3.5 8 4.5 4 4-6 4 6 4.5-4-2 10h-13l-2-10Z" />
      <path d="M6 20.5h12" />
    </>
  ),
  letters: (
    <>
      <rect x="3" y="5" width="8" height="14" rx="1.5" />
      <rect x="13" y="5" width="8" height="14" rx="1.5" />
      <path d="M5.3 15.5 7 9l1.7 6.5M5.8 13.5h2.4M15.3 9h2.2a1.6 1.6 0 0 1 0 3.2h-2.2V9Zm0 3.2h2.6a1.6 1.6 0 0 1 0 3.3h-2.6v-3.3Z" />
    </>
  ),
  ban: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m6 6 12 12" />
    </>
  ),
  brush: (
    <>
      <path d="M20 4 11 13" />
      <path d="M10.5 13.5c-2.2-.4-4.2 1-4.5 3.2-.2 1.4-1 2.3-2.5 2.8 2.7 1.5 7.5 1.2 8.3-2.3.3-1.6-.2-3-1.3-3.7Z" />
    </>
  ),
  rope: (
    <>
      <path d="M2.5 12c2 -2.5 3.5 2.5 5.5 0s3.5 2.5 5.5 0 3.5 2.5 5.5 0 1.5-1 2.5 0" />
      <path d="M12 7v10" />
      <path d="M12 7l3 1.5-3 1.5" />
    </>
  ),
  castle: (
    <>
      <path d="M4 20V8h3v2h2V8h6v2h2V8h3v12H4Z" />
      <path d="M10 20v-4a2 2 0 0 1 4 0v4M4 8V4l2 1.5M20 8V4l-2 1.5" />
    </>
  ),
  eraser: (
    <>
      <path d="m14.5 4.5 5 5-9 9H6l-2.5-2.5a1.5 1.5 0 0 1 0-2.1L14.5 4.5Z" />
      <path d="m9 10 5 5M10.5 18.5H20" />
    </>
  ),
  undo: (
    <>
      <path d="M9 7 4.5 11.5 9 16" />
      <path d="M4.5 11.5H15a4.5 4.5 0 0 1 0 9h-2" />
    </>
  ),
  bolt: <path d="M13 3 5 13.5h6L10 21l8-10.5h-6L13 3Z" />,
}

interface IconProps {
  name: IconName
  size?: number
  className?: string
  /** Icons are decorative by default; pass a label when the icon is the only content. */
  label?: string
}

export function Icon({ name, size = 20, className, label }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={label ? undefined : true}
      role={label ? 'img' : undefined}
      aria-label={label}
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  )
}
