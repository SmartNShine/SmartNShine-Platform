import {useEffect, useRef} from "react";
import {useLocation} from "react-router-dom";
import {trackPageView} from "@/utils/metaPixel";

/**
 * Sends a Meta Pixel PageView on each in-app page change.
 * The first page load is already counted by the snippet in index.html.
 */
const MetaPixelRouteTracker = () => {
  const {pathname} = useLocation();
  const lastPath = useRef(pathname);

  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    trackPageView();
  }, [pathname]);

  return null;
};

export default MetaPixelRouteTracker;
