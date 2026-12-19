import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { RolePermissionService } from './role-permission.service';
import { SessionAuthService } from './session-auth.service';
import { TenantConfigService } from './tenant-config.service';

export const requireSessionGuard: CanActivateFn = (_route, state) => {
  const auth = inject(SessionAuthService);
  const router = inject(Router);
  return auth.isAuthenticated
    ? true
    : router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};

export const requirePermissionGuard: CanActivateFn = async (route) => {
  const permissions = inject(RolePermissionService);
  const tenantConfig = inject(TenantConfigService);
  const router = inject(Router);
  await tenantConfig.ensureLoaded();
  const featureFlag = String(route.data['featureFlag'] ?? '');
  if (featureFlag && !tenantConfig.isFeatureEnabled(featureFlag)) {
    return router.createUrlTree([permissions.getDefaultRoute()]);
  }
  const resource = String(route.data['resource'] ?? '');
  return resource && permissions.canAccessRoute(resource)
    ? true
    : router.createUrlTree([permissions.getDefaultRoute()]);
};

export const redirectToAccessibleRouteGuard: CanActivateFn = async () => {
  const permissions = inject(RolePermissionService);
  const tenantConfig = inject(TenantConfigService);
  const router = inject(Router);
  await tenantConfig.ensureLoaded();
  const defaultRoute = permissions.getDefaultRoute();
  return defaultRoute === '/access-denied' ? true : router.createUrlTree([defaultRoute]);
};

export const signedOutOnlyGuard: CanActivateFn = async () => {
  const permissions = inject(RolePermissionService);
  const tenantConfig = inject(TenantConfigService);
  const router = inject(Router);
  const auth = inject(SessionAuthService);
  if (!auth.isAuthenticated) return true;
  await tenantConfig.ensureLoaded();
  return router.createUrlTree([permissions.getDefaultRoute()]);
};
