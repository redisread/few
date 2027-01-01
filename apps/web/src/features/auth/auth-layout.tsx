import { ArrowUpRight, Shirt, Sparkles } from "lucide-react";
import * as m from "motion/react-m";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { SleepyThemeToggle } from "../../theme/theme";

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <m.div
      className="auth-page"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
    >
      <header className="auth-header">
        <Link to="/" className="brand">
          <img className="brand-icon" src="/icon.svg?v=2" alt="" width="44" height="44" />
          <span>
            Few <span className="brand-cn">极简衣橱</span>
          </span>
        </Link>
        <span className="hidden sm:block text-sm text-muted-foreground">
          用已有的衣服，搭出自己的风格。
        </span>
        <SleepyThemeToggle />
      </header>
      <m.main
        className="auth-main"
        initial="hidden"
        animate="show"
        variants={{ hidden: {}, show: { transition: { staggerChildren: 0.08 } } }}
      >
        <m.section
          className="auth-story"
          aria-label="Few 极简衣橱介绍"
          variants={{ hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0 } }}
          transition={{ duration: 0.55, ease: "easeOut" }}
        >
          <span className="eyebrow">
            <span className="status-dot" /> YOUR WARDROBE, REIMAGINED
          </span>
          <h1>
            衣物是你的色彩，
            <br />
            穿搭是你的<span className="highlight">作品。</span>
          </h1>
          <p className="auth-description">
            看清拥有的每一件，
            <br />
            发现它们在一起的新可能。
          </p>
          <div className="wardrobe-art" aria-hidden="true">
            <div className="art-label">
              <Sparkles size={16} /> 少一点闲置，多一点喜欢
            </div>
            <div className="art-tile art-tile-top">
              <Shirt strokeWidth={1} />
              <span>日常的白衬衫</span>
            </div>
            <div className="art-tile art-tile-bottom">
              <svg viewBox="0 0 100 120" fill="none">
                <title>牛仔裤</title>
                <path
                  d="M28 12h45l9 98H56L49 50l-6 60H18z"
                  fill="currentColor"
                  stroke="#1a1d1f"
                  strokeWidth="2"
                />
                <path
                  d="M28 24h45M49 13v25M28 24q10 18 14 0M73 24q-10 18-14 0"
                  stroke="#1a1d1f"
                  strokeWidth="2"
                />
              </svg>
              <span>最合身的牛仔裤</span>
            </div>
            <div className="art-note">
              你的衣橱，
              <br />
              还有很多可能。
              <ArrowUpRight size={24} />
            </div>
          </div>
        </m.section>
        <m.section
          className="auth-panel"
          variants={{
            hidden: { opacity: 0, y: 24, scale: 0.985 },
            show: { opacity: 1, y: 0, scale: 1 },
          }}
          transition={{ duration: 0.6, delay: 0.08, ease: "easeOut" }}
        >
          {children}
        </m.section>
      </m.main>
      <footer className="auth-footer">属于你的私人衣橱 · 为每一天留一点搭配灵感</footer>
    </m.div>
  );
}
