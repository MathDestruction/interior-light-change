import React from 'react';
import { motion } from 'framer-motion';

/**
 * Whisper-subtle frosted-glass architectural studio watermark tucked cleanly
 * into the upper-left corner of the stage. Uses CSS mask-image + backdrop-filter
 * so the MVN seal subtly blurs and catches the room's live lighting.
 */
export function StudioWatermark({ isMobile = false }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 0.5 }}
      transition={{ duration: 1.1, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
      aria-label="Lighting study by Matthew van Niekerk"
      className={`absolute z-20 flex items-center pointer-events-none select-none ${
        isMobile ? 'top-[10px] left-[12px] gap-[6px]' : 'top-[14px] left-[16px] gap-[7px]'
      }`}
      style={{ filter: 'drop-shadow(0 1px 8px rgba(0, 0, 0, 0.65))' }}
    >
      {/* Frosted Glass MVN Seal */}
      <div
        className={isMobile ? 'w-[12px] h-[24px] shrink-0' : 'w-[14px] h-[28px] shrink-0'}
        style={{
          WebkitMaskImage: 'url(/assets/mvn_seal_mask.png)',
          maskImage: 'url(/assets/mvn_seal_mask.png)',
          WebkitMaskSize: 'contain',
          maskSize: 'contain',
          WebkitMaskRepeat: 'no-repeat',
          maskRepeat: 'no-repeat',
          WebkitMaskPosition: 'center',
          maskPosition: 'center',
          background:
            'linear-gradient(145deg, rgba(255, 252, 245, 0.44), rgba(255, 240, 215, 0.20))',
          backdropFilter: 'blur(10px) brightness(1.4)',
          WebkitBackdropFilter: 'blur(10px) brightness(1.4)',
        }}
      />

      {/* Hairline Vertical Divider */}
      <div
        className={`w-px shrink-0 ${isMobile ? 'h-[15px]' : 'h-[18px]'}`}
        style={{
          background:
            'linear-gradient(180deg, transparent, rgba(255, 244, 226, 0.36), transparent)',
        }}
      />

      {/* Name + Subtitle */}
      <div className="flex flex-col gap-[1.5px] leading-none">
        <span
          className={`uppercase tracking-[0.17em] text-[#f7f1e7]/65 ${
            isMobile ? 'text-[6.5px]' : 'text-[7.5px]'
          }`}
        >
          Matthew van Niekerk
        </span>
        <span
          className={`uppercase tracking-[0.22em] text-[#f5e0c2]/42 ${
            isMobile ? 'text-[5.5px]' : 'text-[6.5px]'
          }`}
        >
          Lighting Study
        </span>
      </div>
    </motion.div>
  );
}

/**
 * Companion top-right corner room title watermark that gently appears once the
 * bottom intro prompt fades out after the user's first interaction.
 */
export function SceneTitleWatermark({ title, visible = false, isMobile = false }) {
  return (
    <motion.div
      initial={false}
      animate={{
        opacity: visible ? 0.55 : 0,
        y: visible ? 0 : -4,
      }}
      transition={{ duration: 1.0, delay: visible ? 0.35 : 0, ease: [0.22, 1, 0.36, 1] }}
      aria-hidden={!visible}
      className={`absolute z-20 flex items-center pointer-events-none select-none ${
        isMobile ? 'top-[13px] right-[12px]' : 'top-[17px] right-[18px]'
      }`}
      style={{ filter: 'drop-shadow(0 1px 10px rgba(0, 0, 0, 0.72))' }}
    >
      <span
        className={`italic tracking-[0.03em] text-[#f7f1e7]/85 whitespace-nowrap ${
          isMobile ? 'text-[11px]' : 'text-[13px]'
        }`}
        style={{ fontFamily: 'Georgia, "Times New Roman", "Palatino Linotype", serif' }}
      >
        {title}
      </span>
    </motion.div>
  );
}
