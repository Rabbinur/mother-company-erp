# RBAC Permission Matrix (Mother Company ERP Delivery Module)

Roles below match actual repository definitions (`src/lib/auth/permissions.ts`, `src/models/User.ts`, `src/lib/auth/delivery-auth.ts`):
- **Mother Admin (`super_admin`, `owner`, `admin`, `mother_admin`)**
- **Operations / Delivery Manager (`manager`, `operations_manager`)**
- **Warehouse Manager (`warehouse_staff`)**
- **Dealership Admin (`dealership_admin`)** *(strictly scoped to own `dealershipId`)*
- **Accountant (`accountant`)**
- **Delivery Staff / Driver (`delivery_staff`, `driver`)** *(strictly scoped to assigned `deliverymanId` dispatches)*
- **Sales / Read-Only (`sales_staff`)**

| Action | Mother Admin | Manager / Ops Manager | Warehouse Staff | Dealership Admin (Own Dealership) | Accountant | Delivery Staff / Driver (Assigned Trip) | Sales Staff |
|---|---|---|---|---|---|---|---|
| View Dispatches | All | All (scoped if dealership-bound) | All (scoped if dealership-bound) | Own dealership only | Own scope (read) | Assigned trips only | No |
| Create Dispatch Trip | Yes | Yes | Yes | Own dealership orders only | No | No | No |
| Assign Driver & Vehicle | Yes | Yes | Yes | Own dealership only | No | No | No |
| Load Stock (`/load`) | Yes | Yes | Yes | Own dealership only | No | No | No |
| Start Trip (`/start`) | Yes | Yes | Yes | Own dealership only | No | Assigned trip only | No |
| Record Delivery / Returns / Damage / Cash (`/deliveries`) | Yes | Yes | Yes | Own dealership only | No | Assigned trip only | No |
| Reconcile & Close Trip (`/close`) | Yes | Yes | No | Own dealership only | Yes | **No (`403`)** | No |
| Approve Cash/Stock Variance | Yes | Yes | No | Own dealership only | Yes | **No (`403`)** | No |
| Inspect Sales Returns (`/returns`) | Yes | Yes | Yes | Own dealership only | No | **No (`403`)** | No |
| Reopen Finalized Dispatch | **No** (audit-locked; use return/adjustment) | **No** | **No** | **No** | **No** | **No** | **No** |
