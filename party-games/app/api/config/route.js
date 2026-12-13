import { route, json } from '@/lib/http';
import { getPetSeconds, getHomeBlurb } from '@/lib/settings';
import { getContentI18n } from '@/lib/i18n/content-i18n-server';

// Public UI config: pet duration + home blurb. Nothing secret here.
export const GET = route(async () => json({ petSeconds: await getPetSeconds(), homeBlurb: await getHomeBlurb(), contentI18n: await getContentI18n() }));
