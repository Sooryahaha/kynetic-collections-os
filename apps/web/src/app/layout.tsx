import type { Metadata, Viewport } from 'next'
import './globals.css'
import SplashScreen from '@/components/SplashScreen'
import InteractiveBackground from '@/components/InteractiveBackground'
import CommandMenu from '@/components/CommandMenu'

export const metadata: Metadata = {
  title: 'KollectIQ — Collections OS',
  description: 'Enterprise Collections OS. Powered by Kynetic.',
  manifest: '/manifest.json',
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'KollectIQ' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#000000',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&family=Playfair+Display:ital,wght@0,400..900;1,400..900&display=swap" rel="stylesheet" />
      </head>
      <body className="antialiased selection:bg-white/20">
        <InteractiveBackground />
        <CommandMenu />
        <SplashScreen />
        {children}
      </body>
    </html>
  )
}

