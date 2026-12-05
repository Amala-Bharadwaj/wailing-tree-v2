import { motion } from 'motion/react'

const STAGGER = 0.035

interface Props {
  children: string
  className?: string
  center?: boolean
}

export default function TextRoll({ children, className = '', center = false }: Props) {
  const letters = children.split('')
  const delay = (i: number) => (center ? STAGGER * Math.abs(i - (letters.length - 1) / 2) : STAGGER * i)
  return (
    <motion.span
      initial="initial"
      whileHover="hovered"
      className={`relative block overflow-hidden ${className}`}
      style={{ lineHeight: 0.9 }}
      aria-hidden="true"
    >
      <span className="block">
        {letters.map((l, i) => (
          <motion.span
            key={i}
            className="inline-block whitespace-pre"
            variants={{ initial: { y: 0 }, hovered: { y: '-100%' } }}
            transition={{ ease: 'easeInOut', delay: delay(i) }}
          >
            {l}
          </motion.span>
        ))}
      </span>
      <span className="absolute inset-0 block">
        {letters.map((l, i) => (
          <motion.span
            key={i}
            className="inline-block whitespace-pre"
            variants={{ initial: { y: '100%' }, hovered: { y: 0 } }}
            transition={{ ease: 'easeInOut', delay: delay(i) }}
          >
            {l}
          </motion.span>
        ))}
      </span>
    </motion.span>
  )
}
