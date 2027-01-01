import { domMax, LazyMotion, MotionConfig } from "motion/react";
import { useEffect } from "react";
import { RouterProvider } from "react-router";
import { BrowserEnvironment } from "../src/features/pwa/browser-environment";
import { applyTheme, resolveTheme } from "../src/theme/theme";
import { router } from "./router";

export function App() {
  useEffect(() => {
    applyTheme(resolveTheme(), false);
  }, []);

  return (
    <>
      <BrowserEnvironment />
      <LazyMotion features={domMax} strict>
        <MotionConfig reducedMotion="user">
          <RouterProvider router={router} />
        </MotionConfig>
      </LazyMotion>
    </>
  );
}
