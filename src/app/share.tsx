import { Redirect } from 'expo-router';

import { ShareComposer, useShareCardStore } from '@/features/share';

/** Share image composer (Stories/Feed). The run comes from the share store. */
export default function ShareScreen() {
  const card = useShareCardStore((s) => s.card);
  if (!card) return <Redirect href="/history" />;
  return <ShareComposer card={card} />;
}
