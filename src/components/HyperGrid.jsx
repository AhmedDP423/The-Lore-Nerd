import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  motion,
  useAnimationFrame,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";
import "./HyperGrid.css";

/**
 * HyperGrid — خلفية شبكة ثلاثية الأبعاد بتتبع الماوس.
 * (نسخة JSX + CSS عادي من مكوّن hyper-grid؛ المشروع مش بيستخدم Tailwind/TypeScript.)
 * - الشبكة بتميل مع حركة الماوس وبتتحرك ببطء لقدام.
 * - منطقة مضيئة حوالين المؤشر (mask).
 * - ضغطة على أي مكان فاضي في الخلفية بتعمل "warp".
 * - children: محتوى الشاشة، وكل عنصر فيه بيدخل بحركة متتابعة.
 */

const PHYSICS = {
  slow: { damping: 40, stiffness: 150, mass: 1.2 },
  cursor: { damping: 25, stiffness: 250, mass: 0.5 },
  warp: { damping: 15, stiffness: 300, mass: 0.2 },
};

const NOISE_TEXTURE = `data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)' opacity='0.05'/%3E%3C/svg%3E`;

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.2, delayChildren: 0.3 },
  },
};

const itemVariants = {
  hidden: { y: 40, opacity: 0, filter: "blur(10px)" },
  visible: {
    y: 0,
    opacity: 1,
    filter: "blur(0px)",
    transition: { type: "spring", stiffness: 100, damping: 15 },
  },
};

const gridIntroVariants = {
  hidden: { scale: 0.01, opacity: 0, rotateZ: 45 },
  visible: {
    scale: 1,
    opacity: 1,
    rotateZ: 0,
    transition: { duration: 1.8, ease: [0.16, 1, 0.3, 1] },
  },
};

const MotionPattern = motion.pattern;
const MotionPath = motion.path;

const GridLayer = React.memo(function GridLayer({
  gridSize,
  x,
  y,
  strokeColor,
  strokeWidth = 1,
}) {
  const patternId = useId();
  const pathD = useTransform(gridSize, (s) => `M ${s} 0 L 0 0 0 ${s}`);

  return (
    <div className="hg-layer">
      <svg className="hg-svg">
        <defs>
          <MotionPattern
            id={patternId}
            width={gridSize}
            height={gridSize}
            patternUnits="userSpaceOnUse"
            x={x}
            y={y}
          >
            <MotionPath
              d={pathD}
              fill="none"
              stroke={strokeColor}
              strokeWidth={strokeWidth}
              shapeRendering="geometricPrecision"
            />
          </MotionPattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>
    </div>
  );
});

export default function HyperGrid({
  gridSize = 100,
  scrollSpeed = 0.4,
  maskRadius = 400,
  className = "",
  children,
}) {
  const reduceMotion = useReducedMotion();
  const speed = reduceMotion ? 0 : scrollSpeed;

  const [isMounted, setIsMounted] = useState(false);
  const [isWarping, setIsWarping] = useState(false);
  const [windowSize, setWindowSize] = useState({ w: 1920, h: 1080 });

  const gridX = useMotionValue(0);
  const gridY = useMotionValue(0);
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const velocityX = useMotionValue(0);
  const velocityY = useMotionValue(0);
  const prevMouseX = useRef(0);
  const prevMouseY = useRef(0);

  useEffect(() => {
    setIsMounted(true);
    setWindowSize({ w: window.innerWidth, h: window.innerHeight });
    mouseX.set(window.innerWidth / 2);
    mouseY.set(window.innerHeight / 2);
    prevMouseX.current = window.innerWidth / 2;
    prevMouseY.current = window.innerHeight / 2;

    const onResize = () =>
      setWindowSize({ w: window.innerWidth, h: window.innerHeight });
    // على window عشان الشبكة تتبع المؤشر حتى لو فوق عناصر تانية (زي نافذة الإعداد)
    const onMove = (e) => {
      velocityX.set(e.clientX - prevMouseX.current);
      velocityY.set(e.clientY - prevMouseY.current);
      mouseX.set(e.clientX);
      mouseY.set(e.clientY);
      prevMouseX.current = e.clientX;
      prevMouseY.current = e.clientY;
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("mousemove", onMove);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("mousemove", onMove);
    };
  }, [mouseX, mouseY, velocityX, velocityY]);

  // ---- فيزياء ----
  const warpSignal = useSpring(0, PHYSICS.warp);
  const lagX = useSpring(mouseX, PHYSICS.cursor);
  const lagY = useSpring(mouseY, PHYSICS.cursor);
  const sprungVelX = useSpring(velocityX, PHYSICS.slow);
  const sprungVelY = useSpring(velocityY, PHYSICS.slow);

  const rotateXBase = useTransform(mouseY, [0, windowSize.h], [8, -8]);
  const rotateYBase = useTransform(mouseX, [0, windowSize.w], [-8, 8]);
  const finalRotateX = useTransform(
    [rotateXBase, warpSignal],
    ([r, w]) => r * (1 + w * 2)
  );
  const finalRotateY = useTransform(
    [rotateYBase, warpSignal],
    ([r, w]) => r * (1 + w * 2)
  );
  const sprungRotateX = useSpring(finalRotateX, PHYSICS.slow);
  const sprungRotateY = useSpring(finalRotateY, PHYSICS.slow);

  const animatedGridSize = useTransform(
    warpSignal,
    [0, 1],
    [gridSize, gridSize * 0.8]
  );
  const contentScale = useTransform(warpSignal, [0, 1], [1, 0.92]);

  // ---- حلقة الحركة ----
  useAnimationFrame((_, delta) => {
    if (speed === 0) return;
    const safeDelta = Math.min(delta, 100);
    const nvx = Math.max(-2, Math.min(2, sprungVelX.get() / 100));
    const nvy = Math.max(-2, Math.min(2, sprungVelY.get() / 100));
    const speedMultiplier = 1 + warpSignal.get() * 24;
    const drift = -0.3 * speedMultiplier;
    const cell = animatedGridSize.get();
    const k = (safeDelta / 16) * speed * speedMultiplier;
    gridX.set((gridX.get() + nvx * k) % cell);
    gridY.set((gridY.get() + (nvy + drift) * k) % cell);
  });

  // ---- handlers ----
  const handleWarp = (e) => {
    if (e.target !== e.currentTarget || isWarping || reduceMotion) return;
    setIsWarping(true);
    warpSignal.set(1);
    setTimeout(() => {
      warpSignal.set(0);
      setIsWarping(false);
    }, 2000);
  };

  // ---- masks & filters ----
  const maskIntensity = useTransform(warpSignal, [0, 1], [0, 200]);
  const currentMaskRadius = useTransform(
    warpSignal,
    [0, 1],
    [maskRadius, maskRadius * 1.5]
  );
  const maskImage = useMotionTemplate`radial-gradient(${currentMaskRadius}px circle at ${lagX}px ${lagY}px, rgb(${maskIntensity},${maskIntensity},${maskIntensity}), transparent)`;

  const hue = useTransform(warpSignal, [0, 1], [0, 40]);
  const sat = useTransform(warpSignal, [0, 1], [1, 1.5]);
  const orbFilter = useMotionTemplate`hue-rotate(${hue}deg) saturate(${sat})`;
  const whiteFlash = useTransform(warpSignal, [0, 0.1, 1], [0, 0.4, 0]);
  const blueFlash = useTransform(warpSignal, [0, 0.2, 0.8], [0, 0.3, 0]);

  const items = useMemo(
    () => React.Children.toArray(children),
    [children]
  );

  return (
    <motion.div
      onClick={handleWarp}
      initial="hidden"
      animate={isMounted ? "visible" : "hidden"}
      variants={containerVariants}
      className={`hg-root ${className}`}
    >
      <div
        className="hg-noise"
        style={{ backgroundImage: `url("${NOISE_TEXTURE}")` }}
        aria-hidden="true"
      />

      <motion.div
        className="hg-orbs"
        style={{ filter: orbFilter }}
        aria-hidden="true"
      >
        <div className="hg-orb hg-orb-a" />
        <div className="hg-orb hg-orb-b" />
      </motion.div>

      <motion.div
        className="hg-grid"
        variants={gridIntroVariants}
        style={{
          rotateX: sprungRotateX,
          rotateY: sprungRotateY,
          transformOrigin: "center bottom",
        }}
        aria-hidden="true"
      >
        <GridLayer
          gridSize={animatedGridSize}
          x={gridX}
          y={gridY}
          strokeColor="rgba(255,255,255,0.03)"
        />
        <motion.div
          className="hg-mask"
          style={{ maskImage, WebkitMaskImage: maskImage }}
        >
          <GridLayer
            gridSize={animatedGridSize}
            x={gridX}
            y={gridY}
            strokeColor="rgba(255,255,255,0.2)"
            strokeWidth={1}
          />
          <motion.div style={{ opacity: warpSignal }}>
            <GridLayer
              gridSize={animatedGridSize}
              x={gridX}
              y={gridY}
              strokeColor="rgba(100,200,255,0.8)"
              strokeWidth={2}
            />
          </motion.div>
        </motion.div>
      </motion.div>

      <motion.div
        className="hg-flash hg-flash-white"
        style={{ opacity: whiteFlash }}
        aria-hidden="true"
      />
      <motion.div
        className="hg-flash hg-flash-blue"
        style={{ opacity: blueFlash }}
        aria-hidden="true"
      />

      <motion.div className="hg-content" style={{ scale: contentScale }}>
        {items.map((child, i) => (
          <motion.div key={child.key ?? i} variants={itemVariants}>
            {child}
          </motion.div>
        ))}
      </motion.div>
    </motion.div>
  );
}
