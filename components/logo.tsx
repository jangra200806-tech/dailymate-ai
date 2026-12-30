type LogoProps = {
  className?: string;
};

export function Logo({ className }: LogoProps) {
  return (
    <span className={`brand${className ? ` ${className}` : ""}`}>
      <svg
        className="brand-mark"
        viewBox="0 0 36 36"
        role="img"
        aria-label="DailyMate AI"
      >
        <rect className="brand-mark-bg" width="36" height="36" rx="11" />
        <path
          className="brand-rays"
          d="M18 10.2v2.7M10.2 14.2l1.9 1.9M25.8 14.2l-1.9 1.9"
          fill="none"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          className="brand-sun"
          d="M11.9 24.3a6.1 6.1 0 0 1 12.2 0Z"
        />
        <path
          className="brand-sun"
          d="M8.8 24.3h18.4"
          fill="none"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
      <span className="brand-word">
        DailyMate
        <span className="brand-ai">AI</span>
      </span>
    </span>
  );
}
