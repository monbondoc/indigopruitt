import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import {
  IconAntennaBars5, IconBasket, IconBattery3, IconCalendar,
  IconShoppingBag, IconToolsKitchen2, IconWifi,
} from '@tabler/icons-react'

const TABS = [
  // The recipe detail and editor live under /recipes, and the mockup keeps the
  // Recipes tab lit while you're in them — so each tab owns a path prefix
  // rather than relying on NavLink's exact matching.
  { to: '/', prefix: '/recipes', label: 'Recipes', Icon: IconToolsKitchen2 },
  { to: '/week', prefix: '/week', label: 'This week', Icon: IconCalendar },
  { to: '/groceries', prefix: '/groceries', label: 'Groceries', Icon: IconShoppingBag },
  { to: '/pantry', prefix: '/pantry', label: 'Pantry', Icon: IconBasket },
]

function isTabActive(pathname: string, tab: (typeof TABS)[number]): boolean {
  if (tab.to === '/') return pathname === '/' || pathname.startsWith('/recipes')
  return pathname === tab.to || pathname.startsWith(`${tab.prefix}/`)
}

function StatusBar() {
  return (
    <div className="statusbar" aria-hidden="true">
      <span className="statusbar__time">9:41</span>
      <div className="statusbar__notch" />
      <span className="statusbar__icons">
        <IconAntennaBars5 size={14} stroke={2} />
        <IconWifi size={14} stroke={2} />
        <IconBattery3 size={16} stroke={2} />
      </span>
    </div>
  )
}

export function PhoneFrame({
  children,
  showTabs = true,
}: {
  children: ReactNode
  showTabs?: boolean
}) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const { pathname } = useLocation()

  // The viewport scrolls, not the window — reset it on every navigation or a
  // deep-scrolled recipe leaves the next screen halfway down.
  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    const previous = viewport.style.scrollBehavior
    viewport.style.scrollBehavior = 'auto'
    viewport.scrollTop = 0
    viewport.style.scrollBehavior = previous
  }, [pathname])

  return (
    <div className="phone">
      <div className="phone__screen">
        <StatusBar />
        <div className="viewport" ref={viewportRef}>
          {children}
        </div>

        {showTabs && (
          <div className="tabbar-wrap">
            <nav className="tabbar" aria-label="Main">
              {TABS.map((tab) => {
                const active = isTabActive(pathname, tab)
                return (
                  <NavLink
                    key={tab.to}
                    to={tab.to}
                    className={`tabbtn${active ? ' tabbtn--active' : ''}`}
                    aria-current={active ? 'page' : undefined}
                  >
                    <tab.Icon size={22} stroke={1.7} />
                    <p>{tab.label}</p>
                  </NavLink>
                )
              })}
            </nav>
            <div className="homebar" aria-hidden="true">
              <span />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
