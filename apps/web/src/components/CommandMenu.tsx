'use client'

import React, { useEffect, useState } from 'react'
import { Command } from 'cmdk'
import { useRouter } from 'next/navigation'
import { Search, Receipt, Users, LayoutDashboard, CalendarCheck } from 'lucide-react'

export default function CommandMenu() {
  const [open, setOpen] = useState(false)
  const router = useRouter()

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setOpen((open) => !open)
      }
    }
    document.addEventListener('keydown', down)
    return () => document.removeEventListener('keydown', down)
  }, [])

  if (!open) return null

  // Custom run command which dismisses the menu
  const runCommand = (command: () => void) => {
    setOpen(false)
    command()
  }

  return (
    <div 
      className="fixed inset-0 z-[9999] flex items-start justify-center pt-[15vh] px-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false)
      }}
    >
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm -z-10" />

      <div className="w-full max-w-[640px] transform overflow-hidden rounded-2xl bg-[#141419]/95 backdrop-blur-2xl border border-white/10 shadow-[0_30px_100px_-20px_rgba(0,0,0,1)] transition-all">
        <Command label="Global Command Menu" className="w-full flex flex-col h-[400px]">
          <div className="flex items-center border-b border-white/10 px-4">
            <Search className="mr-3 text-zinc-400 shrink-0" size={18} />
            <Command.Input 
              autoFocus 
              placeholder="Type a command or search..." 
              className="flex-1 bg-transparent py-5 outline-none placeholder:text-zinc-500 text-white font-medium text-lg"
            />
            <div className="text-[10px] uppercase font-bold text-zinc-500 tracking-widest bg-white/5 py-1 px-2 rounded">Esc</div>
          </div>

          <Command.List className="flex-1 overflow-y-auto p-2 scrollbar-none">
            <Command.Empty className="py-12 text-center text-sm text-zinc-500 font-medium tracking-wide">
              No results found.
            </Command.Empty>

            <Command.Group heading="QUICK NAVIGATION" className="mb-4">
              <Command.Item 
                onSelect={() => runCommand(() => router.push('/dashboard'))}
                className="flex items-center gap-3 px-4 py-3 text-sm text-zinc-300 hover:bg-blue-600 hover:text-white rounded-xl cursor-default aria-selected:bg-blue-600 aria-selected:text-white transition-colors"
              >
                <LayoutDashboard size={16} /> Command Center
              </Command.Item>
              <Command.Item 
                onSelect={() => runCommand(() => router.push('/invoices'))}
                className="flex items-center gap-3 px-4 py-3 text-sm text-zinc-300 hover:bg-blue-600 hover:text-white rounded-xl cursor-default aria-selected:bg-blue-600 aria-selected:text-white transition-colors"
              >
                <Receipt size={16} /> Invoices & Aging
              </Command.Item>
              <Command.Item 
                onSelect={() => runCommand(() => router.push('/clients'))}
                className="flex items-center gap-3 px-4 py-3 text-sm text-zinc-300 hover:bg-blue-600 hover:text-white rounded-xl cursor-default aria-selected:bg-blue-600 aria-selected:text-white transition-colors"
              >
                <Users size={16} /> Client Profiles
              </Command.Item>
              <Command.Item 
                onSelect={() => runCommand(() => router.push('/promises'))}
                className="flex items-center gap-3 px-4 py-3 text-sm text-zinc-300 hover:bg-blue-600 hover:text-white rounded-xl cursor-default aria-selected:bg-blue-600 aria-selected:text-white transition-colors"
              >
                <CalendarCheck size={16} /> Active Promises
              </Command.Item>
            </Command.Group>
            
            <Command.Group heading="SYSTEM ACTIONS">
              <Command.Item className="flex items-center gap-3 px-4 py-3 text-sm text-zinc-300 hover:bg-blue-600 hover:text-white rounded-xl cursor-default aria-selected:bg-blue-600 aria-selected:text-white transition-colors">
                Run Aging AI Analysis System
              </Command.Item>
              <Command.Item className="flex items-center gap-3 px-4 py-3 text-sm text-zinc-300 hover:bg-blue-600 hover:text-white rounded-xl cursor-default aria-selected:bg-blue-600 aria-selected:text-white transition-colors">
                Regenerate Smart Payment Links
              </Command.Item>
            </Command.Group>
          </Command.List>
        </Command>
      </div>
    </div>
  )
}
