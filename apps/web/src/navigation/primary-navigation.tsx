import { ChartNoAxesCombined, Layers, Plus, Shirt, UserRound } from "lucide-react";
import { LayoutGroup, MotionConfig } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useId, useRef, useState } from "react";
import { Link, matchPath, useLocation, useNavigation } from "react-router";

const tabs = [
  { path: "/", label: "衣橱", icon: Shirt },
  { path: "/outfits", label: "穿搭", icon: Layers },
  { path: "/stats", label: "统计", icon: ChartNoAxesCombined },
  { path: "/account", label: "我的", icon: UserRound },
] as const;

export function section(pathname: string) {
  if (["/", "/items/*", "/clearances"].some((pattern) => matchPath(pattern, pathname))) return "/";
  if (matchPath("/outfits/*", pathname)) return "/outfits";
  if (matchPath("/stats", pathname)) return "/stats";
  if (["/account", "/trash"].some((pattern) => matchPath(pattern, pathname))) return "/account";
  return null;
}
export const contextFor = (path: string | null) => {
  if (path === "/outfits") return { label: "纸娃娃组合穿搭", to: "/outfits/new?studio=1" };
  if (path === "/stats") return { label: "衣橱概览", to: "/" };
  if (path === "/account") return { label: "账户与回收站", to: "/account" };
  return { label: "纸娃娃组合穿搭", to: "/outfits/new?studio=1" };
};
export function morphState(scrollY: number, compact = false) {
  if (compact) return scrollY < 64 ? "rest" : "split";
  return scrollY > 96 ? "split" : "rest";
}

type Rect = [number, number, number, number];
function LiquidMorphCanvas({
  compact,
  onReady,
  contextRef,
  navRef,
}: {
  compact: boolean;
  onReady: (ready: boolean) => void;
  contextRef: { current: HTMLAnchorElement | null };
  navRef: { current: HTMLElement | null };
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const target = useRef(compact ? 1 : 0);
  const schedule = useRef<(() => void) | null>(null);
  useEffect(() => {
    target.current = compact ? 1 : 0;
    schedule.current?.();
  }, [compact]);
  useEffect(() => {
    const canvas = canvasRef.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ctx = canvas?.getContext("webgl2", { alpha: true, antialias: true });
    if (!canvas || !ctx || reduced) {
      onReady(false);
      return;
    }
    const vs = ctx.createShader(ctx.VERTEX_SHADER),
      fs = ctx.createShader(ctx.FRAGMENT_SHADER);
    if (!vs || !fs) {
      onReady(false);
      return;
    }
    ctx.shaderSource(vs, `#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`);
    ctx.shaderSource(
      fs,
      `#version 300 es\nprecision mediump float;out vec4 color;uniform vec2 size;uniform vec3 card;uniform vec4 rect1;uniform vec4 rect2;uniform float progress;float sd(vec2 p,vec2 b,float r){r=min(r,min(b.x,b.y));vec2 q=abs(p)-b+r;return length(max(q,0.))-r+min(max(q.x,q.y),0.);}float sm(float a,float b,float k){if(k<.001)return min(a,b);float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}void main(){vec2 p=gl_FragCoord.xy;float d=sm(sd(p-rect1.xy,rect1.zw,20.),sd(p-rect2.xy,rect2.zw,22.),38.*sin(3.14159265*progress));float a=(1.-smoothstep(-2.,2.,d))*.96;float e=1.-smoothstep(-5.,1.,d);color=vec4((card+e*.035)*a,a);}`,
    );
    ctx.compileShader(vs);
    ctx.compileShader(fs);
    const program = ctx.createProgram();
    const buffer = ctx.createBuffer();
    if (!program || !buffer) {
      onReady(false);
      return;
    }
    ctx.attachShader(program, vs);
    ctx.attachShader(program, fs);
    ctx.linkProgram(program);
    ctx.bindBuffer(ctx.ARRAY_BUFFER, buffer);
    ctx.bufferData(
      ctx.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      ctx.STATIC_DRAW,
    );
    const loc = ctx.getAttribLocation(program, "p");
    ctx.enableVertexAttribArray(loc);
    ctx.vertexAttribPointer(loc, 2, ctx.FLOAT, false, 0, 0);
    const uSize = ctx.getUniformLocation(program, "size"),
      uCard = ctx.getUniformLocation(program, "card"),
      uRect1 = ctx.getUniformLocation(program, "rect1"),
      uRect2 = ctx.getUniformLocation(program, "rect2"),
      uProgress = ctx.getUniformLocation(program, "progress");
    let frame = 0,
      last = 0,
      value = target.current,
      velocity = 0,
      dpr = 1,
      width = 0,
      height = 0,
      rect1: Rect = [0, 0, 0, 0],
      rect2: Rect = [0, 0, 0, 0],
      rgb = [1, 1, 1];
    const readColor = () => {
      const s = getComputedStyle(document.documentElement).getPropertyValue("--card").trim();
      const h = s.match(/[0-9a-f]{6}/i)?.[0] ?? "ffffff";
      rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as number[];
    };
    const measure = () => {
      const shell = canvas.getBoundingClientRect();
      dpr = Math.min(devicePixelRatio || 1, 2);
      const r = (el: Element | null, fb: Rect): Rect => {
        if (!el) return fb;
        const x = el.getBoundingClientRect();
        if (!x.width || !x.height) return [-1e5, -1e5, 0, 0];
        return [
          (x.left + x.width / 2 - shell.left) * dpr,
          (shell.bottom - x.top - x.height / 2) * dpr,
          (x.width / 2) * dpr,
          (x.height / 2) * dpr,
        ];
      };
      rect1 = r(contextRef.current, [width * 0.5, height * 0.7, 100, 20 * dpr]);
      rect2 = r(navRef.current, [width * 0.5, height * 0.35, 100, 22 * dpr]);
      readColor();
    };
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const r = canvas.getBoundingClientRect();
      const w = Math.max(1, Math.round(r.width * dpr)),
        h = Math.max(1, Math.round(r.height * dpr));
      if (w !== width || h !== height) {
        width = w;
        height = h;
        canvas.width = w;
        canvas.height = h;
        ctx.viewport(0, 0, w, h);
      }
      measure();
      schedule.current?.();
    };
    const draw = (now: number) => {
      frame = 0;
      const dt = Math.min((now - last) / 1000, 0.032) || 0.016;
      last = now;
      const delta = target.current - value;
      velocity += delta * 260 * dt;
      velocity *= Math.exp(-26 * dt);
      value += velocity * dt;
      Reflect.apply(ctx.useProgram, ctx, [program]);
      ctx.clearColor(0, 0, 0, 0);
      ctx.clear(ctx.COLOR_BUFFER_BIT);
      ctx.uniform2f(uSize, width, height);
      ctx.uniform3f(uCard, rgb[0] ?? 1, rgb[1] ?? 1, rgb[2] ?? 1);
      ctx.uniform4f(uRect1, ...rect1);
      ctx.uniform4f(uRect2, ...rect2);
      ctx.uniform1f(uProgress, value);
      ctx.drawArrays(ctx.TRIANGLE_STRIP, 0, 4);
      if (Math.abs(target.current - value) < 0.0005 && Math.abs(velocity) < 0.0005) {
        value = target.current;
        velocity = 0;
        return;
      }
      frame = requestAnimationFrame(draw);
    };
    schedule.current = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    if (contextRef.current) ro.observe(contextRef.current);
    if (navRef.current) ro.observe(navRef.current);
    const mo = new MutationObserver(() => {
      readColor();
      schedule.current?.();
    });
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme", "style"],
    });
    resize();
    onReady(true);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      ro.disconnect();
      mo.disconnect();
      schedule.current = null;
      ctx.deleteBuffer(buffer);
      ctx.deleteProgram(program);
      ctx.deleteShader(vs);
      ctx.deleteShader(fs);
      onReady(false);
    };
  }, [onReady, contextRef, navRef]);
  return (
    <canvas className="liquid-morph-canvas" aria-hidden="true" tabIndex={-1} ref={canvasRef} />
  );
}

export function PrimaryNavigation() {
  const groupId = useId(),
    location = useLocation(),
    navigation = useNavigation(),
    current = section(location.pathname),
    selected = section(navigation.location?.pathname ?? location.pathname),
    [compact, setCompact] = useState(false),
    [webgl, setWebgl] = useState(false),
    context = contextFor(current),
    contextRef = useRef<HTMLAnchorElement>(null),
    navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const onScroll = () =>
      setCompact((v) => {
        const next = morphState(scrollY, v) === "split";
        return next === v ? v : next;
      });
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, []);
  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`liquid-nav-shell ${compact ? "is-compact" : "is-rest"}`}
        data-morph={compact ? "split" : "rest"}
        data-webgl={webgl ? "true" : "false"}
      >
        <LiquidMorphCanvas
          compact={compact}
          onReady={setWebgl}
          contextRef={contextRef}
          navRef={navRef}
        />
        <Link
          ref={contextRef}
          className="liquid-context-pill"
          to={context.to}
          onClick={() => setCompact(false)}
        >
          <span>{context.label}</span>
          <span aria-hidden="true">→</span>
        </Link>
        <LayoutGroup id={groupId}>
          <m.nav ref={navRef} layoutRoot className="app-navigation" aria-label="主要导航">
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
          aria-label={current === "/outfits" ? "新建穿搭" : "添加衣物"}
        >
          <Plus aria-hidden="true" />
        </Link>
      </div>
    </MotionConfig>
  );
}
