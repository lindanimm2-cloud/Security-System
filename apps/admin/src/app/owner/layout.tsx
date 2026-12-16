import { OwnerPersonalShell } from '@/components/owner/OwnerPersonalShell';

export default function OwnerLayout({ children }: { children: React.ReactNode }) {
  return <OwnerPersonalShell>{children}</OwnerPersonalShell>;
}
