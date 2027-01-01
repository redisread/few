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

export function morphState(scrollY: number) {
  return scrollY > 96 ? "split" : "rest";
}

function LiquidMorphCanvas({
  compact,
  onReady,
}: {
  compact: boolean;
  onReady: (ready: boolean) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const target = useRef(compact ? 1 : 0);
  useEffect(() => {
    target.current = compact ? 1 : 0;
  }, [compact]);
  useEffect(() => {
    const canvas = ref.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ctx = canvas?.getContext("webgl2", { alpha: true, antialias: true });
    if (!canvas || !ctx || reduced) {
      onReady(false);
      return;
    }
    const vertex = ctx.createShader(ctx.VERTEX_SHADER);
    const fragment = ctx.createShader(ctx.FRAGMENT_SHADER);
    if (!vertex || !fragment) {
      onReady(false);
      return;
    }
    ctx.shaderSource(vertex, `#version 300 es\nin vec2 p; void main(){gl_Position=vec4(p,0.,1.);}`);
    ctx.shaderSource(
      fragment,
      `#version 300 es
precision mediump float;
out vec4 color;
uniform vec2 size; uniform vec3 card; uniform vec4 rect1; uniform vec4 rect2; uniform float progress;
float sdBox(vec2 p, vec2 b, float r){r=min(r,min(b.x,b.y));vec2 q=abs(p)-b+r;return length(max(q,0.))-r+min(max(q.x,q.y),0.);}
float smin(float a,float b,float k){if(k<0.001)return min(a,b);float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
void main(){vec2 p=gl_FragCoord.xy;float d1=sdBox(p-rect1.xy,rect1.zw,20.);float d2=sdBox(p-rect2.xy,rect2.zw,22.);float k=38.*sin(3.14159265*progress);float d=smin(d1,d2,k);float a=1.-smoothstep(-2.,2.,d);float edge=1.-smoothstep(-5.,1.,d);float alpha=a*.96;color=vec4((card+edge*.035)*alpha,alpha);}`,
    );
    ctx.compileShader(vertex);
    ctx.compileShader(fragment);
    const program = ctx.createProgram();
    if (!program) {
      onReady(false);
      return;
    }
    ctx.attachShader(program, vertex);
    ctx.attachShader(program, fragment);
    ctx.linkProgram(program);
    const buffer = ctx.createBuffer();
    if (!buffer) {
      onReady(false);
      return;
    }
    ctx.bindBuffer(ctx.ARRAY_BUFFER, buffer);
    ctx.bufferData(
      ctx.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      ctx.STATIC_DRAW,
    );
    const loc = ctx.getAttribLocation(program, "p");
    ctx.enableVertexAttribArray(loc);
    ctx.vertexAttribPointer(loc, 2, ctx.FLOAT, false, 0, 0);
    let frame = 0;
    let value = target.current;
    let velocity = 0;
    let lastWidth = 0;
    let lastHeight = 0;
    const readCardRgb = () => {
      const color =
        getComputedStyle(document.documentElement).getPropertyValue("--card").trim() || "#ffffff";
      const hex = color.match(/[0-9a-f]{6}/i)?.[0] ?? "ffffff";
      return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    };
    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width * devicePixelRatio));
      const height = Math.max(1, Math.round(rect.height * devicePixelRatio));
      if (width !== lastWidth || height !== lastHeight) {
        canvas.width = width;
        canvas.height = height;
        lastWidth = width;
        lastHeight = height;
        ctx.viewport(0, 0, width, height);
      }
      const rgb = readCardRgb();
      const shellRect = canvas.getBoundingClientRect();
      const toShaderRect = (
        element: Element | null,
        fallback: [number, number, number, number],
      ): [number, number, number, number] => {
        if (!element) return fallback;
        const r = element.getBoundingClientRect();
        if (r.width === 0 || r.height === 0)
          return [-1e5, -1e5, 0, 0] as [number, number, number, number];
        return [
          (r.left + r.width / 2 - shellRect.left) * devicePixelRatio,
          (shellRect.bottom - r.top - r.height / 2) * devicePixelRatio,
          (r.width / 2) * devicePixelRatio,
          (r.height / 2) * devicePixelRatio,
        ] as [number, number, number, number];
      };
      const rect1 = toShaderRect(document.querySelector(".liquid-context-pill"), [
        width * 0.5,
        height * 0.7,
        width * 0.3,
        20 * devicePixelRatio,
      ]);
      const rect2 = toShaderRect(document.querySelector(".app-navigation"), [
        width * 0.5,
        height * 0.35,
        width * 0.3,
        22 * devicePixelRatio,
      ]);
      const delta = target.current - value;
      velocity += delta * 0.15;
      velocity *= 0.85;
      value += velocity * 0.15;
      Reflect.apply(ctx.useProgram, ctx, [program]);
      ctx.clearColor(0, 0, 0, 0);
      ctx.clear(ctx.COLOR_BUFFER_BIT);
      ctx.uniform2f(ctx.getUniformLocation(program, "size"), canvas.width, canvas.height);
      ctx.uniform4f(ctx.getUniformLocation(program, "rect1"), ...rect1);
      ctx.uniform4f(ctx.getUniformLocation(program, "rect2"), ...rect2);
      ctx.uniform1f(ctx.getUniformLocation(program, "progress"), Math.max(0, Math.min(1, value)));
      ctx.uniform3f(ctx.getUniformLocation(program, "card"), rgb[0] ?? 1, rgb[1] ?? 1, rgb[2] ?? 1);
      ctx.drawArrays(ctx.TRIANGLE_STRIP, 0, 4);
      frame = requestAnimationFrame(draw);
    };
    onReady(true);
    draw();
    return () => {
      cancelAnimationFrame(frame);
      ctx.deleteBuffer(buffer);
      ctx.deleteProgram(program);
      ctx.deleteShader(vertex);
      ctx.deleteShader(fragment);
      onReady(false);
    };
  }, [onReady]);
  return <canvas className="liquid-morph-canvas" aria-hidden="true" tabIndex={-1} ref={ref} />;
}

export function PrimaryNavigation() {
  const groupId = useId();
  const location = useLocation();
  const navigation = useNavigation();
  const current = section(location.pathname);
  const selected = section(navigation.location?.pathname ?? location.pathname);
  const [compact, setCompact] = useState(false);
  const [webgl, setWebgl] = useState(false);
  const context = contextFor(current);
  useEffect(() => {
    const onScroll = () => setCompact(morphState(window.scrollY) === "split");
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`liquid-nav-shell ${compact ? "is-compact" : "is-rest"}`}
        data-morph={compact ? "split" : "rest"}
        data-webgl={webgl ? "true" : "false"}
      >
        <LiquidMorphCanvas compact={compact} onReady={setWebgl} />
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
          aria-label={current === "/outfits" ? "新建穿搭" : "添加衣物"}
        >
          <Plus aria-hidden="true" />
        </Link>
      </div>
    </MotionConfig>
  );
}
