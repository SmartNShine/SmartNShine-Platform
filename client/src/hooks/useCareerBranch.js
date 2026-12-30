import {useEffect, useRef, useState} from "react";
import careerAPI from "@/api/career.api";
import {useAuth} from "@/hooks/useAuth";

// A local copy: per-task edits never write back to the Master Career Profile.
export function useCareerContext(initial = {}) {
  const {user} = useAuth();
  const [context, setContext] = useState(initial);
  const [loading, setLoading] = useState(true);
  const chosen = useRef(false);
  const userId = user?._id || user?.id || user?.userId;
  const owner = useRef(userId);
  useEffect(() => {
    let active = true;
    if (owner.current !== userId) {
      owner.current = userId;
      chosen.current = false;
      setContext({});
      setLoading(true);
    }
    if (!userId) {
      setLoading(false);
      return;
    }
    careerAPI
      .getProfile()
      .then((response) => {
        if (active && !chosen.current)
          setContext((current) => ({
            ...response.data?.profile?.personalInfo,
            ...current,
          }));
      })
      .catch(() => {
        /* Career context is optional; custom inputs still work. */
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId]);
  const update = (next) => {
    chosen.current = true;
    setContext(next);
  };
  return [context, update, loading];
}

export function useCareerBranch(initialBranch = "") {
  const [context, setContext] = useCareerContext(
    initialBranch ? {branch: initialBranch} : {}
  );
  return [
    context.branch || "",
    (branch) => setContext((current) => ({...current, branch})),
  ];
}
