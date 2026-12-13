import { route, json, readJson } from '@/lib/http';
import { requireRole, audit } from '@/lib/auth';
import { getHomeBlurb, saveHomeBlurb, resetHomeBlurb, HOME_BLURB_DEFAULT, HOME_BLURB_MAX } from '@/lib/settings';

export const GET = route(async (req) => {
  await requireRole(req, ['admin']);
  return json({ ...(await getHomeBlurb()), defaultText: HOME_BLURB_DEFAULT, max: HOME_BLURB_MAX });
});

export const PUT = route(async (req) => {
  const user = await requireRole(req, ['admin']);
  const body = await readJson(req, 4096);
  const saved = body?.reset === true ? await resetHomeBlurb() : await saveHomeBlurb(body);
  await audit(user, 'home_blurb', 'global', saved, req);
  return json({ ...saved, defaultText: HOME_BLURB_DEFAULT, max: HOME_BLURB_MAX });
}, { mutation: true });
