import type { Metadata } from 'next';
import { TrackingView } from './tracking-view';

export const metadata: Metadata = {
  title: 'Job tracking',
  referrer: 'no-referrer',
  robots: { index: false, follow: false },
};

export default async function TrackingPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <TrackingView token={token} />;
}
