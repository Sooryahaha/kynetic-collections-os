'use client'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { LayoutDashboard, Receipt, Users, CalendarCheck, Search, Bot, Component } from 'lucide-react'

export default function Sidebar() {
  const pathname = usePathname()

  const links = [
    { href: '/dashboard', label: 'Treasury', icon: <LayoutDashboard size={18} /> },
    { href: '/invoices', label: 'Invoices', icon: <Receipt size={18} /> },
    { href: '/clients', label: 'Entities', icon: <Users size={18} /> },
    { href: '/promises', label: 'Smart Ledger', icon: <CalendarCheck size={18} /> },
    { href: '/terminal', label: 'Intelligence', icon: <Bot size={18} /> },
  ]

  return (
    <aside className="sidebar-premium">
      <div>
        <Link href="/dashboard" className="block relative w-32 h-10 mb-12 group">
          <Image 
             src="/kynetic-logo.png" 
             alt="Kynetic OS" 
             fill 
             className="object-contain filter invert opacity-90 transition-all duration-500 ease-out group-hover:drop-shadow-[4px_4px_0_rgba(0,255,255,0.8)] group-hover:opacity-100 group-hover:scale-110" 
          />
          <Image 
             src="/kynetic-logo.png" 
             alt="Kynetic OS" 
             fill 
             className="absolute inset-0 object-contain filter invert opacity-0 transition-all duration-500 ease-out group-hover:drop-shadow-[-4px_-4px_0_rgba(255,0,255,0.8)] group-hover:opacity-100 group-hover:scale-110 mix-blend-screen" 
          />
        </Link>

        {/* Global Search CMD-K Trigger */}
        <button className="flex items-center justify-between w-full p-2.5 bg-white/[0.02] border border-white/10 rounded-lg text-white/50 hover:bg-white-[0.04] hover:border-white/20 hover:text-white transition-all shadow-sm mb-8 text-sm group">
          <span className="flex items-center gap-2.5"><Search size={14} className="text-white/40 group-hover:text-white/80" /> Search...</span>
          <span className="bg-white/10 text-white rounded px-1.5 py-0.5 text-[10px] font-bold">⌘K</span>
        </button>

        <ul className="space-y-1.5">
          {links.map((link) => {
            const isActive = pathname === link.href || (pathname.startsWith(link.href) && link.href !== '/dashboard' && link.href !== '/dashboard/')

            return (
              <Link 
                key={link.href} 
                href={link.href}
                className={`
                  flex items-center gap-4 px-4 py-3 rounded-xl transition-all duration-300 font-medium
                  ${isActive 
                    ? 'bg-white/10 text-white shadow-xl shadow-black/20 backdrop-blur-md border border-white/5' 
                    : 'text-white/40 hover:text-white/90 hover:bg-white/[0.03]'
                  }
                `}
              >
                <div className={`transition-transform duration-300 ${isActive ? 'scale-110' : ''}`}>
                  {link.icon}
                </div>
                <span className="text-[13px] tracking-wide">{link.label}</span>
                {isActive && (
                   <div className="ml-auto w-1.5 h-1.5 rounded-full bg-white"></div>
                )}
              </Link>
            )
          })}
        </ul>
      </div>

      <div className="mt-auto border-t border-white/5 pt-6">
        <div className="flex items-center gap-3 px-3 py-3 rounded-lg border border-transparent hover:bg-white/5 hover:border-white/10 cursor-pointer transition-colors">
           <div className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
             <Component size={14} className="text-white/60" />
           </div>
           <div>
             <div className="text-sm font-semibold text-white/90 leading-tight">Mainnet Workspace</div>
             <div className="text-[10px] uppercase font-bold tracking-widest text-[#10B981] mt-0.5">Primary Node</div>
           </div>
        </div>
      </div>
    </aside>
  )
}
