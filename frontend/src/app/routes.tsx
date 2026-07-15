import { createBrowserRouter } from "react-router";
import Root from "./Root";
import Home from "../pages/Home";
import Reservar from "../pages/Reservar";
import Admin from "../pages/Admin";
import NotFound from "../pages/NotFound";

export const router = createBrowserRouter([
  {
    path: "/",
    Component: Root,
    children: [
      { index: true, Component: Home },
      { path: "reservar", Component: Reservar },
      { path: "admin", Component: Admin },
      { path: "*", Component: NotFound },
    ],
  },
]);
