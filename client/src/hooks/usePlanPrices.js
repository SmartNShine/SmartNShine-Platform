import {useCallback, useEffect, useState} from "react";
import {getPricing} from "@/api/subscription.api";

const LONGEST_TIMER = 2 ** 31 - 1;

/**
 * The plans and prices the server charges now. Loaded again when a sale ends and
 * when the visitor comes back to the tab, so an open page never keeps an old price.
 * `plans` is null until the first load, and `failed` means the last load did not work.
 */
export function usePlanPrices() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    setFailed(false);
    try {
      const {pricing, promotion} = await getPricing();
      if (!pricing) throw new Error("The server sent no prices");
      setData({pricing, endDate: promotion?.endDate ?? null});
    } catch {
      // Keep the last prices through a lost connection, but never past the end of their sale.
      setData((last) => (last?.endDate && new Date(last.endDate) <= new Date() ? null : last));
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    reload();
    const onReturn = () => document.visibilityState === "visible" && reload();
    document.addEventListener("visibilitychange", onReturn);
    return () => document.removeEventListener("visibilitychange", onReturn);
  }, [reload]);

  const endDate = data?.endDate;
  useEffect(() => {
    const wait = endDate ? new Date(endDate).getTime() - Date.now() : 0;
    if (wait <= 0 || wait > LONGEST_TIMER) return undefined;
    const timer = setTimeout(reload, wait + 500);
    return () => clearTimeout(timer);
  }, [endDate, reload]);

  return {plans: data?.pricing ?? null, failed, reload};
}
