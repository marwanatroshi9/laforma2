"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, useScroll, useTransform } from "framer-motion";
import { useSite } from "@/providers/SiteProvider";
import { pick } from "@/lib/i18n";

export default function Hero() {
  const { settings, locale, t } = useSite();
  const ref = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const title = pick(settings?.hero_title, locale, "We shape spaces that outlive us");
  const subtitle = pick(settings?.hero_subtitle, locale, "");
  const poster = settings?.hero_poster_url || "";
  const videoWide = settings?.hero_video_url || "";
  const videoTall = settings?.content?.hero_video_mobile_url || "";
  const video = videoWide || videoTall;

  // Phones and other tall screens get the tall (9:16) video when one is set, so
  // the whole picture fits with no cropping. Chosen in the browser before any
  // src is set, so a phone never downloads the wide video first.
  const [src, setSrc] = useState("");
  useEffect(() => {
    const mq = window.matchMedia("(max-aspect-ratio: 4/5)");
    const choose = () => setSrc(mq.matches && videoTall ? videoTall : videoWide || videoTall);
    choose();
    mq.addEventListener("change", choose);
    return () => mq.removeEventListener("change", choose);
  }, [videoWide, videoTall]);

  // Image hero: classic parallax while the section scrolls away.
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const imgY = useTransform(scrollYProgress, [0, 1], ["0%", "30%"]);
  const imgScale = useTransform(scrollYProgress, [0, 1], [1, 1.15]);
  const imgOpacity = useTransform(scrollYProgress, [0, 0.8], [1, 0]);

  // Video hero: the section is pinned and scrolling drives the video —
  // 0 = first frame, 1 = last frame, then the page continues.
  const { scrollYProgress: scrub } = useScroll({ target: ref, offset: ["start start", "end end"] });
  // Scroll budget: video plays over the first 75%, then the headline and
  // buttons fade in, then they hold on screen before the page moves on.
  const VIDEO_END = 0.75;
  const vidScale = useTransform(scrub, [0, VIDEO_END], [1, 1.08]);
  const vidOpacity = useTransform(scrub, [VIDEO_END, 0.85], [0, 1]);
  const vidPointer = useTransform(scrub, (p) => (p > VIDEO_END ? "auto" : "none"));

  const y = video ? 0 : imgY;
  const scale = video ? vidScale : imgScale;
  const opacity = video ? vidOpacity : imgOpacity;
  const pointerEvents = video ? vidPointer : "auto";

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !src) return;
    let raf = 0;
    let current = 0;

    // iOS only paints seeked frames after the video has played once.
    const prime = () => {
      v.play().then(() => v.pause()).catch(() => {});
    };
    if (v.readyState >= 1) prime();
    else v.addEventListener("loadedmetadata", prime, { once: true });

    const tick = () => {
      const d = v.duration;
      if (d && Number.isFinite(d)) {
        const target = Math.min(1, scrub.get() / VIDEO_END) * Math.max(0, d - 0.05);
        current += (target - current) * 0.25;
        if (!v.seeking && Math.abs(v.currentTime - current) > 0.01) v.currentTime = current;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      v.removeEventListener("loadedmetadata", prime);
    };
  }, [src, scrub]);

  const words = title.split(" ");

  // svh keeps the hero exactly one screen tall on phones; older phones and in-app
  // browsers that don't know svh fall back to vh instead of collapsing.
  return (
    <section
      ref={ref}
      className={`relative w-full ${
        video ? "h-[350vh] supports-[height:100svh]:h-[350svh]" : "h-screen supports-[height:100svh]:h-[100svh]"
      }`}
    >
     <div className="sticky top-0 h-screen w-full overflow-hidden supports-[height:100svh]:h-[100svh]">
      {/* Cinematic background: video if provided, else poster image */}
      <motion.div style={{ y, scale }} className="absolute inset-0">
        {video ? (
          <video
            ref={videoRef}
            className="h-full w-full object-cover"
            src={src || undefined}
            poster={poster}
            muted
            playsInline
            preload="auto"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={poster} alt="" className="h-full w-full object-cover" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/20 to-black/70" />
      </motion.div>

      <motion.div
        style={{ opacity, pointerEvents }}
        className="relative z-10 mx-auto flex h-full max-w-[1600px] flex-col justify-end px-6 pb-24 md:px-12 md:pb-28"
      >
        <motion.span
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 2.2, duration: 0.8 }}
          className="label mb-6 text-white/70"
        >
          {pick(settings?.tagline, locale, "")}
        </motion.span>

        <h1 className="max-w-5xl font-heading text-[clamp(2.6rem,7vw,6.5rem)] leading-[0.98] text-white">
          {words.map((w, i) => (
            <span key={i} className="inline-block overflow-hidden pe-[0.25em]">
              <motion.span
                className="inline-block"
                initial={{ y: "110%" }}
                animate={{ y: 0 }}
                transition={{ delay: 2.3 + i * 0.07, duration: 1, ease: [0.16, 1, 0.3, 1] }}
              >
                {w}
              </motion.span>
            </span>
          ))}
        </h1>

        {subtitle && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 2.9, duration: 1 }}
            className="mt-8 max-w-xl text-base text-white/75 md:text-lg"
          >
            {subtitle}
          </motion.p>
        )}

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 3.1, duration: 0.8 }}
          className="mt-10 flex flex-wrap items-center gap-5"
        >
          <Link
            href="/projects"
            className="group relative overflow-hidden border border-white/40 px-8 py-4 label text-white"
          >
            <span className="relative z-10 transition-colors group-hover:text-black">
              {t("cta.explore")}
            </span>
            <span className="absolute inset-0 -translate-x-full bg-accent transition-transform duration-500 ease-luxe group-hover:translate-x-0" />
          </Link>
          <Link href="/contact" className="label text-white/80 underline-offset-4 hover:text-accent hover:underline">
            {t("cta.contact")}
          </Link>
        </motion.div>
      </motion.div>

      {/* Scroll cue */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 3.4 }}
        className="absolute bottom-8 left-1/2 z-10 -translate-x-1/2"
      >
        <div className="h-12 w-px bg-white/40">
          <motion.div
            className="h-1/2 w-full bg-accent"
            animate={{ y: ["0%", "100%", "0%"] }}
            transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
          />
        </div>
      </motion.div>
     </div>
    </section>
  );
}
