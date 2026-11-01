import { RouterProvider } from "react-router";
import { BrowserEnvironment } from "../src/features/pwa/browser-environment";
import { router } from "./router";

export function App() {
  return (
    <>
      <BrowserEnvironment />
      <RouterProvider router={router} />
    </>
  );
}
