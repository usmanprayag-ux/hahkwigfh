interface BrandMarkProps {
  className?: string;
  inverted?: boolean;
}

export function BrandMark({ className = 'w-7 h-7', inverted = false }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`${className} shrink-0 ${
        inverted
          ? 'text-white dark:text-[#111113]'
          : 'text-[#111113] dark:text-[#FAFAFA]'
      }`}
    >
      <rect width="32" height="32" rx="8" fill="currentColor" />
      <g
        className={
          inverted
            ? 'fill-[#111113] dark:fill-white'
            : 'fill-white dark:fill-[#111113]'
        }
      >
        <rect x="8.5" y="8" width="15" height="3.2" rx="1.6" />
        <rect x="8.5" y="14.4" width="11" height="3.2" rx="1.6" />
        <rect x="8.5" y="20.8" width="15" height="3.2" rx="1.6" />
      </g>
    </svg>
  );
}
