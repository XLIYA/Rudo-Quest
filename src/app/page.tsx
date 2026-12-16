import { Landing } from "@/features/auth/landing";

/**
 * Purpose: Render the public landing page.
 * Inputs: None.
 * Output: Landing page for guests.
 * Side effects: None. The request proxy handles authenticated redirects.
 */
export default function HomePage() {
  return <Landing />;
}
