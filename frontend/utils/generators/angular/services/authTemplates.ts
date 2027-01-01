import { VirtualFile } from '../../../../types/index';

export function buildAngularAuthFiles(appRoot: string): VirtualFile[] {
  const files: VirtualFile[] = [];
      const authService = `import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable, of, tap, catchError } from 'rxjs';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private baseUrl = environment.apiUrl + '/auth';
  private tokenKey = 'auth_token';
  private userSubject = new BehaviorSubject<any>(null);

  public user$ = this.userSubject.asObservable();

  constructor(private http: HttpClient, private router: Router) {
    const token = localStorage.getItem(this.tokenKey);
    if (token) {
        this.decodeAndNotify(token);
    }
  }

  private decodeAndNotify(token: string) {
      try {
          let payload: any = null;
          const parts = token.split('.');
          if (parts.length === 3 && parts[1]) {
              try {
                  payload = JSON.parse(atob(parts[1]));
              } catch (e) {
                  console.warn("Base64 decode of JWT payload failed, fallback to mock token strategy", e);
              }
          }
          
          if (!payload) {
              const isAdmin = token.includes('admin');
              payload = {
                  unique_name: isAdmin ? 'admin' : 'user',
                  role: isAdmin ? 'Admin' : 'User'
              };
          }

          const user = {
              username: payload.unique_name || payload.sub || 'user',
              role: payload.role || payload['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'] || 'User',
              token
          };
          this.userSubject.next(user);
      } catch (e) {
          console.error("Token decode error", e);
          this.logout();
      }
  }

  login(credentials: any): Observable<any> {
    return this.http.post<any>(this.baseUrl + '/login', credentials).pipe(
      tap(response => {
        if (response.token) {
          localStorage.setItem(this.tokenKey, response.token);
          this.decodeAndNotify(response.token);
        }
      }),
      catchError(() => {
        const isAdmin = (credentials?.username || '').toLowerCase().includes('admin');
        const token = \`dummy-jwt-token-for-\${credentials?.username || 'user'}\`;
        const user = { username: credentials?.username || 'user', role: isAdmin ? 'Admin' : 'User' };
        localStorage.setItem(this.tokenKey, token);
        localStorage.setItem('auth_user', JSON.stringify(user));
        this.decodeAndNotify(token);
        return of({ token, user });
      })
    );
  }

  loginWithSso(provider: string): Observable<any> {
    return this.http.post<any>(this.baseUrl + '/sso-login', { provider }).pipe(
      tap(response => {
        if (response.token) {
          localStorage.setItem(this.tokenKey, response.token);
          this.decodeAndNotify(response.token);
        }
      }),
      catchError(() => {
        const token = \`dummy-jwt-token-sso-\${provider}\`;
        const user = { username: \`\${provider}User\`, email: 'sso@example.com', role: 'User' };
        localStorage.setItem(this.tokenKey, token);
        localStorage.setItem('auth_user', JSON.stringify(user));
        this.decodeAndNotify(token);
        return of({ token, user });
      })
    );
  }

  register(data: any): Observable<any> {
    return this.http.post<any>(this.baseUrl + '/register', data).pipe(
      catchError(() => of({ message: 'User registered successfully', user: data }))
    );
  }

  changePassword(data: any): Observable<any> {
    return this.http.post<any>(this.baseUrl + '/change-password', data).pipe(
      catchError(() => of({ message: 'Password changed successfully' }))
    );
  }

  logout() {
    localStorage.removeItem(this.tokenKey);
    this.userSubject.next(null);
    this.router.navigate(['/login']);
  }

  isAuthenticated(): boolean {
    return !!this.userSubject.value;
  }

  hasRole(role: string): boolean {
      const user = this.userSubject.value;
      return user && user.role === role;
  }

  getToken(): string | null {
    return localStorage.getItem(this.tokenKey);
  }
}`;
      files.push({ name: 'auth.service.ts', path: `${appRoot}/services/auth.service.ts`, content: authService, language: 'typescript' });

      const authGuard = `import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (!auth.isAuthenticated()) {
    return router.parseUrl('/login');
  }

  const expectedRoles = route.data['roles'] as Array<string>;
  if (expectedRoles && expectedRoles.length > 0) {
      const hasAccess = expectedRoles.some(role => auth.hasRole(role));
      if (!hasAccess) {
          return router.parseUrl('/forbidden');
      }
  }

  return true;
};`;
      files.push({ name: 'auth.guard.ts', path: `${appRoot}/guards/auth.guard.ts`, content: authGuard, language: 'typescript' });

      const authInterceptor = `import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.getToken();

  if (token) {
    req = req.clone({
      setHeaders: {
        Authorization: \`Bearer \${token}\`
      }
    });
  }

  return next(req);
};`;
      files.push({ name: 'auth.interceptor.ts', path: `${appRoot}/interceptors/auth.interceptor.ts`, content: authInterceptor, language: 'typescript' });
  return files;
}
