import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { merge } from 'rxjs';
import { HeaderControlsComponent } from './common/components/header-controls/header-controls.component';
import { ToastContainerComponent } from './common/components/toast-container/toast-container.component';
import { navigationScreenResources } from './common/config/screen-visibility.config';
import { RolePermissionService } from './common/services/role-permission.service';
import { SessionAuthService } from './common/services/session-auth.service';
import { TenantConfigService } from './common/services/tenant-config.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [HeaderControlsComponent, ToastContainerComponent, RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent implements OnInit {
  mobileNavigationOpen = false;

  constructor(
    readonly auth: SessionAuthService,
    private readonly rolePermissions: RolePermissionService,
    private readonly tenantConfig: TenantConfigService,
    private readonly router: Router,
    private readonly cdr: ChangeDetectorRef
  ) {
    merge(this.auth.session$, this.tenantConfig.flags$)
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        this.cdr.markForCheck();
      });
  }

  ngOnInit(): void {
    this.auth.refreshSession?.();
  }

  readonly expandedGroups: Record<string, boolean> = Object.fromEntries(
    ['Platform', 'Layer Farm', 'Logistics', 'Entities', 'Farm operations', 'Inventory', 'Customer relations', 'Finance', 'Administration']
      .map((label) => [label, false])
  );

  readonly navigation = [
    {
      label: 'Platform',
      links: [
        { label: 'Tenants', path: '/tenants', icon: 'organization' }
      ]
    },
    {
      label: 'Layer Farm',
      links: [
        { label: 'Dashboard & alerts', path: '/layer/dashboard', icon: 'dispatch' },
        { label: 'Daily operations', path: '/layer/daily-operations', icon: 'daily' },
        { label: 'Birds & sheds', path: '/layer/birds', icon: 'flock' },
        { label: 'Egg grading & transfers', path: '/layer/egg-grading', icon: 'layer' },
        { label: 'Inventory & stock', path: '/layer/inventory', icon: 'inventory' },
        { label: 'Purchases', path: '/layer/purchases', icon: 'payables' },
        { label: 'Sales', path: '/layer/sales', icon: 'receivables' },
        { label: 'Farm expenses', path: '/layer/expenses', icon: 'expenses' },
        { label: 'Accounting & ledgers', path: '/layer/accounting', icon: 'finance' },
        { label: 'Reports & audit', path: '/layer/reports', icon: 'ledger' },
        { label: 'Farm masters', path: '/layer/masters', icon: 'farm' }
      ]
    },
    {
      label: 'Farm operations',
      links: [
        { label: 'Farms & sheds', path: '/farm-operations/farms', icon: 'farm' },
        { label: 'Shed capacity', path: '/farm-operations/sheds', icon: 'farm' },
        { label: 'Flocks & batches', path: '/farm-operations/batches', icon: 'flock' },
        { label: 'Daily operations', path: '/farm-operations/daily-operations', icon: 'daily' },
        { label: 'Broiler', path: '/farm-operations/broiler', icon: 'broiler' },
        { label: 'Layer', path: '/farm-operations/layer', icon: 'layer' },
        { label: 'Breeder', path: '/farm-operations/breeder', icon: 'breeder' },
        { label: 'Hatchery', path: '/farm-operations/hatchery', icon: 'hatchery' },
        { label: 'Health', path: '/farm-operations/health', icon: 'health' },
        { label: 'Medication & vaccines', path: '/farm-operations/medication', icon: 'medication' },
        { label: 'Feed management', path: '/farm-operations/feed', icon: 'feed' }
      ]
    },
    {
      label: 'Inventory',
      links: [
        { label: 'Products', path: '/inventory/products', icon: 'products' },
        { label: 'Warehouses', path: '/inventory/warehouses', icon: 'warehouse' },
        { label: 'Inventory', path: '/inventory/stock', icon: 'inventory' },
        { label: 'Stock transfers', path: '/inventory/transfers', icon: 'transfer' },
        { label: 'Stock ledger', path: '/inventory/stock-ledger', icon: 'ledger' }
      ]
    },
    {
      label: 'Customer relations',
      links: [
        { label: 'Leads', path: '/customer-relations/leads', icon: 'leads' },
        { label: 'Opportunities', path: '/customer-relations/opportunities', icon: 'opportunities' },
        { label: 'Follow-ups', path: '/customer-relations/follow-ups', icon: 'followups' },
        { label: 'Complaints', path: '/customer-relations/complaints', icon: 'complaints' }
      ]
    },
    {
      label: 'Logistics',
      links: [
        { label: 'Overview', path: '/people-logistics/overview', icon: 'dispatch' },
        { label: 'Trips', path: '/people-logistics/trips', icon: 'dispatch' },
        { label: 'Deliveries', path: '/people-logistics/deliveries', icon: 'dispatch' },
        { label: 'Rate updation', path: '/people-logistics/rate-updation', icon: 'orders' }
      ]
    },
    {
      label: 'Entities',
      links: [
        { label: 'Sundry Creditors', path: '/people-logistics/buying-parties', icon: 'suppliers' },
        { label: 'Sundry Debtors', path: '/people-logistics/selling-parties', icon: 'customers' },
        { label: 'Vehicles', path: '/people-logistics/vehicles', icon: 'fleet' },
        { label: 'Order types', path: '/people-logistics/order-types', icon: 'orders' },
        { label: 'Routes', path: '/people-logistics/routes', icon: 'dispatch' }
      ]
    },
    {
      label: 'Finance',
      links: [
        { label: 'Receivables', path: '/finance/receivables', icon: 'receivables' },
        { label: 'Payables', path: '/finance/payables', icon: 'payables' },
        { label: 'Payments', path: '/finance/payments', icon: 'payments' },
        { label: 'Expenses', path: '/finance/expenses', icon: 'expenses' },
        { label: 'Sales register', path: '/finance/sales-register', icon: 'sales' },
        { label: 'Purchase register', path: '/finance/purchase-register', icon: 'orders' },
        { label: 'Group summary', path: '/finance/group-summary', icon: 'finance' },
        { label: 'TallyPrime sync', path: '/finance/tally-sync', icon: 'finance' },
        { label: 'Profitability', path: '/finance/profitability', icon: 'profitability' }
      ]
    },
    {
      label: 'Administration',
      links: [
        { label: 'Employees', path: '/people-logistics/employees', icon: 'employees' },
        { label: 'Roles & permissions', path: '/roles', icon: 'users' }
      ]
    }
  ];

  get showApplicationShell(): boolean {
    const path = this.router.url.split('?')[0];
    return !!this.auth.currentUser && path !== '/' && path !== '/login' && !path.startsWith('/info') && path !== '/platform';
  }

  get homeRoute(): string {
    return this.rolePermissions.getDefaultRoute();
  }

  get visibleNavigation(): typeof this.navigation {
    const logisticsEnabled = this.tenantConfig.isFeatureEnabled('logistics_trips_enabled');
    const layerErpEnabled = this.tenantConfig.isFeatureEnabled('layer_farm_erp_enabled');
    const tallySyncEnabled = this.tenantConfig.isFeatureEnabled('tally_sync_enabled')
      && this.auth.currentUser?.role === 'Organization Admin';
    const logisticsPaths = new Set([
      '/people-logistics/overview',
      '/people-logistics/trips',
      '/people-logistics/deliveries',
      '/people-logistics/rate-updation',
      '/people-logistics/vehicles',
      '/finance/sales-register',
      '/finance/purchase-register',
      '/finance/group-summary'
    ]);
    return this.navigation
      .filter((group) => (logisticsEnabled || group.label !== 'Logistics') && (layerErpEnabled || group.label !== 'Layer Farm'))
      .map((group) => ({
        ...group,
        links: group.links.filter((link) =>
          (logisticsEnabled || !logisticsPaths.has(link.path)) &&
          (link.path !== '/finance/tally-sync' || tallySyncEnabled) &&
          this.rolePermissions.canAccessRoute(navigationScreenResources[link.path] ?? '')
        )
      }))
      .filter((group) => group.links.length > 0);
  }

  get organizationName(): string {
    return this.auth.currentUser?.tenantName?.trim() || 'Product Owner';
  }

  get organizationInitial(): string {
    return this.organizationName.charAt(0).toUpperCase();
  }

  get userInitials(): string {
    return (this.auth.currentUser?.name ?? 'User')
      .split(/\s+/)
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  }

  toggleGroup(label: string): void {
    this.expandedGroups[label] = !this.expandedGroups[label];
  }

  closeNavigation(): void {
    this.closeMobileNavigation();
  }

  toggleMobileNavigation(): void {
    this.mobileNavigationOpen = !this.mobileNavigationOpen;
  }

  closeMobileNavigation(): void {
    this.mobileNavigationOpen = false;
  }

}
