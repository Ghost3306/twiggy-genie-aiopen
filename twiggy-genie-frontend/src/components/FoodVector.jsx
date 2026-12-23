export default function FoodVector({ category, className = "h-12 w-12" }) {
  switch ((category || "").toLowerCase()) {
    case "pizza":
      return (
        <svg viewBox="0 0 64 64" className={className} fill="none">
          <circle cx="32" cy="32" r="30" fill="#FEF3C7" />
          <path d="M32 10L52 46C46 50 39 52 32 52C25 52 18 50 12 46L32 10Z" fill="#F59E0B" />
          <path d="M32 14L48 43C43 46 37.5 48 32 48C26.5 48 21 46 16 43L32 14Z" fill="#FCD34D" />
          <circle cx="32" cy="27" r="3.5" fill="#DC2626" />
          <circle cx="25" cy="39" r="3.5" fill="#DC2626" />
          <circle cx="39" cy="38" r="3.5" fill="#DC2626" />
          <circle cx="32" cy="41" r="2" fill="#16A34A" />
        </svg>
      );
    case "burger":
      return (
        <svg viewBox="0 0 64 64" className={className} fill="none">
          <circle cx="32" cy="32" r="30" fill="#FFEDD5" />
          <path d="M16 30C16 20 23 16 32 16C41 16 48 20 48 30H16Z" fill="#D97706" />
          <rect x="14" y="31" width="36" height="4" rx="2" fill="#16A34A" />
          <rect x="15" y="35" width="34" height="5" rx="2" fill="#78350F" />
          <rect x="15" y="40" width="34" height="3" rx="1.5" fill="#FACC15" />
          <path d="M16 43H48V46C48 48.2 46.2 50 44 50H20C17.8 50 16 48.2 16 46V43Z" fill="#D97706" />
          <circle cx="26" cy="23" r="1.3" fill="#FEF3C7" />
          <circle cx="34" cy="21" r="1.3" fill="#FEF3C7" />
          <circle cx="40" cy="24" r="1.3" fill="#FEF3C7" />
        </svg>
      );
    case "chicken":
      return (
        <svg viewBox="0 0 64 64" className={className} fill="none">
          <circle cx="32" cy="32" r="30" fill="#FEE2E2" />
          <path d="M40 18C47 18 50 25 46 32C42 39 33 42 28 38L23 33C19 28 22 20 29 18H40Z" fill="#B45309" />
          <path d="M26 36L18 44" stroke="#E5E7EB" strokeWidth="5" strokeLinecap="round" />
          <circle cx="16" cy="46" r="3.5" fill="#E5E7EB" />
          <circle cx="20" cy="48" r="3" fill="#E5E7EB" />
        </svg>
      );
    case "sandwich":
      return (
        <svg viewBox="0 0 64 64" className={className} fill="none">
          <circle cx="32" cy="32" r="30" fill="#ECFCCB" />
          <path d="M14 42L32 18L50 42H14Z" fill="#FDE68A" stroke="#D97706" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M17 38H47" stroke="#16A34A" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M20 34H44" stroke="#EF4444" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M14 45H50" stroke="#B45309" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case "fries":
      return (
        <svg viewBox="0 0 64 64" className={className} fill="none">
          <circle cx="32" cy="32" r="30" fill="#FEF9C3" />
          <rect x="22" y="15" width="4" height="22" rx="2" fill="#FACC15" transform="rotate(-10 22 15)" />
          <rect x="29" y="12" width="4" height="25" rx="2" fill="#F59E0B" />
          <rect x="36" y="14" width="4" height="23" rx="2" fill="#FACC15" transform="rotate(8 36 14)" />
          <path d="M18 30H46L42 50H22L18 30Z" fill="#DC2626" />
          <circle cx="32" cy="40" r="4" fill="#FEF3C7" />
        </svg>
      );
    case "cold coffee":
      return (
        <svg viewBox="0 0 64 64" className={className} fill="none">
          <circle cx="32" cy="32" r="30" fill="#E0E7FF" />
          <path d="M35 12L32 24" stroke="#334155" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M22 24H42L39 50H25L22 24Z" fill="#78350F" />
          <path d="M21 24C21 19 25 17 32 17C39 17 43 19 43 24H21Z" fill="#F8FAFC" />
          <rect x="25" y="34" width="14" height="8" rx="1.5" fill="#D97706" opacity="0.35" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 64 64" className={className} fill="none">
          <circle cx="32" cy="32" r="30" fill="#F1F5F9" />
          <circle cx="32" cy="34" r="16" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="2" />
          <circle cx="32" cy="34" r="10" fill="#F97316" />
        </svg>
      );
  }
}