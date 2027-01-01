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

function LiquidMorphCanvas({ compact }: { compact: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("webgl2", { alpha: true, antialias: true });
    if (!canvas || !ctx) return;
    const vertex = ctx.createShader(ctx.VERTEX_SHADER);
    const fragment = ctx.createShader(ctx.FRAGMENT_SHADER);
    if (!vertex || !fragment) return;
    ctx.shaderSource(
      vertex,
      `#version 300 es\nin vec2 p;\nvoid main(){gl_Position=vec4(p,0.,1.);}`,
    );
    ctx.shaderSource(
      fragment,
      `#version 300 es\nprecision mediump float;\nout vec4 color;\nuniform vec2 size; uniform float k;\nfloat box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))-r+min(max(q.x,q.y),0.);}\nvoid main(){vec2 p=(gl_FragCoord.xy/size-.5)*size;float d=box(p,vec2(size.x*.38,20.),20.+k*.12);float a=1.-smoothstep(-2.,1.,d);color=vec4(0.,0.,0.,.06*a);}`,
    );
    ctx.compileShader(vertex);
    ctx.compileShader(fragment);
    const program = ctx.createProgram();
    if (!program) return;
    ctx.attachShader(program, vertex);
    ctx.attachShader(program, fragment);
    ctx.linkProgram(program);
    const buffer = ctx.createBuffer();
    ctx.bindBuffer(ctx.ARRAY_BUFFER, buffer);
    ctx.bufferData(
      ctx.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      ctx.STATIC_DRAW,
    );
    const loc = ctx.getAttribLocation(program, "p");
    ctx.enableVertexAttribArray(loc);
    ctx.vertexAttribPointer(loc, 2, ctx.FLOAT, false, 0, 0);
    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * devicePixelRatio;
      canvas.height = rect.height * devicePixelRatio;
      ctx.viewport(0, 0, canvas.width, canvas.height);
      ctx["useProgram"](program);
      ctx.uniform2f(ctx.getUniformLocation(program, "size"), canvas.width, canvas.height);
      ctx.uniform1f(ctx.getUniformLocation(program, "k"), compact ? 38 : 0);
      ctx.drawArrays(ctx.TRIANGLE_STRIP, 0, 4);
    };
    draw();
    window.addEventListener("resize", draw);
    return () => window.removeEventListener("resize", draw);
  }, [compact]);
  return <canvas className="liquid-morph-canvas" aria-hidden="true" tabIndex={-1} ref={ref} />;
}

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
        <LiquidMorphCanvas compact={compact} />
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
