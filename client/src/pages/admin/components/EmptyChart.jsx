/** Stands in for a chart that has nothing to draw. */
export default function EmptyChart({children}) {
  return (
    <p className="flex h-full min-h-[10rem] w-full items-center justify-center px-4 text-center text-sm text-zinc-500 dark:text-zinc-400">
      {children}
    </p>
  );
}
