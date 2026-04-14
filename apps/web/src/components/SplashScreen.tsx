'use client'

import { useState, useEffect } from 'react'
import { motion, AnimatePresence, useMotionValue, useTransform } from 'framer-motion'
import Image from 'next/image'
import { ArrowRight } from 'lucide-react'

export default function SplashScreen() {
  const [show, setShow] = useState(true)
  const [isExiting, setIsExiting] = useState(false)

  // 3D Mouse Tracking
  const mouseX = useMotionValue(0)
  const mouseY = useMotionValue(0)

  // Tilt ranges for 3D effect
  const rotateX = useTransform(mouseY, [-500, 500], [15, -15])
  const rotateY = useTransform(mouseX, [-500, 500], [-15, 15])
  
  // Gyro specific rotates
  const gyroRotateX = useTransform(mouseY, [-800, 800], [45, -45])
  const gyroRotateY = useTransform(mouseX, [-800, 800], [-45, 45])

  useEffect(() => {
    const hasEntered = sessionStorage.getItem('kynetic_premium_entered')
    if (hasEntered) setShow(false)
    
    // Set initial values to screen center
    if (typeof window !== 'undefined') {
      mouseX.set(0)
      mouseY.set(0)
    }
  }, [])

  const handleMouseMove = (e: React.MouseEvent) => {
    const { clientX, clientY } = e
    const { innerWidth, innerHeight } = window
    // Calculate distance from center
    mouseX.set(clientX - innerWidth / 2)
    mouseY.set(clientY - innerHeight / 2)
  }

  const handleEnter = () => {
    setIsExiting(true)
    sessionStorage.setItem('kynetic_premium_entered', 'true')
    setTimeout(() => {
      setShow(false)
    }, 1200)
  }

  if (!show) return null

  return (
    <AnimatePresence>
      {!isExiting && (
        <motion.div 
          className="fixed inset-0 z-[99999] bg-[#050505] flex flex-col items-center justify-center overflow-hidden perspective-[1200px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ 
            opacity: 0, 
            scale: 1.1,
            filter: 'blur(20px)',
            transition: { duration: 1, ease: [0.16, 1, 0.3, 1] } 
          }}
          onMouseMove={handleMouseMove}
        >
          {/* SYMMETRIC TECH-GYRO BACKGROUND */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none perspective-[1500px]">
             {/* 3D Container tracking mouse */}
             <motion.div 
               className="relative flex items-center justify-center"
               style={{ 
                 rotateX: gyroRotateX, 
                 rotateY: gyroRotateY,
                 transformStyle: "preserve-3d" 
               }}
             >
                {/* Outer Purple Concenrtic Ring */}
                <motion.div 
                   className="absolute w-[800px] h-[800px] rounded-full border border-purple-500/20 mix-blend-screen"
                   style={{ translateZ: -200 }}
                   animate={{ rotateZ: [0, 360] }}
                   transition={{ duration: 40, repeat: Infinity, ease: "linear" }}
                >
                  {/* Glowing intersection nodes */}
                  <div className="absolute top-0 left-1/2 -translate-x-1/2 w-4 h-4 bg-purple-400 rounded-full blur-[4px]" />
                  <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-4 h-4 bg-fuchsia-400 rounded-full blur-[4px]" />
                  <div className="absolute left-0 top-1/2 -translate-y-1/2 w-4 h-4 bg-violet-400 rounded-full blur-[4px]" />
                  <div className="absolute right-0 top-1/2 -translate-y-1/2 w-4 h-4 bg-indigo-400 rounded-full blur-[4px]" />
                </motion.div>

                {/* Middle Tech Ring - Counter Rotating */}
                <motion.div 
                   className="absolute w-[600px] h-[600px] rounded-full border border-fuchsia-500/30 mix-blend-screen"
                   style={{ translateZ: -100 }}
                   animate={{ rotateZ: [360, 0] }}
                   transition={{ duration: 30, repeat: Infinity, ease: "linear" }}
                >
                  <div className="absolute top-1/4 left-1/4 w-3 h-3 bg-purple-500 rounded-full blur-[3px]" />
                  <div className="absolute bottom-1/4 right-1/4 w-3 h-3 bg-violet-500 rounded-full blur-[3px]" />
                </motion.div>

                {/* Intricate Digital Orbital Core */}
                <motion.div 
                   className="absolute w-[350px] h-[350px] rounded-full border border-dashed border-violet-400/40 mix-blend-screen"
                   style={{ translateZ: 20 }}
                   animate={{ rotateZ: [360, 0] }}
                   transition={{ duration: 25, repeat: Infinity, ease: "linear" }}
                >
                   {/* Orbiting data nodes */}
                   <div className="absolute top-0 left-1/4 w-2 h-2 bg-purple-300 rounded-full shadow-[0_0_10px_#c084fc]" />
                   <div className="absolute bottom-0 right-1/4 w-2 h-2 bg-fuchsia-300 rounded-full shadow-[0_0_10px_#f0abfc]" />
                </motion.div>

                <motion.div 
                   className="absolute w-[250px] h-[250px] rounded-full border-2 border-dotted border-indigo-500/30 mix-blend-screen"
                   style={{ translateZ: 40 }}
                   animate={{ rotateZ: [0, 360] }}
                   transition={{ duration: 15, repeat: Infinity, ease: "linear" }}
                />
 
                {/* Immersive Center Matrix Glow */}
                <motion.div 
                   className="absolute w-[300px] h-[300px] rounded-full mix-blend-screen opacity-60 blur-[60px]"
                   style={{ 
                     background: 'radial-gradient(circle, rgba(167,139,250,0.8) 0%, transparent 70%)',
                     translateZ: 50 
                   }}
                   animate={{ opacity: [0.4, 0.8, 0.4], scale: [0.9, 1.1, 0.9] }}
                   transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
                />

                {/* LOGO IN THE MIDDLE OF THE CIRCLE */}
                <motion.div 
                  className="relative w-80 h-24 transition-all duration-500 hover:scale-110 cursor-pointer group"
                  style={{ translateZ: 120 }} // Pushes logo in front of everything
                  whileHover={{ scale: 1.15 }}
                >
                  {/* Cyan layer */}
                  <Image 
                    src="/kynetic-logo.png" 
                    alt="Kynetic OS" 
                    fill 
                    className="absolute inset-0 object-contain filter invert opacity-0 transition-all duration-500 hover:opacity-100 drop-shadow-[5px_5px_0_rgba(0,255,255,0.9)] mix-blend-screen z-20 pointer-events-none" 
                  />
                  {/* Magenta layer */}
                  <Image 
                    src="/kynetic-logo.png" 
                    alt="Kynetic OS" 
                    fill 
                    className="absolute inset-0 object-contain filter invert opacity-0 transition-all duration-500 hover:opacity-100 drop-shadow-[-5px_-5px_0_rgba(255,0,255,0.9)] mix-blend-screen z-10 pointer-events-none" 
                  />
                  {/* Base layer */}
                  <Image 
                    src="/kynetic-logo.png" 
                    alt="Kynetic OS" 
                    fill 
                    className="object-contain filter invert z-30 transition-all duration-500 group-hover:drop-shadow-[0_0_20px_rgba(255,255,255,0.5)]" 
                    priority
                  />
                </motion.div>
             </motion.div>
          </div>

          <motion.div 
            className="relative z-10 flex flex-col items-center"
            style={{ rotateX, rotateY, transformStyle: "preserve-3d", marginTop: '450px' }} // Position below the 800px circles
          >
            <motion.p
              className="font-elegant italic text-white/50 text-xl leading-relaxed tracking-wide"
              style={{ translateZ: 30 }}
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5, duration: 1 }}
            >
              Enterprise Collections Architecture
            </motion.p>
            
            {/* Elegant Premium Button */}
            <motion.button 
              onClick={handleEnter}
              style={{ translateZ: 80 }} // Pops button further out
              className="mt-12 group relative overflow-hidden flex items-center gap-4 border border-white/20 bg-white/5 hover:bg-white px-10 py-5 rounded-full transition-all duration-500 text-white hover:text-black font-semibold text-[14px] tracking-[0.2em] uppercase cursor-pointer backdrop-blur-xl shadow-2xl hover:shadow-[0_0_30px_rgba(255,255,255,0.2)]"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1, duration: 1, ease: 'easeOut' }}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
            >
              Initialize Workspace
              <ArrowRight size={18} className="group-hover:translate-x-2 transition-transform duration-300 text-white/50 group-hover:text-black" />
            </motion.button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
