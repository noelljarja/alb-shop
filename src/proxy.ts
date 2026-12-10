import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

export default createMiddleware(routing);

export const config = {
  // Everything except API routes, the admin panel, outbound redirects, Next internals and files.
  matcher: ["/((?!api|admin|stats|out/|_next|_vercel|.*\\..*).*)"],
};
