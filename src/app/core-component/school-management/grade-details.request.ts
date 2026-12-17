import { HttpClient, HttpHeaders } from '@angular/common/http';
import { CookieService } from 'ngx-cookie-service';
import { Observable, throwError } from 'rxjs';
import { Constant } from 'src/app/core/constant/constants';

function cookieValue(value: unknown): string {
  const text = String(value ?? '').trim();
  return /^(null|undefined)$/i.test(text) ? '' : text;
}

export function requestGradeDetails(http: HttpClient, cookies: CookieService): Observable<any> {
  // Read on every call because the same service can outlive a login session.
  let superadminId = cookieValue(cookies.get('superadminId'));
  let token = cookieValue(cookies.get('token'));
  if (!superadminId || !token) {
    try {
      const login = JSON.parse(cookies.get('loginDetails') || '{}');
      superadminId ||= cookieValue(login?.superadminId);
      token ||= cookieValue(login?.token);
    } catch {
      // The standalone cookies may still be valid.
    }
  }
  if (!superadminId) {
    return throwError(() => new Error('School account missing. Please sign in again.'));
  }

  const options = token ? { headers: new HttpHeaders({ Authorization: `Bearer ${token}` }) } : {};
  return http.post<any>(Constant.Site_Url + 'getGradeDetails', { payload: { superadminId } }, options);
}
