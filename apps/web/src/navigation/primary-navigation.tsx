import { ChartNoAxesCombined, Layers, Plus, Shirt, UserRound } from "lucide-react";
import { LayoutGroup, MotionConfig } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useId, useState } from "react";
import { Link, matchPath, useLocation, useNavigation } from "react-router";

const tabs = [
  { path: "/", label: "衣橱", icon: Shirt },
  { path: "/outfits", label: "穿搭", icon: Layers },
  { path: "/stats", label: "统计", icon: ChartNoAxesCombined },
  { path: "/account", label: "我的", icon: UserRound },
] as const;

function section(pathname: string) {
  if (["/", "/items/*", "/clearances"].some((pattern) => matchPath(pattern, pathname))) return "/";
  if (matchPath("/outfits/*", pathname)) return "/outfits";
  if (matchPath("/stats", pathname)) return "/stats";
  if (["/account", "/trash"].some((pattern) => matchPath(pattern, pathname))) return "/account";
  return null;
}

const contextFor = (path: string | null) => {
  if (path === "/outfits") return { label: "纸娃娃组合穿搭", to: "/outfits/new?studio=1" };
  if (path === "/stats") return { label: "衣橱概览", to: "/" };
  if (path === "/account") return { label: "账户与回收站", to: "/account" };
  return { label: "纸娃娃组合穿搭", to: "/outfits/new?studio=1" };
};

export function PrimaryNavigation() {
  const groupId = useId();
  const location = useLocation();
  const navigation = useNavigation();
  const current = section(location.pathname);
  const selected = section(navigation.location?.pathname ?? location.pathname);
  const [compact, setCompact] = useState(false);
  const context = contextFor(current);

  useEffect(() => {
    const onScroll = () => setCompact(window.scrollY > 96);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`liquid-nav-shell ${compact ? "is-compact" : "is-rest"}`}
        data-morph={compact ? "split" : "rest"}
      >
        <Link className="liquid-context-pill" to={context.to} onClick={() => setCompact(false)}>
          <span>{context.label}</span>
          <span aria-hidden="true">→</span>
        </Link>
        <LayoutGroup id={groupId}>
          <m.nav layoutRoot className="app-navigation" aria-label="主要导航">
            {tabs.map(({ path, label, icon: Icon }) => (
              <Link
                key={path}
                to={path}
                data-selected={selected === path}
                aria-current={current === path ? "page" : undefined}
                onClick={() => setCompact(false)}
              >
                {selected === path && (
                  <m.span
                    layoutId="active-pill"
                    className="nav-pill"
                    initial={false}
                    style={{ borderRadius: 999, boxShadow: "2px 2px 0 #1a1d1f" }}
                    transition={{ type: "tween", duration: 0.23, ease: [0.25, 0.7, 0.35, 1] }}
                    aria-hidden="true"
                  />
                )}
                <span className="nav-label">
                  <Icon aria-hidden="true" />
                  {label}
                </span>
              </Link>
            ))}
          </m.nav>
        </LayoutGroup>
        <Link
          className="liquid-primary-action"
          to={current === "/outfits" ? "/outfits/new?studio=1" : "/items/new"}
          aria-label="添加衣物"
        >
          <Plus aria-hidden="true" />
        </Link>
      </div>
    </MotionConfig>
  );
}
