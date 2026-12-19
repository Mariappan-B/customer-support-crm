export function BrandMark({ className = 'brand-mark' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className={className}>
      <path d="M7 10.5 20 4l13 6.5v8L20 25 7 18.5z" fill="#ffb37e"/>
      <path d="m7 22 13 6.5L33 22v7.5L20 36 7 29.5z" fill="#ff815c"/>
      <path d="m13 13.5 7-3.5 7 3.5-7 3.5z" fill="#17263b"/>
    </svg>
  );
}
