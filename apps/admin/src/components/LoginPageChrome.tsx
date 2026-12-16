'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { SketchIcon } from './icons/SketchIcon';
import { ThemeToggle } from './ThemeToggle';

export function LoginPageChrome() {
  const pathname = usePathname() || '';
  // SEC-14: dark mode only in the portal, owner and officer areas, so no theme toggle there.
  const darkOnly =
    pathname.startsWith('/portal') ||
    pathname.startsWith('/officer') ||
    pathname.startsWith('/owner');
  return (
    <>
      <Link href="/" className="login-back-website">
        <SketchIcon name="arrow-left" size={16} />
        Back to website
      </Link>
      {darkOnly ? null : (
        <div className="login-theme-toggle">
          <ThemeToggle />
        </div>
      )}
    </>
  );
}
