import React from 'react'
import { NavLink } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Package, ShoppingCart, ChefHat, Settings, Warehouse } from 'lucide-react'
import { db } from '../db/db.js'

const NAV = [
  { to: '/', label: 'Stock', icon: Package, end: true },
  { to: '/shopping', label: 'Shopping', icon: ShoppingCart },
  { to: '/assistant', label: 'Cook', icon: ChefHat },
]

function Logo() {
  return (
    <span className="inline-flex items-center gap-2 font-extrabold text-lg tracking-tight">
      <span className="w-8 h-8 rounded-xl bg-terra-500 text-white flex items-center justify-center shadow-card">
        <Warehouse size={18} />
      </span>
      Pantry
    </span>
  )
}

/** Icon with an optional pending-count badge (shopping list). */
function NavIcon({ Icon, size = 18, badge = 0 }) {
  return (
    <span className="relative inline-flex">
      <Icon size={size} />
      {badge > 0 && (
        <span className="absolute -top-1.5 -right-2 min-w-[1rem] h-4 px-0.5 rounded-full bg-terra-500 text-white text-[9px] font-bold flex items-center justify-center leading-none">
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </span>
  )
}

export default function Layout({ children }) {
  // Unchecked shopping rows, so the badge shows what's actually still to buy.
  const pending = useLiveQuery(() => db.shopping.filter((s) => !s.checked).count(), []) || 0
  return (
    <div className="min-h-dvh flex flex-col">
      {/* Desktop top bar */}
      <header className="hidden md:block sticky top-0 z-40 bg-cream/90 backdrop-blur border-b border-creamdark">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center gap-8">
          <NavLink to="/" className="shrink-0">
            <Logo />
          </NavLink>
          <nav className="flex items-center gap-1">
            {NAV.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `btn px-3.5 py-2 text-sm ${isActive ? 'bg-terra-500 text-white shadow-card' : 'text-ink/60 hover:bg-white'}`
                }
              >
                <NavIcon Icon={Icon} size={16} badge={to === '/shopping' ? pending : 0} />
                {label}
              </NavLink>
            ))}
          </nav>
          <NavLink
            to="/settings"
            aria-label="Settings"
            className={({ isActive }) =>
              `ml-auto p-2 rounded-xl transition ${isActive ? 'bg-terra-500 text-white shadow-card' : 'text-ink/45 hover:bg-white hover:text-ink'}`
            }
          >
            <Settings size={18} />
          </NavLink>
        </div>
      </header>

      {/* Mobile header */}
      <header className="md:hidden sticky top-0 z-40 bg-cream/90 backdrop-blur border-b border-creamdark pt-safe">
        <div className="px-4 h-14 flex items-center justify-between">
          <Logo />
          <NavLink
            to="/settings"
            aria-label="Settings"
            className={({ isActive }) =>
              `p-2 rounded-xl transition ${isActive ? 'bg-terra-500 text-white shadow-card' : 'text-ink/45 hover:bg-white hover:text-ink'}`
            }
          >
            <Settings size={18} />
          </NavLink>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 py-4 pb-24 md:pb-10">{children}</main>

      {/* Mobile bottom nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-creamdark pb-safe">
        <div className="grid grid-cols-3">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 py-2 text-[10px] font-semibold ${isActive ? 'text-terra-600' : 'text-ink/45'}`
              }
            >
              {({ isActive }) => (
                <>
                  <span className={`relative w-9 h-6 rounded-full flex items-center justify-center transition ${isActive ? 'bg-terra-100' : ''}`}>
                    <NavIcon Icon={Icon} size={18} badge={to === '/shopping' ? pending : 0} />
                  </span>
                  {label}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
