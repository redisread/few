import { MotionConfig } from "motion/react";
import { RouterProvider } from "react-router";
import { BrowserEnvironment } from "../src/features/pwa/browser-environment";
import { router } from "./router";

export function App() {
  return (
    <>
      <BrowserEnvironment />
      <MotionConfig reducedMotion="user">
        <RouterProvider router={router} />
      </MotionConfig>
    </>
  );
}
