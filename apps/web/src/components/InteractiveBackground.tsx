'use client'
import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'

export default function InteractiveBackground() {
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 })
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
    const handleMouseMove = (e: MouseEvent) => {
      setMousePosition({
        x: e.clientX,
        y: e.clientY,
      })
    }

    // Use requestAnimationFrame for incredibly smooth 60fps tracking
    let animationFrameId: number
    const optimizedMouseMove = (e: MouseEvent) => {
      cancelAnimationFrame(animationFrameId)
      animationFrameId = requestAnimationFrame(() => handleMouseMove(e))
    }

    window.addEventListener('mousemove', optimizedMouseMove)
    return () => {
      window.removeEventListener('mousemove', optimizedMouseMove)
      cancelAnimationFrame(animationFrameId)
    }
  }, [])

  if (!mounted) return <div className="fixed inset-0 bg-black -z-50" />

  return (
    <div className="fixed inset-0 -z-50 overflow-hidden bg-[#020202]">
      {/* Dynamic Glowing Mouse Aura */}
      <motion.div
        className="pointer-events-none absolute inset-0 opacity-40 mix-blend-screen transition-opacity duration-1000 ease-in-out"
        animate={{
          background: `radial-gradient(1200px circle at ${mousePosition.x}px ${mousePosition.y}px, rgba(59, 130, 246, 0.08), transparent 40%)`
        }}
        transition={{ type: 'tween', ease: 'linear', duration: 0 }}
      />
      
      {/* Subtle secondary glow overlay */}
      <motion.div
        className="pointer-events-none absolute inset-0 opacity-20 mix-blend-screen"
        animate={{
          background: `radial-gradient(600px circle at ${mousePosition.x}px ${mousePosition.y}px, rgba(255, 255, 255, 0.05), transparent 40%)`
        }}
        transition={{ type: 'tween', ease: 'linear', duration: 0 }}
      />

      {/* Epic grid overlay to give the B2B tech feel */}
      <div 
        className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff05_1px,transparent_1px),linear-gradient(to_bottom,#ffffff05_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_60%_at_50%_50%,#000_10%,transparent_100%)] pointer-events-none" 
      />
    </div>
  )
}
