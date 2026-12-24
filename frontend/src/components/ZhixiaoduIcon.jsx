import { useId } from "react";

export default function ZhixiaoduIcon({ size = 18, className = "floating-ai-spark" }) {
  const gradId = `aiSpark-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg className={className} viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="3" y1="2" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0ea5e9" />
          <stop offset="52%" stopColor="#2563eb" />
          <stop offset="100%" stopColor="#7c3aed" />
        </linearGradient>
      </defs>
      <path
        d="M10.5 2.5C11.1 7.2 13.3 9.4 18 10C13.3 10.6 11.1 12.8 10.5 17.5C9.9 12.8 7.7 10.6 3 10C7.7 9.4 9.9 7.2 10.5 2.5Z"
        fill={`url(#${gradId})`}
      />
      <path
        d="M18.4 14C18.7 16.3 19.6 17.2 21.8 17.5C19.6 17.8 18.7 18.7 18.4 21C18.1 18.7 17.2 17.8 15 17.5C17.2 17.2 18.1 16.3 18.4 14Z"
        fill="#7c3aed"
      />
    </svg>
  );
}
