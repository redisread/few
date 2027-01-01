import { ChartNoAxesCombined, Layers, Shirt, UserRound } from "lucide-react";
import { LayoutGroup, MotionConfig } from "motion/react";
import * as m from "motion/react-m";
import { useId } from "react";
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

export function PrimaryNavigation() {
  const groupId = useId();
  const location = useLocation();
  const navigation = useNavigation();
  const current = section(location.pathname);
  // 即时视觉反馈与已完成导航的语义分开；取消导航后自动回到实际栏目。
  const selected = section(navigation.location?.pathname ?? location.pathname);
  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup id={groupId}>
        <m.nav layoutRoot className="app-navigation" aria-label="主要导航">
          {tabs.map(({ path, label, icon: Icon }) => (
            <Link
              key={path}
              to={path}
              data-selected={selected === path}
              aria-current={current === path ? "page" : undefined}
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
    </MotionConfig>
  );
}
