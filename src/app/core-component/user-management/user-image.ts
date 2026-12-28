import { Constant } from 'src/app/core/constant/constants';

export function userImageSource(value: unknown, superadminId: unknown, service: unknown): string {
  const picture = String(value || '').trim();
  if (!picture) return '';
  if (/^(data:image\/|blob:|https?:)/i.test(picture)) return picture;
  if (picture.length > 100 && /^[A-Za-z0-9+/=\r\n]+$/.test(picture)) {
    return 'data:image/png;base64,' + picture;
  }
  const tenant = String(superadminId || '').trim();
  const app = String(service || '').trim();
  if (!tenant || !app) return '';
  return Constant.Site_Url + 'userImage/' + [app, tenant, picture].map(encodeURIComponent).join('/');
}
