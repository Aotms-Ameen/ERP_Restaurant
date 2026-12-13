import { gamesWithStatus, GAME_SLOTS } from '@/lib/games';
import { getHomeBlurb } from '@/lib/settings';
import Home from '@/components/Home';

export const dynamic = 'force-dynamic';

export default async function Page() {
  let games;
  try {
    games = (await gamesWithStatus()).filter((g) => g.enabled);
  } catch (e) {
    console.error('home: games status unavailable', e?.message);
    games = GAME_SLOTS;
  }
  let blurb = { en: '', zh: '', th: '', isDefault: true };
  try { blurb = await getHomeBlurb(); } catch (e) { console.error('home: blurb unavailable', e?.message); }
  return <Home games={games} blurb={blurb} />;
}
