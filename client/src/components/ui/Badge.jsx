import React from "react";

const badgeVariants = {
  default:
    "bg-stone-100 text-stone-700 dark:bg-gray-800 dark:text-gray-300 border border-stone-200 dark:border-gray-700",
  primary:
    "bg-primary-50 text-primary-700 dark:bg-primary-900/20 dark:text-primary-300 border border-primary-200 dark:border-primary-800",
  success:
    "bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-300 border border-green-200 dark:border-green-800",
  warning:
    "bg-brand-50 text-brand-700 dark:bg-brand-900/20 dark:text-brand-300 border border-brand-200 dark:border-brand-800",
  danger:
    "bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-300 border border-red-200 dark:border-red-800",
  gradient:
    "bg-brand-500 text-white border-0 shadow-sm",
};

export const Badge = ({
  variant = "default",
  children,
  className = "",
  ...props
}) => {
  return (
    <span
      className={`
        inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium
        ${badgeVariants[variant]} 
        ${className}
      `}
      {...props}
    >
      {children}
    </span>
  );
};

export default Badge;
